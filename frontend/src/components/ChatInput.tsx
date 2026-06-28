import { useState, type KeyboardEvent } from 'react'

interface Props {
  onSend: (content: string) => void
  disabled: boolean
  agentName: string
  agentIcon: string
}

export function ChatInput({ onSend, disabled, agentName, agentIcon }: Props) {
  const [value, setValue] = useState('')

  const handleSend = () => {
    const trimmed = value.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setValue('')
  }

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="p-4 border-t border-zinc-800">
      <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
        <span>{agentIcon}</span>
        <span>{agentName}</span>
        <span className="text-zinc-700">· Entrée pour envoyer, Maj+Entrée pour sauter une ligne</span>
      </div>
      <div className="flex gap-3 items-end bg-zinc-800 rounded-xl border border-zinc-700 focus-within:border-violet-500 transition-colors p-3">
        <textarea
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={handleKey}
          disabled={disabled}
          placeholder="Écrivez votre message..."
          rows={1}
          className="flex-1 bg-transparent text-white text-sm placeholder-zinc-500 resize-none focus:outline-none max-h-32 min-h-[20px]"
          style={{ fieldSizing: 'content' } as React.CSSProperties}
        />
        <button
          onClick={handleSend}
          disabled={disabled || !value.trim()}
          className="w-8 h-8 bg-violet-600 hover:bg-violet-500 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg flex items-center justify-center transition-colors flex-shrink-0"
        >
          <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  )
}
