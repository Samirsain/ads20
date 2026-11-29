'use client'

import { useEffect, useState, useCallback, type ComponentType } from 'react'
import Link from 'next/link'
import {
  Wallet,
  MousePointerClick,
  Users,
  Target,
  TrendingUp,
  RefreshCw,
  Award,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  CreditCard,
} from 'lucide-react'

interface Earning {
  id: string
  externalUserId: string
  amount: string
  createdAt: string
  trafficLink: { uniqueCode: string; targetUrl: string }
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
  minWithdrawal: number
  canWithdraw: boolean
  shortfallToMin: number
  totalClicks: number
  uniqueClicks: number
  totalConversions: number
  totalEarned: number
  recentEarnings: Earning[]
  clicksLast7Days: { date: string; clicks: number }[]
}

export default function TrafficDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    const res = await fetch('/api/traffic/dashboard')
    const json = await res.json()
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Failed to fetch traffic statistics')
    }
    return json.data as DashboardData
  }, [])

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await loadDashboard()
      setData(next)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [loadDashboard])

  useEffect(() => {
    let active = true
    loadDashboard()
      .then((next) => { if (active) setData(next) })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadDashboard])

  const minW = data?.minWithdrawal ?? 15

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight">Traffic Dashboard</h1>
          <p className="text-ink-2 mt-1 text-sm">
            IST real-time performance, next-day settlement &amp; payout tracking
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/traffic/withdraw"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-btn bg-accent text-white hover:bg-accent-pressed text-sm font-semibold shadow-card transition"
          >
            <CreditCard className="h-4 w-4" />
            Withdraw
          </Link>
          <button
            onClick={() => void fetchDashboard()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-btn bg-paper border border-rule text-ink hover:text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50 text-sm font-medium"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Settlement & Payout Financial Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Available Balance"
          value={`$${Number(data?.availableBalance ?? data?.walletBalance ?? 0).toFixed(2)}`}
          subtext={
            data?.canWithdraw
              ? `Ready for payout (min $${minW.toFixed(2)})`
              : `$${Number(data?.shortfallToMin ?? minW).toFixed(2)} more to reach $${minW.toFixed(2)} min`
          }
          icon={Wallet}
          accent="border-accent-soft bg-accent-subtle text-accent"
          loading={loading}
        />
        <StatCard
          title="Today's Earnings (IST)"
          value={`$${Number(data?.todayEarnings ?? 0).toFixed(2)}`}
          subtext={`${data?.todayClicks ?? 0} clicks today · settles next day IST`}
          icon={Clock}
          accent="border-warning/30 bg-warning-subtle text-warning"
          loading={loading}
        />
        <StatCard
          title="Yesterday's Earnings"
          value={`$${Number(data?.yesterdayEarnings ?? 0).toFixed(2)}`}
          subtext={
            data?.yesterdaySettlementStatus === 'SETTLED'
              ? 'Settled to Available Balance'
              : 'Pending daily settlement'
          }
          icon={CheckCircle2}
          accent="border-success/30 bg-success-subtle text-success"
          loading={loading}
        />
        <StatCard
          title="Pending / Total Paid"
          value={`$${Number(data?.pendingPayment ?? 0).toFixed(2)}`}
          subtext={`Total Paid: $${Number(data?.totalPaid ?? 0).toFixed(2)} · Window 12–2 PM IST`}
          icon={TrendingUp}
          accent="border-accent-soft bg-accent-subtle text-accent"
          loading={loading}
        />
      </div>

      {/* Traffic Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Clicks"
          value={(data?.totalClicks ?? 0).toLocaleString()}
          icon={MousePointerClick}
          accent="border-rule bg-paper-2 text-ink"
          loading={loading}
        />
        <StatCard
          title="Unique Clicks"
          value={(data?.uniqueClicks ?? 0).toLocaleString()}
          icon={Users}
          accent="border-accent-soft bg-accent-subtle text-accent"
          loading={loading}
        />
        <StatCard
          title="Conversions"
          value={(data?.totalConversions ?? 0).toLocaleString()}
          icon={Target}
          accent="border-warning/30 bg-warning-subtle text-warning"
          loading={loading}
        />
        <StatCard
          title="Lifetime Earned"
          value={`$${Number(data?.totalEarned ?? 0).toFixed(2)}`}
          icon={Award}
          accent="border-success/30 bg-success-subtle text-success"
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Earnings */}
        <div className="bg-paper border border-rule rounded-card p-6 lg:col-span-2 space-y-4">
          <h3 className="text-lg font-bold text-ink flex items-center gap-2">
            <ArrowUpRight className="h-5 w-5 text-accent" />
            Recent Earnings
          </h3>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule text-ink-2 text-xs font-semibold">
                  <th className="px-4 py-3">External UID</th>
                  <th className="px-4 py-3">Link Code</th>
                  <th className="px-4 py-3">Reward</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-ink text-sm">
                {loading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-4 py-4" colSpan={4}><div className="h-4 bg-paper-3 rounded w-full" /></td>
                    </tr>
                  ))
                ) : !data || data.recentEarnings.length === 0 ? (
                  <tr><td className="px-4 py-8 text-center text-muted" colSpan={4}>No earnings recorded yet.</td></tr>
                ) : data.recentEarnings.map((e) => (
                  <tr key={e.id} className="hover:bg-paper-2 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{e.externalUserId}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono bg-paper-3 px-2 py-0.5 rounded border border-rule text-accent text-xs">{e.trafficLink.uniqueCode}</span>
                    </td>
                    <td className="px-4 py-3 font-medium text-success">${Number(e.amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-ink-2 text-xs">{new Date(e.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 bg-paper-3 animate-pulse rounded-btn" />
              ))
            ) : !data || data.recentEarnings.length === 0 ? (
              <p className="text-center text-muted py-6 text-sm">No earnings recorded yet.</p>
            ) : data.recentEarnings.map((e) => (
              <div key={e.id} className="bg-paper-2 border border-rule rounded-btn p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono bg-paper-3 border border-rule px-2 py-0.5 rounded text-accent text-xs">{e.trafficLink.uniqueCode}</span>
                    <span className="font-display font-semibold num text-success text-sm">${Number(e.amount).toFixed(2)}</span>
                  </div>
                  <p className="font-mono text-xs text-muted truncate">{e.externalUserId}</p>
                </div>
                <span className="text-muted text-xs shrink-0">{new Date(e.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 7 Days Performance Mini Chart/Stats */}
        <div className="bg-paper border border-rule rounded-card p-6 space-y-6">
          <h3 className="text-lg font-bold text-ink flex items-center gap-2">
            <Award className="h-5 w-5 text-accent" />
            7 Days Activity
          </h3>

          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-paper-3 rounded w-full" />
            </div>
          ) : !data || data.clicksLast7Days.length === 0 ? (
            <div className="text-muted text-center py-8">
              No activity in the last 7 days.
            </div>
          ) : (
            <div className="space-y-3">
              {data.clicksLast7Days.map((day) => (
                <div key={day.date} className="flex items-center justify-between bg-paper-2 border border-rule p-3 rounded-btn">
                  <span className="text-ink-2 text-sm">{day.date}</span>
                  <span className="text-accent font-bold bg-accent-subtle px-2 py-0.5 rounded">
                    {day.clicks} clicks
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

interface StatCardProps {
  title: string
  value: string | number
  subtext?: string
  icon: ComponentType<{ className?: string }>
  accent: string
  loading: boolean
}

function StatCard({ title, value, subtext, icon: Icon, accent, loading }: StatCardProps) {
  return (
    <div className="bg-paper border border-rule rounded-card p-5 transition-colors hover:border-rule-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-ink-2 text-xs font-semibold">{title}</p>
          {loading ? (
            <div className="h-8 w-20 bg-paper-3 rounded-btn animate-pulse mt-2" />
          ) : (
            <h4 className="text-xl lg:text-2xl font-display font-semibold num tabular-nums text-ink tracking-tight mt-1 truncate">
              {value}
            </h4>
          )}
          {subtext && !loading && (
            <p className="text-xs text-ink-2 mt-1.5 leading-snug">{subtext}</p>
          )}
        </div>
        <div className={`p-2.5 border rounded-btn shrink-0 ${accent}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  )
}
