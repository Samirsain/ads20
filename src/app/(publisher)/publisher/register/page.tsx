'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthShell, Field, PasswordField } from '@/components/ui/sign-in-page'

export default function PublisherRegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/auth/publisher/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone: phone || undefined,
          password,
          ref: new URLSearchParams(window.location.search).get('ref') || undefined,
        }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed')
      }

      window.location.href = '/publisher/dashboard'
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      role="publisher"
      mode="register"
      title="Create your account"
      subtitle="Start sharing tracking links and get paid daily."
      error={error}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Full name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Rahul Sharma" />
        <Field label="Email address" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <Field label="Phone (optional)" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98XXXXXXXX" />
        <PasswordField
          required
          minLength={6}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 6 characters"
        />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full mt-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Creating account…' : 'Create Publisher account'}
        </button>
      </form>
    </AuthShell>
  )
}
