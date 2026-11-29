'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  BarChart3,
  RefreshCw,
  Calendar,
  DollarSign,
  Users,
  AlertCircle,
  TrendingUp,
  ArrowRightLeft,
  Clock,
  Layers,
} from 'lucide-react'

interface UserEarning {
  userId: string
  user: {
    id: string
    name: string
    email: string
    phone: string | null
    walletBalance: string
  } | null
  totalEarned: number
  conversions: number
}

interface EarningsData {
  filterDate: string | null
  platformTotal: number
  totalConversions: number
  users: UserEarning[]
}

type FilterMode = 'today' | 'tomorrow' | 'custom' | 'all'

function toISTDateString(d: Date): string {
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, day] = dateStr.split('-').map(Number)
  const d = new Date(y, m - 1, day)
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export default function AdminEarningsPage() {
  const [data, setData] = useState<EarningsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('today')
  const [customDate, setCustomDate] = useState<string>(() => toISTDateString(new Date()))

  const getActiveDateStr = useCallback((): string | null => {
    const now = new Date()
    if (filterMode === 'today') return toISTDateString(now)
    if (filterMode === 'tomorrow') {
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
      return toISTDateString(tomorrow)
    }
    if (filterMode === 'custom') return customDate
    return null
  }, [filterMode, customDate])

  const loadEarnings = useCallback(async (dateStr: string | null) => {
    const params = new URLSearchParams()
    if (dateStr) params.set('date', dateStr)
    const res = await fetch(`/api/admin/earnings?${params}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load earnings')
    return json.data as EarningsData
  }, [])

  const fetchEarnings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await loadEarnings(getActiveDateStr())
      setData(next)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [getActiveDateStr, loadEarnings])

  useEffect(() => {
    let active = true
    const dateStr = getActiveDateStr()
    Promise.resolve().then(() => {
      if (!active) return
      setLoading(true)
      setError('')
      return loadEarnings(dateStr)
    }).then((next) => {
      if (active && next) setData(next)
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [getActiveDateStr, loadEarnings])

  const activeDateStr = getActiveDateStr()

  const tabs: { mode: FilterMode; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { mode: 'today', label: 'Aaj (IST)', Icon: Clock },
    { mode: 'tomorrow', label: 'Kal (IST)', Icon: Calendar },
    { mode: 'custom', label: 'Custom Date', Icon: Calendar },
    { mode: 'all', label: 'All Time', Icon: Layers },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <BarChart3 className="h-7 w-7 text-accent shrink-0" />
            Earnings Overview
          </h1>
          <p className="text-ink-2 mt-1 text-sm">Sabhi traffic users ki IST date-wise earning breakdown</p>
        </div>
        <button
          onClick={() => void fetchEarnings()}
          disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn bg-paper border border-rule text-ink hover:text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50 text-sm font-medium w-full sm:w-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="bg-paper border border-rule rounded-card p-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {tabs.map(({ mode, label, Icon }) => (
            <button
              key={mode}
              onClick={() => setFilterMode(mode)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-btn text-sm font-semibold border transition active:translate-y-px ${
                filterMode === mode
                  ? 'bg-charcoal text-white border-charcoal shadow-card'
                  : 'bg-paper text-ink-2 border-rule hover:border-rule-strong hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {filterMode === 'custom' && (
          <div className="flex flex-wrap items-center gap-3">
            <Calendar className="h-4 w-4 text-muted shrink-0" />
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="border border-rule-strong rounded-btn px-4 py-2 text-sm text-ink focus:outline-none focus:ring-1 focus:ring-accent focus:border-accent transition"
            />
            {customDate && (
              <span className="text-sm text-ink-2 font-medium">
                {formatDisplayDate(customDate)}
              </span>
            )}
          </div>
        )}

        {activeDateStr && filterMode !== 'all' && (
          <p className="text-xs text-ink-2">
            Showing earnings for:{' '}
            <span className="font-semibold text-ink">{formatDisplayDate(activeDateStr)}</span>
          </p>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Platform Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-charcoal text-white rounded-card p-5 shadow-card border border-rule-dark">
          <div className="flex items-center gap-2 mb-1 text-muted">
            <DollarSign className="h-4 w-4 text-success" />
            <span className="text-xs font-semibold">
              {filterMode === 'today' ? 'Aaj Platform Total' : filterMode === 'tomorrow' ? 'Kal Platform Total' : filterMode === 'custom' ? 'Is Din Platform Total' : 'All-Time Platform Total'}
            </span>
          </div>
          {loading ? (
            <div className="h-9 w-32 bg-paper/20 rounded-btn animate-pulse mt-1" />
          ) : (
            <p className="text-3xl sm:text-4xl font-display font-semibold num tabular-nums">${Number(data?.platformTotal ?? 0).toFixed(2)}</p>
          )}
        </div>

        <div className="bg-paper border border-rule rounded-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <ArrowRightLeft className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-ink-2">Total Conversions</span>
          </div>
          {loading ? (
            <div className="h-9 w-20 bg-paper-3 rounded-btn animate-pulse mt-1" />
          ) : (
            <p className="text-3xl sm:text-4xl font-display font-semibold text-ink num">{data?.totalConversions ?? 0}</p>
          )}
        </div>

        <div className="bg-paper border border-rule rounded-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Users className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-ink-2">Active Users</span>
          </div>
          {loading ? (
            <div className="h-9 w-16 bg-paper-3 rounded-btn animate-pulse mt-1" />
          ) : (
            <p className="text-3xl sm:text-4xl font-display font-semibold text-ink num">{data?.users.length ?? 0}</p>
          )}
        </div>
      </div>

      {/* Per-User Earnings Table & Mobile Cards */}
      <div className="bg-paper border border-rule rounded-card overflow-hidden shadow-card">
        <div className="px-5 sm:px-6 py-4 border-b border-rule flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-accent" />
          <h2 className="font-bold text-ink text-sm">Per-User Breakdown</h2>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule text-ink-2 text-xs font-semibold bg-paper-2">
                <th className="px-6 py-4">#</th>
                <th className="px-6 py-4">User</th>
                <th className="px-6 py-4">Conversions</th>
                <th className="px-6 py-4">Earned (This Period)</th>
                <th className="px-6 py-4">Wallet Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink text-sm">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-6 py-5" colSpan={5}>
                      <div className="h-4 bg-paper-3 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : !data || data.users.length === 0 ? (
                <tr>
                  <td className="px-6 py-16 text-center text-muted" colSpan={5}>
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertCircle className="h-10 w-10 text-muted" />
                      <span className="font-medium">
                        {filterMode === 'today'
                          ? 'Aaj kisi ne bhi earning nahi ki'
                          : filterMode === 'tomorrow'
                          ? 'Kal ke liye koi earning nahi'
                          : 'Koi earnings nahi mili'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                data.users.map((item, idx) => (
                  <tr key={item.userId} className="hover:bg-paper-2 transition-colors">
                    <td className="px-6 py-4 text-muted font-mono text-xs">{idx + 1}</td>
                    <td className="px-6 py-4">
                      {item.user ? (
                        <div>
                          <div className="font-semibold text-ink">{item.user.name}</div>
                          <div className="text-muted text-xs mt-0.5">{item.user.email}</div>
                          {item.user.phone && (
                            <div className="text-muted text-xs">{item.user.phone}</div>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-muted">{item.userId}</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-accent-subtle border-accent-soft text-accent">
                        {item.conversions} conversions
                      </span>
                    </td>
                    <td className="px-6 py-4 font-display font-semibold num text-success text-base">
                      ${item.totalEarned.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 font-mono text-ink">
                      ${Number(item.user?.walletBalance ?? 0).toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-rule">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="p-4 animate-pulse space-y-2">
                <div className="h-4 bg-paper-3 rounded w-1/2" />
                <div className="h-3 bg-paper-3 rounded w-1/3" />
              </div>
            ))
          ) : !data || data.users.length === 0 ? (
            <div className="p-8 text-center text-muted text-sm">
              {filterMode === 'today'
                ? 'Aaj kisi ne bhi earning nahi ki'
                : filterMode === 'tomorrow'
                ? 'Kal ke liye koi earning nahi'
                : 'Koi earnings nahi mili'}
            </div>
          ) : (
            data.users.map((item) => (
              <div key={item.userId} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink text-sm truncate">
                      {item.user ? item.user.name : item.userId}
                    </p>
                    {item.user && (
                      <p className="text-xs text-ink-2 truncate">{item.user.email}</p>
                    )}
                  </div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-accent-subtle border-accent-soft text-accent shrink-0">
                    {item.conversions} conv
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-paper-2 border border-rule rounded-btn p-2.5">
                    <span className="text-ink-2 block">Earned</span>
                    <span className="font-display font-semibold num text-success text-sm">${item.totalEarned.toFixed(2)}</span>
                  </div>
                  <div className="bg-paper-2 border border-rule rounded-btn p-2.5">
                    <span className="text-ink-2 block">Wallet</span>
                    <span className="font-mono font-semibold text-ink text-sm">
                      ${Number(item.user?.walletBalance ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
