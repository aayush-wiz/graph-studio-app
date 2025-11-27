'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import type { AuthenticatedUser } from '../../types/api'
import { fetchCurrentUser, signIn as apiSignIn, signOut as apiSignOut, signUp as apiSignUp } from '../../lib/api'

interface AuthContextValue {
  user: AuthenticatedUser | null
  token: string | null
  loading: boolean
  signIn: (params: { email: string; password: string }) => Promise<void>
  signUp: (params: { email: string; password: string; metadata?: Record<string, unknown> | null }) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

const TOKEN_STORAGE_KEY = 'graph-studio-token'

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AuthenticatedUser | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const restoreSession = async () => {
      if (typeof window === 'undefined') {
        setLoading(false)
        return
      }
      const storedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY)
      if (!storedToken) {
        setLoading(false)
        return
      }

      try {
        const profile = await fetchCurrentUser(storedToken)
        setToken(storedToken)
        setUser(profile)
      } catch (error) {
        console.warn('Failed to restore session', error)
        window.localStorage.removeItem(TOKEN_STORAGE_KEY)
        setToken(null)
        setUser(null)
      } finally {
        setLoading(false)
      }
    }

    void restoreSession()
  }, [])

  const persistSession = useCallback((accessToken: string, profile: AuthenticatedUser) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, accessToken)
    }
    setToken(accessToken)
    setUser(profile)
  }, [])

  const clearSession = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
    setToken(null)
    setUser(null)
  }, [])

  const signIn = useCallback(async ({ email, password }: { email: string; password: string }) => {
    const response = await apiSignIn({ email, password })
    persistSession(response.tokens.access_token, response.user)
  }, [persistSession])

  const signUp = useCallback(
    async ({ email, password, metadata }: { email: string; password: string; metadata?: Record<string, unknown> | null }) => {
      const response = await apiSignUp({ email, password, metadata })
      persistSession(response.tokens.access_token, response.user)
    },
    [persistSession],
  )

  const signOut = useCallback(async () => {
    if (token) {
      try {
        await apiSignOut(token)
      } catch (error) {
        console.warn('Failed to inform backend about sign out', error)
      }
    }
    clearSession()
  }, [clearSession, token])

  const value = useMemo(
    () => ({ user, token, loading, signIn, signUp, signOut }),
    [loading, signIn, signOut, signUp, token, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
