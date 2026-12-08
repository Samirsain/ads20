'use client'

import { useCallback, useEffect, useState } from 'react'
import { Crown, Medal, Play, RefreshCw } from 'lucide-react'

type BoardType = 'DAILY' | 'WEEKLY' | 'MONTHLY'
type Currency = 'USD' | 'INR'
interface Setting {
  enabled: boolean
  amount: number
  currency: Currency
  enabledAt: string
}
interface Reward {
  id: string
  type: BoardType
  name: string
  period: string
  periodStart: string
  rank: number
  winnerName: string | null
  winnerEmail: string | null
  winnerSelectedBy: string
  eligibleEarnings: number | null
  amount: number
  currency: Currency
  creditedUsd: number | null
  status: string
  failureReason: string | null
  ledgerTransactionId: string | null
  note: string | null
  creditedAt: string | null
}
interface Board {
  period: { start: string; end: string; label: string }
  isCurrent: boolean
  participants: number
  totals: { earnings: number; clicks: number; impressions: number }
  rows: Array<{ publisherId: string; rank: number; name: string; email: string | null; cpm: number; clicks: number; impressions: number; earnings: number }>
  reward: Reward | null
}

const TYPES: BoardType[] = ['DAILY', 'WEEKLY', 'MONTHLY']
const TITLE: Record<BoardType, string> = { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly' }
const STATUS_CLS: Record<string, string> = {
  CREDITED: 'badge badge-success',
  PENDING: 'badge badge-warning',
  SCHEDULED: 'badge badge-info',
  FAILED: 'badge badge-error',
  SKIPPED: 'badge',
}
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n) < 0.01 && n !== 0 ? 4 : 2 })}`
const amt = (r: { amount: number; currency: Currency }) => (r.currency === 'INR' ? `₹${r.amount.toLocaleString('en-IN')}` : usd(r.amount))

async function call(path: string, body?: unknown) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.error || 'Request failed')
  return json.data
}

export default function AdminLeaderboardPage() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const [type, setType] = useState<BoardType>('DAILY')
  const [date, setDate] = useState(today)
  const [board, setBoard] = useState<Board | null>(null)
  const [settings, setSettings] = useState<Record<BoardType, Setting> | null>(null)
  const [history, setHistory] = useState<Reward[]>([])
  const [usdInrRate, setUsdInrRate] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [sched, setSched] = useState({ type: 'DAILY' as BoardType, date: today, amount: '', currency: 'USD' as Currency, publisherEmail: '', note: '' })

  const loadBoard = useCallback(async () => {
    try {
      setBoard(await call(`/api/admin/leaderboard?type=${type}&date=${date}`))
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load rankings' })
    }
  }, [type, date])

  const loadRewards = useCallback(async () => {
    const d = await call('/api/admin/leaderboard/rewards')
    setSettings(d.settings)
    setHistory(d.history)
    setUsdInrRate(d.usdInrRate)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(loadBoard)
  }, [loadBoard])
  useEffect(() => {
    void Promise.resolve().then(loadRewards).catch(() => {})
  }, [loadRewards])

  const run = async (body: unknown, ok: (d: Record<string, unknown>) => string) => {
    setMsg(null)
    try {
      const d = await call('/api/admin/leaderboard/rewards', body)
      setMsg({ ok: true, text: ok(d ?? {}) })
      await Promise.all([loadRewards(), loadBoard()])
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Action failed' })
    }
  }

  const setS = (t: BoardType, patch: Partial<Setting>) => setSettings((s) => (s ? { ...s, [t]: { ...s[t], ...patch } } : s))

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Leaderboard management</h1>
          <p className="mt-1 text-sm text-ink-2">
            Rankings use verified earnings (valid conversions and campaign revenue share). Rank 1 rewards credit the publisher wallet
            automatically after each period ends (IST).
          </p>
        </div>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => run({ action: 'run' }, (d) => `Reward check done: ${d.created ?? 0} new period(s) decided.`)}
        >
          <Play className="h-4 w-4" aria-hidden /> Run reward check now
        </button>
      </div>

      {msg && (
        <div role="status" className={`rounded-btn border p-3 text-sm ${msg.ok ? 'border-success/30 bg-success-subtle text-success' : 'border-error/30 bg-error-subtle text-error'}`}>
          {msg.text}
        </div>
      )}

      {/* Rankings */}
      <section className="card" aria-labelledby="rk">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
          <h2 id="rk" className="text-base font-bold text-ink">
            Publisher rankings {board && <span className="font-normal text-ink-2">· {board.period.label}{board.isCurrent ? ' (live)' : ''}</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="Period" className="inline-flex rounded-btn border border-rule p-0.5">
              {TYPES.map((t) => (
                <button key={t} role="tab" aria-selected={type === t} onClick={() => setType(t)} className={`min-h-8 rounded-[4px] px-3 text-sm font-semibold ${type === t ? 'bg-accent text-white' : 'text-ink-2'}`}>
                  {TITLE[t]}
                </button>
              ))}
            </div>
            <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value || today)} className="field !min-h-9 !w-auto text-sm" aria-label="Date in period" />
            <button className="btn btn-secondary btn-sm" onClick={() => void loadBoard()} aria-label="Refresh rankings">
              <RefreshCw className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
        {board && (
          <p className="num border-b border-rule px-4 py-2 text-xs text-ink-2">
            {board.participants} publishers · {usd(board.totals.earnings)} earnings · {board.totals.clicks.toLocaleString()} valid clicks ·{' '}
            {board.totals.impressions.toLocaleString()} impressions
            {board.reward && (
              <>
                {' '}· reward: <span className={STATUS_CLS[board.reward.status] ?? 'badge'}>{board.reward.status}</span> {amt(board.reward)}
                {board.reward.winnerName ? ` to ${board.reward.winnerName}` : ''}
              </>
            )}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="table min-w-[900px]">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Publisher</th>
                <th scope="col" className="num">CPM</th>
                <th scope="col" className="num">Clicks</th>
                <th scope="col" className="num">Impressions</th>
                <th scope="col" className="num">Earnings</th>
                <th scope="col">Reward</th>
              </tr>
            </thead>
            <tbody>
              {board?.rows.map((r) => (
                <tr key={r.publisherId} className={r.rank <= 3 ? 'bg-paper-2' : ''}>
                  <td className="font-semibold">
                    <span className="flex items-center gap-1">
                      {r.rank === 1 ? <Crown className="h-4 w-4 text-warning" aria-hidden /> : r.rank <= 3 ? <Medal className="h-4 w-4 text-ink-2" aria-hidden /> : null}
                      <span className="num">{r.rank}</span>
                    </span>
                  </td>
                  <td>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-ink-2">{r.email}</p>
                  </td>
                  <td className="num">{usd(r.cpm)}</td>
                  <td className="num">{r.clicks.toLocaleString()}</td>
                  <td className="num">{r.impressions.toLocaleString()}</td>
                  <td className="num font-semibold">{usd(r.earnings)}</td>
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSched((s) => ({ ...s, type, date, publisherEmail: r.email ?? '' }))
                        document.getElementById('sched')?.scrollIntoView({ behavior: 'smooth' })
                      }}
                    >
                      Select winner
                    </button>
                  </td>
                </tr>
              ))}
              {board && board.rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-ink-2">No publisher activity in this period.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Reward settings */}
        <section className="card space-y-4 p-4 sm:p-5" aria-labelledby="rs">
          <h2 id="rs" className="text-base font-bold text-ink">Leaderboard reward settings</h2>
          <p className="text-xs text-ink-2">
            Default Rank 1 reward for every period of each type. Enabling a reward applies from the period running now; earlier
            periods are never paid automatically.
            {!usdInrRate && ' INR rewards need the USD to INR rate in Admin > Settings.'}
          </p>
          {settings &&
            TYPES.map((t) => (
              <div key={t} className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={settings[t].enabled} onChange={(e) => setS(t, { enabled: e.target.checked })} />
                  {TITLE[t]} Rank 1 reward
                </label>
                <input
                  className="field num w-28"
                  type="number"
                  min={0}
                  step={0.01}
                  aria-label={`${TITLE[t]} reward amount`}
                  value={settings[t].amount}
                  onChange={(e) => setS(t, { amount: Number(e.target.value) })}
                />
                <select className="field w-24" aria-label={`${TITLE[t]} reward currency`} value={settings[t].currency} onChange={(e) => setS(t, { currency: e.target.value as Currency })}>
                  <option value="USD">USD</option>
                  <option value="INR">INR</option>
                </select>
              </div>
            ))}
          <button
            className="btn btn-primary btn-sm"
            disabled={!settings}
            onClick={() =>
              settings &&
              run(
                {
                  action: 'save_settings',
                  settings: Object.fromEntries(TYPES.map((t) => [t, { enabled: settings[t].enabled, amount: settings[t].amount, currency: settings[t].currency }])),
                },
                () => 'Reward settings saved.'
              )
            }
          >
            Save reward settings
          </button>
        </section>

        {/* Per-period reward */}
        <form
          id="sched"
          className="card space-y-3 p-4 sm:p-5"
          aria-labelledby="sp"
          onSubmit={(e) => {
            e.preventDefault()
            void run(
              {
                action: 'schedule',
                type: sched.type,
                date: sched.date,
                amount: Number(sched.amount),
                currency: sched.currency,
                publisherEmail: sched.publisherEmail.trim(),
                note: sched.note.trim() || undefined,
              },
              (d) =>
                d.status === 'CREDITED'
                  ? 'Reward credited to the winner’s wallet.'
                  : d.status === 'SCHEDULED'
                    ? 'Reward set. It is credited automatically when the period ends.'
                    : `Reward ${String(d.status).toLowerCase()}${d.failureReason ? `: ${d.failureReason}` : ''}`
            )
          }}
        >
          <h2 id="sp" className="text-base font-bold text-ink">Set reward for a specific period</h2>
          <p className="text-xs text-ink-2">
            Overrides the default for one period. Leave the winner empty to use the automatic Rank 1. A finished period is decided and
            credited at once; a period that was already credited can never be paid again.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <select className="field" aria-label="Leaderboard type" value={sched.type} onChange={(e) => setSched({ ...sched, type: e.target.value as BoardType })}>
              {TYPES.map((t) => (
                <option key={t} value={t}>{TITLE[t]}</option>
              ))}
            </select>
            <input className="field" type="date" required aria-label="Any date inside the period" value={sched.date} onChange={(e) => setSched({ ...sched, date: e.target.value })} />
            <input className="field num" type="number" min={0.01} step={0.01} required placeholder="Amount" aria-label="Reward amount" value={sched.amount} onChange={(e) => setSched({ ...sched, amount: e.target.value })} />
            <select className="field" aria-label="Currency" value={sched.currency} onChange={(e) => setSched({ ...sched, currency: e.target.value as Currency })}>
              <option value="USD">USD</option>
              <option value="INR">INR</option>
            </select>
          </div>
          <input className="field" type="email" placeholder="Winner email (optional, default Rank 1)" aria-label="Winner email" value={sched.publisherEmail} onChange={(e) => setSched({ ...sched, publisherEmail: e.target.value })} />
          <input className="field" maxLength={300} placeholder="Note (optional)" aria-label="Note" value={sched.note} onChange={(e) => setSched({ ...sched, note: e.target.value })} />
          <button className="btn btn-primary btn-sm">Save period reward</button>
        </form>
      </div>

      {/* History */}
      <section className="card" aria-labelledby="rh">
        <h2 id="rh" className="border-b border-rule px-4 py-3 text-base font-bold text-ink">Reward payment history</h2>
        <div className="overflow-x-auto">
          <table className="table min-w-[1000px]">
            <thead>
              <tr>
                <th scope="col">Winner</th>
                <th scope="col">Leaderboard period</th>
                <th scope="col">Rank</th>
                <th scope="col" className="num">Reward</th>
                <th scope="col">Wallet transaction ID</th>
                <th scope="col">Credit date (IST)</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map((r) => (
                <tr key={r.id}>
                  <td>
                    <p className="font-medium">{r.winnerName ?? '-'}</p>
                    <p className="text-xs text-ink-2">
                      {r.winnerEmail ?? ''}
                      {r.winnerSelectedBy === 'ADMIN' ? ' · chosen by admin' : ''}
                    </p>
                  </td>
                  <td>
                    {TITLE[r.type]} · {r.period}
                    {r.eligibleEarnings !== null && <p className="num text-xs text-ink-2">earned {usd(r.eligibleEarnings)}</p>}
                  </td>
                  <td className="num">#{r.rank}</td>
                  <td className="num">
                    {amt(r)}
                    {r.currency === 'INR' && r.creditedUsd !== null && <p className="text-xs text-ink-2">{usd(r.creditedUsd)}</p>}
                  </td>
                  <td className="font-mono text-xs">{r.ledgerTransactionId ?? '-'}</td>
                  <td className="text-xs">
                    {r.creditedAt ? new Date(r.creditedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '-'}
                  </td>
                  <td>
                    <span className={STATUS_CLS[r.status] ?? 'badge'}>{r.status === 'CREDITED' ? 'Credited' : r.status.charAt(0) + r.status.slice(1).toLowerCase()}</span>
                    {r.failureReason && <p className="mt-1 max-w-[220px] text-xs text-ink-2">{r.failureReason}</p>}
                  </td>
                  <td>
                    {r.status === 'FAILED' && (
                      <button className="btn btn-primary btn-sm" onClick={() => run({ action: 'retry', id: r.id }, (d) => `Retry: ${String(d.status).toLowerCase()}${d.failureReason ? ` (${d.failureReason})` : ''}`)}>
                        Retry
                      </button>
                    )}
                    {r.status === 'SCHEDULED' && (
                      <button className="btn btn-secondary btn-sm" onClick={() => run({ action: 'cancel', id: r.id }, () => 'Scheduled reward cancelled.')}>
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-ink-2">No rewards yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
