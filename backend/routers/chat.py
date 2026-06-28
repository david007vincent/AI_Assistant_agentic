import json
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from auth.users import current_active_user
from db.database import get_async_session
from db.models import Conversation, Message, User

router = APIRouter(prefix="/conversations", tags=["conversations"])


class ConversationCreate(BaseModel):
    title: str = "Nouvelle conversation"
    agent_id: str
    provider: str
    model: str


class MessageCreate(BaseModel):
    role: str
    content: str


@router.get("")
async def list_conversations(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    result = await session.execute(
        select(Conversation)
        .where(Conversation.user_id == user.id)
        .order_by(Conversation.updated_at.desc())
    )
    convos = result.scalars().all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "agent_id": c.agent_id,
            "provider": c.provider,
            "model": c.model,
            "updated_at": c.updated_at,
            "share_token": c.share_token,
        }
        for c in convos
    ]


@router.post("")
async def create_conversation(
    data: ConversationCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    convo = Conversation(
        user_id=user.id,
        title=data.title,
        agent_id=data.agent_id,
        provider=data.provider,
        model=data.model,
    )
    session.add(convo)
    await session.commit()
    await session.refresh(convo)
    return {"id": convo.id, "title": convo.title}


@router.get("/{conversation_id}")
async def get_conversation(
    conversation_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    result = await session.execute(
        select(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user.id)
        .options(selectinload(Conversation.messages))
    )
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    return {
        "id": convo.id,
        "title": convo.title,
        "agent_id": convo.agent_id,
        "provider": convo.provider,
        "model": convo.model,
        "messages": [
            {"id": m.id, "role": m.role, "content": m.content, "created_at": m.created_at}
            for m in convo.messages
        ],
    }


@router.delete("/{conversation_id}")
async def delete_conversation(
    conversation_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    result = await session.execute(
        select(Conversation).where(
            Conversation.id == conversation_id, Conversation.user_id == user.id
        )
    )
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    await session.delete(convo)
    await session.commit()
    return {"ok": True}


@router.post("/{conversation_id}/share")
async def share_conversation(
    conversation_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    result = await session.execute(
        select(Conversation).where(
            Conversation.id == conversation_id, Conversation.user_id == user.id
        )
    )
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    if not convo.share_token:
        convo.share_token = str(uuid.uuid4()).replace("-", "")
        await session.commit()
        await session.refresh(convo)
    return {"share_token": convo.share_token}


@router.get("/shared/{share_token}")
async def get_shared_conversation(
    share_token: str,
    session: AsyncSession = Depends(get_async_session),
):
    result = await session.execute(
        select(Conversation)
        .where(Conversation.share_token == share_token)
        .options(selectinload(Conversation.messages))
    )
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(status_code=404, detail="Lien invalide ou expiré")
    return {
        "id": convo.id,
        "title": convo.title,
        "agent_id": convo.agent_id,
        "messages": [
            {"role": m.role, "content": m.content}
            for m in convo.messages
        ],
    }
