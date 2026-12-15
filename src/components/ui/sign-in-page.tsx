'use client'

// Split-screen auth layout, adapted from the 21st.dev "sign-in-page" component:
// photo panel left (lg+), form right. Next.js links instead of react-router, Ads2Pub tokens instead of slate/blue.
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, Check, Eye, EyeOff, Link2, Megaphone, ShieldCheck, TrendingUp, type LucideIcon } from 'lucide-react'
import Logo from '@/components/Logo'
import { cn } from '@/lib/utils'

export type AuthRole = 'publisher' | 'advertiser' | 'traffic' | 'admin'
export type AuthMode = 'login' | 'register'

type RoleInfo = {
  label: string
  blurb: string
  icon: LucideIcon
  image: string
  alt: string
  headline: string
  points: string[]
}

// Photos: CC0 from StockSnap, see public/images/auth/image-sources.json
const ROLES: Record<AuthRole, RoleInfo> = {
  publisher: {
    label: 'Publisher',
    blurb: 'Earn from links',
    icon: Link2,
    image: '/images/auth/publisher-traffic-analytics-graph.webp',
    alt: 'Laptop screen showing a rising website traffic graph',
    headline: 'Turn every click into a daily payout',
    points: [
      'Share tracking links on Telegram, WhatsApp and Instagram',
      'Earnings settle at IST day close',
      'Withdraw from $15, paid 12:00 to 2:00 PM IST',
    ],
  },
  advertiser: {
    label: 'Advertiser',
    blurb: 'Promote offers',
    icon: Megaphone,
    image: '/images/auth/advertiser-campaign-reports-laptop.webp',
    alt: 'Laptop and tablet showing campaign bar and pie charts',
    headline: 'Put your offer in front of real traffic',
    points: [
      'Launch campaigns with daily budgets',
      'Publishers promote your offer to their audiences',
      'Add funds and track spend from one wallet',
    ],
  },
  traffic: {
    label: 'Traffic',
    blurb: 'Supply traffic',
    icon: TrendingUp,
    image: '/images/auth/traffic-live-stats-dashboard.webp',
    alt: 'Laptop showing a traffic statistics dashboard',
    headline: 'Send traffic, see every click count',
    points: [
      'Get your own traffic links',
      'Clicks and earnings for every link',
      'Request withdrawals from your dashboard',
    ],
  },
  admin: {
    label: 'Admin',
    blurb: 'Staff only',
    icon: ShieldCheck,
    image: '/images/auth/admin-network-reports-laptop.webp',
    alt: 'Laptop showing network report charts',
    headline: 'Ads2Pub control room',
    points: ['Publishers, advertisers and traffic partners', 'Campaigns, conversions and payouts', 'Support threads in one place'],
  },
}

const PUBLIC_ROLES = ['publisher', 'advertiser', 'traffic'] as const

export function supportResetHref(role: AuthRole) {
  return `mailto:support@ads2pub.com?subject=${encodeURIComponent(`${ROLES[role].label} password reset`)}`
}

export function AuthShell({
  role,
  mode,
  title,
  subtitle,
  error,
  children,
}: {
  role: AuthRole
  mode: AuthMode
  title: string
  subtitle: string
  error?: string
  children: ReactNode
}) {
  const info = ROLES[role]
  const isPublic = role !== 'admin'

  return (
    // Fixed so the page escapes the dashboard layout's padded <main>; PWA prompts (z-50) stay on top.
    <div className="fixed inset-0 z-40 overflow-y-auto bg-paper">
      <div className="min-h-full lg:grid lg:grid-cols-2">
        {/* Photo panel */}
        <aside className="relative hidden h-dvh overflow-hidden bg-charcoal lg:sticky lg:top-0 lg:block">
          {/* Default lazy load: the panel is display:none below lg, so phones never download it */}
          <Image src={info.image} alt={info.alt} fill sizes="50vw" className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal via-charcoal/75 to-accent/40" />

          <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
            <div className="flex items-center justify-between">
              <Link href="/" aria-label="Ads2Pub home" className="rounded-btn">
                <Logo variant="reverse" height={30} priority />
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-on-dark backdrop-blur-sm transition hover:bg-white/20"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Back to home
              </Link>
            </div>

            <div className="max-w-md">
              <p className="eyebrow eyebrow-dark mb-4">{info.label} account</p>
              <h2 className="font-display text-section font-bold tracking-display text-on-dark">{info.headline}</h2>
              <ul className="mt-8 space-y-3">
                {info.points.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-on-dark-2">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-charcoal">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>

        {/* Form panel */}
        <main className="flex min-h-dvh flex-col px-5 py-6 sm:px-10 lg:min-h-0 lg:py-10">
          <div className="flex items-center justify-between lg:hidden">
            <Link href="/" aria-label="Ads2Pub home" className="rounded-btn">
              <Logo height={28} priority />
            </Link>
            <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Home
            </Link>
          </div>

          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
            {isPublic && (
              <nav aria-label="Sign in or sign up" className="mb-8 grid grid-cols-2 rounded-full bg-paper-2 p-1 text-sm font-semibold">
                {(['login', 'register'] as const).map((m) => (
                  <Link
                    key={m}
                    href={`/${role}/${m}`}
                    aria-current={m === mode ? 'page' : undefined}
                    className={cn(
                      'rounded-full py-2.5 text-center transition',
                      m === mode ? 'bg-paper text-ink shadow-[0_1px_3px_rgb(16_28_25/0.12)]' : 'text-ink-2 hover:text-ink',
                    )}
                  >
                    {m === 'login' ? 'Sign in' : 'Sign up'}
                  </Link>
                ))}
              </nav>
            )}

            <h1 className="font-display text-3xl font-bold tracking-display text-ink">{title}</h1>
            <p className="mt-2 text-ink-2">{subtitle}</p>

            {isPublic && (
              <div className="mt-7">
                <p className="label">{mode === 'login' ? 'Sign in as' : 'I want to join as'}</p>
                <nav aria-label="Account type" className="grid grid-cols-3 gap-2.5">
                  {PUBLIC_ROLES.map((r) => {
                    const { icon: Icon, label, blurb } = ROLES[r]
                    const active = r === role
                    return (
                      <Link
                        key={r}
                        href={`/${r}/${mode}`}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'relative flex flex-col items-center gap-1.5 rounded-card border px-2 py-3.5 text-center transition',
                          active
                            ? 'border-accent bg-accent-subtle ring-1 ring-accent'
                            : 'border-rule hover:border-rule-strong hover:bg-paper-2',
                        )}
                      >
                        {active && (
                          <span className="absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-accent text-white">
                            <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden />
                          </span>
                        )}
                        <Icon className={cn('h-5 w-5', active ? 'text-accent' : 'text-ink-2')} aria-hidden />
                        <span className={cn('text-sm font-semibold', active ? 'text-accent' : 'text-ink')}>{label}</span>
                        <span className="text-[11px] leading-tight text-muted">{blurb}</span>
                      </Link>
                    )
                  })}
                </nav>
              </div>
            )}

            {error && (
              <div role="alert" className="mt-6 rounded-btn border border-error/30 bg-error-subtle p-3.5 text-sm text-error">
                {error}
              </div>
            )}

            <div className="mt-6">{children}</div>
          </div>
        </main>
      </div>
    </div>
  )
}

/** Label + input pair; id and htmlFor are wired so the label is clickable and read by screen readers. */
export function Field({ label, hint, ...input }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="field" {...input} />
      {hint && <p className="hint mt-1.5">{hint}</p>}
    </div>
  )
}

export function PasswordField({
  label = 'Password',
  hint,
  forgotHref,
  ...input
}: { label?: string; hint?: string; forgotHref?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = useId()
  const [show, setShow] = useState(false)
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="label">{label}</label>
        {forgotHref && (
          <a href={forgotHref} className="text-[13px] font-medium text-accent hover:underline">
            Forgot password?
          </a>
        )}
      </div>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} className="field pr-11" {...input} />
        <button
          type="button"
          onClick={() => setShow(!show)}
          aria-label={show ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-btn text-muted transition hover:bg-paper-2 hover:text-ink"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint && <p className="hint mt-1.5">{hint}</p>}
    </div>
  )
}
