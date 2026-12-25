import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { inSchedule, routeCampaignVisit, servableCampaignSelect, type VisitorDevice } from '@/lib/campaigns'
import { AD_FORMATS, BANNER_SIZES, FORMATS_OFF_KEY, REPEAT_POLICY_KEY, type RepeatPolicy } from '@/lib/bannerAds'

export const CREATIVE_DEVICES = ['ALL', 'MOBILE', 'ANDROID', 'IOS', 'DESKTOP'] as const

export const BROWSERS = ['ALL', 'CHROME', 'SAFARI', 'FIREFOX', 'EDGE', 'SAMSUNG', 'OPERA'] as const
export const TARGET_OS = ['ALL', 'ANDROID', 'IOS', 'WINDOWS', 'MACOS', 'LINUX'] as const

export function visitorBrowser(ua: string): string {
  if (/SamsungBrowser/i.test(ua)) return 'SAMSUNG'
  if (/OPR\/|Opera/i.test(ua)) return 'OPERA'
  if (/Edg\//i.test(ua)) return 'EDGE'
  if (/Firefox|FxiOS/i.test(ua)) return 'FIREFOX'
  if (/Chrome|CriOS/i.test(ua)) return 'CHROME'
  if (/Safari/i.test(ua)) return 'SAFARI'
  return 'OTHER'
}

export function visitorOs(ua: string): string {
  if (/Android/i.test(ua)) return 'ANDROID'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'IOS'
  if (/Windows/i.test(ua)) return 'WINDOWS'
  if (/Macintosh|Mac OS X/i.test(ua)) return 'MACOS'
  if (/Linux|CrOS/i.test(ua)) return 'LINUX'
  return 'OTHER'
}

export interface Candidate {
  id: string
  advertiser: string // advertiserId, or 'house' for creatives without a campaign
  weight: number
  priority?: number
  dailyCap?: number
  targetCountry: string // ALL or ISO codes, comma-separated
  targetDevice: string // MOBILE covers phones and tablets
  targetBrowser: string
  targetOs?: string
  startAt?: Date | null
  endAt?: Date | null
}

export interface Visitor {
  country: string
  device: VisitorDevice
  browser: string
  os?: string
}

export function targets(c: Candidate, v: Visitor): boolean {
  return (
    (c.targetCountry === 'ALL' || c.targetCountry.split(',').includes(v.country.toUpperCase())) &&
    (c.targetDevice === 'ALL' || c.targetDevice === v.device || (c.targetDevice === 'MOBILE' && v.device !== 'DESKTOP')) &&
    (c.targetBrowser === 'ALL' || c.targetBrowser === v.browser) &&
    (!c.targetOs || c.targetOs === 'ALL' || c.targetOs === v.os)
  )
}

/** Ads already given to one page view: creative id -> times, plus the advertisers behind them. */
export interface PageState {
  shown: Map<string, number>
  advertisers: Set<string>
  at: number
}
export const newPage = (): PageState => ({ shown: new Map(), advertisers: new Set(), at: Date.now() })

export type NoFillReason = 'NO_CREATIVES' | 'NOT_TARGETED' | 'FREQUENCY_CAP' | 'ALL_ON_PAGE'
const REASONS: NoFillReason[] = ['NO_CREATIVES', 'NOT_TARGETED', 'FREQUENCY_CAP', 'ALL_ON_PAGE']

/**
 * Picks up to n ads for one placement and reserves them on the page in the same step. It never
 * awaits, so two parallel requests of one page view cannot both take the same ad.
 *
 * Order: not on this page yet (always), not seen lately in this browser, highest priority, an
 * advertiser not on the page yet, then by weight. `capped` ads are never picked.
 * When every fitting ad is on the page, `repeat` hands out the least shown one instead of nothing;
 * frequency-capped ads are never repeated on a page. `groups` are tried in order (largest banner
 * size first, packaged files last), and a repeat only happens once all of them are used up.
 */
export function selectAds<T extends Candidate>(
  groups: T[][],
  n: number,
  v: Visitor,
  o: { recent: Set<string>; capped: Set<string>; page: PageState; repeat: boolean; rand?: () => number; now?: number }
): { ads: T[]; repeated: boolean; reason: NoFillReason | null } {
  const { recent, capped, page, rand = Math.random, now = Date.now() } = o
  const reserve = (c: T) => {
    page.shown.set(c.id, (page.shown.get(c.id) ?? 0) + 1)
    page.advertisers.add(c.advertiser)
  }
  let furthest = 0 // how far the best ad got, so a no-fill can say what stopped it
  const usable = groups.map((list) => {
    const live = list.filter((c) => c.weight > 0 && inSchedule(c, now))
    const fitting = live.filter((c) => targets(c, v))
    const allowed = fitting.filter((c) => !capped.has(c.id))
    furthest = Math.max(furthest, allowed.length ? 3 : fitting.length ? 2 : live.length ? 1 : 0)
    return allowed
  })

  for (const list of usable) {
    let pool = list.filter((c) => !page.shown.has(c.id))
    const ads: T[] = []
    while (ads.length < n && pool.length) {
      const fresh = pool.filter((c) => !recent.has(c.id))
      let draw = fresh.length ? fresh : pool
      const top = Math.max(...draw.map((c) => c.priority ?? 0))
      draw = draw.filter((c) => (c.priority ?? 0) === top)
      const newAdvertiser = draw.filter((c) => !page.advertisers.has(c.advertiser))
      if (newAdvertiser.length) draw = newAdvertiser
      // Once every fitting ad has been seen, start with the oldest seen.
      if (!fresh.length) {
        const oldest = Array.from(recent).reverse().find((id) => draw.some((c) => c.id === id))
        draw = draw.filter((c) => c.id === oldest)
      }
      let r = rand() * draw.reduce((s, c) => s + c.weight, 0)
      const chosen = draw.find((c) => (r -= c.weight) < 0) ?? draw[draw.length - 1]
      ads.push(chosen)
      reserve(chosen)
      pool = pool.filter((c) => c !== chosen)
    }
    if (ads.length) return { ads, repeated: false, reason: null }
  }

  const reason = REASONS[furthest]
  if (o.repeat) {
    for (const list of usable) {
      const pool = list.filter((c) => !c.dailyCap)
      if (!pool.length) continue
      const times = (c: T) => page.shown.get(c.id) ?? 0
      const least = pool.reduce((a, c) => (times(c) < times(a) ? c : a))
      reserve(least)
      return { ads: [least], repeated: true, reason }
    }
  }
  return { ads: [], repeated: false, reason }
}

// ─── Process-wide state ───────────────────────────────────────────────────────
// On globalThis so every route handler shares one copy however the bundler splits them.

export interface Inventory {
  at: number
  creatives: LiveCreative[]
  statics: Map<string, LiveCreative[]>
  off: Set<string>
  repeat: RepeatPolicy
}
type LinkInfo = { id: string; publisherId: string; ok: boolean; at: number } | { id: null; at: number }
type UnitInfo =
  | { format: string; trackingLinkId: string; networkUnitId: string | null; code: string; ok: boolean; at: number }
  | { format: null; at: number }

const state = ((globalThis as { __a2pServe?: unknown }).__a2pServe ??= {
  pages: new Map(),
  inventory: null,
  loading: null,
  generation: 0,
  links: new Map(),
  units: new Map(),
}) as {
  pages: Map<string, PageState>
  inventory: Inventory | null
  loading: Promise<Inventory> | null
  generation: number
  links: Map<string, LinkInfo>
  units: Map<string, UnitInfo>
}

// ponytail: page reservations live in this process. Production runs one Next process, where this
// is exact and costs no query; if it ever runs several, route a page view to one of them (nginx
// hash on the pv parameter) or move this map to Redis.
const PAGE_TTL = 30 * 60_000
const MAX_PAGES = 100_000

/** The reservation record of one page view, created on its first request. */
export function pageFor(key: string, ttl = PAGE_TTL): PageState {
  const now = Date.now()
  let page = state.pages.get(key)
  if (page && now - page.at > ttl) page = undefined
  // Re-inserting keeps the map ordered by last use, so the first entries are the ones to drop.
  state.pages.delete(key)
  page ??= newPage()
  page.at = now
  state.pages.set(key, page)
  for (const [k, p] of state.pages) {
    if (state.pages.size <= MAX_PAGES && now - p.at <= PAGE_TTL) break
    state.pages.delete(k)
  }
  return page
}
export const activePages = () => state.pages.size

// Packaged banners (public/creatives) get a stable id, the same one sync-banner-creatives.ts uses.
export function staticBannerId(img: string) {
  return `static_${createHash('sha256').update(img).digest('hex').slice(0, 24)}`
}

const creativeSelect = {
  id: true,
  kind: true,
  size: true,
  title: true,
  body: true,
  cta: true,
  weight: true,
  priority: true,
  dailyCap: true,
  targetCountry: true,
  targetDevice: true,
  targetBrowser: true,
  targetOs: true,
  startAt: true,
  endAt: true,
  videoUrl: true,
  rewardSeconds: true,
  updatedAt: true,
  networkUnitId: true,
  networkUnit: true,
  campaign: { select: servableCampaignSelect },
} as const

export type LiveCreative = Candidate & {
  kind: string
  size: string | null
  title: string
  body: string
  cta: string
  dailyCap: number
  img: string
  videoUrl: string | null
  rewardSeconds: number
  unitId: string | null // admin ad unit
  show?: string // size to draw it at, when it stands in for another size
}

async function loadInventory(): Promise<Inventory> {
  const [rows, config, files] = await Promise.all([
    prisma.adCreative.findMany({ where: { isActive: true }, select: creativeSelect }),
    prisma.globalConfig.findMany({ where: { key: { in: [FORMATS_OFF_KEY, REPEAT_POLICY_KEY] } } }),
    prisma.adCreative.findMany({ where: { OR: [{ image: { startsWith: '/' } }, { image: '' }] }, select: { id: true, image: true } }),
  ])
  const paths = new Map(files.map((p) => [p.id, p.image]))
  const managed = new Set(paths.values())
  const creatives = rows
    // Targeting is checked per visitor in selectAds; here only status, schedule, budget and funds.
    .filter(
      (r) =>
        (!r.networkUnit || (r.networkUnit.isActive && !r.networkUnit.isDeleted && inSchedule(r.networkUnit))) &&
        (!r.campaign ||
          routeCampaignVisit({ ...r.campaign, targetCountry: 'ALL', targetDevice: 'ALL' }, { country: 'ALL', device: 'DESKTOP' })
            .serve)
    )
    .map(({ campaign, networkUnit: u, networkUnitId, updatedAt, ...r }) => {
      // The ad's own targeting, else its ad unit's, else its campaign's
      const narrowest = (key: 'targetCountry' | 'targetDevice') =>
        [r[key], u?.[key], campaign?.[key]].find((v) => v && v !== 'ALL') ?? 'ALL'
      return {
        ...r,
        unitId: networkUnitId,
        advertiser: campaign?.advertiserId ?? 'house',
        targetCountry: narrowest('targetCountry'),
        targetDevice: narrowest('targetDevice'),
        priority: r.priority || (u?.priority ?? 0),
        dailyCap: r.dailyCap || (u?.dailyCap ?? 0),
        title: r.title || (u?.title ?? ''),
        body: r.body || (u?.description ?? ''),
        cta: r.cta || (u?.cta ?? ''),
        // The .jpg makes Cloudflare cache the image, so it is read from the database once per edit.
        img: r.kind === 'LINK' ? '' : (paths.get(r.id) ?? `/api/ads/img/${r.id}.jpg?v=${updatedAt.getTime()}`),
      }
    })
  const statics = new Map<string, LiveCreative[]>(
    BANNER_SIZES.map((s) => [
      s.size,
      s.files
        .filter((img) => !managed.has(img))
        .map((img) => ({
          id: staticBannerId(img), img, kind: 'BANNER', size: s.size, title: '', body: '', cta: '',
          advertiser: 'house', weight: 1, dailyCap: 0, targetCountry: 'ALL', targetDevice: 'ALL',
          targetBrowser: 'ALL', videoUrl: null, rewardSeconds: 0, unitId: null,
        })),
    ])
  )
  const value = (key: string) => config.find((c) => c.key === key)?.value
  let off: string[] = []
  try {
    off = JSON.parse(value(FORMATS_OFF_KEY) ?? '[]')
  } catch {}
  return {
    at: Date.now(),
    creatives,
    statics,
    off: new Set(off),
    repeat: value(REPEAT_POLICY_KEY) === 'empty' ? 'empty' : 'repeat',
  }
}

/**
 * Everything that can serve right now. Refreshed every 30 seconds by a single query set however
 * many requests arrive; while it refreshes, or if the database is down, the last copy is used.
 * /t re-checks the campaign on every click, so billing is never stale.
 */
export async function liveInventory(): Promise<Inventory> {
  const current = state.inventory
  const age = current ? Date.now() - current.at : Infinity
  if (current && age < 30_000) return current
  if (!state.loading) {
    const generation = state.generation
    const loading: Promise<Inventory> = loadInventory()
      .then((fresh) => {
        if (generation === state.generation) state.inventory = fresh
        return fresh
      })
      .finally(() => {
        if (state.loading === loading) state.loading = null
      })
    state.loading = loading
  }
  if (!current) return state.loading
  const refreshed = state.loading.catch((err) => {
    console.error('[ads inventory]', err)
    return current
  })
  return age < 120_000 ? current : refreshed
}

/** Call after any change to creatives, format switches or the repeat policy. */
export function clearCreativeCache() {
  state.generation++
  state.inventory = null
  state.loading = null
}

/** The candidates for one placement, in the order selectAds should try them. */
export function groupsFor(inv: Inventory, kind: string, sizes: string[]): LiveCreative[][] {
  if (kind !== 'BANNER') return [inv.creatives.filter((c) => c.kind === kind && (kind !== 'VIDEO' || c.videoUrl))]
  const own = sizes.map((size) => inv.creatives.filter((c) => c.kind === 'BANNER' && c.size === size))
  return [...own, ...sizes.map((size) => inv.statics.get(size) ?? [])]
}

const px = (size: string) => size.split('x').map(Number)
/** How a banner of one size is drawn inside a box of another, or null when it would be too small to read. */
export function fitInto(size: string, box: string): string | null {
  const [w, h] = px(size)
  const [bw, bh] = px(box)
  const scale = Math.min(1, bw / w, bh / h)
  return scale < 0.5 ? null : `${Math.round(w * scale)}x${Math.round(h * scale)}`
}

/**
 * Ads of other sizes and kinds that can stand in when a format has none left of its own, so a slot
 * is not empty while there is anything to show. Rewarded video has no stand-in: it needs a video.
 */
export function backupsFor(inv: Inventory, format: string, kind: string, sizes: string[]): LiveCreative[][] {
  if (format === 'rewarded') return []
  const banners = [...inv.creatives.filter((c) => c.kind === 'BANNER'), ...[...inv.statics.values()].flat()]
  const cards = (k: string) => inv.creatives.filter((c) => c.kind === k)
  const boxed = (boxes: string[]) => {
    const area = (s: string) => px(s)[0] * px(s)[1]
    const byShape = new Map<string, LiveCreative[]>()
    for (const c of banners) {
      const show = boxes.flatMap((b) => fitInto(c.size!, b) ?? []).sort((a, b) => area(b) - area(a))[0]
      if (show) byShape.set(show, [...(byShape.get(show) ?? []), { ...c, show }])
    }
    return [...byShape].sort((a, b) => area(b[0]) - area(a[0])).map(([, list]) => list)
  }
  if (kind === 'BANNER') return boxed(sizes)
  if (kind === 'LINK') return [[...cards('NATIVE'), ...cards('INTERSTITIAL'), ...banners]]
  // One group: a visitor sees all of them in turn, not only the largest size
  if (kind === 'INTERSTITIAL') return [cards('NATIVE'), boxed(['300x600', '336x280']).flat()]
  if (format === 'push') return [cards('INTERSTITIAL'), boxed(['300x250']).flat()]
  return [cards(kind === 'NATIVE' ? 'INTERSTITIAL' : 'NATIVE'), boxed(['336x280']).flat()]
}

/** An admin ad unit's own ads come first in the placements made from it. */
export function withUnitFirst(groups: LiveCreative[][], unitId: string | null): LiveCreative[][] {
  if (!unitId) return groups
  return [...groups.map((g) => g.filter((c) => c.unitId === unitId)), ...groups.map((g) => g.filter((c) => c.unitId !== unitId))]
}

/** Live ads per format, for the admin inventory view. */
export function inventoryByFormat(inv: Inventory) {
  return AD_FORMATS.map((f) => {
    const sizes = f.size ? [f.size] : f.key === 'sticky' ? ['728x90', '320x50'] : BANNER_SIZES.map((s) => s.size)
    const ads = groupsFor(inv, f.kind, sizes).flat().filter((c) => c.weight > 0 && inSchedule(c))
    return { format: f.key, name: f.name, ads: ads.length, off: inv.off.has(f.key) }
  })
}

// Links and units are remembered for a minute, so serving costs no query per ad. If the database
// fails, the last known answer keeps the ads running.
const MEMO_MS = 60_000
async function memo<T extends { at: number }>(map: Map<string, T>, key: string, load: () => Promise<T>): Promise<T> {
  const hit = map.get(key)
  if (hit && Date.now() - hit.at < MEMO_MS) return hit
  try {
    const fresh = await load()
    if (map.size > 50_000) map.clear()
    map.set(key, fresh)
    return fresh
  } catch (err) {
    if (hit) return hit
    throw err
  }
}

export function linkInfo(code: string): Promise<LinkInfo> {
  return memo<LinkInfo>(state.links, code, async () => {
    const link = await prisma.trackingLink.findUnique({
      where: { uniqueCode: code },
      select: { id: true, publisherId: true, isActive: true, isDeleted: true, publisher: { select: { isActive: true } } },
    })
    if (!link) return { id: null, at: Date.now() }
    return {
      id: link.id,
      publisherId: link.publisherId,
      ok: link.isActive && !link.isDeleted && link.publisher.isActive,
      at: Date.now(),
    }
  })
}

export function unitInfo(id: string): Promise<UnitInfo> {
  return memo<UnitInfo>(state.units, id, async () => {
    const unit = await prisma.adUnit.findUnique({
      where: { id },
      include: { networkUnit: true, trackingLink: { select: { uniqueCode: true } } },
    })
    if (!unit) return { format: null, at: Date.now() }
    return {
      format: unit.networkUnit?.format ?? unit.format,
      trackingLinkId: unit.trackingLinkId,
      networkUnitId: unit.networkUnitId,
      code: unit.trackingLink.uniqueCode,
      ok: unit.isActive && !unit.isDeleted && (!unit.networkUnit || (unit.networkUnit.isActive && !unit.networkUnit.isDeleted)),
      at: Date.now(),
    }
  })
}
export const forgetUnit = (id?: string) => (id ? state.units.delete(id) : state.units.clear())

/** Adds one to a creative's counter for the given IST day (sites on an older a2p.js copy). */
export function bumpAdStat(creativeId: string, format: string, date: string, field: 'served' | 'viewable' | 'clicks') {
  return prisma.adDailyStat.upsert({
    where: { creativeId_format_date: { creativeId, format, date } },
    create: { creativeId, format, date, [field]: 1 },
    update: { [field]: { increment: 1 } },
  })
}
