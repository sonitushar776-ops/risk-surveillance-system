import React, { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import type { User, LoginResponse } from '../types'

interface AuthContextValue {
  user: User | null
  accessToken: string | null
  login: (response: LoginResponse) => void
  logout: () => void
  isAuthenticated: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = localStorage.getItem('rss_user')
      return stored ? JSON.parse(stored) : null
    } catch { return null }
  })

  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return localStorage.getItem('rss_access_token')
  })

  const login = useCallback((response: LoginResponse) => {
    setUser(response.user)
    setAccessToken(response.access_token)
    localStorage.setItem('rss_user', JSON.stringify(response.user))
    localStorage.setItem('rss_access_token', response.access_token)
    localStorage.setItem('rss_refresh_token', response.refresh_token)
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    setAccessToken(null)
    localStorage.removeItem('rss_user')
    localStorage.removeItem('rss_access_token')
    localStorage.removeItem('rss_refresh_token')
  }, [])

  return (
    <AuthContext.Provider value={{ user, accessToken, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
