'use client'

import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthShell, Field, PasswordField, supportResetHref } from '@/components/ui/sign-in-page'

export default function PublisherLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/warmup').catch(() => {})
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 15000)

      let res: Response
      try {
        res = await fetch('/api/auth/publisher/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
          signal: controller.signal,
        })
      } finally {
        clearTimeout(timeout)
      }

      let data: { success?: boolean; error?: string } = {}
      try {
        data = await res.json()
      } catch {
        throw new Error('Server error — please try again')
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Invalid credentials')
      }

      window.location.href = '/publisher/dashboard'
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError('Request timed out — please try again')
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      role="publisher"
      mode="login"
      title="Welcome back"
      subtitle="Sign in to generate links and track your earnings."
      error={error}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field
          label="Email address"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <PasswordField
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Your password"
          forgotHref={supportResetHref('publisher')}
        />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Signing in…' : 'Sign in as Publisher'}
        </button>
      </form>
    </AuthShell>
  )
}
