'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Code2, Copy, Check, Eye, Users, MousePointerClick, CalendarDays, AlertCircle } from 'lucide-react'
import { BANNER_SIZES } from '@/lib/bannerAds'

interface LinkRow {
  id: string
  name: string
  uniqueCode: string
  isActive: boolean
  todayClicks: number
  trackingUrl: string
  campaign: { name: string } | null
}

interface StatRow {
  trackingLinkId: string
  date: string
  impressions: number
  uniqueVisitors: number
}

const LIVE_SIZES = BANNER_SIZES.filter((s) => s.files.length > 0)

function CodeBlock({ code, copied, onCopy }: { code: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-btn border border-rule bg-paper-2 p-2.5">
      <pre className="flex-1 min-w-0 whitespace-pre-wrap break-all font-mono text-xs text-ink pl-1 py-1.5">{code}</pre>
      <button
        type="button"
        onClick={onCopy}
        aria-label="Copy code"
        className="flex min-h-11 items-center gap-1.5 shrink-0 rounded-btn bg-accent px-3 text-xs font-semibold text-white active:translate-y-px transition"
      >
        {copied ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy</>}
      </button>
    </div>
  )
}

function Stat({ icon: Icon, label, value }: { icon: typeof Eye; label: string; value: string }) {
  return (
    <div className="bg-paper border border-rule rounded-card p-4 shadow-xs">
      <div className="flex items-center gap-1.5 text-ink-2 text-xs">
        <Icon className="h-3.5 w-3.5 text-accent" />
        {label}
      </div>
      <p className="mt-1 font-display font-semibold num text-ink text-xl">{value}</p>
    </div>
  )
}

export default function WebsiteAdsPage() {
  const [links, setLinks] = useState<LinkRow[] | null>(null)
  const [stats, setStats] = useState<{ today: string; rows: StatRow[] } | null>(null)
  const [linkId, setLinkId] = useState('')
  const [sticky, setSticky] = useState(true)
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      fetch('/api/publisher/links').then((r) => r.json()),
      fetch('/api/publisher/banner-stats').then((r) => r.json()).catch(() => null),
    ])
      .then(([l, s]) => {
        if (!active) return
        if (!l.success) throw new Error(l.error || 'Failed to load your links')
        // Banners promote the default offer, so campaign links are left out.
        const usable = (l.data as LinkRow[]).filter((x) => !x.campaign && x.isActive)
        setLinks(usable)
        setLinkId(usable[0]?.id ?? '')
        if (s?.success) setStats(s.data)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
      })
    return () => { active = false }
  }, [])

  const copy = (text: string, id: string) => {
    void navigator.clipboard.writeText(text)
    setCopied(id)
    setTimeout(() => setCopied(''), 2000)
  }

  const link = links?.find((l) => l.id === linkId) ?? null
  const origin = link ? new URL(link.trackingUrl).origin : ''
  const headCode = link
    ? `<script async src="${origin}/a2p.js" data-no-optimize="1" data-cfasync="false" data-code="${link.uniqueCode}"${sticky ? '' : ' data-sticky="off"'}></script>`
    : ''

  const linkRows = stats?.rows.filter((r) => r.trackingLinkId === linkId) ?? []
  const todayRow = linkRows.find((r) => r.date === stats?.today)
  const weekViews = linkRows.reduce((sum, r) => sum + r.impressions, 0)
  const fmt = (n: number | undefined) => (stats ? (n ?? 0).toLocaleString('en-IN') : '—')

  return (
    <div className="space-y-6 lg:space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight flex items-center gap-2.5">
          <Code2 className="h-7 w-7 text-accent" />
          Website Ads
        </h1>
        <p className="text-ink-2 mt-1 text-sm max-w-2xl">
          Add one line of code to your website and Ads2Pub banners show to your visitors. Banner clicks go
          through your tracking link, so registrations from them earn exactly like your shared link.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">{error}</div>
      )}

      {LIVE_SIZES.length === 0 && (
        <div className="p-4 rounded-btn bg-warning-subtle border border-warning/30 text-warning text-sm flex items-start gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          Banner designs are not live yet. You can add the code now; banners appear as soon as they go live.
        </div>
      )}

      {links === null && !error ? (
        <div className="bg-paper border border-rule rounded-card p-6 animate-pulse space-y-3">
          <div className="h-5 bg-paper-3 rounded w-1/3" />
          <div className="h-10 bg-paper-3 rounded w-full" />
        </div>
      ) : links && links.length === 0 ? (
        <div className="bg-paper border border-rule rounded-card p-8 text-center text-ink-2 text-sm">
          You need an active link for the default offer first.{' '}
          <Link href="/publisher/links" className="font-semibold text-accent hover:underline">
            Create one in My Links
          </Link>
          .
        </div>
      ) : link ? (
        <>
          <section className="bg-paper border border-rule rounded-card p-5 shadow-xs space-y-3">
            <label htmlFor="ad-link" className="block text-sm font-bold text-ink">
              1. Choose the link for this website
            </label>
            <select id="ad-link" value={linkId} onChange={(e) => setLinkId(e.target.value)} className="field text-sm max-w-md">
              {links!.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.uniqueCode})
                </option>
              ))}
            </select>
            <p className="text-xs text-ink-2">
              Use a separate link for each website, so its clicks and earnings stay separate from your social shares.
            </p>
          </section>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat icon={Eye} label="Views today" value={fmt(todayRow?.impressions)} />
            <Stat icon={Users} label="Unique visitors today" value={fmt(todayRow?.uniqueVisitors)} />
            <Stat icon={CalendarDays} label="Views, last 7 days" value={fmt(weekViews)} />
            <Stat icon={MousePointerClick} label="Link clicks today" value={link.todayClicks.toLocaleString('en-IN')} />
          </div>
          <p className="-mt-3 text-xs text-muted">
            A view counts when at least half of a banner is on screen for 1 second. Link clicks include every visit
            through this link, not only banner clicks.
          </p>

          <section className="bg-paper border border-rule rounded-card p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-ink">
              2. Paste this inside the <code className="font-mono text-accent">&lt;head&gt;</code> of every page
            </h2>
            <CodeBlock code={headCode} copied={copied === 'head'} onCopy={() => copy(headCode, 'head')} />
            <label className="flex min-h-11 items-center gap-2.5 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={sticky}
                onChange={(e) => setSticky(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              Show a sticky banner at the bottom of the screen (320×50 on mobile, 728×90 on desktop, with a close button)
            </label>
          </section>

          <section className="bg-paper border border-rule rounded-card p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-ink">3. Optional: banners inside your page</h2>
              <p className="text-xs text-ink-2 mt-1">
                Paste a slot where the banner should appear. Without <code className="font-mono">data-size</code>, the
                largest banner that fits the space is chosen.
              </p>
            </div>
            <CodeBlock
              code={'<ins class="a2p-ad"></ins>'}
              copied={copied === 'auto'}
              onCopy={() => copy('<ins class="a2p-ad"></ins>', 'auto')}
            />
            {LIVE_SIZES.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {LIVE_SIZES.map((s) => {
                  const slot = `<ins class="a2p-ad" data-size="${s.size}"></ins>`
                  const [w, h] = s.size.split('x').map(Number)
                  return (
                    <div key={s.size} className="rounded-card border border-rule bg-paper-2 p-4 space-y-3">
                      <div>
                        <p className="font-bold text-ink text-sm">
                          {s.name} <span className="font-mono text-accent">{s.size.replace('x', '×')}</span>
                        </p>
                        <p className="text-xs text-ink-2">{s.where}</p>
                      </div>
                      <div className="flex justify-center rounded-btn bg-paper p-2 border border-rule">
                        {/* eslint-disable-next-line @next/next/no-img-element -- animated GIF preview at its real size */}
                        <img src={s.files[0]} width={w} height={h} alt={`${s.size} banner preview`} className="max-w-full h-auto max-h-60 object-contain" />
                      </div>
                      <CodeBlock code={slot} copied={copied === s.size} onCopy={() => copy(slot, s.size)} />
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
