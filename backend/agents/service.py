from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from agents.definitions import AGENTS
from db.models import UserAgent


async def get_or_seed_user_agents(user_id, session: AsyncSession) -> list[UserAgent]:
    result = await session.execute(
        select(UserAgent).where(UserAgent.user_id == user_id).order_by(UserAgent.created_at.asc())
    )
    agents = result.scalars().all()
    if agents:
        return agents

    for base_agent in AGENTS.values():
        session.add(
            UserAgent(
                user_id=user_id,
                legacy_key=base_agent.id,
                name=base_agent.name,
                description=base_agent.description,
                system_prompt=base_agent.system_prompt,
                icon=base_agent.icon,
                category=base_agent.category,
            )
        )
    await session.commit()

    result = await session.execute(
        select(UserAgent).where(UserAgent.user_id == user_id).order_by(UserAgent.created_at.asc())
    )
    return result.scalars().all()


async def find_user_agent(
    user_id,
    agent_id: str,
    session: AsyncSession,
) -> UserAgent | None:
    result = await session.execute(
        select(UserAgent).where(UserAgent.user_id == user_id, UserAgent.id == agent_id)
    )
    agent = result.scalar_one_or_none()
    if agent:
        return agent

    result = await session.execute(
        select(UserAgent).where(UserAgent.user_id == user_id, UserAgent.legacy_key == agent_id)
    )
    return result.scalar_one_or_none()
