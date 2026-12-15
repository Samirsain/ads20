'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthShell, Field, PasswordField } from '@/components/ui/sign-in-page'

export default function AdvertiserRegisterPage() {
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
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
      const res = await fetch('/api/auth/advertiser/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          companyName: companyName || undefined,
          email,
          phone: phone || undefined,
          password,
        }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed')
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
      mode="register"
      title="Create your account"
      subtitle="Launch campaigns, set daily budgets and manage ad funds."
      error={error}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Rahul Sharma" />
          <Field label="Company (optional)" type="text" autoComplete="organization" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Acme Gaming Pvt Ltd" />
        </div>
        <Field label="Business email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ads@company.com" />
        <Field label="Phone (optional)" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98XXXXXXXX" />
        <PasswordField
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
        />
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full mt-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Creating account…' : 'Create Advertiser account'}
        </button>
      </form>
    </AuthShell>
  )
}
