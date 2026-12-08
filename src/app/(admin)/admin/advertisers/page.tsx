'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, RefreshCw, Search, X } from 'lucide-react'
import { StatusBadge, money } from '@/components/AdvertiserCampaignList'

interface Advertiser {
  id: string
  name: string
  email: string
  companyName: string | null
  phone: string | null
  walletBalance: number
  totalDeposited: number
  totalSpent: number
  isActive: boolean
  campaigns: number
  activeCampaigns: number
  pendingDeposits: number
  createdAt: string
}
interface Deposit {
  id: string
  advertiserId: string
  advertiserName: string
  advertiserEmail: string
  amount: number
  method: string
  reference: string
  status: string
  note: string | null
  reviewNote: string | null
  createdAt: string
  reviewedAt: string | null
}
interface Detail {
  advertiser: Advertiser
  campaigns: Array<{ id: string; name: string; status: string; spent: number; totalBudget: number; clicks: number; impressions: number; createdAt: string }>
  transactions: Array<{ id: string; type: string; direction: string; amount: number; status: string; method: string | null; reference: string | null; balanceAfter: number | null; note: string | null; reviewNote: string | null; createdAt: string }>
}

async function call(path: string, method: string, body?: unknown) {
  const res = await fetch(path, {
    method,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.error || 'Request failed')
  return json.data
}

const ist = (d: string) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })

export default function AdminAdvertisersPage() {
  const [advertisers, setAdvertisers] = useState<Advertiser[]>([])
  const [deposits, setDeposits] = useState<Deposit[]>([])
  const [depositFilter, setDepositFilter] = useState('PENDING')
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [rejecting, setRejecting] = useState<{ id: string; note: string } | null>(null)
  const [adjust, setAdjust] = useState({ direction: 'CREDIT', amount: '', reason: '' })
  const [newPassword, setNewPassword] = useState('')
  const [settings, setSettings] = useState({ share: '70', instructions: '' })

  const load = useCallback(async () => {
    try {
      const [a, d] = await Promise.all([
        call(`/api/admin/advertisers${q ? `?q=${encodeURIComponent(q)}` : ''}`, 'GET'),
        call(`/api/admin/advertisers/deposits?status=${depositFilter}`, 'GET'),
      ])
      setAdvertisers(a.advertisers)
      setDeposits(d.deposits)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load' })
    }
  }, [q, depositFilter])

  const openDetail = useCallback(async (id: string) => {
    try {
      setDetail(await call(`/api/admin/advertisers/${id}`, 'GET'))
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load advertiser' })
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  useEffect(() => {
    call('/api/admin/config', 'GET')
      .then((c: Record<string, string>) =>
        setSettings({ share: c.campaign_publisher_share ?? '70', instructions: c.advertiser_payment_instructions ?? '' })
      )
      .catch(() => {})
  }, [])

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null)
    try {
      await fn()
      setMsg({ ok: true, text: ok })
      await load()
      if (detail) await openDetail(detail.advertiser.id)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Action failed' })
    }
  }

  const review = (id: string, action: 'approve' | 'reject', note?: string) =>
    run(() => call('/api/admin/advertisers/deposits', 'PATCH', { id, action, note }), action === 'approve' ? 'Deposit approved and wallet credited.' : 'Deposit rejected.').then(() =>
      setRejecting(null)
    )

  const saveSettings = () =>
    run(async () => {
      await call('/api/admin/config', 'POST', { key: 'campaign_publisher_share', value: settings.share.trim() })
      if (settings.instructions.trim()) {
        await call('/api/admin/config', 'POST', { key: 'advertiser_payment_instructions', value: settings.instructions })
      }
    }, 'Advertiser settings saved.')

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Advertisers</h1>
          <p className="mt-1 text-sm text-ink-2">Accounts, deposit verification and wallets. Every action is written to the audit log.</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => void load()} aria-label="Refresh">
          <RefreshCw className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {msg && (
        <div role="status" className={`rounded-btn border p-3 text-sm ${msg.ok ? 'border-success/30 bg-success-subtle text-success' : 'border-error/30 bg-error-subtle text-error'}`}>
          {msg.text}
        </div>
      )}

      <section className="card" aria-labelledby="dep">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
          <h2 id="dep" className="text-base font-bold text-ink">Deposits</h2>
          <select className="field !min-h-9 !w-auto text-sm" value={depositFilter} onChange={(e) => setDepositFilter(e.target.value)} aria-label="Deposit status">
            <option value="PENDING">Awaiting verification</option>
            <option value="COMPLETED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="ALL">All</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          {deposits.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-2">No deposits here.</p>
          ) : (
            <table className="table min-w-[860px]">
              <thead>
                <tr>
                  <th scope="col">Submitted (IST)</th>
                  <th scope="col">Advertiser</th>
                  <th scope="col">Method / reference</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {deposits.map((d) => (
                  <tr key={d.id}>
                    <td className="text-xs">{ist(d.createdAt)}</td>
                    <td>
                      <p className="font-medium">{d.advertiserName}</p>
                      <p className="text-xs text-ink-2">{d.advertiserEmail}</p>
                    </td>
                    <td className="text-xs">
                      {d.method} <span className="font-mono">{d.reference}</span>
                      {d.note && <p className="text-ink-2">{d.note}</p>}
                    </td>
                    <td className="num font-semibold">{money(d.amount)}</td>
                    <td>
                      <span className={d.status === 'PENDING' ? 'badge badge-warning' : d.status === 'COMPLETED' ? 'badge badge-success' : 'badge badge-error'}>
                        {d.status === 'PENDING' ? 'Awaiting' : d.status === 'COMPLETED' ? 'Approved' : 'Rejected'}
                      </span>
                      {d.reviewNote && <p className="mt-1 text-xs text-ink-2">{d.reviewNote}</p>}
                    </td>
                    <td>
                      {d.status === 'PENDING' &&
                        (rejecting?.id === d.id ? (
                          <div className="flex gap-1">
                            <input
                              className="field !min-h-9 text-sm"
                              placeholder="Reason"
                              aria-label="Rejection reason"
                              value={rejecting.note}
                              onChange={(e) => setRejecting({ id: d.id, note: e.target.value })}
                            />
                            <button className="btn btn-danger btn-sm" onClick={() => review(d.id, 'reject', rejecting.note)}>
                              Reject
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => setRejecting(null)} aria-label="Cancel">
                              <X className="h-4 w-4" aria-hidden />
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-1">
                            <button className="btn btn-primary btn-sm" onClick={() => review(d.id, 'approve')}>
                              <Check className="h-4 w-4" aria-hidden /> Approve
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => setRejecting({ id: d.id, note: '' })}>
                              Reject
                            </button>
                          </div>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="card" aria-labelledby="adv">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
          <h2 id="adv" className="text-base font-bold text-ink">All advertisers</h2>
          <form
            className="flex gap-1"
            onSubmit={(e) => {
              e.preventDefault()
              void load()
            }}
          >
            <input className="field !min-h-9 text-sm" placeholder="Name, email or company" aria-label="Search advertisers" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn btn-secondary btn-sm" aria-label="Search">
              <Search className="h-4 w-4" aria-hidden />
            </button>
          </form>
        </div>
        <div className="overflow-x-auto">
          <table className="table min-w-[900px]">
            <thead>
              <tr>
                <th scope="col">Advertiser</th>
                <th scope="col" className="num">Balance</th>
                <th scope="col" className="num">Deposited</th>
                <th scope="col" className="num">Spent</th>
                <th scope="col" className="num">Campaigns</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {advertisers.map((a) => (
                <tr key={a.id} className={detail?.advertiser.id === a.id ? 'bg-accent-subtle' : ''}>
                  <td>
                    <p className="font-medium">{a.companyName || a.name}</p>
                    <p className="text-xs text-ink-2">{a.email}</p>
                  </td>
                  <td className="num">{money(a.walletBalance)}</td>
                  <td className="num">
                    {money(a.totalDeposited)}
                    {a.pendingDeposits > 0 && <p className="text-xs text-warning">+{money(a.pendingDeposits)} pending</p>}
                  </td>
                  <td className="num">{money(a.totalSpent)}</td>
                  <td className="num">
                    {a.activeCampaigns} / {a.campaigns}
                  </td>
                  <td>{a.isActive ? <span className="badge badge-success">Active</span> : <span className="badge badge-error">Blocked</span>}</td>
                  <td>
                    <div className="flex gap-1">
                      <button className="btn btn-secondary btn-sm" onClick={() => void openDetail(a.id)}>
                        View
                      </button>
                      <button
                        className={`btn btn-sm ${a.isActive ? 'btn-danger' : 'btn-primary'}`}
                        onClick={() =>
                          run(
                            () => call('/api/admin/advertisers', 'PATCH', { action: a.isActive ? 'block' : 'unblock', advertiserId: a.id }),
                            a.isActive ? 'Advertiser blocked and their campaigns paused.' : 'Advertiser unblocked.'
                          )
                        }
                      >
                        {a.isActive ? 'Block' : 'Unblock'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {advertisers.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-ink-2">
                    No advertisers yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {detail && (
        <section className="card space-y-5 p-4 sm:p-5" aria-labelledby="det">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="det" className="text-lg font-bold text-ink">{detail.advertiser.companyName || detail.advertiser.name}</h2>
              <p className="text-sm text-ink-2">
                {detail.advertiser.name} · {detail.advertiser.email}
                {detail.advertiser.phone ? ` · ${detail.advertiser.phone}` : ''} · joined {ist(detail.advertiser.createdAt)}
              </p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => setDetail(null)} aria-label="Close details">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <form
              className="space-y-3 rounded-btn border border-rule p-4"
              onSubmit={(e) => {
                e.preventDefault()
                void run(
                  () =>
                    call('/api/admin/advertisers', 'PATCH', {
                      action: 'adjust_wallet',
                      advertiserId: detail.advertiser.id,
                      direction: adjust.direction,
                      amount: Number(adjust.amount),
                      reason: adjust.reason,
                    }),
                  'Wallet adjusted.'
                ).then(() => setAdjust({ direction: 'CREDIT', amount: '', reason: '' }))
              }}
            >
              <h3 className="text-sm font-bold text-ink">Manage wallet · balance {money(detail.advertiser.walletBalance)}</h3>
              <div className="grid grid-cols-2 gap-2">
                <select className="field" aria-label="Direction" value={adjust.direction} onChange={(e) => setAdjust({ ...adjust, direction: e.target.value })}>
                  <option value="CREDIT">Credit</option>
                  <option value="DEBIT">Debit</option>
                </select>
                <input className="field num" type="number" min={0.01} step={0.01} required placeholder="Amount (USD)" aria-label="Amount" value={adjust.amount} onChange={(e) => setAdjust({ ...adjust, amount: e.target.value })} />
              </div>
              <input className="field" required minLength={3} placeholder="Reason (shown to the advertiser)" aria-label="Reason" value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })} />
              <button className="btn btn-primary btn-sm">Apply adjustment</button>
            </form>

            <form
              className="space-y-3 rounded-btn border border-rule p-4"
              onSubmit={(e) => {
                e.preventDefault()
                void run(
                  () => call('/api/admin/advertisers', 'PATCH', { action: 'reset_password', advertiserId: detail.advertiser.id, newPassword }),
                  'Password reset. Share the new password with the advertiser privately.'
                ).then(() => setNewPassword(''))
              }}
            >
              <h3 className="text-sm font-bold text-ink">Reset password</h3>
              <input className="field" type="text" minLength={8} required placeholder="New password (min 8 characters)" aria-label="New password" autoComplete="off" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <button className="btn btn-secondary btn-sm">Set new password</button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <h3 className="mb-2 text-sm font-bold text-ink">Campaign history</h3>
            <table className="table min-w-[640px]">
              <thead>
                <tr>
                  <th scope="col">Campaign</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">Spent / total</th>
                  <th scope="col" className="num">Clicks</th>
                  <th scope="col" className="num">Impressions</th>
                </tr>
              </thead>
              <tbody>
                {detail.campaigns.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="num">{money(c.spent)} / {money(c.totalBudget)}</td>
                    <td className="num">{c.clicks.toLocaleString()}</td>
                    <td className="num">{c.impressions.toLocaleString()}</td>
                  </tr>
                ))}
                {detail.campaigns.length === 0 && (
                  <tr><td colSpan={5} className="text-center text-ink-2">No campaigns.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto">
            <h3 className="mb-2 text-sm font-bold text-ink">Deposit & transaction history</h3>
            <table className="table min-w-[720px]">
              <thead>
                <tr>
                  <th scope="col">Date (IST)</th>
                  <th scope="col">Type</th>
                  <th scope="col">Reference</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col" className="num">Balance after</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {detail.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="text-xs">{ist(t.createdAt)}</td>
                    <td>
                      {t.type === 'DEPOSIT' ? 'Deposit' : `Adjustment (${t.direction.toLowerCase()})`}
                      {(t.reviewNote || t.note) && <p className="text-xs text-ink-2">{t.reviewNote || t.note}</p>}
                    </td>
                    <td className="text-xs">{t.method} <span className="font-mono">{t.reference ?? ''}</span></td>
                    <td className="num">{t.direction === 'DEBIT' ? '-' : '+'}{money(t.amount)}</td>
                    <td className="num">{t.balanceAfter !== null ? money(t.balanceAfter) : '-'}</td>
                    <td>{t.status}</td>
                  </tr>
                ))}
                {detail.transactions.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-ink-2">No transactions.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card space-y-4 p-4 sm:p-5" aria-labelledby="set">
        <h2 id="set" className="text-base font-bold text-ink">Advertiser settings</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="share" className="label">Publisher revenue share (%)</label>
            <input id="share" className="field num" type="number" min={0} max={100} step={1} value={settings.share} onChange={(e) => setSettings({ ...settings, share: e.target.value })} aria-describedby="share-hint" />
            <p id="share-hint" className="mt-1 text-xs text-ink-2">Share of each billed campaign visit credited to the promoting publisher. Applies to new visits.</p>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="instr" className="label">Payment instructions shown to advertisers</label>
            <textarea id="instr" className="field min-h-24 py-2" maxLength={2000} placeholder={'UPI: ads2pub@bank\nBank: A/C ..., IFSC ...\nUSDT (TRC20): T...'} value={settings.instructions} onChange={(e) => setSettings({ ...settings, instructions: e.target.value })} />
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => void saveSettings()}>
          Save settings
        </button>
      </section>
    </div>
  )
}
