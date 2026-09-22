import { useState, useMemo, useRef, useEffect } from 'react'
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
    category?: string
  }) => Promise<void>
  onDeleteAgent: (id: string) => Promise<void>
  onUpdateAgentCategory: (agentId: string, category: string) => Promise<void>
}

const STORAGE_KEY = 'agent-containers'

function loadStoredCategories(): string[] {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') } catch { return [] }
}

function saveStoredCategories(cats: string[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cats))
}

interface ContextMenu { category: string; x: number; y: number }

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
  onUpdateAgentCategory,
  user,
  onLogout,
}: Props) {
  // New agent form
  const [newAgentName, setNewAgentName] = useState('')
  const [newAgentDescription, setNewAgentDescription] = useState('')
  const [newAgentIcon, setNewAgentIcon] = useState('🤖')
  const [newAgentPrompt, setNewAgentPrompt] = useState('')
  const [newAgentCategory, setNewAgentCategory] = useState('Général')
  const [busy, setBusy] = useState(false)

  // Container management
  const [userCategories, setUserCategories] = useState<string[]>(loadStoredCategories)
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set())
  const [showNewContainer, setShowNewContainer] = useState(false)
  const [newContainerName, setNewContainerName] = useState('')
  const [showNewAgent, setShowNewAgent] = useState(false)

  // Context menu
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null)
  const contextMenuRef = useRef<HTMLDivElement>(null)

  // Rename
  const [renamingCategory, setRenamingCategory] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)

  // Drag & Drop
  const draggedAgentId = useRef<string | null>(null)
  const dropTargetRef = useRef<string | null>(null)
  const dropTargetElRef = useRef<HTMLElement | null>(null)

  const agentsByCategory = useMemo(() => {
    const map = new Map<string, Agent[]>()
    for (const agent of agents) {
      const cat = agent.category || 'Général'
      if (!map.has(cat)) map.set(cat, [])
      map.get(cat)!.push(agent)
    }
    return map
  }, [agents])

  const allCategories = useMemo(() => {
    const fromAgents = Array.from(agentsByCategory.keys())
    return Array.from(new Set([...fromAgents, ...userCategories]))
  }, [agentsByCategory, userCategories])

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return
    const close = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [contextMenu])

  // Focus rename input when it appears
  useEffect(() => {
    if (renamingCategory) renameInputRef.current?.focus()
  }, [renamingCategory])

  // --- Container actions ---
  const persistCategories = (cats: string[]) => {
    setUserCategories(cats)
    saveStoredCategories(cats)
  }

  const handleAddContainer = () => {
    const name = newContainerName.trim()
    if (!name || allCategories.includes(name)) return
    persistCategories([...userCategories, name])
    setNewContainerName('')
    setShowNewContainer(false)
  }

  const handleOpenContextMenu = (e: React.MouseEvent, category: string) => {
    e.preventDefault()
    setContextMenu({ category, x: e.clientX, y: e.clientY })
  }

  const startRename = (category: string) => {
    setRenamingCategory(category)
    setRenameValue(category)
    setContextMenu(null)
  }

  const commitRename = async () => {
    if (!renamingCategory) return
    const newName = renameValue.trim()
    if (!newName || newName === renamingCategory) { setRenamingCategory(null); return }
    if (allCategories.includes(newName)) { setRenamingCategory(null); return }

    // Update agents in this category
    const toUpdate = agentsByCategory.get(renamingCategory) ?? []
    await Promise.all(toUpdate.map(a => onUpdateAgentCategory(a.id, newName)))

    // Update localStorage if this was a stored empty container
    const updatedStored = userCategories.map(c => c === renamingCategory ? newName : c)
    persistCategories(updatedStored)
    setRenamingCategory(null)
  }

  const handleDeleteContainer = async (category: string) => {
    setContextMenu(null)
    // Move agents to Général
    const toMove = agentsByCategory.get(category) ?? []
    await Promise.all(toMove.map(a => onUpdateAgentCategory(a.id, 'Général')))
    // Remove from stored
    persistCategories(userCategories.filter(c => c !== category))
  }

  const toggleCategory = (cat: string) => {
    setCollapsedCategories(prev => {
      const next = new Set(prev)
      next.has(cat) ? next.delete(cat) : next.add(cat)
      return next
    })
  }

  // --- Drag & Drop ---
  const handleDragStart = (e: React.DragEvent, agentId: string) => {
    draggedAgentId.current = agentId
    e.dataTransfer.effectAllowed = 'move'
  }

  const clearDropHighlight = () => {
    if (dropTargetElRef.current) {
      dropTargetElRef.current.classList.remove('border-violet-500', 'bg-violet-600/5')
      dropTargetElRef.current.classList.add('border-zinc-800')
      dropTargetElRef.current = null
    }
    dropTargetRef.current = null
  }

  const handleDragOver = (e: React.DragEvent, cat: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const el = e.currentTarget as HTMLElement
    if (dropTargetRef.current !== cat) {
      clearDropHighlight()
      dropTargetRef.current = cat
      dropTargetElRef.current = el
      el.classList.remove('border-zinc-800')
      el.classList.add('border-violet-500', 'bg-violet-600/5')
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) clearDropHighlight()
  }

  const handleDrop = async (targetCategory: string) => {
    clearDropHighlight()
    const agentId = draggedAgentId.current
    draggedAgentId.current = null
    if (!agentId) return
    const agent = agents.find(a => a.id === agentId)
    if (agent && (agent.category || 'Général') !== targetCategory) {
      await onUpdateAgentCategory(agentId, targetCategory)
    }
  }

  // --- Agent form ---
  const handleCreateAgent = async () => {
    if (!newAgentName.trim() || !newAgentPrompt.trim()) return
    setBusy(true)
    try {
      await onCreateAgent({
        name: newAgentName,
        description: newAgentDescription,
        icon: newAgentIcon || '🤖',
        system_prompt: newAgentPrompt,
        category: newAgentCategory || 'Général',
      })
      setNewAgentName('')
      setNewAgentDescription('')
      setNewAgentIcon('🤖')
      setNewAgentPrompt('')
      setNewAgentCategory('Général')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteAgent = async (id: string) => {
    setBusy(true)
    try { await onDeleteAgent(id) } finally { setBusy(false) }
  }

  // --- Render helpers ---
  const inputCls = 'w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-violet-500'

  const renderAgent = (agent: Agent, containerCategory: string) => {
    const isAll = containerCategory === 'ALL'
    const permanentDelete = isAll

    return (
      <div
        key={agent.id}
        draggable
        onDragStart={e => handleDragStart(e, agent.id)}
        onDragOver={!isAll ? e => e.preventDefault() : undefined}
        className={`w-full text-left px-3 py-2.5 rounded-md transition-colors cursor-grab active:cursor-grabbing ${
          selectedAgent === agent.id
            ? 'bg-violet-600/20 border border-violet-600/40 text-white'
            : 'hover:bg-zinc-800 text-zinc-300'
        }`}
      >
        <div className="flex items-center gap-2">
          <button onClick={() => onSelectAgent(agent.id)} className="text-left flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-zinc-600 text-xs shrink-0 select-none">⠿</span>
              <span className="text-base shrink-0">{agent.icon}</span>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{agent.name}</div>
                <div className="text-xs text-zinc-500 leading-tight mt-0.5 truncate">{agent.description}</div>
              </div>
            </div>
          </button>
          <button
            onClick={() => permanentDelete
              ? handleDeleteAgent(agent.id)
              : onUpdateAgentCategory(agent.id, 'Général')
            }
            disabled={busy || (permanentDelete && agents.length <= 1)}
            className={`disabled:opacity-30 shrink-0 text-zinc-600 transition-colors ${
              permanentDelete ? 'hover:text-red-400' : 'hover:text-amber-400'
            }`}
            title={permanentDelete ? 'Supprimer définitivement' : 'Retirer du container'}
          >
            {permanentDelete ? (
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            )}
          </button>
        </div>
      </div>
    )
  }

  const renderContainer = (category: string, categoryAgents: Agent[], isAll = false) => {
    const isCollapsed = collapsedCategories.has(category)
    const isRenaming = renamingCategory === category

    return (
      <div
        key={category}
        className="border border-zinc-800 rounded-lg overflow-hidden transition-colors"
        onDragOver={isAll ? undefined : e => handleDragOver(e, category)}
        onDragLeave={isAll ? undefined : handleDragLeave}
        onDrop={isAll ? undefined : () => handleDrop(category)}
      >
        {/* Container header */}
        <div
          className="flex items-center bg-zinc-900"
          onContextMenu={isAll ? undefined : e => handleOpenContextMenu(e, category)}
        >
          {isRenaming ? (
            <div className="flex-1 flex items-center gap-1 px-2 py-1.5">
              <input
                ref={renameInputRef}
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') commitRename()
                  if (e.key === 'Escape') setRenamingCategory(null)
                }}
                onBlur={commitRename}
                className="flex-1 bg-zinc-800 border border-violet-500 rounded px-2 py-0.5 text-xs text-white outline-none"
              />
            </div>
          ) : (
            <button
              onClick={() => toggleCategory(category)}
              className="flex-1 flex items-center justify-between px-3 py-2 hover:bg-zinc-800 transition-colors text-left"
            >
              <span className={`text-xs font-semibold uppercase tracking-wider ${isAll ? 'text-zinc-300' : 'text-zinc-400'}`}>
                {isAll ? '✦ ALL' : category}
                {!isAll && (
                  <span className="ml-1.5 text-zinc-600 font-normal normal-case tracking-normal">
                    {categoryAgents.length}
                  </span>
                )}
              </span>
              <svg
                className={`w-3 h-3 text-zinc-500 transition-transform shrink-0 ml-2 ${isCollapsed ? '-rotate-90' : ''}`}
                fill="none" viewBox="0 0 24 24" stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          )}
        </div>

        {/* Container body */}
        {!isCollapsed && (
          <div className="p-1 space-y-px min-h-8">
            {categoryAgents.length > 0
              ? categoryAgents.map(a => renderAgent(a, category))
              : (
                <div className="text-center text-zinc-600 text-xs py-3">
                  Aucun agent
                </div>
              )
            }
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <aside className="w-64 bg-[#18181b] border-r border-zinc-800 flex flex-col h-full">
        {/* Header */}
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

        {/* Provider / Model */}
        <div className="p-4 border-b border-zinc-800 space-y-3">
          <div>
            <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">Provider</label>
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
              <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">Clé API</label>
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
            <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">Modèle</label>
            <select
              value={selectedModel}
              onChange={e => onSelectModel(e.target.value)}
              className="w-full mt-1.5 bg-zinc-900 border border-zinc-700 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:border-violet-500"
            >
              {(models[provider] ?? []).map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Agents section */}
        <div className="p-4 flex-1 overflow-y-auto space-y-1">
          <div className="flex items-center justify-between mb-2">
            <label className="text-zinc-400 text-xs font-medium uppercase tracking-wider">Agents</label>
            <div className="flex items-center gap-1">
              <button
                onClick={() => { setShowNewAgent(v => !v) }}
                className={`flex items-center gap-0.5 px-1.5 h-5 rounded text-xs font-medium transition-colors ${
                  showNewAgent ? 'bg-violet-600 text-white' : 'bg-zinc-800 hover:bg-violet-600 text-zinc-400 hover:text-white'
                }`}
                title="Nouvel agent"
              >
                <span className="font-bold leading-none">+</span>
                <span>Agent</span>
              </button>
              <button
                onClick={() => { setShowNewContainer(v => !v); setNewContainerName('') }}
                className={`flex items-center gap-0.5 px-1.5 h-5 rounded text-xs font-medium transition-colors ${
                  showNewContainer ? 'bg-violet-600 text-white' : 'bg-zinc-800 hover:bg-violet-600 text-zinc-400 hover:text-white'
                }`}
                title="Nouveau container"
              >
                <span className="font-bold leading-none">+</span>
                <span>Container</span>
              </button>
            </div>
          </div>

          {showNewContainer && (
            <div className="flex gap-1 mb-2">
              <input
                autoFocus
                value={newContainerName}
                onChange={e => setNewContainerName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleAddContainer()
                  if (e.key === 'Escape') { setShowNewContainer(false); setNewContainerName('') }
                }}
                placeholder="Nom du container…"
                className={`${inputCls} flex-1`}
              />
              <button
                onClick={handleAddContainer}
                disabled={!newContainerName.trim()}
                className="px-2 py-1 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded text-xs"
              >
                ✓
              </button>
            </div>
          )}

          {renderContainer('ALL', agents, true)}
          {allCategories.map(cat => renderContainer(cat, agentsByCategory.get(cat) ?? []))}

          {/* New agent form */}
          {showNewAgent && (
          <div className="mt-2 border border-zinc-800 rounded-lg p-2 space-y-2 bg-zinc-900/40">
            <div className="text-xs text-zinc-400">Nouvel agent</div>
            <input value={newAgentName} onChange={e => setNewAgentName(e.target.value)} placeholder="Nom" className={inputCls} />
            <input value={newAgentDescription} onChange={e => setNewAgentDescription(e.target.value)} placeholder="Description" className={inputCls} />
            <input value={newAgentIcon} onChange={e => setNewAgentIcon(e.target.value)} placeholder="Emoji" className={inputCls} />
            <input
              value={newAgentCategory}
              onChange={e => setNewAgentCategory(e.target.value)}
              placeholder="Container (ex: Finances)"
              list="category-suggestions"
              className={inputCls}
            />
            <datalist id="category-suggestions">
              {allCategories.map(cat => <option key={cat} value={cat} />)}
            </datalist>
            <textarea
              value={newAgentPrompt}
              onChange={e => setNewAgentPrompt(e.target.value)}
              placeholder="System prompt"
              rows={4}
              className={inputCls}
            />
            <button
              onClick={handleCreateAgent}
              disabled={busy || !newAgentName.trim() || !newAgentPrompt.trim()}
              className="w-full py-1.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded text-xs"
            >
              Créer agent
            </button>
          </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-800 space-y-2">
          <button
            onClick={onClear}
            className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white rounded text-sm transition-colors"
          >
            Nouvelle conversation
          </button>
          <div className="flex items-center justify-between pt-1">
            <div className="min-w-0">
              <p className="text-white text-xs font-medium truncate">{user.full_name ?? user.email}</p>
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

      {/* Context menu (rendered outside aside to avoid overflow:hidden clipping) */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          className="fixed z-50 bg-zinc-800 border border-zinc-700 rounded-lg shadow-xl py-1 min-w-[148px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button
            onClick={() => startRename(contextMenu.category)}
            className="w-full px-3 py-2 text-left text-xs text-zinc-300 hover:bg-zinc-700 hover:text-white transition-colors flex items-center gap-2"
          >
            <span>✏️</span> Renommer
          </button>
          <div className="my-1 border-t border-zinc-700" />
          <button
            onClick={() => handleDeleteContainer(contextMenu.category)}
            className="w-full px-3 py-2 text-left text-xs text-red-400 hover:bg-zinc-700 transition-colors flex items-center gap-2"
          >
            <span>🗑️</span> Supprimer
          </button>
        </div>
      )}
    </>
  )
}
