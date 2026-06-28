import { useState, useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { MessageList } from './components/MessageList'
import { ChatInput } from './components/ChatInput'
import { Login } from './pages/Login'
import { Register } from './pages/Register'
import { useChat } from './hooks/useChat'
import { useAuth } from './hooks/useAuth'
import type { Agent, Provider, Model } from './types'
import './index.css'

const API = 'http://localhost:8000'

const DEFAULT_MODELS: Record<Provider, Model[]> = {
  anthropic: [
    { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' },
    { id: 'claude-opus-4-5', name: 'Claude Opus 4.5' },
    { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5' },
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

  return (
    <div className="flex h-screen bg-[#0f0f11]">
      <Sidebar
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
        user={user}
        onLogout={logout}
      />

      <div className="flex-1 flex flex-col min-w-0">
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
          disabled={streaming || !apiKey || !selectedAgent}
          agentName={currentAgent?.name ?? ''}
          agentIcon={currentAgent?.icon ?? ''}
        />
      </div>
    </div>
  )
}
