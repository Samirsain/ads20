'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import LeaderboardSnapshot from '@/components/LeaderboardSnapshot'
import { RefreshCw, Link2, ArrowRight, CalendarClock, ArrowUpRight } from 'lucide-react'

interface TrackingLink {
  id: string
  name?: string
  uniqueCode: string
  targetUrl: string
  linkType: string
  clicks: number
  createdAt: string
}

interface RecentPayout {
  id: string
  amount: string
  network: string
  status: string
  txReference: string | null
  requestedAt: string
}

interface PayoutWindow {
  active: boolean
  timezone: string
  today: string
  nextBatchDate: string
  currentIstTime: string
  windowLabel: string
}

interface DailyPoint {
  date: string
  clicks: number
  earnings: number
}

interface DashboardData {
  timezone: string
  todayDate: string
  yesterdayDate: string
  walletBalance: string
  availableBalance: number
  pendingPayment: number
  totalPaid: number
  todayClicks: number
  todayValidClicks: number
  todayEarnings: number
  yesterdayEarnings: number
  yesterdaySettlementStatus: string
  totalEarnings: number
  totalActiveLinks: number
  minWithdrawal: number
  canWithdraw: boolean
  shortfallToMin: number
  payoutWindow: PayoutWindow
  totalImpressions: number
  currentCpm: number
  topLink: TrackingLink | null
  recentPayouts: RecentPayout[]
  dailySeries?: DailyPoint[]
  publisherId: string
  referralCount: number
  registrationProgress: { total: number; pending: number; verified: number; rewards: number }
}

function settlementLabel(status: string) {
  switch (status) {
    case 'SETTLED':
    case 'LEGACY_SETTLED':
      return { text: 'Settled', cls: 'badge-success' }
    case 'CREDITED':
      return { text: 'Credited to wallet', cls: 'badge-success' }
    case 'PENDING_SETTLEMENT':
      return { text: 'Pending settlement', cls: 'badge-warning' }
    case 'EXCEPTION':
      return { text: 'Under review', cls: 'badge-error' }
    default:
      return { text: 'No activity', cls: '' }
  }
}

const money = (n: number, digits = 2) => `$${n.toFixed(digits)}`
const count = (n: number) => n.toLocaleString('en-US')

export default function PublisherDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    const res = await fetch('/api/publisher/dashboard')
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.error || 'Failed to fetch publisher statistics')
    return json.data as DashboardData
  }, [])

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await loadDashboard())
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [loadDashboard])

  useEffect(() => {
    let active = true
    loadDashboard()
      .then((d) => { if (active) setData(d) })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Something went wrong') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadDashboard])

  const minW = data?.minWithdrawal ?? 15
  const avail = data?.availableBalance ?? 0
  const progressPct = Math.min(100, Math.round((avail / minW) * 100))
  const yBadge = settlementLabel(data?.yesterdaySettlementStatus ?? 'NONE')
  const series = data?.dailySeries ?? []
  const maxChartClicks = Math.max(1, ...series.map((s) => s.clicks))

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">Dashboard</h1>
          <p className="mt-1 text-sm text-ink-2">Traffic, earnings and payouts in IST. Registration rewards reach your wallet after a verified game completion.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={fetchDashboard} disabled={loading} className="btn btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            Refresh
          </button>
          <Link href="/publisher/links" className="btn btn-secondary">
            <Link2 className="h-4 w-4" aria-hidden />
            My links
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-card border border-error/30 bg-error-subtle p-4 text-sm text-error">
          <span>{error}</span>
          <button type="button" onClick={fetchDashboard} className="shrink-0 font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {data?.registrationProgress && (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Referral registration progress">
          {[
            ['Referral registrations', count(data.registrationProgress.total)],
            ['Pending first game', count(data.registrationProgress.pending)],
            ['Valid registrations', count(data.registrationProgress.verified)],
            ['Registration rewards', money(data.registrationProgress.rewards)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-card border border-rule bg-paper p-4">
              <p className="text-xs text-ink-2">{label}</p>
              <p className="mt-2 text-xl font-semibold text-ink num">{value}</p>
            </div>
          ))}
        </section>
      )}

      {/* Balance and earnings */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section aria-labelledby="balance-heading" className="flex flex-col rounded-[20px] bg-accent p-6 text-accent-ink sm:p-7 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="balance-heading" className="text-sm font-medium text-accent-soft">Available balance</h2>
            {data?.payoutWindow && (
              <span className="inline-flex items-center gap-1.5 rounded-chip bg-accent-hover px-2 py-1 text-xs font-medium">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                {data.payoutWindow.active
                  ? `Payout window open · ${data.payoutWindow.currentIstTime} IST`
                  : `Next payout: ${data.payoutWindow.windowLabel}`}
              </span>
            )}
          </div>
          {loading ? (
            <span className="mt-3 block h-10 w-36 animate-pulse rounded-chip bg-accent-hover" />
          ) : (
            <p className="mt-2 font-display text-[2.5rem] font-semibold leading-none tracking-tight num">{money(avail)}</p>
          )}
          <p className="mt-3 text-sm text-accent-soft">
            {loading
              ? 'Checking settled balance…'
              : data?.canWithdraw
                ? 'Ready to withdraw.'
                : `${money(data?.shortfallToMin ?? minW)} more settled balance to reach the ${money(minW)} minimum.`}
          </p>
          <div
            role="progressbar"
            aria-label="Progress to minimum withdrawal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            className="mt-3 h-2 overflow-hidden rounded-full bg-accent-hover"
          >
            <div className="h-full rounded-full bg-accent-soft transition-[width] duration-500" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 lg:mt-auto lg:pt-6">
            <Link href="/publisher/withdraw" className="btn bg-paper text-accent hover:bg-accent-subtle">
              Withdraw
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <span className="text-xs text-accent-soft">Minimum {money(minW)} · paid 12–2 PM IST</span>
          </div>
        </section>

        <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-[20px] border border-rule bg-rule min-[420px]:grid-cols-2 lg:col-span-7">
          <Metric label="Today's earnings" value={money(data?.todayEarnings ?? 0, 4)} hint={`${data?.todayDate ?? 'Today'} IST · credited instantly`} loading={loading} />
          <Metric
            label="Yesterday's earnings"
            value={money(data?.yesterdayEarnings ?? 0, 4)}
            hint={`${data?.yesterdayDate ?? 'Yesterday'} IST`}
            badge={data ? yBadge : undefined}
            loading={loading}
          />
          <Metric label="Pending withdrawal" value={money(data?.pendingPayment ?? 0)} hint="Reserved in active requests" loading={loading} />
          <Metric label="Total earnings" value={money(data?.totalEarnings ?? 0)} hint={`Paid out ${money(data?.totalPaid ?? 0)}`} loading={loading} />
        </dl>
      </div>

      {/* Traffic */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-rule bg-rule md:grid-cols-4">
        <Metric label="Today's clicks" value={count(data?.todayClicks ?? 0)} hint={`${count(data?.todayValidClicks ?? 0)} valid`} loading={loading} />
        <Metric label="Total clicks" value={count(data?.totalImpressions ?? 0)} hint="All links, all time" loading={loading} />
        <Metric label="Active links" value={count(data?.totalActiveLinks ?? 0)} hint="Links receiving traffic" loading={loading} />
        <Metric label="eCPM today" value={money(data?.currentCpm ?? 0.5)} hint="Per 1,000 valid clicks" loading={loading} />
      </dl>

      {/* Last 7 days */}
      <section aria-labelledby="chart-heading" className="rounded-[20px] border border-rule bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="chart-heading" className="text-base font-semibold text-ink">Last 7 days</h2>
            <p className="mt-0.5 text-sm text-ink-2">Valid clicks per day, IST</p>
          </div>
          <Link href="/publisher/earnings" className="link-arrow text-sm">
            Earnings report
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 h-44 animate-pulse rounded-card bg-paper-3" />
        ) : series.length === 0 ? (
          <div className="mt-6 flex h-44 flex-col items-center justify-center gap-3 rounded-card bg-paper-2 text-center">
            <p className="text-sm text-ink-2">No clicks in the last 7 days. Share a link to start tracking.</p>
            <Link href="/publisher/links" className="btn btn-primary btn-sm">Create a link</Link>
          </div>
        ) : (
          <ol className="mt-6 flex h-48 items-end gap-2 border-b border-rule sm:gap-4" aria-label="Valid clicks per day">
            {series.map((pt, i) => {
              const last = i === series.length - 1
              const pct = pt.clicks === 0 ? 2 : Math.max(6, Math.round((pt.clicks / maxChartClicks) * 100))
              return (
                <li
                  key={pt.date}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                  title={`${pt.date}: ${pt.clicks} clicks · $${pt.earnings.toFixed(4)}`}
                >
                  <span className={`text-xs font-semibold num ${last ? 'text-accent' : 'text-ink-2'}`}>{count(pt.clicks)}</span>
                  <span
                    className={`block w-full max-w-[44px] rounded-t-[6px] transition-colors duration-[var(--dur-hover)] ${
                      last ? 'bg-accent' : 'bg-accent-soft group-hover:bg-accent-soft-hover'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="sr-only">{`${pt.date}: ${pt.clicks} clicks, $${pt.earnings.toFixed(4)}`}</span>
                </li>
              )
            })}
          </ol>
        )}
        {!loading && series.length > 0 && (
          <div className="mt-2 flex gap-2 sm:gap-4" aria-hidden>
            {series.map((pt, i) => (
              <span key={pt.date} className={`flex-1 text-center text-xs num ${i === series.length - 1 ? 'font-semibold text-ink' : 'text-muted'}`}>
                {i === series.length - 1 ? 'Today' : pt.date.slice(5)}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Leaderboard position, earnings, CPM and reward notification */}
      <LeaderboardSnapshot />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="toplink-heading" className="rounded-[20px] border border-rule bg-paper p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="toplink-heading" className="text-base font-semibold text-ink">Top link</h2>
            <Link href="/publisher/links" className="text-sm font-semibold text-accent hover:underline">Manage links</Link>
          </div>

          {loading ? (
            <div className="mt-5 space-y-3">
              <div className="skeleton h-5 w-2/3" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-8 w-24" />
            </div>
          ) : !data?.topLink ? (
            <div className="mt-5 flex flex-col items-start gap-3 rounded-card bg-paper-2 p-5">
              <p className="text-sm text-ink-2">You have no links yet. Create one, share it on your channels and it shows up here.</p>
              <Link href="/publisher/links" className="btn btn-primary btn-sm">Create your first link</Link>
            </div>
          ) : (
            <div className="mt-5">
              <Link href={`/publisher/links/${data.topLink.id}`} className="group inline-flex items-center gap-1 text-lg font-semibold text-ink hover:text-accent">
                {data.topLink.name || data.topLink.uniqueCode}
                <ArrowUpRight className="h-4 w-4 text-muted group-hover:text-accent" aria-hidden />
              </Link>
              <p className="mt-1 truncate text-sm text-ink-2">{data.topLink.targetUrl}</p>
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-rule pt-4">
                <div>
                  <dt className="text-xs text-ink-2">Total clicks</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-ink num">{count(data.topLink.clicks)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-2">Code</dt>
                  <dd className="mt-2 font-mono text-sm text-ink">{data.topLink.uniqueCode}</dd>
                </div>
              </dl>
            </div>
          )}
        </section>

        <section aria-labelledby="payments-heading" className="rounded-[20px] border border-rule bg-paper p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="payments-heading" className="text-base font-semibold text-ink">Payment history</h2>
            <Link href="/publisher/withdraw" className="text-sm font-semibold text-accent hover:underline">View all</Link>
          </div>

          {loading ? (
            <div className="mt-5 space-y-3">
              <div className="skeleton h-12 w-full" />
              <div className="skeleton h-12 w-full" />
            </div>
          ) : !data || data.recentPayouts.length === 0 ? (
            <p className="mt-5 rounded-card bg-paper-2 p-5 text-sm text-ink-2">
              No withdrawals yet. Once your settled balance reaches {money(minW)} you can request one.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-rule">
              {data.recentPayouts.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2">
                      <span className="font-display text-base font-semibold text-ink num">{money(Number(p.amount))}</span>
                      <span className="badge">{p.network}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {new Date(p.requestedAt).toLocaleDateString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                      {p.txReference ? (
                        <>
                          {' · Ref '}
                          <span className="font-mono">{p.txReference}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ReferralCard publisherId={data?.publisherId} count={data?.referralCount} />
    </div>
  )
}

const STATUS: Record<string, { text: string; cls: string }> = {
  PENDING: { text: 'Pending', cls: 'badge-warning' },
  APPROVED: { text: 'Approved', cls: 'badge-brand' },
  PROCESSING: { text: 'Processing', cls: 'badge-brand' },
  PAID: { text: 'Paid', cls: 'badge-success' },
  REJECTED: { text: 'Rejected', cls: 'badge-error' },
  UNCERTAIN: { text: 'Under review', cls: 'badge-warning' },
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { text: status, cls: '' }
  return <span className={`badge shrink-0 ${s.cls}`}>{s.text}</span>
}

function Metric({
  label,
  value,
  hint,
  loading,
  badge,
}: {
  label: string
  value: string
  hint: string
  loading: boolean
  badge?: { text: string; cls: string }
}) {
  return (
    <div className="flex flex-col bg-paper p-5">
      <dt className="text-xs font-medium text-ink-2">{label}</dt>
      <dd className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-ink num">
        {loading ? <span className="skeleton block h-7 w-24" /> : value}
      </dd>
      <dd className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="truncate">{hint}</span>
        {badge && <span className={`badge ${badge.cls}`}>{badge.text}</span>}
      </dd>
    </div>
  )
}

// Publisher-to-publisher referral link. Signups through it are recorded once, at registration.
function ReferralCard({ publisherId, count }: { publisherId?: string; count?: number }) {
  const [copied, setCopied] = useState(false)
  if (!publisherId) return null
  const link = `${window.location.origin}/publisher/register?ref=${publisherId}`
  return (
    <section aria-labelledby="referral-heading" className="rounded-card border border-rule bg-paper p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="referral-heading" className="font-semibold text-ink">Invite publishers</h2>
          <p className="mt-1 text-sm text-ink-2">
            Publishers who sign up with your link are tracked to you.{' '}
            <span className="font-semibold text-ink num">{count ?? 0}</span> signed up so far.
          </p>
          <p className="mt-2 truncate font-mono text-xs text-muted">{link}</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary shrink-0"
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            })
          }}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </section>
  )
}
