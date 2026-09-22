import { useState } from 'react'
import type { AuthUser } from '../hooks/useAuth'
import type { Agent, Provider, Model, WorkspaceMode } from '../types'

interface Props {
  mode: WorkspaceMode
  onModeChange: (m: WorkspaceMode) => void
  agents: Agent[]
  selectedAgent: string
  onSelectAgent: (id: string) => void
  provider: Provider
  onSelectProvider: (p: Provider) => void
  apiKey: string
  onApiKeyChange: (k: string) => void
  user: AuthUser
  onLogout: () => void
  models: Record<Provider, Model[]>
  selectedModel: string
  onSelectModel: (m: string) => void
  onClear: () => void
  onCreateAgent: (payload: {
    name: string
    description: string
    icon: string
    system_prompt: string
  }) => Promise<void>
  onDeleteAgent: (id: string) => Promise<void>
}

export function Sidebar({
  mode,
  onModeChange,
  agents,
  selectedAgent,
  onSelectAgent,
  provider,
  onSelectProvider,
  apiKey,
  onApiKeyChange,
  models,
  selectedModel,
  onSelectModel,
  onClear,
  onCreateAgent,
  onDeleteAgent,
  user,
  onLogout,
}: Props) {
  const [newAgentName, setNewAgentName] = useState('')
  const [newAgentDescription, setNewAgentDescription] = useState('')
  const [newAgentIcon, setNewAgentIcon] = useState('🤖')
  const [newAgentPrompt, setNewAgentPrompt] = useState('')
  const [busy, setBusy] = useState(false)

  const handleCreateAgent = async () => {
    if (!newAgentName.trim() || !newAgentPrompt.trim()) return
    setBusy(true)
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
      setBusy(false)
    }
  }

  const handleDeleteAgent = async (id: string) => {
    setBusy(true)
    try {
      await onDeleteAgent(id)
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className="w-64 bg-[#18181b] border-r border-zinc-800 flex flex-col h-full">
      <div className="p-4 border-b border-zinc-800">
        <h1 className="text-white font-semibold text-lg">AI Assistant</h1>
        <p className="text-zinc-400 text-xs mt-0.5">Multi-Agent</p>
        <div className="flex gap-2 mt-3">
          {([
            { id: 'chat', label: 'Chat' },
            { id: 'agentic', label: 'Mode Agentic' },
          ] as const).map(item => (
            <button
              key={item.id}
              onClick={() => onModeChange(item.id)}
              className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
                mode === item.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 border-b border-zinc-800 space-y-3">
        <div>
          <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">
            Provider
          </label>
          <div className="flex flex-col gap-1 mt-2">
            {([
              { id: 'anthropic', label: 'Anthropic (clé API)' },
              { id: 'openai', label: 'OpenAI (clé API)' },
              { id: 'anthropic_subscription', label: 'Claude (mon abonnement)' },
            ] as { id: Provider; label: string }[]).map(p => (
              <button
                key={p.id}
                onClick={() => onSelectProvider(p.id)}
                className={`w-full py-1.5 rounded text-xs font-medium transition-colors ${
                  provider === p.id
                    ? 'bg-violet-600 text-white'
                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {provider !== 'anthropic_subscription' && (
          <div>
            <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">
              Clé API
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={e => onApiKeyChange(e.target.value)}
              placeholder="sk-..."
              className="w-full mt-1.5 bg-zinc-900 border border-zinc-700 rounded px-3 py-1.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-violet-500"
            />
          </div>
        )}

        <div>
          <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">
            Modèle
          </label>
          <select
            value={selectedModel}
            onChange={e => onSelectModel(e.target.value)}
            className="w-full mt-1.5 bg-zinc-900 border border-zinc-700 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:border-violet-500"
          >
            {(models[provider] ?? []).map(m => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
        <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">
          Agents
        </label>
        <div className="mt-2 space-y-1">
          {agents.map(agent => (
            <div
              key={agent.id}
              className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors ${
                selectedAgent === agent.id
                  ? 'bg-violet-600/20 border border-violet-600/40 text-white'
                  : 'hover:bg-zinc-800 text-zinc-300'
              }`}
            >
              <div className="flex items-start gap-2 justify-between">
                <button onClick={() => onSelectAgent(agent.id)} className="text-left flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{agent.icon}</span>
                    <div>
                      <div className="text-sm font-medium">{agent.name}</div>
                      <div className="text-xs text-zinc-500 leading-tight mt-0.5">
                        {agent.description}
                      </div>
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => handleDeleteAgent(agent.id)}
                  disabled={busy || agents.length <= 1}
                  className="text-zinc-500 hover:text-red-400 disabled:opacity-40 text-xs"
                  title="Supprimer cet agent"
                >
                  Suppr.
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 border border-zinc-800 rounded-lg p-2 space-y-2 bg-zinc-900/40">
          <div className="text-xs text-zinc-400">Nouvel agent</div>
          <input
            value={newAgentName}
            onChange={e => setNewAgentName(e.target.value)}
            placeholder="Nom"
            className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
          />
          <input
            value={newAgentDescription}
            onChange={e => setNewAgentDescription(e.target.value)}
            placeholder="Description"
            className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
          />
          <input
            value={newAgentIcon}
            onChange={e => setNewAgentIcon(e.target.value)}
            placeholder="Emoji"
            className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
          />
          <textarea
            value={newAgentPrompt}
            onChange={e => setNewAgentPrompt(e.target.value)}
            placeholder="System prompt"
            rows={4}
            className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
          />
          <button
            onClick={handleCreateAgent}
            disabled={busy || !newAgentName.trim() || !newAgentPrompt.trim()}
            className="w-full py-1.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded text-xs"
          >
            Creer agent
          </button>
        </div>
      </div>

      <div className="p-4 border-t border-zinc-800 space-y-2">
        <button
          onClick={onClear}
          className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded text-sm transition-colors"
        >
          Nouvelle conversation
        </button>

        <div className="flex items-center justify-between pt-1">
          <div className="min-w-0">
            <p className="text-white text-xs font-medium truncate">
              {user.full_name ?? user.email}
            </p>
            <p className="text-zinc-500 text-xs truncate">{user.email}</p>
          </div>
          <button
            onClick={onLogout}
            title="Déconnexion"
            className="ml-2 text-zinc-600 hover:text-red-400 transition-colors flex-shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  )
}
