'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthShell, Field, PasswordField, supportResetHref } from '@/components/ui/sign-in-page'

export default function AdvertiserLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/auth/advertiser/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Login failed')
      }

      window.location.href = '/advertiser/dashboard'
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      role="advertiser"
      mode="login"
      title="Welcome back"
      subtitle="Manage campaigns, daily budgets and your wallet balance."
      error={error}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Field
          label="Business email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ads@company.com"
        />
        <PasswordField
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Your password"
          forgotHref={supportResetHref('advertiser')}
        />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Signing in…' : 'Sign in as Advertiser'}
        </button>
      </form>
    </AuthShell>
  )
}
