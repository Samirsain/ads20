'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus, RefreshCw, Wallet } from 'lucide-react'
import AdvertiserCampaignList, { type AdvertiserCampaign, money } from '@/components/AdvertiserCampaignList'

interface Stats {
  totalDeposit: number
  availableBalance: number
  totalCampaigns: number
  activeCampaigns: number
  pendingCampaigns: number
  totalClicks: number
  totalImpressions: number
  totalSpent: number
  remainingBudget: number
  pendingDeposits: number
}

export default function AdvertiserDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [name, setName] = useState('')
  const [campaigns, setCampaigns] = useState<AdvertiserCampaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/advertiser/dashboard', { cache: 'no-store' })
      if (res.status === 401) {
        window.location.href = '/advertiser/login'
        return
      }
      const json = await res.json()
      if (!json.success) throw new Error(json.error || 'Could not load dashboard')
      setStats(json.data.stats)
      setCampaigns(json.data.campaigns)
      setName(json.data.advertiser.companyName || json.data.advertiser.name)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const cards: Array<[string, string, string?]> = stats
    ? [
        ['Total deposit', money(stats.totalDeposit), stats.pendingDeposits > 0 ? `${money(stats.pendingDeposits)} awaiting verification` : undefined],
        ['Available balance', money(stats.availableBalance)],
        ['Total campaigns', stats.totalCampaigns.toLocaleString(), stats.pendingCampaigns ? `${stats.pendingCampaigns} pending approval` : undefined],
        ['Active campaigns', stats.activeCampaigns.toLocaleString()],
        ['Total clicks', stats.totalClicks.toLocaleString(), 'Valid visits billed at your CPM'],
        ['Total impressions', stats.totalImpressions.toLocaleString(), 'All visits delivered to your site'],
        ['Total spent', money(stats.totalSpent)],
        ['Remaining budget', money(stats.remainingBudget), 'Across campaigns that can still run'],
      ]
    : []

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight text-ink sm:text-3xl">{name || 'Advertiser Dashboard'}</h1>
          <p className="mt-1 text-sm text-ink-2">Campaigns, budgets and wallet at a glance. All amounts in USD.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary btn-sm" onClick={() => void load()} disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          </button>
          <Link href="/advertiser/wallet" className="btn btn-secondary btn-sm">
            <Wallet className="h-4 w-4" aria-hidden /> Add funds
          </Link>
          <Link href="/advertiser/campaigns?new=1" className="btn btn-primary btn-sm">
            <Plus className="h-4 w-4" aria-hidden /> New campaign
          </Link>
        </div>
      </div>

      {error && <div className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</div>}

      {stats ? (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map(([label, value, hint]) => (
            <div key={label} className="card p-4">
              <dt className="text-xs font-medium text-ink-2">{label}</dt>
              <dd className="num mt-1 text-xl font-bold text-ink sm:text-2xl">{value}</dd>
              {hint && <dd className="mt-1 text-xs text-ink-2">{hint}</dd>}
            </div>
          ))}
        </dl>
      ) : (
        <div className="h-40 animate-pulse rounded-card bg-paper-3" />
      )}

      <section className="card" aria-labelledby="cm">
        <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
          <h2 id="cm" className="text-base font-bold text-ink">
            Campaign management
          </h2>
          <Link href="/advertiser/campaigns" className="text-sm font-semibold text-accent hover:underline">
            Edit budgets & details
          </Link>
        </div>
        <AdvertiserCampaignList campaigns={campaigns} onChanged={() => void load()} />
      </section>
    </div>
  )
}
