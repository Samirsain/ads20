'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import Logo from '@/components/Logo'

export default function PublisherLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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
    <div className="flex min-h-screen items-center justify-center bg-paper-2 p-4">
      <div className="w-full max-w-md bg-paper border border-rule rounded-card p-8 shadow-card">
        <div className="flex flex-col items-center mb-8">
          <Link href="/" aria-label="Ads2Pub home" className="mb-5 rounded-btn"><Logo height={32} priority /></Link>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Publisher Login</h1>
          <p className="text-ink-2 text-sm mt-1">Sign in to generate links and track earnings</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-ink mb-2">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition"
              placeholder="publisher@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 pr-11 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink transition"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-white font-medium rounded-btn py-3 shadow-card active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none mt-8"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Signing in...
              </>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <div className="mt-8 text-center text-sm text-ink-2 space-y-2">
          <p>
            Don&apos;t have an account?{' '}
            <Link href="/publisher/register" className="text-accent hover:underline font-semibold">
              Register Here
            </Link>
          </p>
          <p className="text-xs text-muted">
            Running ad campaigns?{' '}
            <Link href="/advertiser/login" className="text-ink-2 hover:underline font-medium">
              Advertiser Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
