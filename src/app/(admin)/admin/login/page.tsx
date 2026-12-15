'use client'

import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthShell, Field, PasswordField } from '@/components/ui/sign-in-page'

export default function AdminLoginPage() {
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
        res = await fetch('/api/auth/admin/login', {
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

      window.location.href = '/admin/dashboard'
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError('Request timed out — database is waking up, please try again')
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      role="admin"
      mode="login"
      title="Admin portal"
      subtitle="Sign in to manage the Ads2Pub network."
      error={error}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field
          label="Email address"
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@ads2pub.com"
        />
        <PasswordField
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Your password"
        />
        <button type="submit" disabled={loading} className="btn btn-lg w-full bg-charcoal text-on-dark hover:bg-charcoal-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  )
}
