'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import Logo from '@/components/Logo'

export default function TrafficRegisterPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/auth/traffic/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed')
      }

      window.location.href = '/traffic/dashboard'
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  return (
    <div className="flex min-h-[calc(100vh-2rem)] items-center justify-center relative overflow-hidden -m-4 md:-m-8 bg-paper-2">
      {/* Decorative Orbs */}

      <div className="w-full max-w-md bg-paper border border-rule rounded-card p-8 shadow-sm relative z-10 my-8">
        <div className="flex flex-col items-center mb-8">
          <Link href="/" aria-label="Ads2Pub home" className="mb-5 rounded-btn"><Logo height={32} priority /></Link>
          <h1 className="text-2xl font-bold text-ink tracking-tight">Create Traffic Account</h1>
          <p className="text-ink-2 text-sm mt-1">Join as a traffic provider and earn</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-2">Full Name</label>
            <input
              type="text"
              name="name"
              required
              value={formData.name}
              onChange={handleChange}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition"
              placeholder="John Doe"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">Email Address</label>
            <input
              type="email"
              name="email"
              required
              value={formData.email}
              onChange={handleChange}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition"
              placeholder="traffic@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">Phone Number (Optional)</label>
            <input
              type="tel"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition"
              placeholder="+1234567890"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                required
                minLength={6}
                value={formData.password}
                onChange={handleChange}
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
            <p className="text-xs text-muted mt-2">Must be at least 6 characters</p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-white font-medium rounded-btn py-3 shadow-card active:translate-y-px transition disabled:opacity-50 disabled:pointer-events-none mt-6"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Creating account...
              </>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <div className="mt-8 text-center text-sm text-ink-2">
          Already have an account?{' '}
          <Link href="/traffic/login" className="text-accent hover:underline font-semibold">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  )
}
