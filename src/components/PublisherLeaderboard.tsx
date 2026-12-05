'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'framer-motion'
import {
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Award,
  Crown,
  Flame,
  Link2,
  Medal,
  MousePointerClick,
  PartyPopper,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { fireChampionCannons, fireCheerPulse, fireRankUpBurst } from '@/lib/confetti'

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

function AnimatedNumber({ value, className = '' }: { value: number; className?: string }) {
  const prefersReduced = useReducedMotion()
  const motionVal = useMotionValue(value)
  const [display, setDisplay] = useState(value)
  const prevRef = useRef(value)

  useEffect(() => {
    const start = prevRef.current
    prevRef.current = value

    if (prefersReduced || start === value) {
      const id = requestAnimationFrame(() => setDisplay(value))
      return () => cancelAnimationFrame(id)
    }

    motionVal.set(start)
    const controls = animate(motionVal, value, {
      duration: 0.7,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        setDisplay(Math.round(latest))
      },
    })

    return () => controls.stop()
  }, [value, prefersReduced, motionVal])

  return <span className={`num ${className}`}>{display.toLocaleString()}</span>
}

function getPodiumOrderClass(rank: number): string {
  if (rank === 1) return 'order-1 md:order-2'
  if (rank === 2) return 'order-2 md:order-1'
  return 'order-3 md:order-3'
}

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
  const celebratedPeriodRef = useRef<string | null>(null)
  const overtakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const initialConfettiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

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
        const isFirstRunForPeriod = periodChanged || prevRanksRef.current.size === 0
        prevPeriodRef.current = targetPeriod

        const prevRanks = periodChanged ? new Map<string, number>() : prevRanksRef.current
        const prevClicks = periodChanged ? new Map<string, number>() : prevClicksRef.current

        let promotedName: string | null = null
        let promotedRank = 0
        let mePromoted: { rank: number; rankDelta: number } | null = null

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

          if (justOvertaken && entry.isMe) {
            mePromoted = { rank: entry.rank, rankDelta }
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

        // Celebrate initial Top-3 standing once per period open on full leaderboard
        if (!compact && isFirstRunForPeriod && payload.mySummary && payload.mySummary.rank <= 3) {
          const celebrationKey = `${targetPeriod}:${payload.mySummary.key}:${payload.mySummary.rank}`
          if (celebratedPeriodRef.current !== celebrationKey) {
            celebratedPeriodRef.current = celebrationKey
            if (initialConfettiTimerRef.current) clearTimeout(initialConfettiTimerRef.current)
            const rank = payload.mySummary.rank
            initialConfettiTimerRef.current = setTimeout(() => {
              if (rank === 1) {
                fireChampionCannons()
              } else {
                fireRankUpBurst()
              }
            }, 260)
          }
        }

        // Celebrate live overtakes
        if (promotedName || mePromoted) {
          let bannerText = `Rank Shift: ${promotedName} moved up to #${promotedRank}`

          if (mePromoted !== null) {
            const mine = mePromoted as { rank: number; rankDelta: number }
            if (mine.rank === 1) {
              bannerText = 'You just claimed #1 on the live leaderboard!'
              fireChampionCannons()
            } else {
              bannerText = `You climbed +${mine.rankDelta} spot${mine.rankDelta === 1 ? '' : 's'} to #${mine.rank}!`
              fireRankUpBurst()
            }
          } else if (promotedRank === 1) {
            bannerText = `New #1 Champion: ${promotedName} took the top spot!`
            if (!compact) fireCheerPulse()
          } else if (promotedRank <= 3 && !compact) {
            bannerText = `Top-3 Shift: ${promotedName} surged into #${promotedRank}`
            fireCheerPulse()
          }

          setLastOvertakeText(bannerText)
          if (overtakeTimerRef.current) clearTimeout(overtakeTimerRef.current)
          overtakeTimerRef.current = setTimeout(() => {
            setEntries((cur) => cur.map((item) => ({ ...item, justOvertaken: false, rankDelta: 0, clickDelta: 0 })))
            setLastOvertakeText(null)
          }, 3800)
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
    return () => {
      active = false
    }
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
      if (initialConfettiTimerRef.current) clearTimeout(initialConfettiTimerRef.current)
    }
  }, [])

  const mySummary = data?.mySummary
  const leader = entries[0] ?? null
  const topThree = entries.slice(0, 3)
  const activePeriodLabel = PERIOD_OPTIONS.find((p) => p.value === period)?.label ?? 'Today (IST)'

  const aboveEntry =
    mySummary && mySummary.aboveRank ? entries.find((e) => e.rank === mySummary.aboveRank) ?? null : null
  const targetClicks = aboveEntry
    ? aboveEntry.clicks + 1
    : mySummary
    ? mySummary.clicks + mySummary.clicksToOvertakeAbove
    : 1
  const climbPct = mySummary
    ? mySummary.isTopRank
      ? 100
      : targetClicks > 0
      ? Math.min(96, Math.max(6, Math.round((mySummary.clicks / targetClicks) * 100)))
      : 6
    : 0
  const vsLeaderPct =
    mySummary && leader
      ? mySummary.isTopRank
        ? 100
        : Math.min(98, Math.max(4, Math.round((mySummary.clicks / Math.max(1, leader.clicks)) * 100)))
      : 0
  const clicksBehindLeader =
    mySummary && leader && !mySummary.isTopRank ? Math.max(1, leader.clicks - mySummary.clicks + 1) : 0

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
              Top traffic leaders rise live — push quality clicks to put your name at #1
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

        {/* Live Overtake Celebration Pill */}
        <AnimatePresence>
          {lastOvertakeText && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              className="px-4 py-2.5 rounded-btn border border-accent bg-accent-subtle text-accent text-xs sm:text-sm font-semibold flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Flame className="h-4 w-4 shrink-0 text-accent" />
                <span className="truncate">{lastOvertakeText}</span>
              </span>
              <button
                type="button"
                onClick={(e) => fireCheerPulse(e.currentTarget)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] bg-paper border border-accent-soft text-accent text-xs font-semibold hover:bg-accent hover:text-white transition shrink-0"
              >
                <PartyPopper className="h-3.5 w-3.5" />
                Cheer
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="p-3.5 rounded-btn bg-error-subtle border border-error/30 text-error text-xs sm:text-sm">
            {error}
          </div>
        )}

        {/* Full Mode: Ledger Charcoal #1 Champion Spotlight Banner */}
        {!compact && !loading && leader && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="bg-charcoal text-white border border-charcoal-2 rounded-card p-5 sm:p-6"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              {/* Left: #1 Holder */}
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <motion.div
                  whileHover={{ rotate: [-2, 3, 0], scale: 1.04 }}
                  transition={{ duration: 0.35 }}
                  className="h-14 w-14 rounded-card bg-accent text-white flex flex-col items-center justify-center shrink-0 border border-accent-soft/40"
                >
                  <Crown className="h-5 w-5 text-[#F59E0B]" />
                  <span className="text-xs font-bold num leading-none mt-0.5">#01</span>
                </motion.div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-charcoal-2 border border-rule-dark text-accent-soft text-xs font-semibold">
                      Top Leader · {activePeriodLabel}
                    </span>
                    {leader.isMe && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] bg-accent-soft text-charcoal text-xs font-bold">
                        Your Crown
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-baseline gap-3 flex-wrap">
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight truncate">
                      {leader.displayName}
                    </h3>
                    <span className="text-xl sm:text-2xl font-bold text-accent-soft num">
                      <AnimatedNumber value={leader.clicks} />{' '}
                      <span className="text-xs font-medium text-on-dark-2">clicks</span>
                    </span>
                  </div>

                  <p className="text-xs text-on-dark-2 mt-1 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="h-3.5 w-3.5 text-accent-soft" />
                      {leader.activeLinks} active link{leader.activeLinks === 1 ? '' : 's'}
                    </span>
                    <span>·</span>
                    <span>
                      {leader.isMe
                        ? 'Your name leads the entire Ads2Pub network right now'
                        : 'Setting the pace at the #1 spot on Ads2Pub'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Right: Aspirational Progress + Confetti Controls */}
              <div className="lg:w-[340px] shrink-0 pt-4 lg:pt-0 lg:pl-5 border-t lg:border-t-0 lg:border-l border-rule-dark space-y-3">
                {!leader.isMe && mySummary ? (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <span className="text-on-dark-2">Your race to #1</span>
                      <span className="font-semibold text-accent-soft num">
                        {clicksBehindLeader.toLocaleString()} clicks to take #1
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-charcoal-2 overflow-hidden border border-rule-dark">
                      <motion.div
                        className="h-full rounded-full bg-accent-soft"
                        initial={{ width: 0 }}
                        animate={{ width: `${vsLeaderPct}%` }}
                        transition={{ type: 'spring', stiffness: 220, damping: 28 }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-on-dark-2 leading-relaxed">
                    Every valid click updates live every 8 seconds. Keep your best links active to stay on top.
                  </p>
                )}

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      if (leader.isMe) {
                        fireChampionCannons()
                      } else {
                        fireCheerPulse(e.currentTarget)
                      }
                    }}
                    className="btn-inverse btn-sm inline-flex items-center gap-1.5 rounded-btn font-semibold px-3 py-2 text-xs transition"
                  >
                    <PartyPopper className="h-3.5 w-3.5" />
                    {leader.isMe ? 'Celebrate #1' : 'Cheer Leader'}
                  </button>

                  {!leader.isMe && (
                    <Link
                      href="/publisher/links"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-btn bg-charcoal-2 hover:bg-rule-dark border border-rule-dark text-white text-xs font-semibold transition"
                    >
                      Grow My Traffic
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Personal Standing & Next-Rank Progress Strip */}
        {!loading && mySummary && (
          <div className="bg-paper border border-rule rounded-card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <motion.div
                  key={mySummary.rank}
                  initial={{ scale: 0.85, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                  className={`h-10 w-10 rounded-btn flex items-center justify-center font-bold text-sm num shrink-0 border ${
                    mySummary.isTopRank
                      ? 'bg-charcoal text-white border-charcoal'
                      : mySummary.rank <= 3
                      ? 'bg-accent text-white border-accent'
                      : 'bg-accent-subtle text-accent border-accent-soft'
                  }`}
                >
                  #{mySummary.rank}
                </motion.div>
                <div className="min-w-0">
                  <p className="text-xs text-ink-2 font-medium">
                    Your Standing ({activePeriodLabel})
                  </p>
                  <p className="text-sm font-bold text-ink truncate">
                    {mySummary.isTopRank
                      ? 'Leading the board cleanly at #1'
                      : `${mySummary.clicksToOvertakeAbove.toLocaleString()} click${mySummary.clicksToOvertakeAbove === 1 ? '' : 's'} to overtake #${mySummary.aboveRank} (${mySummary.aboveName})`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm shrink-0 flex-wrap">
                <div>
                  <span className="text-muted block text-xs">Your Traffic</span>
                  <span className="font-bold text-ink num">
                    <AnimatedNumber value={mySummary.clicks} /> clicks
                  </span>
                </div>
                <div className="h-7 w-px bg-rule hidden sm:block" />
                <div>
                  <span className="text-muted block text-xs">Active Pool</span>
                  <span className="font-semibold text-ink-2 num">{mySummary.totalPublishers} pubs</span>
                </div>
                {mySummary.rank <= 3 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      if (mySummary.rank === 1) {
                        fireChampionCannons()
                      } else {
                        fireCheerPulse(e.currentTarget)
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-btn bg-accent-subtle border border-accent-soft text-accent hover:bg-accent hover:text-white text-xs font-semibold transition"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Celebrate
                  </button>
                )}
              </div>
            </div>

            {!mySummary.isTopRank && (
              <div className="pt-1">
                <div className="flex items-center justify-between text-xs text-ink-2 mb-1 gap-2">
                  <span>Progress to overtake #{mySummary.aboveRank}</span>
                  <span className="font-semibold text-accent num">{climbPct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-paper-3 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-accent"
                    initial={false}
                    animate={{ width: `${climbPct}%` }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Full Mode: Olympic Top-3 Podium Stage (#2 Left | #1 Center Charcoal | #3 Right) */}
        {!compact && !loading && topThree.length > 0 && (
          <LayoutGroup id="podium-grid">
            <div className="grid grid-cols-1 md:grid-cols-3 md:items-end gap-3.5">
              {topThree.map((entry) => {
                const isFirst = entry.rank === 1
                const isSecond = entry.rank === 2
                return (
                  <motion.div
                    key={entry.key}
                    layout
                    whileHover={{ y: -3 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className={`${getPodiumOrderClass(entry.rank)} rounded-card border transition-colors ${
                      isFirst
                        ? `bg-charcoal text-white p-5 ${
                            entry.justOvertaken ? 'border-accent-soft ring-2 ring-accent-soft/40' : 'border-charcoal-2'
                          }`
                        : entry.justOvertaken
                        ? 'border-accent bg-accent-subtle/70 p-4'
                        : entry.isMe
                        ? 'border-accent-soft bg-accent-subtle/40 p-4'
                        : isSecond
                        ? 'border-accent-soft/80 bg-paper p-4'
                        : 'border-rule bg-paper p-4'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] text-xs font-bold num ${
                          isFirst
                            ? 'bg-accent text-white'
                            : isSecond
                            ? 'bg-accent-subtle text-accent border border-accent-soft'
                            : 'bg-paper-2 text-ink-2 border border-rule'
                        }`}
                      >
                        {isFirst ? (
                          <Crown className="h-3.5 w-3.5 text-[#F59E0B]" />
                        ) : isSecond ? (
                          <Award className="h-3.5 w-3.5 text-accent" />
                        ) : (
                          <Medal className="h-3.5 w-3.5 text-warning" />
                        )}
                        #{String(entry.rank).padStart(2, '0')}
                        {isFirst ? ' · Leader' : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {entry.justOvertaken && (
                          <motion.span
                            initial={{ scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className={`inline-flex items-center gap-0.5 text-xs font-bold px-1.5 py-0.5 rounded-[4px] ${
                              isFirst
                                ? 'bg-accent-soft text-charcoal'
                                : 'bg-success-subtle text-success'
                            }`}
                          >
                            <ArrowUp className="h-3 w-3" />+{entry.rankDelta}
                          </motion.span>
                        )}
                        {entry.isMe && (
                          <span
                            className={
                              isFirst
                                ? 'inline-flex items-center h-6 px-2 rounded-[4px] text-xs font-bold bg-accent-soft text-charcoal'
                                : 'badge badge-brand'
                            }
                          >
                            You
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-10 w-10 rounded-btn flex items-center justify-center text-xs font-bold shrink-0 ${
                          isFirst
                            ? 'bg-charcoal-2 text-accent-soft border border-rule-dark'
                            : isSecond
                            ? 'bg-accent text-white'
                            : 'bg-paper-2 text-ink border border-rule'
                        }`}
                      >
                        {entry.initials}
                      </div>
                      <div className="min-w-0">
                        <p className={`font-bold text-sm truncate ${isFirst ? 'text-white' : 'text-ink'}`}>
                          {entry.displayName}
                        </p>
                        <p className={`text-xs flex items-center gap-1 ${isFirst ? 'text-on-dark-2' : 'text-muted'}`}>
                          <Link2 className="h-3 w-3" />
                          {entry.activeLinks} active link{entry.activeLinks === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`mt-3.5 pt-3 border-t flex items-baseline justify-between gap-2 ${
                        isFirst ? 'border-rule-dark' : 'border-rule'
                      }`}
                    >
                      <span className={`text-xs ${isFirst ? 'text-on-dark-2' : 'text-ink-2'}`}>
                        Verified Traffic
                      </span>
                      <span
                        className={`font-bold text-lg num ${isFirst ? 'text-accent-soft' : 'text-ink'}`}
                      >
                        <AnimatedNumber value={entry.clicks} />
                      </span>
                    </div>

                    {/* Visual stage height indicator on Center #1 */}
                    {isFirst && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-on-dark-2">
                        <span>Pace Benchmark</span>
                        <span className="text-accent-soft font-semibold num">100%</span>
                      </div>
                    )}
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
                  {entries.map((entry, idx) => {
                    const isTop = entry.rank === 1
                    const isUp = entry.rankDelta > 0
                    const isDown = entry.rankDelta < 0
                    return (
                      <motion.li
                        key={entry.key}
                        layout="position"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          backgroundColor: isUp
                            ? 'rgba(234, 244, 238, 0.96)'
                            : entry.isMe
                            ? 'rgba(234, 244, 238, 0.45)'
                            : '#FFFFFF',
                        }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{
                          layout: { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 },
                          opacity: { duration: 0.22, delay: Math.min(idx * 0.025, 0.2) },
                          backgroundColor: { duration: 0.4 },
                        }}
                        className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4"
                      >
                        {/* Left: Rank + Name + Badges */}
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            className={`w-8 h-7 rounded-[4px] inline-flex items-center justify-center text-xs font-bold num shrink-0 ${
                              isTop
                                ? 'bg-charcoal text-white'
                                : entry.rank <= 3
                                ? 'bg-accent text-white'
                                : 'bg-paper-2 text-ink-2 border border-rule'
                            }`}
                          >
                            {isTop ? (
                              <Crown className="h-3.5 w-3.5 text-[#F59E0B]" />
                            ) : (
                              String(entry.rank).padStart(2, '0')
                            )}
                          </span>

                          <div
                            className={`h-8 w-8 rounded-btn border flex items-center justify-center text-xs font-bold shrink-0 ${
                              isTop
                                ? 'bg-charcoal text-accent-soft border-charcoal'
                                : entry.isMe
                                ? 'bg-accent text-white border-accent'
                                : 'bg-paper-2 border-rule text-ink'
                            }`}
                          >
                            {entry.initials}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-sm text-ink truncate">
                                {entry.displayName}
                              </span>
                              {isTop && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-[4px] bg-warning-subtle text-warning text-xs font-semibold">
                                  #1
                                </span>
                              )}
                              {entry.isMe && (
                                <span className="badge badge-brand h-5 text-xs">You</span>
                              )}
                              {isUp && (
                                <motion.span
                                  initial={{ scale: 0.75, opacity: 0 }}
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
                                className={`h-full rounded-full ${
                                  isTop || entry.isMe ? 'bg-accent' : 'bg-ink-2/60'
                                }`}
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
                                initial={{ opacity: 0, y: 4, scale: 0.9 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                className="text-xs font-bold text-accent bg-accent-subtle px-1.5 py-0.5 rounded-[4px] num"
                              >
                                +{entry.clickDelta}
                              </motion.span>
                            )}
                            <span className="inline-flex items-center gap-1 font-bold text-sm text-ink num">
                              <MousePointerClick className="h-3.5 w-3.5 text-accent" />
                              <AnimatedNumber value={entry.clicks} />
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
