'use client'

import { useState } from 'react'
import { Pause, Pencil, Play } from 'lucide-react'

export interface AdvertiserCampaign {
  id: string
  name: string
  destinationUrl: string
  description: string
  campaignType: string
  trafficRequirements: string
  targetCountry: string
  targetDevice: string
  cpmRate: number
  dailyBudget: number
  totalBudget: number
  spent: number
  spentToday: number
  remainingBudget: number
  impressions: number
  clicks: number
  status: string
  statusReason: string | null
  pausedBy: string | null
  startAt: string | null
  endAt: string | null
  createdAt: string
}

export const TYPE_LABEL: Record<string, string> = {
  WEBSITE_TRAFFIC: 'Website traffic',
  APP_INSTALL: 'App install',
  LEAD_GENERATION: 'Lead generation',
  BRAND_AWARENESS: 'Brand awareness',
}
export const DEVICE_LABEL: Record<string, string> = { ALL: 'All devices', ANDROID: 'Android', IOS: 'iOS', DESKTOP: 'Desktop' }

const STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'Pending approval', cls: 'badge badge-warning' },
  APPROVED: { label: 'Approved', cls: 'badge badge-info' },
  ACTIVE: { label: 'Active', cls: 'badge badge-success' },
  PAUSED: { label: 'Paused', cls: 'badge' },
  REJECTED: { label: 'Rejected', cls: 'badge badge-error' },
  COMPLETED: { label: 'Completed', cls: 'badge' },
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: 'badge' }
  return <span className={s.cls}>{s.label}</span>
}

export const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n) < 1 && n !== 0 ? 4 : 2 })}`

/** Campaign management table shared by the advertiser dashboard and campaigns page. */
export default function AdvertiserCampaignList({
  campaigns,
  onChanged,
  onEdit,
}: {
  campaigns: AdvertiserCampaign[]
  onChanged: () => void
  onEdit?: (c: AdvertiserCampaign) => void
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  const act = async (id: string, action: 'pause' | 'resume') => {
    setBusy(id)
    setError('')
    try {
      const res = await fetch(`/api/advertiser/campaigns/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Action failed')
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  if (campaigns.length === 0) {
    return <p className="p-6 text-center text-sm text-ink-2">No campaigns yet. Create your first campaign to start buying traffic.</p>
  }

  return (
    <div>
      {error && <p className="m-4 rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</p>}
      <div className="overflow-x-auto">
        <table className="table min-w-[900px]">
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Status</th>
              <th scope="col" className="num">CPM</th>
              <th scope="col" className="num">Daily budget</th>
              <th scope="col" className="num">Spent / total</th>
              <th scope="col" className="num">Impressions</th>
              <th scope="col" className="num">Clicks</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => {
              const canPause = c.status === 'ACTIVE'
              const canResume = (c.status === 'PAUSED' || c.status === 'APPROVED') && c.pausedBy !== 'ADMIN'
              return (
                <tr key={c.id}>
                  <td className="max-w-[260px]">
                    <p className="truncate font-semibold" title={c.name}>
                      {c.name}
                    </p>
                    <p className="truncate text-xs text-ink-2">
                      {TYPE_LABEL[c.campaignType] ?? c.campaignType} · {c.targetCountry === 'ALL' ? 'All countries' : c.targetCountry} ·{' '}
                      {DEVICE_LABEL[c.targetDevice] ?? c.targetDevice}
                    </p>
                  </td>
                  <td className="max-w-[220px]">
                    <StatusBadge status={c.status} />
                    {(c.startAt || c.endAt) && (
                      <p className="mt-1 text-xs text-ink-2">
                        {c.startAt ? new Date(c.startAt).toLocaleString('en-IN') : 'Now'} to {c.endAt ? new Date(c.endAt).toLocaleString('en-IN') : 'no end date'}
                      </p>
                    )}
                    {c.statusReason && <p className="mt-1 text-xs text-ink-2">{c.statusReason}</p>}
                  </td>
                  <td className="num">{money(c.cpmRate)}</td>
                  <td className="num">
                    {money(c.dailyBudget)}
                    <p className="text-xs text-ink-2">today {money(c.spentToday)}</p>
                  </td>
                  <td className="num">
                    {money(c.spent)} / {money(c.totalBudget)}
                    <p className="text-xs text-ink-2">{money(c.remainingBudget)} left</p>
                  </td>
                  <td className="num">{c.impressions.toLocaleString()}</td>
                  <td className="num">{c.clicks.toLocaleString()}</td>
                  <td>
                    <div className="flex gap-2">
                      {canPause && (
                        <button className="btn btn-secondary btn-sm" disabled={busy === c.id} onClick={() => act(c.id, 'pause')}>
                          <Pause className="h-3.5 w-3.5" aria-hidden /> Pause
                        </button>
                      )}
                      {canResume && (
                        <button className="btn btn-primary btn-sm" disabled={busy === c.id} onClick={() => act(c.id, 'resume')}>
                          <Play className="h-3.5 w-3.5" aria-hidden /> {c.status === 'APPROVED' ? 'Start' : 'Resume'}
                        </button>
                      )}
                      {onEdit && c.status !== 'COMPLETED' && (
                        <button className="btn btn-secondary btn-sm" onClick={() => onEdit(c)} aria-label={`Edit ${c.name}`}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
