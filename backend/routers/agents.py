from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.service import find_user_agent, get_or_seed_user_agents
from auth.users import current_active_user
from db.database import get_async_session
from db.models import Project, ProjectAgent, User, UserAgent

router = APIRouter(prefix="/agents", tags=["agents"])


class AgentCreate(BaseModel):
    name: str
    description: str = ""
    icon: str = "🤖"
    system_prompt: str
    category: str = "Général"


class AgentPatch(BaseModel):
    category: str


def _serialize_agent(agent: UserAgent):
    return {
        "id": agent.id,
        "name": agent.name,
        "description": agent.description,
        "icon": agent.icon,
        "system_prompt": agent.system_prompt,
        "category": agent.category or "Général",
    }


@router.get("")
async def list_agents(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    agents = await get_or_seed_user_agents(user.id, session)
    return [_serialize_agent(a) for a in agents]


@router.post("")
async def create_agent(
    data: AgentCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    if not data.name.strip() or not data.system_prompt.strip():
        raise HTTPException(status_code=400, detail="Nom et system prompt requis")

    agent = UserAgent(
        user_id=user.id,
        name=data.name.strip(),
        description=data.description.strip(),
        icon=(data.icon or "🤖").strip()[:8],
        system_prompt=data.system_prompt.strip(),
        category=data.category.strip() or "Général",
    )
    session.add(agent)
    await session.commit()
    await session.refresh(agent)
    return _serialize_agent(agent)


@router.patch("/{agent_id}")
async def patch_agent(
    agent_id: str,
    data: AgentPatch,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    target = await find_user_agent(user.id, agent_id, session)
    if not target:
        raise HTTPException(status_code=404, detail="Agent introuvable")
    target.category = data.category.strip() or "Général"
    await session.commit()
    await session.refresh(target)
    return _serialize_agent(target)


@router.delete("/{agent_id}")
async def delete_agent(
    agent_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    agents = await get_or_seed_user_agents(user.id, session)
    if len(agents) <= 1:
        raise HTTPException(status_code=400, detail="Il faut garder au moins un agent")

    target = await find_user_agent(user.id, agent_id, session)
    if not target:
        raise HTTPException(status_code=404, detail="Agent introuvable")

    project_ids_result = await session.execute(select(Project.id).where(Project.user_id == user.id))
    project_ids = list(project_ids_result.scalars().all())
    if project_ids:
        await session.execute(
            delete(ProjectAgent).where(
                ProjectAgent.project_id.in_(project_ids),
                ProjectAgent.agent_id.in_([target.id, target.legacy_key or ""]),
            )
        )
    await session.delete(target)
    await session.commit()
    return {"ok": True}
