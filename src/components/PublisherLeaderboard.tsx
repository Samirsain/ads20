'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Pause,
  Play,
  RefreshCw,
  Trophy,
  MousePointerClick,
  Link2,
} from 'lucide-react'

export type LeaderboardPeriod = 'today' | '7d' | 'all'

export interface LeaderboardEntry {
  key: string
  rank: number
  displayName: string
  initials: string
  clicks: number
  activeLinks: number
  sharePct: number
  isMe: boolean
}

export interface MyLeaderboardSummary {
  key: string
  rank: number
  clicks: number
  activeLinks: number
  totalPublishers: number
  isTopRank: boolean
  aboveRank: number | null
  aboveName: string | null
  clicksToOvertakeAbove: number
}

interface LeaderboardPayload {
  period: LeaderboardPeriod
  timezone: string
  date: string
  updatedAt: string
  entries: LeaderboardEntry[]
  mySummary: MyLeaderboardSummary | null
}

interface AnnotatedEntry extends LeaderboardEntry {
  rankDelta: number
  clickDelta: number
  justOvertaken: boolean
}

const POLL_INTERVAL_MS = 8000

const PERIOD_OPTIONS: Array<{ value: LeaderboardPeriod; label: string }> = [
  { value: 'today', label: 'Today (IST)' },
  { value: '7d', label: '7 Days' },
  { value: 'all', label: 'All Time' },
]

export default function PublisherLeaderboard({ compact = false }: { compact?: boolean }) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('today')
  const [live, setLive] = useState(true)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<LeaderboardPayload | null>(null)
  const [entries, setEntries] = useState<AnnotatedEntry[]>([])
  const [lastOvertakeText, setLastOvertakeText] = useState<string | null>(null)

  const prevRanksRef = useRef<Map<string, number>>(new Map())
  const prevClicksRef = useRef<Map<string, number>>(new Map())
  const prevPeriodRef = useRef<LeaderboardPeriod>(period)
  const hasLoadedRef = useRef(false)
  const overtakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const fetchBoard = useCallback(
    async (targetPeriod: LeaderboardPeriod, silent = false) => {
      if (!silent) {
        if (!hasLoadedRef.current) setLoading(true)
        setRefreshing(true)
      }
      try {
        const limit = compact ? 6 : 25
        const res = await fetch(`/api/publisher/leaderboard?period=${targetPeriod}&limit=${limit}`, {
          cache: 'no-store',
        })
        const json = await res.json()
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Failed to load leaderboard')
        }

        const payload = json.data as LeaderboardPayload
        const periodChanged = prevPeriodRef.current !== targetPeriod
        prevPeriodRef.current = targetPeriod

        const prevRanks = periodChanged ? new Map<string, number>() : prevRanksRef.current
        const prevClicks = periodChanged ? new Map<string, number>() : prevClicksRef.current

        let promotedName: string | null = null
        let promotedRank = 0

        const nextEntries: AnnotatedEntry[] = payload.entries.map((entry) => {
          const oldRank = prevRanks.get(entry.key)
          const oldClicks = prevClicks.get(entry.key)
          const rankDelta = oldRank !== undefined ? oldRank - entry.rank : 0
          const clickDelta = oldClicks !== undefined && entry.clicks > oldClicks ? entry.clicks - oldClicks : 0
          const justOvertaken = rankDelta > 0

          if (justOvertaken && (!promotedName || entry.rank < promotedRank)) {
            promotedName = entry.displayName
            promotedRank = entry.rank
          }

          return {
            ...entry,
            rankDelta,
            clickDelta,
            justOvertaken,
          }
        })

        const nextRankMap = new Map<string, number>()
        const nextClickMap = new Map<string, number>()
        for (const e of payload.entries) {
          nextRankMap.set(e.key, e.rank)
          nextClickMap.set(e.key, e.clicks)
        }
        prevRanksRef.current = nextRankMap
        prevClicksRef.current = nextClickMap

        hasLoadedRef.current = true
        setData(payload)
        setEntries(nextEntries)
        setError('')

        if (promotedName) {
          setLastOvertakeText(`${promotedName} moved up to #${promotedRank}`)
          if (overtakeTimerRef.current) clearTimeout(overtakeTimerRef.current)
          overtakeTimerRef.current = setTimeout(() => {
            setEntries((cur) => cur.map((item) => ({ ...item, justOvertaken: false, rankDelta: 0, clickDelta: 0 })))
            setLastOvertakeText(null)
          }, 3400)
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [compact]
  )

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) return fetchBoard(period, false)
    })
    return () => { active = false }
  }, [period, fetchBoard])

  useEffect(() => {
    if (!live) return

    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      void fetchBoard(period, true)
    }

    const interval = setInterval(tick, POLL_INTERVAL_MS)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchBoard(period, true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [live, period, fetchBoard])

  useEffect(() => {
    return () => {
      if (overtakeTimerRef.current) clearTimeout(overtakeTimerRef.current)
    }
  }, [])

  const mySummary = data?.mySummary
  const topThree = entries.slice(0, 3)

  return (
    <MotionConfig reducedMotion="user">
      <section className="space-y-4 sm:space-y-5">
        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className={`${compact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'} font-bold text-ink tracking-tight flex items-center gap-2`}>
                <Trophy className="h-5 w-5 text-accent shrink-0" />
                Live Traffic Leaderboard
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  live
                    ? 'bg-accent-subtle border-accent-soft text-accent'
                    : 'bg-paper-2 border-rule text-ink-2'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    live ? 'bg-accent animate-pulse' : 'bg-muted'
                  }`}
                />
                {live ? 'Live · 8s' : 'Paused'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-ink-2 mt-1">
              Real-time publisher traffic ranking — higher verified clicks rise automatically
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Period Selector */}
            <div className="inline-flex rounded-btn border border-rule bg-paper p-0.5">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-[4px] text-xs font-semibold transition ${
                    period === opt.value
                      ? 'bg-accent text-white'
                      : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLive((v) => !v)}
              aria-label={live ? 'Pause live updates' : 'Resume live updates'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn bg-paper border border-rule text-ink-2 hover:text-ink hover:bg-paper-2 text-xs font-semibold transition"
            >
              {live ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{live ? 'Pause' : 'Live'}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchBoard(period, false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn bg-paper border border-rule text-ink hover:bg-paper-2 text-xs font-semibold transition disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {compact && (
              <Link
                href="/publisher/leaderboard"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-btn bg-accent-subtle border border-accent-soft text-accent hover:bg-accent hover:text-white text-xs font-semibold transition"
              >
                Full Board
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Live Overtake Notification Pill (Reserved Layout Height via AnimatePresence) */}
        <AnimatePresence>
          {lastOvertakeText && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="px-3.5 py-2 rounded-btn border border-accent-soft bg-accent-subtle text-accent text-xs font-semibold flex items-center gap-2"
            >
              <ArrowUp className="h-3.5 w-3.5 shrink-0" />
              <span>Rank Shift: {lastOvertakeText}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="p-3.5 rounded-btn bg-error-subtle border border-error/30 text-error text-xs sm:text-sm">
            {error}
          </div>
        )}

        {/* Personal Standing Summary Strip */}
        {!loading && mySummary && (
          <div className="bg-paper border border-rule rounded-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-btn bg-accent-subtle border border-accent-soft flex items-center justify-center font-display font-bold text-accent text-sm num shrink-0">
                #{mySummary.rank}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-ink-2 font-medium">Your Standing ({PERIOD_OPTIONS.find((p) => p.value === period)?.label})</p>
                <p className="text-sm font-bold text-ink truncate">
                  {mySummary.isTopRank
                    ? 'Leading the board cleanly at #1'
                    : `${mySummary.clicksToOvertakeAbove.toLocaleString()} click${mySummary.clicksToOvertakeAbove === 1 ? '' : 's'} to overtake #${mySummary.aboveRank} (${mySummary.aboveName})`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs sm:text-sm shrink-0">
              <div>
                <span className="text-muted block text-xs">Your Traffic</span>
                <span className="font-mono font-bold text-ink num">{mySummary.clicks.toLocaleString()} clicks</span>
              </div>
              <div className="h-7 w-px bg-rule" />
              <div>
                <span className="text-muted block text-xs">Active Pool</span>
                <span className="font-mono font-semibold text-ink-2 num">{mySummary.totalPublishers} pubs</span>
              </div>
            </div>
          </div>
        )}

        {/* Full Mode: Minimal Top 3 Podium Cards (Spring Reordering on Overtake) */}
        {!compact && !loading && topThree.length > 0 && (
          <LayoutGroup id="podium-grid">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {topThree.map((entry) => {
                const isFirst = entry.rank === 1
                return (
                  <motion.div
                    key={entry.key}
                    layout
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className={`rounded-card border p-4 transition-colors ${
                      entry.justOvertaken
                        ? 'border-accent bg-accent-subtle/70'
                        : entry.isMe
                        ? 'border-accent-soft bg-accent-subtle/40'
                        : isFirst
                        ? 'border-charcoal/20 bg-paper'
                        : 'border-rule bg-paper'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-xs font-bold num ${
                          isFirst
                            ? 'bg-charcoal text-white'
                            : 'bg-paper-2 text-ink-2 border border-rule'
                        }`}
                      >
                        #{String(entry.rank).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {entry.justOvertaken && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-bold text-success bg-success-subtle px-1.5 py-0.5 rounded-[4px]">
                            <ArrowUp className="h-3 w-3" />+{entry.rankDelta}
                          </span>
                        )}
                        {entry.isMe && (
                          <span className="badge badge-brand">You</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-9 w-9 rounded-btn flex items-center justify-center text-xs font-bold shrink-0 ${
                          isFirst ? 'bg-accent text-white' : 'bg-paper-2 text-ink border border-rule'
                        }`}
                      >
                        {entry.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-ink text-sm truncate">{entry.displayName}</p>
                        <p className="text-xs text-muted flex items-center gap-1">
                          <Link2 className="h-3 w-3" />
                          {entry.activeLinks} active link{entry.activeLinks === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-rule flex items-baseline justify-between gap-2">
                      <span className="text-xs text-ink-2">Verified Traffic</span>
                      <span className="font-mono font-bold text-lg text-ink num">
                        {entry.clicks.toLocaleString()}
                      </span>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </LayoutGroup>
        )}

        {/* Ranked Live Rows List */}
        <div className="bg-paper border border-rule rounded-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-rule bg-paper-2 flex items-center justify-between text-xs font-semibold text-ink-2">
            <span>Rank &amp; Publisher</span>
            <span>Traffic Volume</span>
          </div>

          {loading ? (
            <div className="divide-y divide-rule">
              {Array.from({ length: compact ? 4 : 6 }).map((_, i) => (
                <div key={i} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="h-7 w-7 bg-paper-3 rounded-[4px]" />
                    <div className="h-4 w-32 bg-paper-3 rounded" />
                  </div>
                  <div className="h-4 w-20 bg-paper-3 rounded" />
                </div>
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-muted">
              No active publishers or traffic recorded in this period yet.
            </div>
          ) : (
            <LayoutGroup id={compact ? 'board-compact' : 'board-full'}>
              <ul className="divide-y divide-rule">
                <AnimatePresence initial={false}>
                  {entries.map((entry) => {
                    const isTop = entry.rank === 1
                    const isUp = entry.rankDelta > 0
                    const isDown = entry.rankDelta < 0
                    return (
                      <motion.li
                        key={entry.key}
                        layout="position"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          backgroundColor: isUp
                            ? 'rgba(234, 244, 238, 0.92)'
                            : entry.isMe
                            ? 'rgba(234, 244, 238, 0.45)'
                            : '#FFFFFF',
                        }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{
                          layout: { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 },
                          opacity: { duration: 0.2 },
                          backgroundColor: { duration: 0.4 },
                        }}
                        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4"
                      >
                        {/* Left: Rank + Name + Badges */}
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            className={`w-8 h-7 rounded-[4px] inline-flex items-center justify-center font-mono text-xs font-bold num shrink-0 ${
                              isTop
                                ? 'bg-charcoal text-white'
                                : entry.rank <= 3
                                ? 'bg-accent text-white'
                                : 'bg-paper-2 text-ink-2 border border-rule'
                            }`}
                          >
                            {String(entry.rank).padStart(2, '0')}
                          </span>

                          <div className="h-8 w-8 rounded-btn bg-paper-2 border border-rule flex items-center justify-center text-xs font-bold text-ink shrink-0">
                            {entry.initials}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-sm text-ink truncate">
                                {entry.displayName}
                              </span>
                              {entry.isMe && (
                                <span className="badge badge-brand h-5 text-xs">You</span>
                              )}
                              {isUp && (
                                <motion.span
                                  initial={{ scale: 0.85, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] bg-success-subtle text-success text-xs font-bold"
                                >
                                  <ArrowUp className="h-3 w-3" />+{entry.rankDelta}
                                </motion.span>
                              )}
                              {isDown && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] bg-paper-3 text-ink-2 text-xs font-semibold">
                                  <ArrowDown className="h-3 w-3" />{entry.rankDelta}
                                </span>
                              )}
                            </div>
                            {/* Minimal Traffic Lane Bar */}
                            <div className="mt-1.5 h-1.5 w-full max-w-[240px] rounded-full bg-paper-3 overflow-hidden">
                              <motion.div
                                className={`h-full rounded-full ${isTop || entry.isMe ? 'bg-accent' : 'bg-ink-2/60'}`}
                                initial={false}
                                animate={{ width: `${entry.sharePct}%` }}
                                transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Right: Live Click Count + Deltas */}
                        <div className="flex items-center justify-between sm:justify-end gap-3 pl-11 sm:pl-0 shrink-0">
                          <span className="text-xs text-muted">
                            {entry.activeLinks} link{entry.activeLinks === 1 ? '' : 's'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {entry.clickDelta > 0 && (
                              <motion.span
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="text-xs font-mono font-bold text-accent bg-accent-subtle px-1.5 py-0.5 rounded-[4px]"
                              >
                                +{entry.clickDelta}
                              </motion.span>
                            )}
                            <span className="inline-flex items-center gap-1 font-mono font-bold text-sm text-ink num">
                              <MousePointerClick className="h-3.5 w-3.5 text-accent" />
                              {entry.clicks.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            </LayoutGroup>
          )}
        </div>
      </section>
    </MotionConfig>
  )
}
