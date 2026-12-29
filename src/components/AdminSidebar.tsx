'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { InstallAppButton } from '@/components/PwaManager'
import Logo from '@/components/Logo'
import {
  LayoutDashboard,
  Users,
  Link2,
  BarChart3,
  BarChart2,
  Wallet,
  Settings,
  LogOut,
  Menu,
  X,
  Activity,
  CalendarRange,
  CalendarClock,
  UsersRound,
  MessageSquare,
  Megaphone,
  Target,
  Trophy,
  Coins,
  Images,
  Gauge,
  Percent,
  LayoutTemplate,
} from 'lucide-react'

const navItems = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/support', label: 'Support Chat', icon: MessageSquare },
  { href: '/admin/links', label: 'All Links', icon: Link2 },
  { href: '/admin/reports', label: 'Traffic Reports', icon: CalendarRange },
  { href: '/admin/settlement', label: 'Payout Batch', icon: CalendarClock },
  { href: '/admin/withdrawals', label: 'Withdrawals', icon: Wallet },
  { href: '/admin/publishers', label: 'Publishers', icon: Users },
  { href: '/admin/advertisers', label: 'Advertisers', icon: Megaphone },
  { href: '/admin/campaigns', label: 'Campaigns', icon: Target },
  { href: '/admin/ad-units', label: 'Ad Units', icon: LayoutTemplate },
  { href: '/admin/ads', label: 'Website Ads', icon: Images },
  { href: '/admin/ad-monitor', label: 'Ad Monitor', icon: Gauge },
  { href: '/admin/impressions', label: 'Impressions', icon: Percent },
  { href: '/admin/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/admin/conversions', label: 'Conversions', icon: Activity },
  { href: '/admin/offers/paisax', label: 'PaisaX.in Offer', icon: Target },
  { href: '/admin/publisher-earnings', label: 'Pub Earnings', icon: BarChart2 },
  { href: '/admin/registration-wallet', label: 'Registration Wallet', icon: Coins },
  { href: '/admin/earnings', label: 'Traffic Earnings', icon: BarChart3 },
  { href: '/admin/team', label: 'Leadership Team', icon: UsersRound },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
]

// Public pages that share this layout but must not show the authenticated nav.
const publicPaths = ['/admin/login']

export default function AdminSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const signedOut = publicPaths.includes(pathname)

  // Every open admin page reports in, so publishers see support as online, and shows waiting chats.
  useEffect(() => {
    if (signedOut) return
    let active = true
    const ping = () => {
      if (document.visibilityState !== 'visible') return
      fetch('/api/admin/support?summary=1', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => { if (active && j.success) setUnread(j.data.unreadTotal) })
        .catch(() => {})
    }
    ping()
    const timer = setInterval(ping, 20_000)
    return () => { active = false; clearInterval(timer) }
  }, [signedOut])

  // See PublisherSidebar: rendering the nav on a public page prefetches the
  // protected routes while logged out, and the resulting cached redirects
  // bounce the user back to login after a successful sign-in.
  if (signedOut) return null

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // Fallback
    }
    document.cookie = 'admin_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT'
    try {
      sessionStorage.clear()
    } catch {
      // Ignore
    }
    router.push('/admin/login')
    router.refresh()
  }

  return (
    <>
      {/* Reserves the fixed sidebar width in the layout row; absent on public pages so they centre */}
      <div aria-hidden className="hidden w-64 shrink-0 lg:block" />
      {/* Unified Mobile Top Bar */}
      <header className="fixed top-0 left-0 right-0 z-30 flex h-14 items-center justify-between bg-paper/95 border-b border-rule px-4 lg:hidden">
        <button
          aria-label={open ? 'Close admin menu' : 'Open admin menu'}
          className="flex h-10 w-10 items-center justify-center rounded-btn bg-paper-2 text-ink border border-rule"
          onClick={() => setOpen(!open)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <div className="flex items-center gap-2">
          <Logo height={27} />
          <span className="badge">Admin</span>
        </div>
        <InstallAppButton compact />
      </header>

      {open && (
        <div className="fixed inset-0 z-30 bg-charcoal/30 lg:hidden" onClick={() => setOpen(false)} />
      )}

      <aside
        className={`fixed left-0 top-0 z-40 flex h-full w-64 flex-col bg-paper border-r border-rule shadow-card transition-transform duration-300 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-2 px-5 py-5 border-b border-rule">
          <Logo height={28} />
          <span className="ml-auto badge badge-brand">Admin</span>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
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
                {href === '/admin/support' && unread > 0 && (
                  <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-white num ring-1 ring-white" aria-label={`${unread} unread`}>{unread}</span>
                )}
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
    </>
  )
}
