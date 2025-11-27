'use client'

import { FormEvent, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { useAuth } from '../providers/auth-provider'

export const AuthPanel = ({ initialMode = 'signIn' }: { initialMode?: 'signIn' | 'signUp' }) => {
  const { signIn, signUp } = useAuth()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'signIn' | 'signUp'>(initialMode)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setMessage(null)

    try {
      if (mode === 'signUp') {
        await signUp({ email, password })
        setMessage('Account created successfully. Redirecting to dashboard...')
      } else {
        await signIn({ email, password })
      }
      // Navigate to dashboard once authenticated
      router.replace('/dashboard')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 rounded-2xl border panel-border panel-bg p-8 shadow-xl">
      <header className="text-center">
        <h1 className="text-2xl font-semibold text-app">Graph Studio</h1>
        <p className="mt-2 text-sm text-app opacity-70">Sign in to design, animate, and export AI-crafted visualizations.</p>
      </header>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-app opacity-80">Email</span>
          <input
            className="rounded-lg border panel-border panel-bg px-4 py-2 text-base text-app outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-app opacity-80">Password</span>
          <input
            className="rounded-lg border panel-border panel-bg px-4 py-2 text-base text-app outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/40"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-indigo-500/60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'signIn' ? 'Sign In' : 'Create Account'}
        </button>
      </form>
      {message && <p className="rounded-lg border panel-border panel-bg p-3 text-sm text-app">{message}</p>}
      <button
        type="button"
        className="text-sm text-app opacity-70 hover:opacity-100"
        onClick={() => setMode((prev) => (prev === 'signIn' ? 'signUp' : 'signIn'))}
      >
        {mode === 'signIn' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
      </button>
    </div>
  )
}
