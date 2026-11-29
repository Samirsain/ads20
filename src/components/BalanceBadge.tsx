'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Wallet } from 'lucide-react'

type Portal = 'publisher' | 'traffic'

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * Settled, withdrawable balance for the signed-in account, in the portal chrome.
 * Reuses the withdraw endpoint's summary and refetches on every route change, so it is
 * current after a withdrawal. Shows nothing (not $0.00) when the summary can't be loaded.
 */
export default function BalanceBadge({ portal, compact = false }: { portal: Portal; compact?: boolean }) {
  const pathname = usePathname()
  const [bal, setBal] = useState<{ available: number; pending: number } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/${portal}/withdraw`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!active) return
        if (j?.success && j.summary) {
          setBal({ available: Number(j.summary.availableBalance) || 0, pending: Number(j.summary.pendingPayment) || 0 })
          setFailed(false)
        } else setFailed(true)
      })
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [portal, pathname])

  if (failed && !bal) return null
  const href = `/${portal}/withdraw`

  if (compact) {
    return (
      <Link
        href={href}
        aria-label={bal ? `Available balance ${usd(bal.available)}. Go to withdraw` : 'Available balance'}
        className="flex h-10 items-center gap-1.5 rounded-btn border border-accent-soft bg-accent-subtle px-3 text-sm font-semibold text-accent"
      >
        <Wallet className="h-4 w-4" aria-hidden />
        {bal ? <span className="num">{usd(bal.available)}</span> : <span className="skeleton inline-block h-4 w-12" />}
      </Link>
    )
  }

  return (
    <Link
      href={href}
      className="group block rounded-card border border-rule bg-paper-2 p-3.5 transition-colors duration-[var(--dur-hover)] hover:border-accent-soft hover:bg-accent-subtle"
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
        <Wallet className="h-3.5 w-3.5 text-accent" aria-hidden />
        Available balance
      </span>
      {bal ? (
        <>
          <span className="mt-1 block font-display text-2xl font-semibold text-accent num">{usd(bal.available)}</span>
          <span className="mt-0.5 flex items-center justify-between text-xs text-muted">
            <span className="num">Pending {usd(bal.pending)}</span>
            <span className="font-semibold text-accent group-hover:underline">Withdraw</span>
          </span>
        </>
      ) : (
        <span className="skeleton mt-2 block h-7 w-24" />
      )}
    </Link>
  )
}
