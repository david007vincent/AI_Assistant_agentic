import { useState, useRef, useCallback } from 'react'
import type { Message, Provider } from '../types'

interface SendOptions {
  provider: Provider
  apiKey: string
  agentId: string
  agentName: string
  agentIcon: string
  model: string
  messages: Message[]
  content: string
  token: string
}

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([])
  const [streaming, setStreaming] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)

  const connect = useCallback((token: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return wsRef.current
    const ws = new WebSocket(`ws://localhost:8000/ws/chat?token=${token}`)
    wsRef.current = ws
    return ws
  }, [])

  const send = useCallback(
    async (opts: SendOptions) => {
      if (streaming) return

      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content: opts.content,
      }
      const assistantMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        agentId: opts.agentId,
        agentName: opts.agentName,
        agentIcon: opts.agentIcon,
      }

      setMessages(prev => [...prev, userMsg, assistantMsg])
      setStreaming(true)

      const ws = connect(opts.token)

      const apiMessages = [...opts.messages, userMsg].map(m => ({
        role: m.role,
        content: m.content,
      }))

      const doSend = () => {
        ws.send(
          JSON.stringify({
            provider: opts.provider,
            api_key: opts.apiKey,
            agent_id: opts.agentId,
            model: opts.model,
            messages: apiMessages,
          }),
        )
      }

      if (ws.readyState === WebSocket.OPEN) {
        doSend()
      } else {
        ws.addEventListener('open', doSend, { once: true })
      }

      ws.onmessage = event => {
        const data = JSON.parse(event.data)
        if (data.type === 'chunk') {
          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMsg.id ? { ...m, content: m.content + data.content } : m,
            ),
          )
        } else if (data.type === 'done' || data.type === 'error') {
          if (data.type === 'error') {
            setMessages(prev =>
              prev.map(m =>
                m.id === assistantMsg.id
                  ? { ...m, content: `Erreur : ${data.content}` }
                  : m,
              ),
            )
          }
          setStreaming(false)
        }
      }
    },
    [streaming, connect],
  )

  const clear = useCallback(() => {
    setMessages([])
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
  }, [])

  return { messages, streaming, send, clear }
}
