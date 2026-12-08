'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { money } from '@/components/AdvertiserCampaignList'

interface Txn {
  id: string
  type: string
  direction: string
  amount: number
  status: string
  method: string | null
  reference: string | null
  balanceAfter: number | null
  note: string | null
  reviewNote: string | null
  createdAt: string
}
interface Spend {
  date: string
  campaignId: string
  campaignName: string
  impressions: number
  clicks: number
  spend: number
}
interface Wallet {
  walletBalance: number
  totalDeposited: number
  totalSpent: number
  pendingDeposits: number
  paymentInstructions: string | null
  usdInrRate: number | null
  transactions: Txn[]
  spendHistory: Spend[]
}

const METHOD_LABEL: Record<string, string> = { UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', USDT: 'USDT', ADMIN: 'Ads2Pub' }
const STATUS_BADGE: Record<string, string> = {
  PENDING: 'badge badge-warning',
  COMPLETED: 'badge badge-success',
  REJECTED: 'badge badge-error',
}
const istDate = (d: string) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })

export default function AdvertiserWalletPage() {
  const [w, setW] = useState<Wallet | null>(null)
  const [amount, setAmount] = useState('50')
  const [method, setMethod] = useState('UPI')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'transactions' | 'spend'>('transactions')

  const load = useCallback(async () => {
    const res = await fetch('/api/advertiser/wallet', { cache: 'no-store' })
    if (res.status === 401) {
      window.location.href = '/advertiser/login'
      return
    }
    const json = await res.json()
    if (json.success) setW(json.data)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/advertiser/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(amount), method, reference: reference.trim(), note: note.trim() || undefined }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not submit the deposit')
      setNotice('Deposit submitted. Your wallet is credited as soon as Ads2Pub verifies the payment.')
      setReference('')
      setNote('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the deposit')
    } finally {
      setSaving(false)
    }
  }

  const inr = w?.usdInrRate && Number(amount) > 0 ? (Number(amount) * w.usdInrRate).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : null

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Wallet</h1>
        <p className="mt-1 text-sm text-ink-2">Your ad budget in USD. Campaigns spend from this balance per valid visit.</p>
      </div>

      {w ? (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(
            [
              ['Available balance', money(w.walletBalance)],
              ['Total deposited', money(w.totalDeposited)],
              ['Total spent', money(w.totalSpent)],
              ['Awaiting verification', money(w.pendingDeposits)],
            ] as const
          ).map(([l, v]) => (
            <div key={l} className="card p-4">
              <dt className="text-xs font-medium text-ink-2">{l}</dt>
              <dd className="num mt-1 text-xl font-bold text-ink sm:text-2xl">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="h-24 animate-pulse rounded-card bg-paper-3" />
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-2" aria-labelledby="pay">
          <h2 id="pay" className="text-base font-bold text-ink">
            1. Pay Ads2Pub
          </h2>
          {w?.paymentInstructions ? (
            <p className="mt-2 whitespace-pre-line text-sm text-ink">{w.paymentInstructions}</p>
          ) : (
            <p className="mt-2 text-sm text-ink-2">
              Payment details are not published yet. Email support@ads2pub.com and we will send them to you.
            </p>
          )}
          <p className="mt-3 text-xs text-ink-2">
            After paying, submit the payment reference (UPI UTR, bank reference or USDT transaction hash). Each reference can be
            used once.
          </p>
        </section>

        <form onSubmit={submit} className="card space-y-4 p-5 lg:col-span-3" aria-labelledby="add">
          <h2 id="add" className="text-base font-bold text-ink">
            2. Add funds
          </h2>
          {error && <p className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</p>}
          {notice && (
            <p role="status" className="rounded-btn border border-success/30 bg-success-subtle p-3 text-sm text-success">
              {notice}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="d-amount" className="label">Amount (USD)</label>
              <input id="d-amount" className="field num" type="number" required min={10} max={100000} step={0.01} value={amount} onChange={(e) => setAmount(e.target.value)} aria-describedby="d-amount-hint" />
              <p id="d-amount-hint" className="mt-1 text-xs text-ink-2">
                Minimum $10.00{inr ? ` · about ₹${inr} at ${w!.usdInrRate}/USD` : ''}
              </p>
            </div>
            <div>
              <label htmlFor="d-method" className="label">Paid with</label>
              <select id="d-method" className="field" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="USDT">USDT</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="d-ref" className="label">Payment reference</label>
              <input id="d-ref" className="field font-mono" required minLength={6} maxLength={100} pattern="[A-Za-z0-9_\-]+" placeholder="UTR / transaction ID" value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="d-note" className="label">Note (optional)</label>
              <input id="d-note" className="field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Submit deposit
          </button>
        </form>
      </div>

      <section className="card">
        <div role="tablist" aria-label="Wallet history" className="flex gap-1 border-b border-rule px-3 pt-3">
          {(
            [
              ['transactions', 'Deposits & transactions'],
              ['spend', 'Campaign spending'],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              role="tab"
              aria-selected={tab === v}
              onClick={() => setTab(v)}
              className={`min-h-10 border-b-2 px-3 text-sm font-semibold ${tab === v ? 'border-accent text-accent' : 'border-transparent text-ink-2 hover:text-ink'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto">
          {tab === 'transactions' ? (
            w && w.transactions.length > 0 ? (
              <table className="table min-w-[760px]">
                <thead>
                  <tr>
                    <th scope="col">Date (IST)</th>
                    <th scope="col">Type</th>
                    <th scope="col">Method / reference</th>
                    <th scope="col" className="num">Amount</th>
                    <th scope="col" className="num">Balance after</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {w.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="text-xs">{istDate(t.createdAt)}</td>
                      <td>
                        {t.type === 'DEPOSIT' ? 'Deposit' : t.direction === 'CREDIT' ? 'Credit by Ads2Pub' : 'Debit by Ads2Pub'}
                        {(t.reviewNote || (t.type === 'ADJUSTMENT' && t.note)) && (
                          <p className="text-xs text-ink-2">{t.reviewNote || t.note}</p>
                        )}
                      </td>
                      <td className="text-xs">
                        {METHOD_LABEL[t.method ?? ''] ?? t.method}
                        {t.reference && <span className="ml-1 font-mono">{t.reference}</span>}
                      </td>
                      <td className={`num ${t.direction === 'DEBIT' ? 'text-error' : ''}`}>
                        {t.direction === 'DEBIT' ? '-' : '+'}
                        {money(t.amount)}
                      </td>
                      <td className="num">{t.balanceAfter !== null ? money(t.balanceAfter) : '-'}</td>
                      <td>
                        <span className={STATUS_BADGE[t.status] ?? 'badge'}>
                          {t.status === 'PENDING' ? 'Awaiting verification' : t.status === 'COMPLETED' ? 'Completed' : 'Rejected'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-6 text-center text-sm text-ink-2">No deposits yet.</p>
            )
          ) : w && w.spendHistory.length > 0 ? (
            <table className="table min-w-[640px]">
              <thead>
                <tr>
                  <th scope="col">Date (IST)</th>
                  <th scope="col">Campaign</th>
                  <th scope="col" className="num">Impressions</th>
                  <th scope="col" className="num">Clicks</th>
                  <th scope="col" className="num">Spent</th>
                </tr>
              </thead>
              <tbody>
                {w.spendHistory.map((s) => (
                  <tr key={`${s.campaignId}-${s.date}`}>
                    <td>{s.date}</td>
                    <td className="max-w-[260px] truncate">{s.campaignName}</td>
                    <td className="num">{s.impressions.toLocaleString()}</td>
                    <td className="num">{s.clicks.toLocaleString()}</td>
                    <td className="num">{money(s.spend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-6 text-center text-sm text-ink-2">No campaign spending yet.</p>
          )}
        </div>
      </section>
    </div>
  )
}
