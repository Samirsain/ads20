'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Code2, Copy, Check, Eye, Users, MousePointerClick, CalendarDays } from 'lucide-react'
import { BANNER_SIZES } from '@/lib/bannerAds'
import { AdPerformance, AdUnitManager, useAdUnits } from '@/components/AdUnits'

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

const REWARD_CODE = `a2p.reward(function (r) {
  if (r.ok) unlockContent(r.rewardId)
  else console.log('No reward:', r.reason)
})`
const INTERSTITIALS = [
  { key: 'full', label: 'Full-screen ad once per visit (image, headline and button)' },
  { key: 'image', label: 'Image-only full-screen ad once per visit' },
  { key: 'mobile', label: 'Full-screen ad on phones only, once per visit' },
  { key: 'transition', label: 'Ad between pages on every 3rd link click inside your site' },
]
const NATIVE = [
  { key: 'native-feed', name: 'In-feed', where: 'Between posts in a list or feed: small image with headline' },
  { key: 'native-reco', name: 'Content recommendation', where: 'End of an article: a "You may also like" grid of 4 ads' },
  { key: 'native-image', name: 'Native image', where: 'Wide image with the headline over it' },
  { key: 'native-article', name: 'Native article', where: 'Inside an article: image, headline, text and button' },
  { key: 'video', name: 'In-page video', where: 'Plays without sound while it is on screen, pauses when it is not' },
]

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
  const [inter, setInter] = useState<string[]>([])
  const [inPage, setInPage] = useState(false)
  const adUnits = useAdUnits()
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
    ? `<script async src="${origin}/a2p.js" data-no-optimize="1" data-cfasync="false" data-code="${link.uniqueCode}"${sticky ? '' : ' data-sticky="off"'}${inPage ? ' data-inpage="on"' : ''}${inter.length ? ` data-interstitial="${inter.join(',')}"` : ''}></script>`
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
          Add one line of code to your website and Ads2Pub ads show to your visitors. Each page view gets a fresh
          ad from our rotation, so visitors do not see the same ad again and again. Ad clicks go through your
          tracking link, so they earn exactly like your shared link.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">{error}</div>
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
          <AdPerformance units={adUnits.units ?? []} />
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
            <label className="flex min-h-11 items-center gap-2.5 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={inPage}
                onChange={(e) => setInPage(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              Add up to 3 banners between the paragraphs of my articles automatically
            </label>
            <fieldset className="space-y-1">
              <legend className="text-sm font-semibold text-ink">Full-screen (interstitial) ads, off unless you tick them</legend>
              {INTERSTITIALS.map((o) => (
                <label key={o.key} className="flex min-h-11 items-center gap-2.5 text-sm text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inter.includes(o.key)}
                    onChange={(e) =>
                      setInter((list) => (e.target.checked ? [...list, o.key] : list.filter((k) => k !== o.key)))
                    }
                    className="h-4 w-4 accent-[var(--color-accent)]"
                  />
                  {o.label}
                </label>
              ))}
            </fieldset>
          </section>

          <AdUnitManager
            units={adUnits.units}
            available={adUnits.available}
            origin={origin}
            loadError={adUnits.error}
            links={links!}
            linkId={linkId}
            onChanged={adUnits.reload}
          />

          <section className="bg-paper border border-rule rounded-card p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-ink">4. Optional: plain banner codes, without an ad unit</h2>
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {BANNER_SIZES.map((s) => {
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
                      {s.files[0] && (
                        <div className="flex justify-center rounded-btn bg-paper p-2 border border-rule">
                          {/* eslint-disable-next-line @next/next/no-img-element -- animated GIF preview at its real size */}
                          <img src={s.files[0]} width={w} height={h} alt={`${s.size} banner preview`} className="max-w-full h-auto max-h-60 object-contain" />
                        </div>
                      )}
                      <CodeBlock code={slot} copied={copied === s.size} onCopy={() => copy(slot, s.size)} />
                    </div>
                  )
                })}
            </div>
          </section>

          <section className="bg-paper border border-rule rounded-card p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-ink">5. Optional: plain native and video codes</h2>
              <p className="text-xs text-ink-2 mt-1">
                Native ads look like part of your page and are marked &ldquo;Sponsored&rdquo;. A slot with no ad to
                show hides itself, so your page never shows an empty box.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {NATIVE.map((n) => {
                const slot = `<ins class="a2p-ad" data-format="${n.key}"${n.key === 'native-reco' ? ' data-count="4"' : ''}></ins>`
                return (
                  <div key={n.key} className="rounded-card border border-rule bg-paper-2 p-4 space-y-3">
                    <div>
                      <p className="font-bold text-ink text-sm">{n.name}</p>
                      <p className="text-xs text-ink-2">{n.where}</p>
                    </div>
                    <CodeBlock code={slot} copied={copied === n.key} onCopy={() => copy(slot, n.key)} />
                  </div>
                )
              })}
            </div>
          </section>

          <section className="bg-paper border border-rule rounded-card p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-ink">6. Optional: rewarded video</h2>
            <p className="text-xs text-ink-2">
              Your visitor chooses to watch a video and your website gives them something for it, such as an unlocked
              download. Call this from a button. You decide and give the reward; Ads2Pub confirms the video was watched.
            </p>
            <CodeBlock code={REWARD_CODE} copied={copied === 'reward'} onCopy={() => copy(REWARD_CODE, 'reward')} />
            <p className="text-xs text-ink-2">
              If the reward has real value, let your server check it before granting, and accept each reward id once:{' '}
              <code className="break-all font-mono">{`${origin}/api/ads/reward?id=REWARD_ID&c=${link.uniqueCode}`}</code>
            </p>
          </section>
        </>
      ) : null}
    </div>
  )
}
