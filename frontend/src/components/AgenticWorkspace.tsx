import { useEffect, useMemo, useState } from 'react'
import type { Agent, ProjectDetail, ProjectSummary } from '../types'

const API = 'http://localhost:8000'

interface Props {
  token: string
  agentsCatalog: Agent[]
  provider: string
  apiKey: string
  model: string
  onCreateAgent: (payload: {
    name: string
    description: string
    icon: string
    system_prompt: string
    category?: string
  }) => Promise<void>
}

export function AgenticWorkspace({ token, agentsCatalog, provider, apiKey, model, onCreateAgent }: Props) {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [project, setProject] = useState<ProjectDetail | null>(null)

  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectDescription, setNewProjectDescription] = useState('')

  const [agentToAdd, setAgentToAdd] = useState('')
  const [agentRoleHint, setAgentRoleHint] = useState('')
  const [newAgentName, setNewAgentName] = useState('')
  const [newAgentDescription, setNewAgentDescription] = useState('')
  const [newAgentIcon, setNewAgentIcon] = useState('🤖')
  const [newAgentPrompt, setNewAgentPrompt] = useState('')

  const [taskTitle, setTaskTitle] = useState('')
  const [taskDescription, setTaskDescription] = useState('')
  const [taskAgentId, setTaskAgentId] = useState('')

  const [running, setRunning] = useState(false)
  const [creatingAgent, setCreatingAgent] = useState(false)
  const [error, setError] = useState('')

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }),
    [token],
  )

  const reloadProjects = async () => {
    const res = await fetch(`${API}/projects`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) return
    const data = await res.json() as ProjectSummary[]
    setProjects(data)
    if (!selectedProjectId && data.length > 0) {
      setSelectedProjectId(data[0].id)
    }
  }

  const loadProject = async (id: string) => {
    const res = await fetch(`${API}/projects/${id}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) return
    const data = await res.json() as ProjectDetail
    setProject(data)
    if (!agentToAdd && data.agents.length === 0 && agentsCatalog.length > 0) {
      setAgentToAdd(agentsCatalog[0].id)
    }
  }

  useEffect(() => {
    reloadProjects().catch(() => {})
  }, [token])

  useEffect(() => {
    if (selectedProjectId) {
      loadProject(selectedProjectId).catch(() => {})
    }
  }, [selectedProjectId, token])

  const createProject = async () => {
    setError('')
    const res = await fetch(`${API}/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: newProjectName, description: newProjectDescription }),
    })
    if (!res.ok) {
      const e = await res.json()
      setError(e.detail ?? 'Impossible de creer le projet')
      return
    }
    setNewProjectName('')
    setNewProjectDescription('')
    await reloadProjects()
  }

  const deleteProject = async (projectId: string) => {
    setError('')
    const res = await fetch(`${API}/projects/${projectId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      const e = await res.json()
      setError(e.detail ?? 'Impossible de supprimer le projet')
      return
    }

    const remaining = projects.filter(p => p.id !== projectId)
    setProjects(remaining)

    if (selectedProjectId === projectId) {
      const nextId = remaining[0]?.id ?? ''
      setSelectedProjectId(nextId)
      if (!nextId) {
        setProject(null)
      }
    }
  }

  const addAgent = async () => {
    if (!project || !agentToAdd) return
    setError('')
    const res = await fetch(`${API}/projects/${project.id}/agents`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ agent_id: agentToAdd, role_hint: agentRoleHint }),
    })
    if (!res.ok) {
      const e = await res.json()
      setError(e.detail ?? 'Impossible d\'ajouter l\'agent')
      return
    }
    setAgentRoleHint('')
    await loadProject(project.id)
  }

  const createAgentInAgenticMode = async () => {
    if (!newAgentName.trim() || !newAgentPrompt.trim()) {
      setError('Nom et system prompt requis pour creer un agent.')
      return
    }
    setError('')
    setCreatingAgent(true)
    try {
      await onCreateAgent({
        name: newAgentName,
        description: newAgentDescription,
        icon: newAgentIcon || '🤖',
        system_prompt: newAgentPrompt,
      })
      setNewAgentName('')
      setNewAgentDescription('')
      setNewAgentIcon('🤖')
      setNewAgentPrompt('')
    } finally {
      setCreatingAgent(false)
    }
  }

  const createTask = async () => {
    if (!project || !taskTitle) return
    setError('')
    const res = await fetch(`${API}/projects/${project.id}/tasks`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: taskTitle,
        description: taskDescription,
        assigned_agent_id: taskAgentId || null,
      }),
    })
    if (!res.ok) {
      const e = await res.json()
      setError(e.detail ?? 'Impossible de creer la tache')
      return
    }
    setTaskTitle('')
    setTaskDescription('')
    await loadProject(project.id)
  }

  const runParallel = async () => {
    if (!project) return
    if (!apiKey) {
      setError('Ajoutez une cle API dans la sidebar pour executer les taches.')
      return
    }

    setError('')
    setRunning(true)
    try {
      const taskIds = project.tasks
        .filter(t => t.status === 'pending' || t.status === 'failed')
        .map(t => t.id)

      const res = await fetch(`${API}/projects/${project.id}/tasks/run-parallel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider,
          api_key: apiKey,
          model,
          task_ids: taskIds,
        }),
      })
      if (!res.ok) {
        const e = await res.json()
        setError(e.detail ?? 'Execution parallele impossible')
        return
      }
      await loadProject(project.id)
    } finally {
      setRunning(false)
    }
  }

  const availableAgents = agentsCatalog.filter(
    a => !project?.agents.some(pa => pa.agent_id === a.id),
  )

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3">
        <h3 className="text-white text-sm font-semibold">Creer un projet multi-agent</h3>
        <div className="grid md:grid-cols-2 gap-3">
          <input
            value={newProjectName}
            onChange={e => setNewProjectName(e.target.value)}
            placeholder="Nom du projet"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
          />
          <input
            value={newProjectDescription}
            onChange={e => setNewProjectDescription(e.target.value)}
            placeholder="Description"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
          />
        </div>
        <button
          onClick={createProject}
          className="px-3 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm rounded"
        >
          Creer projet
        </button>
      </div>

      <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3">
        <h3 className="text-white text-sm font-semibold">Creer un agent (Mode Agentic)</h3>
        <div className="grid md:grid-cols-2 gap-3">
          <input
            value={newAgentName}
            onChange={e => setNewAgentName(e.target.value)}
            placeholder="Nom de l'agent"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
          />
          <input
            value={newAgentDescription}
            onChange={e => setNewAgentDescription(e.target.value)}
            placeholder="Description"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
          />
          <input
            value={newAgentIcon}
            onChange={e => setNewAgentIcon(e.target.value)}
            placeholder="Emoji"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
          />
        </div>
        <textarea
          value={newAgentPrompt}
          onChange={e => setNewAgentPrompt(e.target.value)}
          placeholder="System prompt de l'agent"
          rows={5}
          className="w-full bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
        />
        <button
          onClick={createAgentInAgenticMode}
          disabled={creatingAgent || !newAgentName.trim() || !newAgentPrompt.trim()}
          className="px-3 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm rounded"
        >
          {creatingAgent ? 'Creation...' : 'Creer agent'}
        </button>
      </div>

      <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-zinc-400 text-xs uppercase tracking-wider">Mes projets</label>
          <span className="text-zinc-500 text-xs">{projects.length}</span>
        </div>

        {projects.length === 0 ? (
          <div className="text-zinc-500 text-sm">Aucun projet pour l'instant.</div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto scrollbar-thin">
            {projects.map(p => (
              <div
                key={p.id}
                className={`w-full text-left border rounded-lg px-3 py-2 transition-colors ${
                  selectedProjectId === p.id
                    ? 'border-violet-500 bg-violet-600/10'
                    : 'border-zinc-800 hover:border-zinc-700 bg-zinc-950/40'
                }`}
              >
                <div className="text-white text-sm font-medium">{p.name}</div>
                {p.description && (
                  <div className="text-zinc-400 text-xs mt-0.5 line-clamp-2">{p.description}</div>
                )}
                <div className="text-zinc-500 text-[11px] mt-1">
                  Mis a jour: {new Date(p.updated_at).toLocaleString()}
                </div>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => setSelectedProjectId(p.id)}
                    className="px-2 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                  >
                    Ouvrir
                  </button>
                  <button
                    onClick={() => deleteProject(p.id)}
                    className="px-2 py-1 text-xs rounded bg-red-900/40 hover:bg-red-800/60 text-red-300"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {project && (
        <>
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3">
            <h3 className="text-white text-sm font-semibold">Equipe d'agents</h3>
            <div className="grid md:grid-cols-3 gap-3">
              <select
                value={agentToAdd}
                onChange={e => setAgentToAdd(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
              >
                <option value="">Selectionner un agent</option>
                {availableAgents.map(a => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
              <input
                value={agentRoleHint}
                onChange={e => setAgentRoleHint(e.target.value)}
                placeholder="Role (ex: planning, QA, dev)"
                className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
              />
              <button
                onClick={addAgent}
                className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-sm rounded"
              >
                Ajouter agent
              </button>
            </div>
            <div className="space-y-2">
              {project.agents.map(a => {
                const def = agentsCatalog.find(x => x.id === a.agent_id)
                return (
                  <div key={a.id} className="border border-zinc-800 rounded p-3 bg-zinc-950/40">
                    <div className="text-white text-sm font-medium">{def?.icon} {def?.name}</div>
                    {a.role_hint && <div className="text-zinc-400 text-xs mt-1">Role: {a.role_hint}</div>}
                    <div className="text-zinc-500 text-xs mt-2 line-clamp-3">Memoire: {a.memory || 'Vide'}</div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3">
            <h3 className="text-white text-sm font-semibold">Taches paralleles</h3>
            <div className="grid md:grid-cols-3 gap-3">
              <input
                value={taskTitle}
                onChange={e => setTaskTitle(e.target.value)}
                placeholder="Titre de la tache"
                className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
              />
              <input
                value={taskDescription}
                onChange={e => setTaskDescription(e.target.value)}
                placeholder="Description"
                className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
              />
              <select
                value={taskAgentId}
                onChange={e => setTaskAgentId(e.target.value)}
                className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-white"
              >
                <option value="">Agent auto (tech guide)</option>
                {project.agents.map(a => {
                  const def = agentsCatalog.find(x => x.id === a.agent_id)
                  return (
                    <option key={a.id} value={a.id}>{def?.name ?? a.agent_id}</option>
                  )
                })}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={createTask}
                className="px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-white text-sm rounded"
              >
                Creer tache
              </button>
              <button
                onClick={runParallel}
                disabled={running || project.tasks.length === 0}
                className="px-3 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm rounded"
              >
                {running ? 'Execution...' : 'Executer les taches en parallele'}
              </button>
            </div>

            <div className="space-y-2">
              {project.tasks.map(t => (
                <div key={t.id} className="border border-zinc-800 rounded p-3 bg-zinc-950/40">
                  <div className="flex items-center justify-between">
                    <div className="text-white text-sm font-medium">{t.title}</div>
                    <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">{t.status}</span>
                  </div>
                  {t.description && <div className="text-zinc-400 text-xs mt-1">{t.description}</div>}
                  {t.output && <pre className="text-zinc-300 text-xs mt-2 whitespace-pre-wrap">{t.output}</pre>}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-lg px-4 py-3">
          {error}
        </div>
      )}
    </div>
  )
}
