'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Crown, Gift, Medal, RefreshCw, Trophy } from 'lucide-react'
import { fireChampionCannons } from '@/lib/confetti'

type BoardType = 'DAILY' | 'WEEKLY' | 'MONTHLY'

interface Row {
  key: string
  rank: number
  displayName: string
  initials: string
  cpm: number
  clicks: number
  impressions: number
  earnings: number
  isMe: boolean
}

interface Reward {
  id: string
  type: BoardType
  name: string
  period: string
  rank: number
  winnerName: string | null
  amount: number
  currency: 'USD' | 'INR'
  creditedUsd: number | null
  status: string
  creditedAt: string | null
}

interface Board {
  type: BoardType
  period: { start: string; end: string; label: string }
  isCurrent: boolean
  updatedAt: string
  participants: number
  entries: Row[]
  me: (Row & { participants: number; earningsToNextRank: number }) | null
  reward: { enabled: boolean; amount: number; currency: 'USD' | 'INR' }
  winners: Reward[]
}

const TABS: Array<{ value: BoardType; label: string; noun: string }> = [
  { value: 'DAILY', label: 'Daily', noun: 'day' },
  { value: 'WEEKLY', label: 'Weekly', noun: 'week' },
  { value: 'MONTHLY', label: 'Monthly', noun: 'month' },
]
const POLL_MS = 30_000

export function usd(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '$0.00'
  if (Math.abs(n) < 0.01) return `$${n.toFixed(4)}`
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function rewardAmount(r: { amount: number; currency: 'USD' | 'INR' }): string {
  return r.currency === 'INR'
    ? `₹${r.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
    : usd(r.amount)
}

const STATUS_BADGE: Record<string, string> = {
  CREDITED: 'badge badge-success',
  PENDING: 'badge badge-warning',
  FAILED: 'badge badge-error',
}

function RankMark({ rank }: { rank: number }) {
  if (rank === 1) return <Crown className="h-4 w-4 text-warning" aria-label="Rank 1" />
  if (rank <= 3) return <Medal className={`h-4 w-4 ${rank === 2 ? 'text-ink-2' : 'text-[#9a5b2e]'}`} aria-label={`Rank ${rank}`} />
  return <span className="num text-ink-2">{rank}</span>
}

function Podium({ rows }: { rows: Row[] }) {
  // Rank 1 in the middle on wide screens, first on mobile.
  const order = [rows[1], rows[0], rows[2]].filter(Boolean)
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end" aria-label="Top 3 publishers">
      {order.map((r) => {
        const first = r.rank === 1
        return (
          <li
            key={r.key}
            className={`card relative p-4 sm:p-5 ${first ? 'order-first border-accent sm:order-none sm:pb-7' : ''} ${
              r.isMe ? 'bg-accent-subtle' : ''
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`flex shrink-0 items-center justify-center rounded-full font-bold ${
                  first ? 'h-12 w-12 bg-accent text-white text-base' : 'h-10 w-10 bg-paper-2 text-ink text-sm'
                }`}
              >
                {r.initials}
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                  <RankMark rank={r.rank} /> Rank {r.rank}
                  {r.isMe && <span className="badge badge-brand">You</span>}
                </p>
                <p className={`truncate font-bold text-ink ${first ? 'text-lg' : 'text-base'}`} title={r.displayName}>
                  {r.displayName}
                </p>
              </div>
            </div>
            <p className={`mt-3 num font-bold text-ink ${first ? 'text-2xl' : 'text-xl'}`}>{usd(r.earnings)}</p>
            <p className="mt-1 text-xs text-ink-2 num">
              CPM {usd(r.cpm)} · {r.clicks.toLocaleString()} clicks · {r.impressions.toLocaleString()} impressions
            </p>
          </li>
        )
      })}
    </ol>
  )
}

export default function PublisherLeaderboard() {
  const [type, setType] = useState<BoardType>('DAILY')
  const [date, setDate] = useState('')
  const [board, setBoard] = useState<Board | null>(null)
  const [rewards, setRewards] = useState<Reward[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const celebrated = useRef<string | null>(null)

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const qs = new URLSearchParams({ type, limit: '100', ...(date && { date }) })
        const res = await fetch(`/api/publisher/leaderboard?${qs}`, { cache: 'no-store' })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.error || 'Could not load the leaderboard')
        const data = json.data as Board
        setBoard(data)
        setError('')
        const key = `${data.type}:${data.period.start}`
        if (data.me?.rank === 1 && data.isCurrent && celebrated.current !== key) {
          celebrated.current = key
          fireChampionCannons()
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong')
      } finally {
        setLoading(false)
      }
    },
    [type, date]
  )

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  useEffect(() => {
    fetch('/api/publisher/rewards', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => j.success && setRewards(j.data.rewards))
      .catch(() => {})
  }, [])

  // Live refresh while looking at a running period.
  useEffect(() => {
    if (!board?.isCurrent) return
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, POLL_MS)
    return () => clearInterval(id)
  }, [board?.isCurrent, load])

  const tab = TABS.find((t) => t.value === type)!
  const top3 = board?.entries.slice(0, 3) ?? []
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            <Trophy className="h-6 w-6 text-accent" aria-hidden /> Publisher Leaderboard
          </h1>
          <p className="mt-1 text-sm text-ink-2">
            Ranked by verified earnings. Highest earnings = Rank 1. Invalid and duplicate traffic never counts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Leaderboard period" className="inline-flex rounded-btn border border-rule bg-paper p-0.5">
            {TABS.map((t) => (
              <button
                key={t.value}
                role="tab"
                aria-selected={type === t.value}
                onClick={() => setType(t.value)}
                className={`min-h-9 rounded-[4px] px-3 text-sm font-semibold transition ${
                  type === t.value ? 'bg-accent text-white' : 'text-ink-2 hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor="lb-date">
            Show the {tab.noun} containing this date
          </label>
          <input
            id="lb-date"
            type="date"
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="field !min-h-9 !w-auto py-1 text-sm"
          />
          {date && (
            <button className="btn btn-secondary btn-sm" onClick={() => setDate('')}>
              Current {tab.noun}
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={() => void load()} aria-label="Refresh leaderboard">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          </button>
        </div>
      </header>

      {board && (
        <div className="flex flex-col gap-3 rounded-card border border-rule bg-paper p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink">
            <span className="font-semibold">Earning period:</span> {board.period.label} (IST)
            {board.isCurrent ? (
              <span className="badge badge-brand ml-2">Live · updates every 30s</span>
            ) : (
              <span className="badge ml-2">Final</span>
            )}
          </p>
          {board.reward.enabled && (
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Gift className="h-4 w-4 text-accent" aria-hidden />
              Rank 1 at the end of the {tab.noun} wins {rewardAmount(board.reward)}, credited to the Ads2Pub wallet
            </p>
          )}
        </div>
      )}

      {error && <div className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</div>}

      {board?.me && (
        <div className="card grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 sm:p-5">
          <div>
            <p className="text-xs text-ink-2">Your position</p>
            <p className="num text-xl font-bold text-ink">
              #{board.me.rank} <span className="text-sm font-medium text-ink-2">of {board.me.participants}</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-2">Your earnings</p>
            <p className="num text-xl font-bold text-ink">{usd(board.me.earnings)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-2">Your CPM</p>
            <p className="num text-xl font-bold text-ink">{usd(board.me.cpm)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-2">{board.me.rank === 1 ? 'Status' : 'To move up one rank'}</p>
            <p className="num text-xl font-bold text-accent">
              {board.me.rank === 1 ? 'Leading' : `+${usd(board.me.earningsToNextRank)}`}
            </p>
          </div>
        </div>
      )}

      {loading && !board ? (
        <div className="h-48 animate-pulse rounded-card bg-paper-3" />
      ) : board && board.entries.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-2">
          No publisher activity in this {tab.noun} yet. Share your links to take the top spot.
        </div>
      ) : (
        board && (
          <>
            <Podium rows={top3} />
            <div className="card overflow-x-auto">
              <table className="table min-w-[640px]">
                <caption className="sr-only">
                  {tab.label} leaderboard for {board.period.label}
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-16">Rank</th>
                    <th scope="col">Publisher</th>
                    <th scope="col" className="num">CPM</th>
                    <th scope="col" className="num">Total clicks</th>
                    <th scope="col" className="num">Total impressions</th>
                    <th scope="col" className="num">Total earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {board.entries.map((r) => (
                    <tr key={r.key} className={r.isMe ? 'bg-accent-subtle' : r.rank <= 3 ? 'bg-paper-2/60' : ''}>
                      <td>
                        <span className="flex items-center gap-1.5 font-semibold">
                          <RankMark rank={r.rank} />
                        </span>
                      </td>
                      <td>
                        <span className="flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-paper-2 text-xs font-bold text-ink">
                            {r.initials}
                          </span>
                          <span className="truncate font-medium">{r.displayName}</span>
                          {r.isMe && <span className="badge badge-brand">You</span>}
                        </span>
                      </td>
                      <td className="num">{usd(r.cpm)}</td>
                      <td className="num">{r.clicks.toLocaleString()}</td>
                      <td className="num">{r.impressions.toLocaleString()}</td>
                      <td className="num font-semibold">{usd(r.earnings)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-rule px-4 py-3 text-xs text-ink-2">
                {board.participants} publishers with activity in this period. Clicks are valid, unique clicks; impressions
                are all tracked visits; CPM is earnings per 1,000 valid clicks. Updated{' '}
                {new Date(board.updatedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.
              </p>
            </div>
          </>
        )
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="border-b border-rule px-4 py-3 text-base font-bold text-ink">Previous {tab.label.toLowerCase()} winners</h2>
          {board && board.winners.length > 0 ? (
            <ul className="divide-y divide-rule">
              {board.winners.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-semibold text-ink">
                      <Crown className="h-4 w-4 text-warning" aria-hidden /> {w.winnerName}
                    </span>
                    <span className="text-xs text-ink-2">{w.period}</span>
                  </span>
                  <span className="num font-semibold text-ink">{rewardAmount(w)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-ink-2">No winners announced yet.</p>
          )}
        </div>

        <div className="card">
          <h2 className="border-b border-rule px-4 py-3 text-base font-bold text-ink">My reward history</h2>
          {rewards.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table min-w-[520px]">
                <thead>
                  <tr>
                    <th scope="col">Reward</th>
                    <th scope="col">Rank</th>
                    <th scope="col" className="num">Amount</th>
                    <th scope="col">Credited</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rewards.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <p className="font-medium">{r.name}</p>
                        <p className="text-xs text-ink-2">{r.period}</p>
                      </td>
                      <td className="num">#{r.rank}</td>
                      <td className="num">{rewardAmount(r)}</td>
                      <td className="text-xs text-ink-2">
                        {r.creditedAt ? new Date(r.creditedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-'}
                      </td>
                      <td>
                        <span className={STATUS_BADGE[r.status] ?? 'badge'}>
                          {r.status === 'CREDITED' ? 'Credited' : r.status === 'FAILED' ? 'Failed' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-4 py-6 text-sm text-ink-2">
              You haven&apos;t won a leaderboard reward yet. Finish a period at Rank 1 to win.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
