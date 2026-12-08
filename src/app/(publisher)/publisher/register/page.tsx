'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import Logo from '@/components/Logo'

export default function PublisherRegisterPage() {
  const [name, setName] = useState('')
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
      const res = await fetch('/api/auth/publisher/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone: phone || undefined, password }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed')
      }

      window.location.href = '/publisher/dashboard'
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper-2 p-4 relative overflow-hidden">
      {/* Decorative Orbs */}

      <div className="w-full max-w-md bg-paper border border-rule rounded-card p-8 shadow-card relative z-10">
        <div className="flex flex-col items-center mb-8">
          <Link href="/" aria-label="Ads2Pub home" className="mb-5 rounded-btn"><Logo height={32} priority /></Link>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Publisher Signup</h1>
          <p className="text-ink-2 text-sm mt-1">Create an account to monetize your traffic</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-2.5 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition text-sm"
              placeholder="John Doe"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-2.5 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition text-sm"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">Phone Number (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-2.5 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition text-sm"
              placeholder="+91 XXXXXXXXXX"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-2.5 pr-11 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition text-sm"
                placeholder="••••••••"
              />
              <button
                type="button"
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
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-white font-medium rounded-btn py-3 shadow-card active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none mt-6"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Registering...
              </>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <div className="mt-8 text-center text-sm text-ink-2 space-y-2">
          <p>
            Already have an account?{' '}
            <Link href="/publisher/login" className="text-accent hover:underline font-semibold">
              Login Here
            </Link>
          </p>
          <p className="text-xs text-muted">
            Want to promote offers?{' '}
            <Link href="/advertiser/register" className="text-ink-2 hover:underline font-medium">
              Advertiser Signup
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
