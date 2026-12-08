'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import Logo from '@/components/Logo'

export default function AdvertiserLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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
    <div className="flex min-h-screen items-center justify-center bg-paper-2 p-4">
      <div className="w-full max-w-md bg-paper border border-rule rounded-card p-6 sm:p-8 shadow-card">
        <div className="flex flex-col items-center mb-6">
          <Link href="/" aria-label="Ads2Pub home" className="mb-4 rounded-btn">
            <Logo height={32} priority />
          </Link>
          <span className="badge badge-brand mb-2">Advertiser Portal</span>
          <h1 className="text-2xl font-bold text-ink tracking-tight text-center">
            Advertiser Sign In
          </h1>
          <p className="text-ink-2 text-sm mt-1 text-center">
            Manage campaigns, daily budgets, and wallet balance
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Email Address</label>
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
            <label className="label">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field pr-11"
                placeholder="••••••••"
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

          <button type="submit" disabled={loading} className="btn btn-primary w-full mt-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-rule space-y-2 text-center text-sm text-ink-2">
          <p className="text-xs">
            Forgot your password? Email{' '}
            <a href="mailto:support@ads2pub.com?subject=Advertiser%20password%20reset" className="text-accent font-medium hover:underline">
              support@ads2pub.com
            </a>{' '}
            from your account email and we will reset it.
          </p>
          <p>
            New advertiser?{' '}
            <Link href="/advertiser/register" className="text-accent font-semibold hover:underline">
              Create Advertiser Account
            </Link>
          </p>
          <p className="text-xs text-muted">
            Are you a publisher?{' '}
            <Link href="/publisher/login" className="text-ink-2 font-medium hover:underline">
              Publisher Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

