'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, PartyPopper, Trophy, X } from 'lucide-react'
import { rewardAmount, usd } from '@/components/PublisherLeaderboard'

type BoardType = 'DAILY' | 'WEEKLY' | 'MONTHLY'
interface Slice {
  label: string
  rank: number | null
  participants: number
  earnings: number
  cpm: number
  clicks: number
  impressions: number
}
interface Reward {
  id: string
  type: BoardType
  period: string
  amount: number
  currency: 'USD' | 'INR'
  creditedUsd: number | null
}

const LABEL: Record<BoardType, string> = { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly' }

/** Publisher dashboard: leaderboard position, earnings and CPM, plus the reward notification. */
export default function LeaderboardSnapshot() {
  const [data, setData] = useState<Record<BoardType, Slice> | null>(null)
  const [unseen, setUnseen] = useState<Reward[]>([])

  useEffect(() => {
    fetch('/api/publisher/leaderboard/summary', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => j.success && setData(j.data))
      .catch(() => {})
    fetch('/api/publisher/rewards', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => j.success && setUnseen(j.data.unseen))
      .catch(() => {})
  }, [])

  const dismiss = () => {
    setUnseen([])
    void fetch('/api/publisher/rewards', { method: 'POST' })
  }

  const month = data?.MONTHLY
  const day = data?.DAILY
  const stats: Array<[string, string]> = data
    ? [
        ['Current rank (month)', month?.rank ? `#${month.rank} of ${month.participants}` : 'Not ranked yet'],
        ['Current CPM (month)', usd(month?.cpm ?? 0)],
        ["Today's earnings", usd(day?.earnings ?? 0)],
        ['Weekly earnings', usd(data.WEEKLY.earnings)],
        ['Monthly earnings', usd(month?.earnings ?? 0)],
        ['Total impressions (month)', (month?.impressions ?? 0).toLocaleString()],
        ['Total clicks (month)', (month?.clicks ?? 0).toLocaleString()],
        ['Leaderboard position (today)', day?.rank ? `#${day.rank} of ${day.participants}` : 'Not ranked yet'],
      ]
    : []

  return (
    <section className="space-y-3" aria-labelledby="lb-snapshot">
      {unseen.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-card border border-accent bg-accent-subtle p-4">
          <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
          <div className="flex-1 space-y-1 text-sm text-ink">
            {unseen.map((r) => (
              <p key={r.id}>
                <span className="font-bold">Congratulations!</span> You have won the {LABEL[r.type]} Leaderboard ({r.period}).{' '}
                {rewardAmount(r)} reward has been credited to your Ads2Pub wallet
                {r.currency === 'INR' && r.creditedUsd !== null ? ` (${usd(r.creditedUsd)})` : ''}.
              </p>
            ))}
          </div>
          <button onClick={dismiss} className="btn btn-secondary btn-sm" aria-label="Dismiss reward notification">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      <div className="rounded-[20px] border border-rule bg-paper p-5 sm:p-6">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 id="lb-snapshot" className="flex items-center gap-2 text-base font-semibold text-ink">
            <Trophy className="h-4 w-4 text-accent" aria-hidden /> Leaderboard
          </h2>
          <Link href="/publisher/leaderboard" className="link-arrow text-sm">
            View leaderboard <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        {data ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-ink-2">{label}</dt>
                <dd className="mt-0.5 font-display text-lg font-semibold text-ink num">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="h-24 animate-pulse rounded-card bg-paper-3" />
        )}
      </div>
    </section>
  )
}
