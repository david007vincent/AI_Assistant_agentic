import json
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi_users import schemas

from agents.definitions import AGENTS
from agents.service import find_user_agent
from auth.users import auth_backend, current_active_user, fastapi_users
from db.database import async_session_maker, create_db, migrate_db
from db.models import User
from providers.factory import get_provider
from routers.agents import router as agents_router
from routers.chat import router as chat_router
from routers.oauth import router as oauth_router
from routers.projects import router as projects_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    await create_db()
    await migrate_db()
    yield


app = FastAPI(title="AI Assistant API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class UserRead(schemas.BaseUser[uuid.UUID]):
    full_name: str | None = None
    role: str = "user"


class UserCreate(schemas.BaseUserCreate):
    full_name: str | None = None


class UserUpdate(schemas.BaseUserUpdate):
    full_name: str | None = None


app.include_router(
    fastapi_users.get_auth_router(auth_backend),
    prefix="/auth/jwt",
    tags=["auth"],
)
app.include_router(
    fastapi_users.get_register_router(UserRead, UserCreate),
    prefix="/auth",
    tags=["auth"],
)
app.include_router(
    fastapi_users.get_users_router(UserRead, UserUpdate),
    prefix="/users",
    tags=["users"],
)
app.include_router(agents_router)
app.include_router(chat_router)
app.include_router(oauth_router)
app.include_router(projects_router)


@app.get("/models")
def list_models(user: User = Depends(current_active_user)):
    return {
        "anthropic": [
            {"id": "claude-sonnet-4-6", "name": "Claude Sonnet 4.6"},
            {"id": "claude-opus-4-5", "name": "Claude Opus 4.5"},
            {"id": "claude-haiku-4-5-20251001", "name": "Claude Haiku 4.5"},
        ],
        "anthropic_subscription": [
            {"id": "claude-sonnet-4-6", "name": "Claude Sonnet 4.6"},
            {"id": "claude-opus-4-5", "name": "Claude Opus 4.5"},
        ],
        "openai": [
            {"id": "gpt-4o", "name": "GPT-4o"},
            {"id": "gpt-4o-mini", "name": "GPT-4o Mini"},
            {"id": "o3", "name": "o3"},
        ],
    }


@app.websocket("/ws/chat")
async def websocket_chat(
    websocket: WebSocket,
    token: str = Query(...),
):
    from fastapi_users.jwt import decode_jwt
    from auth.users import SECRET

    try:
        data = decode_jwt(token, SECRET, ["fastapi-users:auth"])
    except Exception:
        await websocket.close(code=4001)
        return

    await websocket.accept()
    try:
        while True:
            raw = await websocket.receive_text()
            payload = json.loads(raw)

            provider_name = payload.get("provider", "anthropic")
            api_key = payload.get("api_key", "")
            agent_id = payload.get("agent_id", "doc_analyzer")
            model = payload.get("model", "")
            messages = payload.get("messages", [])

            if not api_key and provider_name != "anthropic_subscription":
                await websocket.send_text(
                    json.dumps({"type": "error", "content": "Clé API manquante"})
                )
                continue

            user_id = data.get("sub")
            async with async_session_maker() as session:
                user_agent = await find_user_agent(user_id, agent_id, session)

            if user_agent:
                prompt = user_agent.system_prompt
            else:
                legacy = AGENTS.get(agent_id)
                if not legacy:
                    await websocket.send_text(
                        json.dumps({"type": "error", "content": f"Agent inconnu: {agent_id}"})
                    )
                    continue
                prompt = legacy.system_prompt

            try:
                provider = get_provider(provider_name, api_key)
                if provider_name in ("anthropic", "anthropic_subscription"):
                    default_model = "claude-sonnet-4-6"
                else:
                    default_model = "gpt-4o"
                async for chunk in provider.stream(
                    messages=messages,
                    system=prompt,
                    model=model or default_model,
                ):
                    await websocket.send_text(json.dumps({"type": "chunk", "content": chunk}))
                await websocket.send_text(json.dumps({"type": "done"}))

            except Exception as e:
                await websocket.send_text(json.dumps({"type": "error", "content": str(e)}))

    except WebSocketDisconnect:
        pass
