'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Users,
  MousePointerClick,
  ArrowRightLeft,
  Wallet,
  TrendingUp,
  Clock,
  Shield,
  RefreshCw,
  CalendarRange,
  CalendarClock,
  AlertTriangle,
} from 'lucide-react'

interface Stats {
  timezone: string
  today: string
  payoutWindow: { active: boolean; currentIstTime: string; windowLabel: string }
  totalPublishers: number
  totalTrafficUsers: number
  pubClicks: number
  trafficClicks: number
  totalClicks: number
  todayClicks: number
  todayEarned: number
  totalConversions: number
  totalPubEarned: number
  totalTrafficEarned: number
  pendingWithdrawals: number
  approvedWithdrawals: number
  totalAvailableBalances: number
  totalReservedBalances: number
  totalPaid: number
  unsettledHistoricalRecords: number
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadStats = useCallback(async () => {
    const res = await fetch('/api/admin/stats')
    const data = await res.json()
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch platform statistics')
    }
    return data.data as Stats
  }, [])

  const fetchStats = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setStats(await loadStats())
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [loadStats])

  useEffect(() => {
    let active = true
    loadStats()
      .then((d) => { if (active) setStats(d) })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Something went wrong') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadStats])

  return (
    <div className="space-y-6 lg:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight">Admin Dashboard</h1>
          <p className="text-ink-2 text-sm mt-1">
            Platform overview ({stats?.today ?? 'IST'}) · Daily payout window: {stats?.payoutWindow?.windowLabel ?? '12:00 PM – 2:00 PM IST'}
          </p>
        </div>
        <button
          onClick={fetchStats}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 rounded-btn bg-paper border border-rule text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50 text-sm font-medium self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Stats
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">{error}</div>
      )}

      {(stats?.unsettledHistoricalRecords ?? 0) > 0 && (
        <div className="p-4 rounded-card bg-warning-subtle border border-warning/30 text-warning text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
            <span>
              <strong>{stats?.unsettledHistoricalRecords}</strong> historical validated conversion(s) are pending next-day IST settlement.
            </span>
          </div>
          <Link
            href="/admin/settlement"
            className="px-4 py-2 rounded-btn bg-warning text-white text-xs font-semibold hover:bg-warning shrink-0 self-start sm:self-auto"
          >
            Open Settlement &amp; Payout Batch
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
        <StatCard
          title="Publishers"
          value={stats?.totalPublishers ?? 0}
          icon={Users}
          description="Registered publishers"
          border="border-accent/20"
          loading={loading}
        />
        <StatCard
          title="Traffic Users"
          value={stats?.totalTrafficUsers ?? 0}
          icon={Users}
          description="Traffic portal users"
          border="border-success/20"
          loading={loading}
        />
        <StatCard
          title="Today's Clicks (IST)"
          value={(stats?.todayClicks ?? 0).toLocaleString()}
          icon={MousePointerClick}
          description={`All time: ${(stats?.totalClicks ?? 0).toLocaleString()}`}
          border="border-warning/20"
          loading={loading}
        />
        <StatCard
          title="Today's Earnings (IST)"
          value={`$${Number(stats?.todayEarned ?? 0).toFixed(2)}`}
          icon={TrendingUp}
          description="Settles next calendar day"
          border="border-accent/20"
          loading={loading}
        />
        <StatCard
          title="Total Conversions"
          value={stats?.totalConversions ?? 0}
          icon={ArrowRightLeft}
          description="Attributed registrations"
          border="border-accent/20"
          loading={loading}
        />
        <StatCard
          title="Available Balances"
          value={`$${Number(stats?.totalAvailableBalances ?? 0).toFixed(2)}`}
          icon={Wallet}
          description={`Reserved: $${Number(stats?.totalReservedBalances ?? 0).toFixed(2)}`}
          border="border-accent/20"
          loading={loading}
        />
        <StatCard
          title="Pending / Approved"
          value={`${stats?.pendingWithdrawals ?? 0} / ${stats?.approvedWithdrawals ?? 0}`}
          icon={Clock}
          description="Awaiting approval / batch"
          border="border-error/20"
          loading={loading}
        />
        <StatCard
          title="Total Paid Out"
          value={`$${Number(stats?.totalPaid ?? 0).toFixed(2)}`}
          icon={Wallet}
          description="Confirmed payouts sent"
          border="border-success/20"
          loading={loading}
        />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/admin/reports"
          className="bg-paper border border-rule hover:border-accent-soft rounded-card p-5 flex items-start gap-3 transition"
        >
          <div className="p-2.5 rounded-btn bg-accent-subtle text-accent"><CalendarRange className="h-5 w-5" /></div>
          <div>
            <h3 className="font-bold text-ink text-sm">Date-Wise Traffic Reports</h3>
            <p className="text-xs text-ink-2 mt-1">Filter IST dates, review publisher totals &amp; safely archive cleared days.</p>
          </div>
        </Link>
        <Link
          href="/admin/settlement"
          className="bg-paper border border-rule hover:border-accent-soft rounded-card p-5 flex items-start gap-3 transition"
        >
          <div className="p-2.5 rounded-btn bg-accent-subtle text-accent"><CalendarClock className="h-5 w-5" /></div>
          <div>
            <h3 className="font-bold text-ink text-sm">Next-Day Settlement &amp; Batch</h3>
            <p className="text-xs text-ink-2 mt-1">Settle prior IST days and run daily 12–2 PM IST payout batches.</p>
          </div>
        </Link>
        <Link
          href="/admin/withdrawals"
          className="bg-paper border border-rule hover:border-accent-soft rounded-card p-5 flex items-start gap-3 transition"
        >
          <div className="p-2.5 rounded-btn bg-success-subtle text-success"><Wallet className="h-5 w-5" /></div>
          <div>
            <h3 className="font-bold text-ink text-sm">Manage Withdrawals</h3>
            <p className="text-xs text-ink-2 mt-1">Approve, mark Paid with TxRef, reject, or reconcile uncertain payouts.</p>
          </div>
        </Link>
      </div>

      <div className="bg-paper border border-rule rounded-card p-6">
        <h3 className="text-lg font-bold text-ink mb-2 flex items-center gap-2">
          <Shield className="h-5 w-5 text-accent" />
          System Information
        </h3>
        <p className="text-ink-2 text-sm leading-relaxed">
          Ads2Pub operates on Asia/Kolkata (IST) day boundaries with a $15.00 USD minimum withdrawal, next-day earnings settlement, and daily 12:00 PM–2:00 PM IST payout batch processing. Clearing historical traffic reports archives report visibility after SHA-256 backup verification while keeping financial ledgers and deduplication keys untouched.
        </p>
      </div>
    </div>
  )
}

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  border,
  loading,
}: {
  title: string
  value: string | number
  icon: React.ComponentType<{ className?: string }>
  description: string
  border: string
  loading: boolean
}) {
  return (
    <div className={`bg-paper border rounded-card p-5 transition duration-200 hover:shadow-card ${border}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-ink-2 text-xs font-semibold">{title}</p>
          {loading ? (
            <div className="h-8 w-20 bg-paper-3 rounded-btn animate-pulse mt-2" />
          ) : (
            <h4 className="text-xl sm:text-2xl font-bold text-ink tracking-tight mt-1 font-mono truncate">{value}</h4>
          )}
          <p className="text-muted text-xs font-medium mt-1.5 truncate">{description}</p>
        </div>
        <div className="p-2.5 bg-paper-2 border border-rule rounded-btn shrink-0">
          <Icon className="h-4 w-4 text-ink-2" />
        </div>
      </div>
    </div>
  )
}
