export interface Agent {
  id: string
  name: string
  description: string
  icon: string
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

export type Provider = 'anthropic' | 'openai'
