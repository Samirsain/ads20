'use client'

import { useEffect, useState, useMemo, useCallback } from 'react'
import { BarChart2, RefreshCw, Calendar, AlertCircle, Search } from 'lucide-react'

interface EarningRow {
  publisherId: string
  publisherName: string
  publisherEmail: string
  availableBalance?: number
  pendingBalance?: number
  date: string
  impressions: number
  validClicks?: number
  conversions: number
  cpmRate: number
  earnings: number
  settlementStatus?: string
}

function toDateStr(d: Date) {
  return d.toISOString().slice(0, 10)
}

export default function AdminPublisherEarningsPage() {
  const [rows, setRows] = useState<EarningRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [search, setSearch] = useState('')
  const [today] = useState(() => toDateStr(new Date(Date.now() + 5.5 * 3600000)))
  const [yesterday] = useState(() => toDateStr(new Date(Date.now() + 5.5 * 3600000 - 86400000)))

  const loadEarnings = useCallback(async (date: string) => {
    const params = date ? `?date=${date}` : ''
    const res = await fetch(`/api/admin/publisher-earnings${params}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load earnings')
    return (json.data || []) as EarningRow[]
  }, [])

  const fetchEarnings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await loadEarnings(dateFilter)
      setRows(next)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [dateFilter, loadEarnings])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLoading(true)
      setError('')
      return loadEarnings(dateFilter)
    }).then((next) => {
      if (active && next) setRows(next)
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [dateFilter, loadEarnings])

  const filtered = useMemo(() =>
    rows.filter(r =>
      !search ||
      r.publisherName.toLowerCase().includes(search.toLowerCase()) ||
      r.publisherEmail.toLowerCase().includes(search.toLowerCase())
    ),
    [rows, search]
  )

  const totalImpressions = filtered.reduce((s, r) => s + r.impressions, 0)
  const totalConversions = filtered.reduce((s, r) => s + r.conversions, 0)
  const totalEarnings = filtered.reduce((s, r) => s + r.earnings, 0)

  const formatDate = (dateStr: string) =>
    new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    })

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <BarChart2 className="h-8 w-8 text-accent" />
            Publisher Earnings
          </h1>
          <p className="text-ink-2 mt-1">Daily CPM-based earnings breakdown for all publishers</p>
        </div>
        <button
          onClick={fetchEarnings}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-btn bg-paper border border-rule text-ink hover:text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">{error}</div>
      )}

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-3 bg-paper border border-rule rounded-card p-4">
        <Calendar className="h-4 w-4 text-muted shrink-0" />
        {[
          { label: 'All Time', value: '' },
          { label: 'Today', value: today },
          { label: 'Yesterday', value: yesterday },
        ].map(({ label, value }) => (
          <button
            key={label}
            onClick={() => setDateFilter(value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              dateFilter === value
                ? 'bg-accent text-white shadow-sm'
                : 'bg-paper-3 text-ink-2 hover:bg-paper-3'
            }`}
          >
            {label}
          </button>
        ))}
        <input
          type="date"
          value={dateFilter}
          max={today}
          onChange={e => setDateFilter(e.target.value)}
          className="bg-paper border border-rule-strong focus:border-accent rounded-lg px-3 py-1.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <div className="ml-auto relative max-w-xs w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted pointer-events-none" />
          <input
            type="text"
            placeholder="Search publisher..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn pl-9 pr-4 py-1.5 text-sm text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </div>

      {/* Summary Totals */}
      {!loading && filtered.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-paper border border-rule rounded-card p-4 text-center">
            <p className="text-xs font-semibold text-muted">Total Impressions</p>
            <p className="text-2xl font-bold text-ink mt-1">{totalImpressions.toLocaleString()}</p>
          </div>
          <div className="bg-paper border border-rule rounded-card p-4 text-center">
            <p className="text-xs font-semibold text-muted">Total Leads</p>
            <p className="text-2xl font-bold text-accent mt-1">{totalConversions.toLocaleString()}</p>
          </div>
          <div className="bg-paper border border-rule rounded-card p-4 text-center">
            <p className="text-xs font-semibold text-muted">Total CPM Earnings</p>
            <p className="text-2xl font-bold text-success mt-1">${totalEarnings.toFixed(2)}</p>
          </div>
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden xl:block bg-paper border border-rule rounded-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule text-ink-2 text-xs font-semibold bg-paper-2">
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Publisher</th>
                <th className="px-6 py-4 text-right">Impressions</th>
                <th className="px-6 py-4 text-right">Leads</th>
                <th className="px-6 py-4 text-right">CPM Rate</th>
                <th className="px-6 py-4 text-center">Settlement</th>
                <th className="px-6 py-4 text-right">Earnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-5" colSpan={7}><div className="h-4 bg-paper-3 rounded w-full" /></td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-muted" colSpan={7}>
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className="h-8 w-8 text-muted" />
                      <span>No earnings data found for the selected filters</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((row, idx) => (
                  <tr key={idx} className="hover:bg-paper-2 transition-colors">
                    <td className="px-6 py-4 text-ink-2 text-xs">{formatDate(row.date)}</td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-ink">{row.publisherName}</div>
                      <div className="text-muted text-xs mt-0.5">{row.publisherEmail}</div>
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-ink">{row.impressions.toLocaleString()}</td>
                    <td className="px-6 py-4 text-right font-mono text-accent">{row.conversions.toLocaleString()}</td>
                    <td className="px-6 py-4 text-right">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-success-subtle border border-success/30 text-success">
                        ${row.cpmRate.toFixed(2)} CPM
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-paper-3 border border-rule text-ink">
                        {row.settlementStatus ?? '—'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right font-display font-semibold num text-ink">${row.earnings.toFixed(4)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tablet & Mobile Cards */}
      <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-paper border border-rule rounded-card p-4 animate-pulse space-y-2">
              <div className="h-4 bg-paper-3 rounded w-1/2" />
              <div className="h-3 bg-paper-3 rounded w-1/3" />
            </div>
          ))
        ) : filtered.length === 0 ? (
          <div className="col-span-full bg-paper border border-rule rounded-card p-8 text-center text-muted text-sm">
            No earnings data found for the selected filters
          </div>
        ) : (
          filtered.map((row, idx) => (
            <div key={idx} className="bg-paper border border-rule rounded-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink text-sm truncate">{row.publisherName}</p>
                  <p className="text-xs text-muted truncate">{row.publisherEmail}</p>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-paper-3 border border-rule text-ink shrink-0">
                  {row.settlementStatus ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-ink-2">
                <span>{formatDate(row.date)}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full font-semibold bg-success-subtle border border-success/30 text-success">
                  ${row.cpmRate.toFixed(2)} CPM
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-paper-2 border border-rule rounded-btn p-2">
                  <span className="text-ink-2 block">Impr.</span>
                  <span className="font-display font-semibold num text-ink">{row.impressions.toLocaleString()}</span>
                </div>
                <div className="bg-paper-2 border border-rule rounded-btn p-2">
                  <span className="text-ink-2 block">Leads</span>
                  <span className="font-display font-semibold num text-accent">{row.conversions.toLocaleString()}</span>
                </div>
                <div className="bg-paper-2 border border-rule rounded-btn p-2">
                  <span className="text-ink-2 block">Earnings</span>
                  <span className="font-display font-semibold num text-success">${row.earnings.toFixed(4)}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
