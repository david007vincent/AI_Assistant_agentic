import os
import secrets
from pathlib import Path
from urllib.parse import urlencode

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse
from fastapi_users.password import PasswordHelper
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth.users import get_jwt_strategy
from db.database import get_async_session
from db.models import User

load_dotenv(dotenv_path=Path(__file__).resolve().parents[2] / ".env", override=True)

router = APIRouter(prefix="/auth/github", tags=["auth"])

GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_URL = "https://api.github.com/user"
GITHUB_EMAILS_URL = "https://api.github.com/user/emails"


def _get_oauth_settings() -> tuple[str, str, str, str]:
    client_id = os.getenv("GITHUB_CLIENT_ID", "").strip()
    client_secret = os.getenv("GITHUB_CLIENT_SECRET", "").strip()
    callback_url = os.getenv(
        "GITHUB_CALLBACK_URL", "http://localhost:8000/auth/github/callback"
    ).strip()
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

    if not client_id or not client_secret:
        raise HTTPException(
            status_code=500,
            detail="GitHub OAuth non configure. Ajoutez GITHUB_CLIENT_ID et GITHUB_CLIENT_SECRET.",
        )

    return client_id, client_secret, callback_url, frontend_url


@router.get("/login")
async def github_login():
    try:
        client_id, _, callback_url, frontend_url = _get_oauth_settings()
    except HTTPException:
        return RedirectResponse("http://localhost:5173/?oauth_error=oauth_not_configured")

    params = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": callback_url,
            "scope": "read:user user:email",
            "state": secrets.token_urlsafe(24),
        }
    )
    return RedirectResponse(f"{GITHUB_AUTHORIZE_URL}?{params}")


@router.get("/callback")
async def github_callback(
    code: str = Query(...),
    session: AsyncSession = Depends(get_async_session),
):
    try:
        client_id, client_secret, callback_url, frontend_url = _get_oauth_settings()
    except HTTPException:
        return RedirectResponse("http://localhost:5173/?oauth_error=oauth_not_configured")

    async with httpx.AsyncClient(timeout=15.0) as client:
        token_response = await client.post(
            GITHUB_TOKEN_URL,
            headers={"Accept": "application/json"},
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "redirect_uri": callback_url,
            },
        )

        if token_response.status_code >= 400:
            return RedirectResponse(f"{frontend_url}/?oauth_error=token_exchange_failed")

        token_payload = token_response.json()
        access_token = token_payload.get("access_token")
        if not access_token:
            return RedirectResponse(f"{frontend_url}/?oauth_error=missing_access_token")

        gh_headers = {
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/vnd.github+json",
        }

        user_response = await client.get(GITHUB_USER_URL, headers=gh_headers)
        emails_response = await client.get(GITHUB_EMAILS_URL, headers=gh_headers)

    if user_response.status_code >= 400 or emails_response.status_code >= 400:
        return RedirectResponse(f"{frontend_url}/?oauth_error=github_profile_fetch_failed")

    user_payload = user_response.json()
    emails_payload = emails_response.json()

    primary_email = None
    if isinstance(emails_payload, list):
        for item in emails_payload:
            if item.get("primary") and item.get("verified"):
                primary_email = item.get("email")
                break
        if not primary_email:
            for item in emails_payload:
                if item.get("verified"):
                    primary_email = item.get("email")
                    break

    if not primary_email:
        return RedirectResponse(f"{frontend_url}/?oauth_error=no_verified_email")

    result = await session.execute(select(User).where(User.email == primary_email))
    user = result.scalar_one_or_none()

    if not user:
        password_helper = PasswordHelper()
        user = User(
            email=primary_email,
            hashed_password=password_helper.hash(secrets.token_urlsafe(32)),
            is_active=True,
            is_superuser=False,
            is_verified=True,
            full_name=user_payload.get("name") or user_payload.get("login"),
            role="user",
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)

    token = await get_jwt_strategy().write_token(user)
    return RedirectResponse(f"{frontend_url}/?oauth_token={token}")
