'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Coins, Download, RefreshCw, Search, X } from 'lucide-react'
import WalletHistory, { type WalletHistoryPage } from '@/components/WalletHistory'

// Registration payouts per publisher (PRD sections 9-14): set each publisher's USD rate, see what
// registrations credited to wallets, export the report, read a wallet's full history and post an
// audited correction. Rejecting a single registration lives on the Conversions page.

interface Row {
  publisherId: string
  name: string
  email: string
  registrationRate: string | null
  effectiveRate: string
  validRegistrations: number
  rejectedRegistrations: number
  pendingRegistrations: number
  credited: string
  reversed: string
  netCredited: string
  walletBalance: string
}

interface Report {
  globalRate: string
  totals: { validRegistrations: number; rejectedRegistrations: number; pendingRegistrations: number; netCredited: string }
  rows: Row[]
}

async function fetchReport(range: URLSearchParams): Promise<Report> {
  const res = await fetch(`/api/admin/registration-wallet?${range}`)
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load report')
  return json.data
}

const usd = (v: string | number, digits = 2) => `$${Number(v).toFixed(digits)}`
const rate = (v: string | number) => `$${Number(v).toFixed(4).replace(/0{1,2}$/, '')}`

export default function AdminRegistrationWalletPage() {
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [rateDraft, setRateDraft] = useState<Record<string, string>>({})
  const [savingRate, setSavingRate] = useState<string | null>(null)
  const [selected, setSelected] = useState<Row | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

  const range = useMemo(() => {
    const p = new URLSearchParams()
    if (from) p.set('from', from)
    if (to) p.set('to', to)
    return p
  }, [from, to])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setReport(await fetchReport(range))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [range])

  // Initial load and date changes; setState only after the await, never after unmount.
  useEffect(() => {
    let active = true
    fetchReport(range)
      .then((next) => {
        if (active) setReport(next)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [range])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = report?.rows ?? []
    return q ? list.filter((r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)) : list
  }, [report, search])

  const saveRate = async (row: Row, value: string | null) => {
    setSavingRate(row.publisherId)
    try {
      const res = await fetch('/api/admin/registration-wallet', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publisherId: row.publisherId, registrationRate: value }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not save the rate')
      setRateDraft((d) => {
        const next = { ...d }
        delete next[row.publisherId]
        return next
      })
      await load()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not save the rate')
    } finally {
      setSavingRate(null)
    }
  }

  const loadHistory = useCallback(
    async (page: number): Promise<WalletHistoryPage> => {
      if (!selected) return { items: [], pagination: { page: 1, pages: 1, total: 0 } }
      const res = await fetch(`/api/admin/registration-wallet?publisherId=${selected.publisherId}&page=${page}&limit=20`)
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not load wallet history')
      return json.data.history
    },
    [selected]
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Coins className="h-6 w-6 text-accent" />
            Registration Wallet
          </h1>
          <p className="text-ink-2 mt-1">
            Per-publisher registration rate (USD). Verified game completions credit the publisher&apos;s wallet instantly.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={`/api/admin/registration-wallet?${range}${range.toString() ? '&' : ''}format=csv`}
            className="flex items-center gap-2 px-4 py-2 rounded-btn bg-accent text-white text-sm font-semibold hover:bg-accent-hover transition"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-btn bg-paper border border-rule text-ink hover:bg-paper-3 transition disabled:opacity-50 text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Pending first game" value={report?.totals.pendingRegistrations.toLocaleString() ?? '—'} />
        <Stat label="Valid registrations" value={report?.totals.validRegistrations.toLocaleString() ?? '—'} />
        <Stat label="Rejected registrations" value={report?.totals.rejectedRegistrations.toLocaleString() ?? '—'} />
        <Stat label="Net credited to wallets" value={report ? usd(report.totals.netCredited) : '—'} />
        <Stat label="Global default rate" value={report ? rate(report.globalRate) : '—'} hint="Change in Settings" />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 bg-paper border border-rule rounded-card p-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search publisher name or email"
            className="w-full bg-paper border border-rule-strong rounded-btn pl-9 pr-3 py-2 text-sm text-ink focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-ink-2">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="bg-paper border border-rule-strong rounded-btn px-2 py-1.5 text-sm text-ink" />
        </label>
        <label className="flex items-center gap-2 text-xs text-ink-2">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="bg-paper border border-rule-strong rounded-btn px-2 py-1.5 text-sm text-ink" />
        </label>
      </div>
      <p className="text-xs text-muted -mt-3">
        Dates (IST) filter registration counts and credited amounts. Wallet balance is always the current balance.
      </p>

      {error && <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">{error}</div>}

      <div className="bg-paper border border-rule rounded-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-paper-2 text-ink-2 text-xs font-semibold border-b border-rule">
              <th className="px-4 py-3">Publisher</th>
              <th className="px-4 py-3">Rate per registration</th>
              <th className="px-4 py-3 text-right">Valid</th>
              <th className="px-4 py-3 text-right">Pending game</th>
              <th className="px-4 py-3 text-right">Rejected</th>
              <th className="px-4 py-3 text-right">Net credited</th>
              <th className="px-4 py-3 text-right">Wallet balance</th>
              <th className="px-4 py-3 text-right">Wallet</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {loading && !report
              ? Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}><td colSpan={8} className="px-4 py-4"><div className="h-5 bg-paper-3 rounded animate-pulse" /></td></tr>
                ))
              : rows.map((r) => {
                  const draft = rateDraft[r.publisherId]
                  const dirty = draft !== undefined && draft !== (r.registrationRate ?? '')
                  return (
                    <tr key={r.publisherId} className={selected?.publisherId === r.publisherId ? 'bg-accent-subtle' : 'hover:bg-paper-2'}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-ink">{r.name}</div>
                        <div className="text-xs text-muted">{r.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-ink-2 text-sm">$</span>
                          <input
                            inputMode="decimal"
                            aria-label={`Registration rate for ${r.name}`}
                            value={draft ?? r.registrationRate ?? ''}
                            placeholder={`${Number(report?.globalRate ?? 0)} (global)`}
                            onChange={(e) => setRateDraft((d) => ({ ...d, [r.publisherId]: e.target.value }))}
                            className="w-28 bg-paper border border-rule-strong rounded-btn px-2 py-1 font-mono text-sm text-ink focus:outline-none focus:border-accent"
                          />
                          {dirty && (
                            <button
                              onClick={() => saveRate(r, draft.trim() === '' ? null : draft.trim())}
                              disabled={savingRate === r.publisherId}
                              className="px-2.5 py-1 rounded-btn bg-accent text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {savingRate === r.publisherId ? 'Saving…' : 'Save'}
                            </button>
                          )}
                          {!dirty && r.registrationRate !== null && (
                            <button
                              onClick={() => saveRate(r, null)}
                              disabled={savingRate === r.publisherId}
                              title="Use the global default rate again"
                              className="px-2 py-1 rounded-btn border border-rule text-xs text-ink-2 hover:bg-paper-3 disabled:opacity-50"
                            >
                              Use global
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{r.validRegistrations.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono">{r.pendingRegistrations.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono text-error">{r.rejectedRegistrations.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono text-success">{usd(r.netCredited, 4)}</td>
                      <td className={`px-4 py-3 text-right font-mono ${Number(r.walletBalance) < 0 ? 'text-error' : 'text-ink'}`}>
                        {usd(r.walletBalance)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setSelected(r)}
                          className="px-3 py-1.5 rounded-btn border border-rule text-xs font-semibold text-ink hover:bg-paper-3 whitespace-nowrap"
                        >
                          History &amp; adjust
                        </button>
                      </td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        A new rate applies to registrations from now on; past credits keep the rate they were earned at.
        To reject one suspicious registration, use Conversions.
      </p>

      {selected && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-ink">
              {selected.name} <span className="text-sm font-normal text-muted">· balance {usd(selected.walletBalance)}</span>
            </h2>
            <button onClick={() => setSelected(null)} aria-label="Close wallet" className="p-2 rounded-btn hover:bg-paper-3 text-ink-2">
              <X className="h-4 w-4" />
            </button>
          </div>
          <AdjustForm
            key={selected.publisherId}
            publisher={selected}
            onDone={() => {
              // Remounting the history list reloads it with the new entry.
              setHistoryKey((k) => k + 1)
              load()
            }}
          />
          <WalletHistory key={`${selected.publisherId}-${historyKey}`} load={loadHistory} title={`${selected.name}'s wallet history`} />
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-paper border border-rule rounded-card p-4">
      <p className="text-xs font-semibold text-ink-2">{label}</p>
      <p className="text-xl font-display font-semibold num text-ink mt-1">{value}</p>
      {hint && <p className="text-[11px] text-muted mt-0.5">{hint}</p>}
    </div>
  )
}

function AdjustForm({ publisher, onDone }: { publisher: Row; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // One key per intended adjustment: a double click or network retry cannot apply it twice.
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const n = Number(amount)
    if (!amount.trim() || !Number.isFinite(n) || n === 0) return setMsg({ ok: false, text: 'Enter a non-zero amount' })
    const action = n > 0 ? `Credit $${Math.abs(n)} to` : `Debit $${Math.abs(n)} from`
    if (!window.confirm(`${action} ${publisher.name}'s wallet?`)) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/registration-wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publisherId: publisher.publisherId, amount: amount.trim(), note, requestKey }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Adjustment failed')
      setMsg({ ok: true, text: `Done. New balance $${Number(json.data.balanceAfter).toFixed(2)}` })
      setAmount('')
      setNote('')
      setRequestKey(crypto.randomUUID())
      onDone()
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Adjustment failed' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-paper border border-rule rounded-card p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-ink">Correct this wallet</h3>
        <p className="text-xs text-muted">
          Positive amount credits, negative debits (e.g. -0.50). Saved as an audited adjustment and shown in the publisher&apos;s history.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          inputMode="decimal"
          aria-label="Adjustment amount in USD"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount, USD"
          className="sm:w-40 bg-paper border border-rule-strong rounded-btn px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:border-accent"
        />
        <input
          aria-label="Reason"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Reason (shown to the publisher)"
          maxLength={300}
          className="flex-1 bg-paper border border-rule-strong rounded-btn px-3 py-2 text-sm text-ink focus:outline-none focus:border-accent"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-4 py-2 rounded-btn bg-accent text-white text-sm font-semibold hover:bg-accent-hover disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Apply adjustment'}
        </button>
      </div>
      {msg && <p className={`text-xs ${msg.ok ? 'text-success' : 'text-error'}`}>{msg.text}</p>}
    </form>
  )
}
