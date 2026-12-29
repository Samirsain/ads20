'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { InstallAppButton } from '@/components/PwaManager'
import {
  LayoutDashboard,
  Link2,
  Trophy,
  Target,
  TrendingUp,
  Wallet,
  MessageSquare,
  Code2,
  LogOut,
  Menu,
  X,
} from 'lucide-react'
import Logo from '@/components/Logo'
import BalanceBadge from '@/components/BalanceBadge'

const navItems = [
  { href: '/publisher/dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { href: '/publisher/links', label: 'My Links', shortLabel: 'Links', icon: Link2 },
  { href: '/publisher/offers/paisax', label: 'PaisaX.in Offer', shortLabel: 'Offer', icon: Target },
  { href: '/publisher/website-ads', label: 'Website Ads', shortLabel: 'Ads', icon: Code2 },
  { href: '/publisher/leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy },
  { href: '/publisher/support', label: 'Support Chat', shortLabel: 'Chat', icon: MessageSquare },
  { href: '/publisher/earnings', label: 'Earnings', shortLabel: 'Earn', icon: TrendingUp },
  { href: '/publisher/withdraw', label: 'Withdraw', shortLabel: 'Pay', icon: Wallet },
]

// Public pages that share this layout but must not show the authenticated nav.
const publicPaths = ['/publisher/login', '/publisher/register']

export default function PublisherSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)

  if (publicPaths.includes(pathname)) return null

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Fallback cookie clear below
    }
    document.cookie = 'pub_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT'
    try {
      sessionStorage.clear()
    } catch {
      // Ignore storage access errors
    }
    router.push('/publisher/login')
    router.refresh()
  }

  return (
    <>
      {/* Reserves the fixed sidebar width in the layout row; absent on public pages so they centre */}
      <div aria-hidden className="hidden w-64 shrink-0 lg:block" />
      {/* Mobile Top Bar */}
      <header className="fixed top-0 left-0 right-0 z-30 flex h-14 items-center justify-between bg-paper/95 border-b border-rule px-4 lg:hidden">
        <button
          aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
          className="flex h-10 w-10 items-center justify-center rounded-btn bg-paper-2 text-ink border border-rule"
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Logo height={27} />
        <BalanceBadge portal="publisher" compact />
      </header>

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-charcoal/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-full w-64 flex-col bg-paper border-r border-rule transition-transform duration-[var(--dur-standard)] ease-[var(--ease-out)] lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 px-5 py-5 border-b border-rule">
          <Logo height={28} />
          <span className="ml-auto badge badge-brand">Publisher</span>
        </div>
        <div className="px-4 pt-4">
          <BalanceBadge portal="publisher" />
        </div>

        <nav aria-label="Publisher Navigation" className="flex-1 overflow-y-auto p-4 space-y-0.5">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-btn px-3 py-2.5 text-sm transition-colors duration-[var(--dur-hover)] ${
                  active
                    ? 'bg-accent-subtle font-semibold text-accent'
                    : 'font-medium text-ink-2 hover:bg-paper-2 hover:text-ink'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-muted'}`} />
                {label}
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-rule space-y-2">
          <InstallAppButton />
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-btn px-3 py-2.5 text-sm font-medium text-ink-2 transition-colors duration-[var(--dur-hover)] hover:bg-error-subtle hover:text-error"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around bg-paper/95 border-t border-rule px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {navItems.map(({ href, shortLabel, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-btn px-1.5 py-1.5 min-w-0 flex-1 text-[11px] font-semibold transition-colors ${
                active ? 'text-accent bg-accent-subtle' : 'text-ink-2'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{shortLabel}</span>
            </Link>
          )
        })}
      </nav>
    </>
  )
}
