'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { DEVICE_LABEL, StatusBadge, TYPE_LABEL, money } from '@/components/AdvertiserCampaignList'

interface Row {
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
  createdAt: string
  publisherLinks: number
  advertiser: { id: string; name: string; email: string; walletBalance: number; isActive: boolean }
}

const FILTERS = ['PENDING', 'ACTIVE', 'APPROVED', 'PAUSED', 'REJECTED', 'COMPLETED', 'ALL'] as const

export default function AdminCampaignsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('PENDING')
  const [rows, setRows] = useState<Row[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [reason, setReason] = useState<{ id: string; action: 'reject' | 'pause' | 'stop'; text: string } | null>(null)
  const [budget, setBudget] = useState<{ id: string; dailyBudget: string; totalBudget: string; cpmRate: string } | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/campaigns?status=${filter}`, { cache: 'no-store' })
    const json = await res.json()
    if (json.success) {
      setRows(json.data.campaigns)
      setCounts(json.data.counts)
    } else setMsg({ ok: false, text: json.error || 'Could not load campaigns' })
  }, [filter])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const act = async (body: Record<string, unknown>, ok: string) => {
    setMsg(null)
    const res = await fetch('/api/admin/campaigns', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const json = await res.json()
    if (!res.ok || !json.success) {
      setMsg({ ok: false, text: json.error || 'Action failed' })
      return
    }
    setMsg({ ok: true, text: ok })
    setReason(null)
    setBudget(null)
    await load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Campaigns</h1>
          <p className="mt-1 text-sm text-ink-2">Review new campaigns before they run, and control live delivery and budgets.</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => void load()} aria-label="Refresh">
          <RefreshCw className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div role="tablist" aria-label="Campaign status" className="flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`}
          >
            {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
            {f !== 'ALL' && <span className="num">({counts[f] ?? 0})</span>}
          </button>
        ))}
      </div>

      {msg && (
        <div role="status" className={`rounded-btn border p-3 text-sm ${msg.ok ? 'border-success/30 bg-success-subtle text-success' : 'border-error/30 bg-error-subtle text-error'}`}>
          {msg.text}
        </div>
      )}

      <section className="card overflow-x-auto">
        <table className="table min-w-[1100px]">
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Targeting</th>
              <th scope="col">Status</th>
              <th scope="col" className="num">CPM</th>
              <th scope="col" className="num">Daily / total</th>
              <th scope="col" className="num">Spent</th>
              <th scope="col" className="num">Clicks / impr.</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="align-top">
                <td className="max-w-[300px]">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs text-ink-2">
                    {c.advertiser.name} · {c.advertiser.email} · wallet {money(c.advertiser.walletBalance)}
                    {!c.advertiser.isActive && <span className="badge badge-error ml-1">Blocked</span>}
                  </p>
                  <a href={c.destinationUrl} target="_blank" rel="noopener noreferrer nofollow" className="block truncate font-mono text-xs text-accent hover:underline">
                    {c.destinationUrl}
                  </a>
                  {c.description && <p className="mt-1 text-xs text-ink-2">{c.description}</p>}
                  {c.trafficRequirements && <p className="mt-1 text-xs text-ink-2">Requirements: {c.trafficRequirements}</p>}
                </td>
                <td className="text-xs">
                  {TYPE_LABEL[c.campaignType] ?? c.campaignType}
                  <br />
                  {c.targetCountry === 'ALL' ? 'All countries' : c.targetCountry} · {DEVICE_LABEL[c.targetDevice] ?? c.targetDevice}
                  <br />
                  {c.publisherLinks} publisher link{c.publisherLinks === 1 ? '' : 's'}
                </td>
                <td className="max-w-[200px]">
                  <StatusBadge status={c.status} />
                  {c.statusReason && <p className="mt-1 text-xs text-ink-2">{c.statusReason}</p>}
                </td>
                <td className="num">{money(c.cpmRate)}</td>
                <td className="num">
                  {money(c.dailyBudget)} / {money(c.totalBudget)}
                </td>
                <td className="num">
                  {money(c.spent)}
                  <p className="text-xs text-ink-2">today {money(c.spentToday)}</p>
                </td>
                <td className="num">
                  {c.clicks.toLocaleString()} / {c.impressions.toLocaleString()}
                </td>
                <td className="min-w-[220px]">
                  {reason?.id === c.id ? (
                    <div className="space-y-1">
                      <input
                        className="field !min-h-9 text-sm"
                        placeholder={reason.action === 'reject' ? 'Reason (required)' : 'Reason (optional)'}
                        aria-label="Reason"
                        value={reason.text}
                        onChange={(e) => setReason({ ...reason, text: e.target.value })}
                      />
                      <div className="flex gap-1">
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => act({ id: c.id, action: reason.action, reason: reason.text || undefined }, `Campaign ${reason.action === 'stop' ? 'stopped' : reason.action === 'pause' ? 'paused' : 'rejected'}.`)}
                        >
                          Confirm {reason.action}
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => setReason(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : budget?.id === c.id ? (
                    <form
                      className="space-y-1"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void act(
                          {
                            id: c.id,
                            action: 'update_budget',
                            dailyBudget: Number(budget.dailyBudget),
                            totalBudget: Number(budget.totalBudget),
                            cpmRate: Number(budget.cpmRate),
                          },
                          'Budget updated.'
                        )
                      }}
                    >
                      {(['dailyBudget', 'totalBudget', 'cpmRate'] as const).map((k) => (
                        <label key={k} className="flex items-center gap-2 text-xs">
                          <span className="w-12 text-ink-2">{k === 'dailyBudget' ? 'Daily' : k === 'totalBudget' ? 'Total' : 'CPM'}</span>
                          <input
                            className="field num !min-h-8 text-sm"
                            type="number"
                            step={k === 'cpmRate' ? 0.1 : 0.01}
                            value={budget[k]}
                            onChange={(e) => setBudget({ ...budget, [k]: e.target.value })}
                          />
                        </label>
                      ))}
                      <div className="flex gap-1">
                        <button className="btn btn-primary btn-sm">Save</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBudget(null)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {c.status === 'PENDING' && (
                        <>
                          <button className="btn btn-primary btn-sm" onClick={() => act({ id: c.id, action: 'approve' }, 'Campaign approved.')}>
                            Approve
                          </button>
                          <button className="btn btn-secondary btn-sm" onClick={() => setReason({ id: c.id, action: 'reject', text: '' })}>
                            Reject
                          </button>
                        </>
                      )}
                      {(c.status === 'ACTIVE' || c.status === 'APPROVED') && (
                        <button className="btn btn-secondary btn-sm" onClick={() => setReason({ id: c.id, action: 'pause', text: '' })}>
                          Pause
                        </button>
                      )}
                      {(c.status === 'PAUSED' || c.status === 'APPROVED') && (
                        <button className="btn btn-primary btn-sm" onClick={() => act({ id: c.id, action: 'resume' }, 'Campaign resumed.')}>
                          Resume
                        </button>
                      )}
                      {c.status !== 'COMPLETED' && (
                        <>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() =>
                              setBudget({
                                id: c.id,
                                dailyBudget: String(c.dailyBudget),
                                totalBudget: String(c.totalBudget),
                                cpmRate: c.cpmRate.toFixed(2),
                              })
                            }
                          >
                            Budget
                          </button>
                          {c.status !== 'PENDING' && c.status !== 'REJECTED' && (
                            <button className="btn btn-secondary btn-sm" onClick={() => setReason({ id: c.id, action: 'stop', text: '' })}>
                              Stop
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-ink-2">
                  No campaigns in this view.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
