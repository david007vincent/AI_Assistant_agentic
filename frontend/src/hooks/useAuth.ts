import { useState, useEffect, useCallback } from 'react'

const API = 'http://localhost:8000'
const TOKEN_KEY = 'ai_assistant_token'

function getOAuthParams() {
  const params = new URLSearchParams(window.location.search)
  return {
    oauthToken: params.get('oauth_token'),
    oauthError: params.get('oauth_error'),
  }
}

export interface AuthUser {
  id: string
  email: string
  full_name: string | null
  role: string
}

export function useAuth() {
  const [token, setToken] = useState<string | null>(() => {
    const { oauthToken } = getOAuthParams()
    if (oauthToken) {
      localStorage.setItem(TOKEN_KEY, oauthToken)
      return oauthToken
    }
    return localStorage.getItem(TOKEN_KEY)
  })
  const [user, setUser] = useState<AuthUser | null>(null)
  const [oauthError, setOauthError] = useState<string | null>(() => getOAuthParams().oauthError)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const { oauthToken, oauthError: currentOauthError } = getOAuthParams()
    if (oauthToken || currentOauthError) {
      const next = `${window.location.origin}${window.location.pathname}`
      window.history.replaceState({}, document.title, next)
    }
  }, [])

  const fetchUser = useCallback(async (t: string) => {
    try {
      const res = await fetch(`${API}/users/me`, {
        headers: { Authorization: `Bearer ${t}` },
      })
      if (!res.ok) throw new Error('Unauthorized')
      const data = await res.json()
      setUser(data)
    } catch {
      localStorage.removeItem(TOKEN_KEY)
      setToken(null)
      setUser(null)
    }
  }, [])

  useEffect(() => {
    if (token) {
      fetchUser(token).finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [token, fetchUser])

  const login = useCallback(async (email: string, password: string) => {
    const form = new URLSearchParams({ username: email, password })
    const res = await fetch(`${API}/auth/jwt/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.detail ?? 'Email ou mot de passe incorrect')
    }
    const { access_token } = await res.json()
    localStorage.setItem(TOKEN_KEY, access_token)
    setToken(access_token)
    await fetchUser(access_token)
  }, [fetchUser])

  const register = useCallback(async (email: string, password: string, fullName: string) => {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName }),
    })
    if (!res.ok) {
      const err = await res.json()
      throw new Error(err.detail ?? 'Erreur lors de l\'inscription')
    }
    await login(email, password)
  }, [login])

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
  }, [])

  const loginWithGithub = useCallback(() => {
    window.location.href = `${API}/auth/github/login`
  }, [])

  const clearOauthError = useCallback(() => {
    setOauthError(null)
  }, [])

  return {
    token,
    user,
    loading,
    oauthError,
    login,
    register,
    logout,
    loginWithGithub,
    clearOauthError,
  }
}
