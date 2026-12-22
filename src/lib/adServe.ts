import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { routeCampaignVisit, servableCampaignSelect, type VisitorDevice } from '@/lib/campaigns'
import { FORMATS_OFF_KEY } from '@/lib/bannerAds'

export const BROWSERS = ['ALL', 'CHROME', 'SAFARI', 'FIREFOX', 'EDGE', 'SAMSUNG', 'OPERA'] as const

export function visitorBrowser(ua: string): string {
  if (/SamsungBrowser/i.test(ua)) return 'SAMSUNG'
  if (/OPR\/|Opera/i.test(ua)) return 'OPERA'
  if (/Edg\//i.test(ua)) return 'EDGE'
  if (/Firefox|FxiOS/i.test(ua)) return 'FIREFOX'
  if (/Chrome|CriOS/i.test(ua)) return 'CHROME'
  if (/Safari/i.test(ua)) return 'SAFARI'
  return 'OTHER'
}

export interface Candidate {
  id: string
  advertiser: string // advertiserId, or 'house' for creatives without a campaign
  weight: number
  targetCountry: string
  targetDevice: string
  targetBrowser: string
}

export interface Visitor {
  country: string
  device: VisitorDevice
  browser: string
}

export function targets(c: Candidate, v: Visitor): boolean {
  return (
    (c.targetCountry === 'ALL' || c.targetCountry === v.country.toUpperCase()) &&
    (c.targetDevice === 'ALL' || c.targetDevice === v.device) &&
    (c.targetBrowser === 'ALL' || c.targetBrowser === v.browser)
  )
}

/**
 * Picks up to n creatives by weight. `capped` (shown dailyCap times today) are never picked;
 * `recent` (seen lately in this browser) are used only once the fresh ones run out, so a slot is
 * never empty just because everything was seen. Within one call each advertiser appears once
 * while another advertiser is still available.
 */
export function pickCreatives<T extends Candidate>(
  list: T[],
  n: number,
  v: Visitor,
  recent: Set<string>,
  capped: Set<string>,
  rand: () => number = Math.random
): T[] {
  let pool = list.filter((c) => c.weight > 0 && !capped.has(c.id) && targets(c, v))
  const out: T[] = []
  const used = new Set<string>()
  while (out.length < n && pool.length) {
    const fresh = pool.filter((c) => !recent.has(c.id))
    const tier = fresh.length ? fresh : pool
    const newAdv = tier.filter((c) => !used.has(c.advertiser))
    const eligible = newAdv.length ? newAdv : tier
    // Once every fitting creative has been seen, start with the oldest seen.
    const oldest = fresh.length ? undefined : Array.from(recent).reverse().find((id) => eligible.some((c) => c.id === id))
    const draw = oldest ? eligible.filter((c) => c.id === oldest) : eligible
    let r = rand() * draw.reduce((s, c) => s + c.weight, 0)
    const chosen = draw.find((c) => (r -= c.weight) < 0) ?? draw[draw.length - 1]
    out.push(chosen)
    used.add(chosen.advertiser)
    pool = pool.filter((c) => c !== chosen)
  }
  return out
}

// Static banners share the browser's recent history, without acquiring a database creative ID.
export function staticBannerId(img: string) {
  return `static_${createHash('sha256').update(img).digest('hex').slice(0, 24)}`
}

export function pickStaticBanner(files: string[], recent: Set<string>, rand = Math.random) {
  const banners = files.map((img) => ({
    img,
    rotationId: staticBannerId(img),
  }))
  const fresh = banners.filter((banner) => !recent.has(banner.rotationId))
  if (fresh.length) return fresh[Math.floor(rand() * fresh.length)]
  for (const id of Array.from(recent).reverse()) {
    const banner = banners.find((item) => item.rotationId === id)
    if (banner) return banner
  }
}

const creativeSelect = {
  id: true,
  kind: true,
  size: true,
  title: true,
  body: true,
  cta: true,
  weight: true,
  dailyCap: true,
  targetCountry: true,
  targetDevice: true,
  targetBrowser: true,
  updatedAt: true,
  campaign: { select: servableCampaignSelect },
} as const

export type LiveCreative = Candidate & {
  kind: string
  size: string | null
  title: string
  body: string
  cta: string
  dailyCap: number
  version: number
}

// ponytail: per-instance 30s cache, so an admin change or a campaign running out of budget shows
// up within 30 seconds; /t re-checks the campaign on every click, so billing is never stale.
let cache: { at: number; creatives: LiveCreative[]; off: Set<string>; managedFiles: Set<string> } | null = null

/** Active creatives whose campaign (if any) can pay for a visit right now, plus disabled formats. */
export async function liveCreatives() {
  if (cache && Date.now() - cache.at < 30_000) return cache
  const [rows, off, managed] = await Promise.all([
    prisma.adCreative.findMany({ where: { isActive: true }, select: creativeSelect }),
    prisma.globalConfig.findUnique({ where: { key: FORMATS_OFF_KEY } }),
    prisma.adCreative.findMany({ where: { image: { startsWith: '/creatives/' } }, select: { image: true } }),
  ])
  const creatives = rows
    // Targeting is checked per visitor in pickCreatives; here only status, budget and funds.
    .filter(
      (r) =>
        !r.campaign ||
        routeCampaignVisit({ ...r.campaign, targetCountry: 'ALL', targetDevice: 'ALL' }, { country: 'ALL', device: 'DESKTOP' })
          .serve
    )
    .map(({ campaign, updatedAt, ...r }) => ({
      ...r,
      advertiser: campaign?.advertiserId ?? 'house',
      // A campaign's own targeting applies when the creative does not narrow it further
      targetCountry: r.targetCountry !== 'ALL' ? r.targetCountry : (campaign?.targetCountry ?? 'ALL'),
      targetDevice: r.targetDevice !== 'ALL' ? r.targetDevice : (campaign?.targetDevice ?? 'ALL'),
      version: updatedAt.getTime(),
    }))
  let offList: string[] = []
  try {
    offList = JSON.parse(off?.value ?? '[]')
  } catch {}
  cache = { at: Date.now(), creatives, off: new Set(offList), managedFiles: new Set(managed.map((row) => row.image)) }
  return cache
}

export function clearCreativeCache() {
  cache = null
}

/** Adds one to a creative's counter for the given IST day. */
export function bumpAdStat(creativeId: string, format: string, date: string, field: 'served' | 'viewable' | 'clicks') {
  return prisma.adDailyStat.upsert({
    where: { creativeId_format_date: { creativeId, format, date } },
    create: { creativeId, format, date, [field]: 1 },
    update: { [field]: { increment: 1 } },
  })
}
