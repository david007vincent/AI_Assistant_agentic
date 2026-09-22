export interface Agent {
  id: string
  name: string
  description: string
  icon: string
  system_prompt?: string
  category?: string
}

export interface Model {
  id: string
  name: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  agentId?: string
  agentName?: string
  agentIcon?: string
}

export type Provider = 'anthropic' | 'openai' | 'anthropic_subscription'

export type WorkspaceMode = 'chat' | 'agentic'

export interface ProjectSummary {
  id: string
  name: string
  description: string
  created_at: string
  updated_at: string
}

export interface ProjectAgent {
  id: string
  agent_id: string
  role_hint: string
  memory: string
}

export interface ProjectTask {
  id: string
  title: string
  description: string
  status: 'pending' | 'running' | 'done' | 'failed'
  output: string
  assigned_agent_id: string | null
  updated_at: string
}

export interface ProjectDetail extends ProjectSummary {
  agents: ProjectAgent[]
  tasks: ProjectTask[]
}
