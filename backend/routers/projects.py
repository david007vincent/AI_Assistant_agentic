import asyncio
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from agents.service import find_user_agent, get_or_seed_user_agents
from auth.users import current_active_user
from db.database import get_async_session
from db.models import Project, ProjectAgent, ProjectTask, User
from providers.factory import get_provider

router = APIRouter(prefix="/projects", tags=["projects"])


class ProjectCreate(BaseModel):
    name: str
    description: str = ""


class ProjectAgentCreate(BaseModel):
    agent_id: str
    role_hint: str = ""


class ProjectTaskCreate(BaseModel):
    title: str
    description: str = ""
    assigned_agent_id: str | None = None


class RunParallelRequest(BaseModel):
    provider: str
    api_key: str
    model: str
    task_ids: list[str] | None = None


def _serialize_project_list_item(project: Project):
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "created_at": project.created_at,
        "updated_at": project.updated_at,
    }


def _serialize_project(project: Project):
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "created_at": project.created_at,
        "updated_at": project.updated_at,
        "agents": [
            {
                "id": a.id,
                "agent_id": a.agent_id,
                "role_hint": a.role_hint,
                "memory": a.memory,
            }
            for a in project.agents
        ],
        "tasks": [
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "status": t.status,
                "output": t.output,
                "assigned_agent_id": t.assigned_agent_id,
                "updated_at": t.updated_at,
            }
            for t in project.tasks
        ],
    }


async def _load_user_project_or_404(
    project_id: str,
    user_id,
    session: AsyncSession,
):
    result = await session.execute(
        select(Project)
        .where(Project.id == project_id, Project.user_id == user_id)
        .options(selectinload(Project.agents), selectinload(Project.tasks))
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Projet introuvable")
    return project


@router.get("")
async def list_projects(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    result = await session.execute(
        select(Project)
        .where(Project.user_id == user.id)
        .order_by(Project.updated_at.desc())
    )
    projects = result.scalars().all()
    return [_serialize_project_list_item(p) for p in projects]


@router.post("")
async def create_project(
    data: ProjectCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    project = Project(
        user_id=user.id,
        name=data.name.strip() or "Nouveau projet",
        description=data.description.strip(),
    )
    session.add(project)
    await session.commit()
    await session.refresh(project)
    return _serialize_project_list_item(project)


@router.get("/{project_id}")
async def get_project(
    project_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    project = await _load_user_project_or_404(project_id, user.id, session)
    return _serialize_project(project)


@router.delete("/{project_id}")
async def delete_project(
    project_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    project = await _load_user_project_or_404(project_id, user.id, session)
    await session.delete(project)
    await session.commit()
    return {"ok": True}


@router.post("/{project_id}/agents")
async def add_project_agent(
    project_id: str,
    data: ProjectAgentCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    await get_or_seed_user_agents(user.id, session)
    resolved_agent = await find_user_agent(user.id, data.agent_id, session)
    if not resolved_agent:
        raise HTTPException(status_code=400, detail="Agent inconnu")

    project = await _load_user_project_or_404(project_id, user.id, session)

    duplicate = next((a for a in project.agents if a.agent_id == resolved_agent.id), None)
    if duplicate:
        raise HTTPException(status_code=400, detail="Cet agent existe deja dans le projet")

    project_agent = ProjectAgent(
        project_id=project.id,
        agent_id=resolved_agent.id,
        role_hint=data.role_hint.strip(),
    )
    session.add(project_agent)
    await session.commit()
    return {"ok": True}


@router.post("/{project_id}/tasks")
async def create_project_task(
    project_id: str,
    data: ProjectTaskCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    project = await _load_user_project_or_404(project_id, user.id, session)

    if data.assigned_agent_id:
        match = next((a for a in project.agents if a.id == data.assigned_agent_id), None)
        if not match:
            raise HTTPException(status_code=400, detail="Agent de projet invalide")

    task = ProjectTask(
        project_id=project.id,
        title=data.title.strip() or "Nouvelle tache",
        description=data.description.strip(),
        assigned_agent_id=data.assigned_agent_id,
    )
    session.add(task)
    await session.commit()
    return {"ok": True}


@router.post("/{project_id}/tasks/run-parallel")
async def run_project_tasks_parallel(
    project_id: str,
    data: RunParallelRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    if not data.api_key.strip():
        raise HTTPException(status_code=400, detail="Cle API manquante")

    project = await _load_user_project_or_404(project_id, user.id, session)
    if not project.tasks:
        raise HTTPException(status_code=400, detail="Aucune tache a executer")

    selected_tasks = project.tasks
    if data.task_ids:
        selected = set(data.task_ids)
        selected_tasks = [t for t in project.tasks if t.id in selected]
        if not selected_tasks:
            raise HTTPException(status_code=400, detail="Aucune tache valide selectionnee")

    for task in selected_tasks:
        if task.status in {"pending", "failed"}:
            task.status = "running"
            task.updated_at = datetime.utcnow()
    await session.commit()

    provider = get_provider(data.provider, data.api_key)
    project_agents = {a.id: a for a in project.agents}
    user_agents = await get_or_seed_user_agents(user.id, session)
    profile_by_key: dict[str, object] = {}
    for ua in user_agents:
        profile_by_key[ua.id] = ua
        if ua.legacy_key:
            profile_by_key[ua.legacy_key] = ua
    default_profile = next((ua for ua in user_agents if ua.legacy_key == "tech_guide"), None)
    if not default_profile and user_agents:
        default_profile = user_agents[0]

    async def run_task(task: ProjectTask):
        assigned = project_agents.get(task.assigned_agent_id or "")
        agent_profile = profile_by_key.get(assigned.agent_id) if assigned else default_profile
        if not agent_profile:
            task.status = "failed"
            task.output = "Agent introuvable"
            return {
                "task_id": task.id,
                "status": task.status,
                "output": task.output,
            }

        own_memory = (assigned.memory if assigned else "")[-1800:]
        teammate_context = "\n".join(
            [
                f"- {(profile_by_key.get(a.agent_id).name if profile_by_key.get(a.agent_id) else a.agent_id)}: {(a.memory or '')[-400:]}"
                for a in project.agents
                if a.id != (assigned.id if assigned else None)
            ]
        )

        system = (
            f"{agent_profile.system_prompt}\n\n"
            "Contexte projet multi-agent:\n"
            f"- Nom du projet: {project.name}\n"
            f"- Description du projet: {project.description or 'Aucune description'}\n"
            f"- Memoire de cet agent: {own_memory or 'Vide'}\n"
            f"- Aides des autres agents:\n{teammate_context or '- Aucun contexte'}\n\n"
            "Reponds avec des etapes claires, decisions et livrables."
        )

        user_messages = [
            {
                "role": "user",
                "content": (
                    f"Tache: {task.title}\n"
                    f"Description: {task.description or 'Aucune description'}\n"
                    "Objectif: produire un resultat utile au reste de l'equipe."
                ),
            }
        ]

        chunks: list[str] = []
        try:
            async for chunk in provider.stream(
                messages=user_messages,
                system=system,
                model=data.model,
            ):
                chunks.append(chunk)

            output = "".join(chunks).strip() or "Aucune sortie"
            task.status = "done"
            task.output = output
            task.updated_at = datetime.utcnow()

            # Update the assigned agent memory and share a compact update with teammates.
            if assigned:
                snippet = output[:1200]
                assigned.memory = (
                    f"{assigned.memory}\n\n[Task {task.title}]\n{snippet}"
                ).strip()
            for teammate in project.agents:
                if assigned and teammate.id == assigned.id:
                    continue
                teammate.memory = (
                    f"{teammate.memory}\n\n[Shared update from {agent_profile.name}]\n"
                    f"Task: {task.title}\nSummary: {output[:350]}"
                ).strip()

            return {
                "task_id": task.id,
                "status": task.status,
                "output": task.output,
            }
        except Exception as exc:
            task.status = "failed"
            task.output = f"Erreur: {exc}"
            task.updated_at = datetime.utcnow()
            return {
                "task_id": task.id,
                "status": task.status,
                "output": task.output,
            }

    results = await asyncio.gather(*[run_task(t) for t in selected_tasks])
    await session.commit()
    return {"results": results}
