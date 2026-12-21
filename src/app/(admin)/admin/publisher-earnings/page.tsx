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

  // One compact table grouped by day, so each day's totals read at a glance.
  const days = useMemo(() => {
    const byDay = new Map<string, EarningRow[]>()
    for (const r of filtered) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r])
    return Array.from(byDay, ([date, list]) => ({
      date,
      list,
      impressions: list.reduce((s, r) => s + r.impressions, 0),
      leads: list.reduce((s, r) => s + r.conversions, 0),
      earnings: list.reduce((s, r) => s + r.earnings, 0),
    }))
  }, [filtered])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <BarChart2 className="h-6 w-6 text-accent" />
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
      <div className="flex flex-wrap items-center gap-3 bg-paper border border-rule rounded-card px-4 py-3">
        <Calendar className="h-4 w-4 text-muted shrink-0" />
        {[
          { label: 'All Time', value: '' },
          { label: 'Today', value: today },
          { label: 'Yesterday', value: yesterday },
        ].map(({ label, value }) => (
          <button
            key={label}
            onClick={() => setDateFilter(value)}
            className={`px-3 py-1.5 rounded-btn text-xs font-semibold transition ${
              dateFilter === value
                ? 'bg-accent text-white shadow-card'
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
          className="bg-paper border border-rule-strong focus:border-accent rounded-btn px-3 py-1.5 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-accent"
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
        <div className="grid grid-cols-3 divide-x divide-rule bg-paper border border-rule rounded-card">
          {[
            { label: 'Impressions', value: totalImpressions.toLocaleString(), tone: 'text-ink' },
            { label: 'Leads', value: totalConversions.toLocaleString(), tone: 'text-accent' },
            { label: 'CPM earnings', value: money(totalEarnings), tone: 'text-success' },
          ].map(({ label, value, tone }) => (
            <div key={label} className="px-4 py-3">
              <p className="text-xs text-muted">{label}</p>
              <p className={`mt-0.5 text-xl font-semibold num ${tone}`}>{value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Desktop and tablet: one table, a header row per day */}
      <div className="hidden md:block bg-paper border border-rule rounded-card overflow-hidden">
        <table className="w-full text-sm text-ink">
          <thead className="bg-paper-2 text-xs text-ink-2">
            <tr className="border-b border-rule">
              <th className="px-4 py-2.5 text-left font-semibold">Publisher</th>
              <th className="px-4 py-2.5 text-right font-semibold">Impressions</th>
              <th className="px-4 py-2.5 text-right font-semibold">Leads</th>
              <th className="px-4 py-2.5 text-right font-semibold">CPM rate</th>
              <th className="px-4 py-2.5 text-right font-semibold">Earnings</th>
              <th className="px-4 py-2.5 text-center font-semibold">Settlement</th>
            </tr>
          </thead>
          {loading ? (
            <tbody>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="animate-pulse border-t border-rule">
                  <td className="px-4 py-3" colSpan={6}><div className="h-4 bg-paper-3 rounded w-full" /></td>
                </tr>
              ))}
            </tbody>
          ) : days.length === 0 ? (
            <tbody>
              <tr>
                <td className="px-4 py-10 text-center text-muted" colSpan={6}>
                  <div className="flex flex-col items-center gap-2">
                    <AlertCircle className="h-6 w-6 text-muted" />
                    <span>No earnings data found for the selected filters</span>
                  </div>
                </td>
              </tr>
            </tbody>
          ) : (
            days.map((day) => (
              <tbody key={day.date} className="border-t border-rule first-of-type:border-t-0">
                <tr className="bg-paper-2/60">
                  <th scope="rowgroup" colSpan={6} className="px-4 py-2 text-left text-xs font-semibold text-ink">
                    {formatDate(day.date)}
                    <span className="ml-2 font-normal text-muted num">
                      {day.list.length} {day.list.length === 1 ? 'publisher' : 'publishers'} · {day.impressions.toLocaleString()} impressions · {day.leads.toLocaleString()} leads · {money(day.earnings)}
                    </span>
                  </th>
                </tr>
                {day.list.map((row) => (
                  <tr key={row.publisherId} className="border-t border-rule hover:bg-paper-2 transition-colors">
                    <td className="px-4 py-2">
                      <div className="font-medium leading-tight">{row.publisherName}</div>
                      <div className="text-xs text-muted leading-tight">{row.publisherEmail}</div>
                    </td>
                    <td className="px-4 py-2 text-right num">{row.impressions.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right num font-semibold text-accent">{row.conversions.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right num text-ink-2">{money(row.cpmRate)}</td>
                    <td className="px-4 py-2 text-right num font-semibold">{money(row.earnings)}</td>
                    <td className="px-4 py-2 text-center"><Settlement value={row.settlementStatus} /></td>
                  </tr>
                ))}
              </tbody>
            ))
          )}
        </table>
      </div>

      {/* Mobile: the same days, one compact line per publisher */}
      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-paper border border-rule rounded-card p-4 animate-pulse space-y-2">
              <div className="h-4 bg-paper-3 rounded w-1/2" />
              <div className="h-3 bg-paper-3 rounded w-2/3" />
            </div>
          ))
        ) : days.length === 0 ? (
          <div className="bg-paper border border-rule rounded-card p-8 text-center text-muted text-sm">
            No earnings data found for the selected filters
          </div>
        ) : (
          days.map((day) => (
            <section key={day.date} className="bg-paper border border-rule rounded-card overflow-hidden">
              <header className="bg-paper-2 px-4 py-2 text-xs font-semibold text-ink">
                {formatDate(day.date)}
                <span className="ml-1 font-normal text-muted num">· {day.leads.toLocaleString()} leads · {money(day.earnings)}</span>
              </header>
              <ul className="divide-y divide-rule">
                {day.list.map((row) => (
                  <li key={row.publisherId} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium text-ink">{row.publisherName}</p>
                      <Settlement value={row.settlementStatus} />
                    </div>
                    <p className="mt-0.5 text-xs text-ink-2 num">
                      {row.impressions.toLocaleString()} impr · <span className="font-semibold text-accent">{row.conversions.toLocaleString()} leads</span> · {money(row.cpmRate)} CPM · <span className="font-semibold text-ink">{money(row.earnings)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  )
}

const money = (n: number) => '$' + n.toFixed(2)

const formatDate = (dateStr: string) =>
  new Date(dateStr + 'T12:00:00').toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })

// Plain words for the settlement state; the raw codes read like errors.
const SETTLEMENT: Record<string, { label: string; tone: string }> = {
  SETTLED: { label: 'Settled', tone: 'bg-success-subtle text-success' },
  LEGACY_SETTLED: { label: 'Settled', tone: 'bg-success-subtle text-success' },
  CREDITED: { label: 'Credited', tone: 'bg-success-subtle text-success' },
  PENDING_SETTLEMENT: { label: 'Pending', tone: 'bg-paper-3 text-ink-2' },
  PENDING_VALIDATION: { label: 'Validating', tone: 'bg-paper-3 text-ink-2' },
  EXCEPTION: { label: 'Exception', tone: 'bg-error-subtle text-error' },
}

function Settlement({ value }: { value?: string }) {
  const s = value ? SETTLEMENT[value] : undefined
  if (!s) return <span className="text-muted">—</span>
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.tone}`}>{s.label}</span>
}
