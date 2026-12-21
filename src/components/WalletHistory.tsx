'use client'

import { useCallback, useEffect, useState } from 'react'
import { History, RefreshCw } from 'lucide-react'

// Wallet transaction history (lib/walletHistory.ts). Used by the publisher earnings page and by
// the admin registration wallet page, which pass their own loader.

export interface WalletHistoryItem {
  id: string
  entryType: string
  description: string
  status: 'CREDITED' | 'REJECTED' | 'DEBITED' | 'PENDING' | 'PAID' | 'RELEASED'
  amount: number
  registrations: number | null
  rate: number | null
  note: string | null
  at: string
}

export interface WalletHistoryPage {
  items: WalletHistoryItem[]
  pagination: { page: number; pages: number; total: number }
}

const STATUS: Record<WalletHistoryItem['status'], { label: string; cls: string }> = {
  CREDITED: { label: 'Credited', cls: 'bg-success-subtle border-success/30 text-success' },
  REJECTED: { label: 'Rejected', cls: 'bg-error-subtle border-error/30 text-error' },
  DEBITED: { label: 'Debited', cls: 'bg-error-subtle border-error/30 text-error' },
  PENDING: { label: 'Pending', cls: 'bg-warning-subtle border-warning/30 text-warning' },
  PAID: { label: 'Paid', cls: 'bg-accent-subtle border-accent-soft text-accent' },
  RELEASED: { label: 'Returned', cls: 'bg-paper-3 border-rule text-ink-2' },
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })

// Registration rates can be fractions of a cent: keep up to 4 decimals, at least 2 ($0.05, $0.012).
const usd = (n: number) => `$${Math.abs(n).toFixed(4).replace(/0{1,2}$/, '')}`

function Amount({ value }: { value: number }) {
  if (value === 0) return <span className="font-mono text-ink-2">{usd(value)}</span>
  return (
    <span className={`font-mono font-semibold whitespace-nowrap ${value > 0 ? 'text-success' : 'text-error'}`}>
      {value > 0 ? '+' : '−'}{usd(value)}
    </span>
  )
}

function Badge({ status }: { status: WalletHistoryItem['status'] }) {
  const s = STATUS[status] ?? STATUS.CREDITED
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${s.cls}`}>
      {s.label}
    </span>
  )
}

export default function WalletHistory({
  load,
  title = 'Wallet History',
}: {
  load: (page: number) => Promise<WalletHistoryPage>
  title?: string
}) {
  const [items, setItems] = useState<WalletHistoryItem[]>([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchPage = useCallback(
    async (next: number) => {
      setLoading(true)
      setError('')
      try {
        const res = await load(next)
        setItems((prev) => (next === 1 ? res.items : [...prev, ...res.items]))
        setPage(next)
        setPages(res.pagination.pages)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load wallet history')
      } finally {
        setLoading(false)
      }
    },
    [load]
  )

  // First page on mount; setState only after the await, and never after unmount.
  useEffect(() => {
    let active = true
    load(1)
      .then((res) => {
        if (!active) return
        setItems(res.items)
        setPage(1)
        setPages(res.pagination.pages)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load wallet history')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [load])

  return (
    <section className="bg-paper border border-rule rounded-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-rule">
        <div>
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <History className="h-4 w-4 text-accent" />
            {title}
          </h2>
          <p className="text-xs text-muted mt-0.5">Every credit and debit to the wallet, newest first (IST)</p>
        </div>
        <button
          onClick={() => fetchPage(1)}
          disabled={loading}
          aria-label="Refresh wallet history"
          className="p-2 rounded-btn border border-rule text-ink-2 hover:bg-paper-3 hover:text-ink transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <div className="m-4 p-3 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">{error}</div>}

      {/* Desktop */}
      {items.length > 0 && (
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-paper-2 text-ink-2 text-xs font-semibold border-b border-rule">
                <th className="px-5 py-3">Date &amp; time</th>
                <th className="px-5 py-3">Description</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Transaction ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {items.map((t) => (
                <tr key={t.id} className="hover:bg-paper-2 transition-colors">
                  <td className="px-5 py-3.5 text-xs text-ink-2 whitespace-nowrap">{when(t.at)}</td>
                  <td className="px-5 py-3.5 text-ink">
                    <div className="font-medium">{t.description}</div>
                    {t.note && <div className="text-xs text-muted mt-0.5 max-w-md truncate" title={t.note}>{t.note}</div>}
                  </td>
                  <td className="px-5 py-3.5"><Badge status={t.status} /></td>
                  <td className="px-5 py-3.5 text-right"><Amount value={t.amount} /></td>
                  <td className="px-5 py-3.5 font-mono text-[11px] text-muted select-all">{t.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Mobile */}
      <ul className="md:hidden divide-y divide-rule">
        {items.map((t) => (
          <li key={t.id} className="px-4 py-3.5 space-y-1.5">
            <div className="flex items-start justify-between gap-3">
              <span className="text-sm font-medium text-ink">{t.description}</span>
              <Amount value={t.amount} />
            </div>
            {t.note && <p className="text-xs text-muted">{t.note}</p>}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-ink-2">{when(t.at)}</span>
              <Badge status={t.status} />
            </div>
            <p className="font-mono text-[11px] text-muted break-all select-all">{t.id}</p>
          </li>
        ))}
      </ul>

      {loading && items.length === 0 && (
        <div className="p-5 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-10 bg-paper-3 rounded animate-pulse" />)}
        </div>
      )}
      {!loading && !error && items.length === 0 && (
        <p className="p-8 text-center text-sm text-muted">No wallet transactions yet</p>
      )}
      {page < pages && (
        <div className="p-4 border-t border-rule text-center">
          <button
            onClick={() => fetchPage(page + 1)}
            disabled={loading}
            className="px-4 py-2 rounded-btn border border-rule text-sm font-semibold text-ink hover:bg-paper-3 transition disabled:opacity-50"
          >
            {loading ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </section>
  )
}
