'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { InstallAppButton } from '@/components/PwaManager'
import Logo from '@/components/Logo'
import {
  LayoutDashboard,
  Megaphone,
  Wallet,
  LogOut,
  Menu,
  X,
} from 'lucide-react'

const navItems = [
  { href: '/advertiser/dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { href: '/advertiser/campaigns', label: 'Campaigns', shortLabel: 'Ads', icon: Megaphone },
  { href: '/advertiser/wallet', label: 'Add Funds', shortLabel: 'Funds', icon: Wallet },
]

const publicPaths = ['/advertiser/login', '/advertiser/register']

export default function AdvertiserSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)

  const isPublic = publicPaths.includes(pathname)

  useEffect(() => {
    if (isPublic) return
    let active = true
    fetch('/api/advertiser/wallet', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.success) {
          setBalance(Number(json.data?.walletBalance ?? 0))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [pathname, isPublic])

  if (isPublic) return null

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Fallback
    }
    document.cookie = 'adv_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT'
    try {
      sessionStorage.clear()
    } catch {
      // Ignore
    }
    router.push('/advertiser/login')
    router.refresh()
  }

  return (
    <>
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
        <Link
          href="/advertiser/wallet"
          className="inline-flex items-center gap-1.5 rounded-btn border border-accent-soft bg-accent-subtle px-2.5 py-1.5 text-xs font-bold text-accent num"
        >
          <Wallet className="h-3.5 w-3.5" />
          ${(balance ?? 0).toFixed(2)}
        </Link>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-30 bg-charcoal/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-full w-64 flex-col bg-paper border-r border-rule shadow-card transition-transform duration-300 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 px-5 py-5 border-b border-rule">
          <Logo height={28} />
          <span className="ml-auto badge badge-brand">Advertiser</span>
        </div>

        <div className="px-4 pt-4">
          <div className="rounded-card border border-rule bg-paper-2 p-3.5">
            <p className="text-xs font-medium text-ink-2">Ad Wallet Balance</p>
            <p className="mt-1 text-xl font-bold text-accent num">
              ${(balance ?? 0).toFixed(2)}
            </p>
            <Link
              href="/advertiser/wallet"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              Add funds →
            </Link>
          </div>
        </div>

        <nav aria-label="Advertiser Navigation" className="flex-1 overflow-y-auto p-4 space-y-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-btn px-4 py-3 text-sm font-medium transition ${
                  active
                    ? 'bg-accent text-white shadow-card'
                    : 'text-ink-2 hover:bg-paper-3 hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-rule space-y-2">
          <InstallAppButton />
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-btn px-4 py-3 text-sm font-medium text-ink-2 hover:bg-error-subtle hover:text-error transition"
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
              className={`flex flex-col items-center justify-center gap-0.5 rounded-btn px-2 py-1.5 min-w-0 flex-1 text-xs font-semibold transition ${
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

