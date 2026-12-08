'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import Logo from '@/components/Logo'

export default function AdvertiserRegisterPage() {
  const [name, setName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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
    <div className="flex min-h-screen items-center justify-center bg-paper-2 p-4">
      <div className="w-full max-w-md bg-paper border border-rule rounded-card p-6 sm:p-8 shadow-card">
        <div className="flex flex-col items-center mb-6">
          <Link href="/" aria-label="Ads2Pub home" className="mb-4 rounded-btn">
            <Logo height={32} priority />
          </Link>
          <span className="badge badge-brand mb-2">Advertiser Account</span>
          <h1 className="text-2xl font-bold text-ink tracking-tight text-center">
            Create Advertiser Account
          </h1>
          <p className="text-ink-2 text-sm mt-1 text-center">
            Launch campaigns, set daily budgets, and manage ad funds
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
              placeholder="Rahul Sharma"
            />
          </div>

          <div>
            <label className="label">Brand / Company Name (Optional)</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="field"
              placeholder="Acme Gaming Pvt Ltd"
            />
          </div>

          <div>
            <label className="label">Business Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
              placeholder="ads@company.com"
            />
          </div>

          <div>
            <label className="label">Phone (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="field"
              placeholder="+91 98XXXXXXXX"
            />
          </div>

          <div>
            <label className="label">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field pr-11"
                placeholder="Minimum 8 characters"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink transition"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full mt-2"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? 'Creating Advertiser Account...' : 'Create Advertiser Account'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-rule space-y-2 text-center text-sm text-ink-2">
          <p>
            Already have an advertiser account?{' '}
            <Link href="/advertiser/login" className="text-accent font-semibold hover:underline">
              Advertiser Login
            </Link>
          </p>
          <p className="text-xs text-muted">
            Looking to monetize links instead?{' '}
            <Link href="/publisher/register" className="text-ink-2 font-medium hover:underline">
              Publisher Signup
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

