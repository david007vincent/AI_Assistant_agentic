import { useState, useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { AgenticWorkspace } from './components/AgenticWorkspace'
import { MessageList } from './components/MessageList'
import { ChatInput } from './components/ChatInput'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { useChat } from './hooks/useChat'
import { useAuth } from './hooks/useAuth'
import type { Agent, Provider, Model, WorkspaceMode } from './types'
import './index.css'

const API = 'http://localhost:8000'

const DEFAULT_MODELS: Record<Provider, Model[]> = {
  anthropic: [
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' },
    { id: 'claude-opus-4-5', name: 'Claude Opus 4.5' },
    { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5' },
  ],
  anthropic_subscription: [
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' },
    { id: 'claude-opus-4-5', name: 'Claude Opus 4.5' },
  ],
  openai: [
    { id: 'gpt-4o', name: 'GPT-4o' },
    { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
    { id: 'o3', name: 'o3' },
  ],
}

export default function App() {
  const {
    token,
    user,
    loading,
    oauthError,
    login,
    register,
    logout,
    loginWithGithub,
    clearOauthError,
  } = useAuth()
  const [authView, setAuthView] = useState<'login' | 'register'>('login')

  const [agents, setAgents] = useState<Agent[]>([])
  const [models, setModels] = useState<Record<Provider, Model[]>>(DEFAULT_MODELS)
  const [selectedAgent, setSelectedAgent] = useState('')
  const [mode, setMode] = useState<WorkspaceMode>('chat')
  const [provider, setProvider] = useState<Provider>('anthropic')
  const [apiKey, setApiKey] = useState('')
  const [selectedModel, setSelectedModel] = useState('claude-sonnet-4-6')

  const { messages, streaming, send, clear } = useChat()

  useEffect(() => {
    if (!token) return
    const headers = { Authorization: `Bearer ${token}` }

    fetch(`${API}/agents`, { headers })
      .then(r => r.json())
      .then((data: Agent[]) => {
        setAgents(data)
        if (data.length > 0) setSelectedAgent(data[0].id)
      })
      .catch(() => {})

    fetch(`${API}/models`, { headers })
      .then(r => r.json())
      .then((data: Record<Provider, Model[]>) => setModels(data))
      .catch(() => {})
  }, [token])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f0f11] flex items-center justify-center">
        <div className="text-zinc-500 text-sm">Chargement...</div>
      </div>
    )
  }

  if (!token || !user) {
    return authView === 'login'
      ? (
        <Login
          onLogin={login}
          onGithubLogin={loginWithGithub}
          oauthError={oauthError}
          onClearOauthError={clearOauthError}
          onGoRegister={() => setAuthView('register')}
        />
      )
      : <Register onRegister={register} onGoLogin={() => setAuthView('login')} />
  }

  const handleSelectProvider = (p: Provider) => {
    setProvider(p)
    setSelectedModel(DEFAULT_MODELS[p][0].id)
  }

  const currentAgent = agents.find(a => a.id === selectedAgent)

  const handleSend = (content: string) => {
    if (!currentAgent || !token) return
    send({
      provider,
      apiKey,
      agentId: selectedAgent,
      agentName: currentAgent.name,
      agentIcon: currentAgent.icon,
      model: selectedModel,
      messages,
      content,
      token,
    })
  }

  const reloadAgents = async () => {
    if (!token) return
    const headers = { Authorization: `Bearer ${token}` }
    const res = await fetch(`${API}/agents`, { headers })
    if (!res.ok) return
    const data = await res.json() as Agent[]
    setAgents(data)
    if (!data.find(a => a.id === selectedAgent) && data.length > 0) {
      setSelectedAgent(data[0].id)
    }
  }

  const handleCreateAgent = async (payload: {
    name: string
    description: string
    icon: string
    system_prompt: string
  }) => {
    if (!token) return
    const res = await fetch(`${API}/agents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const err = await res.json()
      window.alert(err.detail ?? 'Impossible de creer l\'agent')
      return
    }
    await reloadAgents()
  }

  const handleDeleteAgent = async (agentId: string) => {
    if (!token) return
    const res = await fetch(`${API}/agents/${agentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      const err = await res.json()
      window.alert(err.detail ?? 'Impossible de supprimer cet agent')
      return
    }
    if (selectedAgent === agentId) clear()
    await reloadAgents()
  }

  return (
    <div className="flex h-screen bg-[#0f0f11]">
      <Sidebar
        mode={mode}
        onModeChange={setMode}
        agents={agents}
        selectedAgent={selectedAgent}
        onSelectAgent={id => { setSelectedAgent(id); clear() }}
        provider={provider}
        onSelectProvider={handleSelectProvider}
        apiKey={apiKey}
        onApiKeyChange={setApiKey}
        models={models}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        onClear={clear}
        onCreateAgent={handleCreateAgent}
        onDeleteAgent={handleDeleteAgent}
        user={user}
        onLogout={logout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {mode === 'chat' ? (
          <>
            <header className="px-6 py-3 border-b border-zinc-800 flex items-center gap-3">
              {currentAgent && (
                <>
                  <span className="text-2xl">{currentAgent.icon}</span>
                  <div>
                    <h2 className="text-white font-medium text-sm">{currentAgent.name}</h2>
                    <p className="text-zinc-500 text-xs">{currentAgent.description}</p>
                  </div>
                </>
              )}
            </header>

            <MessageList messages={messages} streaming={streaming} />

            <ChatInput
              onSend={handleSend}
              disabled={streaming || (provider !== 'anthropic_subscription' && !apiKey) || !selectedAgent}
              agentName={currentAgent?.name ?? ''}
              agentIcon={currentAgent?.icon ?? ''}
            />
          </>
        ) : (
          <>
            <header className="px-6 py-3 border-b border-zinc-800 flex items-center gap-3">
              <div>
                <h2 className="text-white font-medium text-sm">Mode Agentic</h2>
                <p className="text-zinc-500 text-xs">Projets multi-agents avec memoire et taches paralleles</p>
              </div>
            </header>
            <AgenticWorkspace
              token={token}
              agentsCatalog={agents}
              provider={provider}
              apiKey={apiKey}
              model={selectedModel}
              onCreateAgent={handleCreateAgent}
            />
          </>
        )}
      </div>
    </div>
  )
}
