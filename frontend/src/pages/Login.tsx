import { useState, type FormEvent } from 'react'

interface Props {
  onLogin: (email: string, password: string) => Promise<void>
  onGithubLogin: () => void
  oauthError?: string | null
  onClearOauthError?: () => void
  onGoRegister: () => void
}

export function Login({ onLogin, onGithubLogin, oauthError, onClearOauthError, onGoRegister }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await onLogin(email, password)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0f0f11] flex items-center justify-center">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-4xl mb-3">🤖</div>
          <h1 className="text-white text-2xl font-semibold">AI Assistant</h1>
          <p className="text-zinc-500 text-sm mt-1">Connectez-vous pour continuer</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-[#18181b] border border-zinc-800 rounded-2xl p-6 space-y-4">
          {oauthError && (
            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm px-4 py-2.5 rounded-lg flex items-center justify-between gap-4">
              <span>Connexion GitHub impossible ({oauthError}).</span>
              <button
                type="button"
                onClick={onClearOauthError}
                className="text-amber-200 hover:text-white text-xs"
              >
                Fermer
              </button>
            </div>
          )}

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-2.5 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="text-zinc-400 text-xs font-medium">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              placeholder="vous@exemple.com"
              className="w-full mt-1.5 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          <div>
            <label className="text-zinc-400 text-xs font-medium">Mot de passe</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              className="w-full mt-1.5 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg text-sm transition-colors mt-2"
          >
            {loading ? 'Connexion...' : 'Se connecter'}
          </button>

          <button
            type="button"
            onClick={onGithubLogin}
            className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white font-medium rounded-lg text-sm transition-colors"
          >
            Continuer avec GitHub
          </button>
        </form>

        <p className="text-center text-zinc-500 text-sm mt-4">
          Pas encore de compte ?{' '}
          <button onClick={onGoRegister} className="text-violet-400 hover:text-violet-300 transition-colors">
            S'inscrire
          </button>
        </p>
      </div>
    </div>
  )
}
