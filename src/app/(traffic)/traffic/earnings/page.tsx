'use client'

import { useEffect, useState, useCallback, type ComponentType } from 'react'
import {
  TrendingUp,
  CheckCircle,
  RefreshCw,
  AlertCircle,
  Calendar,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
} from 'lucide-react'

interface Earning {
  id: string
  externalUserId: string
  amount: string
  settlementId: string | null
  settledAt: string | null
  createdAt: string
  trafficLink: { uniqueCode: string; targetUrl: string }
}

type FilterMode = 'today' | 'tomorrow' | 'custom' | 'all'

function toISTDateString(d: Date): string {
  // Returns YYYY-MM-DD in IST timezone
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, day] = dateStr.split('-').map(Number)
  const d = new Date(y, m - 1, day)
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export default function TrafficEarningsPage() {
  const [earnings, setEarnings] = useState<Earning[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('today')
  const [customDate, setCustomDate] = useState<string>(() => toISTDateString(new Date()))
  const [maxCustomDate] = useState<string>(() => toISTDateString(new Date(Date.now() + 86400000)))
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)

  const getActiveDateStr = useCallback((): string | null => {
    const now = new Date()
    if (filterMode === 'today') return toISTDateString(now)
    if (filterMode === 'tomorrow') {
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
      return toISTDateString(tomorrow)
    }
    if (filterMode === 'custom') return customDate
    return null // 'all'
  }, [filterMode, customDate])

  const loadEarnings = useCallback(async (pg: number, dateStr: string | null) => {
    const params = new URLSearchParams({ page: String(pg), limit: '50' })
    if (dateStr) params.set('date', dateStr)
    const res = await fetch(`/api/traffic/earnings?${params}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load earnings')
    return {
      earnings: (json.data.earnings || []) as Earning[],
      totalAmount: Number(json.data.totalAmount ?? 0),
      totalCount: Number(json.data.pagination.total ?? 0),
      totalPages: Number(json.data.pagination.pages ?? 1),
      page: pg,
    }
  }, [])

  const fetchEarnings = useCallback(async (pg: number = 1) => {
    setLoading(true)
    setError('')
    try {
      const next = await loadEarnings(pg, getActiveDateStr())
      setEarnings(next.earnings)
      setTotalAmount(next.totalAmount)
      setTotalCount(next.totalCount)
      setTotalPages(next.totalPages)
      setPage(next.page)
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
      return loadEarnings(1, dateStr)
    }).then((next) => {
      if (!active || !next) return
      setEarnings(next.earnings)
      setTotalAmount(next.totalAmount)
      setTotalCount(next.totalCount)
      setTotalPages(next.totalPages)
      setPage(next.page)
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [getActiveDateStr, loadEarnings])

  const activeDateStr = getActiveDateStr()

  const tabs: { mode: FilterMode; label: string; Icon: ComponentType<{ className?: string }> }[] = [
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
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <TrendingUp className="h-7 w-7 text-accent" />
            Earnings
          </h1>
          <p className="text-ink-2 mt-1 text-sm">IST date-wise earnings &amp; next-day settlement status</p>
        </div>
        <button
          onClick={() => void fetchEarnings(page)}
          disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-btn bg-paper border border-rule text-ink hover:text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50 text-sm font-medium w-full sm:w-auto"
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
                  ? 'bg-accent text-white border-accent shadow-card'
                  : 'bg-paper text-ink-2 border-rule hover:border-accent hover:text-accent'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {filterMode === 'custom' && (
          <div className="flex items-center gap-3">
            <Calendar className="h-4 w-4 text-muted shrink-0" />
            <input
              type="date"
              value={customDate}
              max={maxCustomDate}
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
          <p className="text-xs text-muted">
            Showing earnings for: <span className="font-semibold text-ink-2">{formatDisplayDate(activeDateStr)}</span>
          </p>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Summary Card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-charcoal text-white rounded-card p-5 border border-rule-dark shadow-card">
          <div className="flex items-center gap-2 mb-1 text-muted">
            <DollarSign className="h-4 w-4 text-success" />
            <span className="text-xs font-semibold">
              {filterMode === 'today' ? "Aaj Ki Earning" : filterMode === 'tomorrow' ? "Kal Ki Earning" : filterMode === 'custom' ? "Is Din Ki Earning" : "Total Earning"}
            </span>
          </div>
          {loading ? (
            <div className="h-8 w-28 bg-paper/20 rounded-btn animate-pulse mt-1" />
          ) : (
            <p className="text-3xl font-display font-semibold num tabular-nums">${Number(totalAmount).toFixed(2)}</p>
          )}
        </div>
        <div className="bg-paper border border-rule rounded-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle className="h-4 w-4 text-muted" />
            <span className="text-xs font-semibold text-ink-2">Conversions</span>
          </div>
          {loading ? (
            <div className="h-8 w-20 bg-paper-3 rounded-btn animate-pulse mt-1" />
          ) : (
            <p className="text-3xl font-display font-semibold num tabular-nums text-ink">{totalCount}</p>
          )}
        </div>
      </div>

      {/* Table & Mobile Cards */}
      <div className="bg-paper border border-rule rounded-card overflow-hidden shadow-card">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule text-ink-2 text-xs font-semibold bg-paper-2">
                <th className="px-6 py-4">UID</th>
                <th className="px-6 py-4">Link Code</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4 text-center">Settlement</th>
                <th className="px-6 py-4 text-right">Date &amp; Time (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-6 py-5" colSpan={5}>
                      <div className="h-4 bg-paper-3 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : earnings.length === 0 ? (
                <tr>
                  <td className="px-6 py-16 text-center text-muted" colSpan={5}>
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertCircle className="h-10 w-10 text-muted" />
                      <span className="font-medium">
                        {filterMode === 'today' ? 'Aaj koi earning nahi hui' : filterMode === 'tomorrow' ? 'Kal ke liye abhi koi earning nahi' : 'Koi earning nahi mili'}
                      </span>
                      <span className="text-xs text-muted">Is date ke liye koi conversion record nahi hai</span>
                    </div>
                  </td>
                </tr>
              ) : (
                earnings.map((earning) => {
                  const isSettled = Boolean(earning.settlementId || earning.settledAt)
                  return (
                    <tr key={earning.id} className="hover:bg-paper-2 transition-colors">
                      <td className="px-6 py-4">
                        <div>
                          <div className="font-mono text-xs text-muted">{earning.id.slice(0, 12)}…</div>
                          <div className="text-ink font-semibold mt-0.5">UID: {earning.externalUserId}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono bg-paper-3 border border-rule px-2 py-0.5 rounded text-accent text-xs">
                          {earning.trafficLink.uniqueCode}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-display font-semibold num text-success">
                        ${Number(earning.amount).toFixed(2)}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            isSettled
                              ? 'bg-success-subtle border-success/30 text-success'
                              : 'bg-warning-subtle border-warning/30 text-warning'
                          }`}
                        >
                          {isSettled ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {isSettled ? 'Settled' : 'Next-Day IST'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right text-ink-2 text-xs">
                        {new Date(earning.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </td>
                    </tr>
                  )
                })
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
          ) : earnings.length === 0 ? (
            <div className="p-8 text-center text-muted text-sm">
              {filterMode === 'today' ? 'Aaj koi earning nahi hui' : filterMode === 'tomorrow' ? 'Kal ke liye abhi koi earning nahi' : 'Koi earning nahi mili'}
            </div>
          ) : (
            earnings.map((earning) => {
              const isSettled = Boolean(earning.settlementId || earning.settledAt)
              return (
                <div key={earning.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono bg-paper-3 border border-rule px-2 py-0.5 rounded text-accent text-xs">
                      {earning.trafficLink.uniqueCode}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        isSettled
                          ? 'bg-success-subtle border-success/30 text-success'
                          : 'bg-warning-subtle border-warning/30 text-warning'
                      }`}
                    >
                      {isSettled ? 'Settled' : 'Next-Day IST'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">UID: {earning.externalUserId}</p>
                      <p className="text-xs text-muted">
                        {new Date(earning.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </p>
                    </div>
                    <p className="font-display font-semibold num text-success text-base shrink-0">
                      ${Number(earning.amount).toFixed(2)}
                    </p>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-rule bg-paper-2">
            <span className="text-xs text-ink-2">
              Page {page} of {totalPages} ({totalCount} records)
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => fetchEarnings(page - 1)}
                disabled={page <= 1 || loading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-btn border border-rule text-xs font-medium text-ink-2 hover:bg-paper-3 disabled:opacity-40 transition"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                onClick={() => fetchEarnings(page + 1)}
                disabled={page >= totalPages || loading}
                className="flex items-center gap-1 px-3 py-1.5 rounded-btn border border-rule text-xs font-medium text-ink-2 hover:bg-paper-3 disabled:opacity-40 transition"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
