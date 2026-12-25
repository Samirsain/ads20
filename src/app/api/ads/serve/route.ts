import { checkRateLimit } from '@/lib/rateLimit'
import { visitorDevice } from '@/lib/campaigns'
import { AD_FORMATS, BANNER_SIZES } from '@/lib/bannerAds'
import {
  backupsFor, groupsFor, linkInfo, liveInventory, pageFor, selectAds, unitInfo, visitorBrowser, visitorOs, withUnitFirst,
  type LiveCreative,
} from '@/lib/adServe'
import { adMetrics, logRequest, recordLatency, type AdRequestLog } from '@/lib/adLog'
import { after } from 'next/server'
import { nanoid } from 'nanoid'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const FORMATS = new Map(AD_FORMATS.map((f) => [f.key, f]))
const SIZES = new Set(BANNER_SIZES.map((s) => s.size))
const ID = /^[\w-]{1,40}$/

function json(body: unknown) {
  return Response.json(body, {
    headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' },
  })
}
const list = (param: string | null) => (param ?? '').split(',').slice(0, 50)
const ids = (param: string | null) => new Set(list(param).filter((id) => ID.test(id)))

// GET /api/ads/serve?c=<link code>&f=<format>&pv=<page view>&p=<placement no.>&u=<ad unit>
//   &s=<sizes that fit, largest first>&n=<count, native-reco only>&r=<recently seen>&k=<capped>&v=2
// v=2 = this copy of a2p.js can draw backup ads of another size or kind.
// ?preview=<admin ad unit>&f=<format> answers the panels' previews; it is never logged or counted.
// Called by a2p.js once per placement. Every answer carries its own request id (rq), which the
// impression, click and video events send back. Returns { ads: [] } when nothing fits.
export async function GET(request: NextRequest) {
  const started = performance.now()
  adMetrics.inFlight++
  adMetrics.peakInFlight = Math.max(adMetrics.peakInFlight, adMetrics.inFlight)
  try {
    return await serve(request, started)
  } catch (err) {
    adMetrics.errors++
    console.error('[ads/serve]', err)
    return Response.json({ ads: [] }, { status: 503, headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } })
  } finally {
    adMetrics.inFlight--
    recordLatency(performance.now() - started)
  }
}

async function serve(request: NextRequest, started: number) {
  const q = request.nextUrl.searchParams
  if (q.has('preview')) return preview(q)
  const code = q.get('c') ?? ''
  const unitId = q.get('u') ?? ''
  const ua = request.headers.get('user-agent') ?? ''
  const device = visitorDevice(ua)
  if (!/^[\w-]{1,64}$/.test(code) || device === 'BOT' || (unitId && !ID.test(unitId))) return json({ ads: [] })

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? request.headers.get('x-real-ip') ?? '127.0.0.1'
  // Generous because Indian mobile carriers put many visitors behind one IP (CGNAT), and one page
  // makes several requests.
  if (!checkRateLimit(`serve:${ip}`, 6000, 60 * 60 * 1000).allowed) {
    adMetrics.rateLimited++
    return json({ ads: [] })
  }

  // Everything that waits happens before the pick; from pageFor() on there is no await, which is
  // what makes parallel placements of one page safe.
  const [link, unit, inv] = await Promise.all([linkInfo(code), unitId ? unitInfo(unitId) : null, liveInventory()])
  if (link.id === null) {
    adMetrics.unknownLinks++
    return json({ ads: [] })
  }
  const unitOk = unit === null || (unit.format !== null && unit.trackingLinkId === link.id)
  const format = FORMATS.get((unitOk && unit?.format) || (q.get('f') ?? ''))
  if (!format) return json({ ads: [] })

  const pv = q.get('pv') ?? ''
  const pageViewId = /^[\w-]{8,40}$/.test(pv) ? pv : ''
  const country = (request.headers.get('cf-ipcountry') || request.headers.get('x-country-code') || 'XX').trim().slice(0, 8)
  const entry: AdRequestLog = {
    id: nanoid(16),
    pageViewId,
    placement: Math.min(Math.max(Math.trunc(Number(q.get('p'))) || 0, 0), 999),
    trackingLinkId: link.id,
    publisherId: link.publisherId,
    adUnitId: unitOk ? unitId : '',
    format: format.key,
    outcome: 'BLOCKED',
    reason: '',
    creativeIds: [],
    country,
    device,
    latencyMs: 0,
  }
  const finish = (body: object = { ads: [] }) => {
    entry.latencyMs = Math.round(performance.now() - started)
    const written = logRequest(entry)
    after(() => written)
    return json({ rq: entry.id, format: format.key, ...body })
  }

  const blocked = !link.ok
    ? 'LINK_OFF'
    : !unitOk
      ? 'UNKNOWN_UNIT'
      : unit?.format && !unit.ok
        ? 'UNIT_OFF'
        : inv.off.has(format.key)
          ? 'FORMAT_OFF'
          : ''
  if (blocked) {
    entry.reason = blocked
    return finish()
  }

  const sizes = sizesFor(format, device, q.get('s')).filter((s) => format.size || !inv.off.has(`banner-${s}`))
  const n = format.key === 'native-reco' ? Math.min(Math.max(Math.trunc(Number(q.get('n'))) || 4, 1), 6) : 1

  // Sites still running a cached older a2p.js send no page view id. Their placements all ask within
  // moments of each other, so the same visitor on the same page inside 5 seconds is one page view.
  const page = pageViewId
    ? pageFor(`${code}:${pageViewId}`)
    : pageFor(`old:${ip}|${ua}|${request.headers.get('referer') ?? ''}`, 5000)
  const own = withUnitFirst(groupsFor(inv, format.kind, sizes), unit?.format ? unit.networkUnitId : null)
  const { ads, repeated, reason } = selectAds(
    q.get('v') === '2' ? [...own, ...backupsFor(inv, format.key, format.kind, sizes)] : own,
    n,
    { country, device, browser: visitorBrowser(ua), os: visitorOs(ua) },
    { recent: ids(q.get('r')), capped: ids(q.get('k')), page, repeat: inv.repeat === 'repeat' }
  )
  entry.outcome = repeated ? 'REPEAT' : ads.length ? 'FILLED' : 'NO_FILL'
  entry.reason = reason ?? ''
  entry.creativeIds = ads.map((c) => c.id)

  return finish({
    size: ads[0]?.size ?? undefined,
    ads: ads.map(publicAd),
  })
}

type Format = (typeof AD_FORMATS)[number]
// Sticky picks its size from the device, responsive formats use what the page says fits.
function sizesFor(format: Format, device: string, fits: string | null) {
  if (format.size) return [format.size]
  if (format.key === 'sticky') return [device === 'DESKTOP' ? '728x90' : '320x50']
  return format.kind === 'BANNER' ? list(fits).filter((s) => SIZES.has(s)) : []
}

const publicAd = (c: LiveCreative) => ({
  // Older a2p.js copies expect packaged files to have an empty id and a rotationId.
  id: c.id.startsWith('static_') ? '' : c.id,
  rotationId: c.id,
  kind: c.kind,
  show: c.show ?? c.size ?? undefined,
  img: c.img,
  title: c.title,
  body: c.body,
  cta: c.cta,
  cap: c.dailyCap,
  ...(c.videoUrl && { video: c.videoUrl, seconds: c.rewardSeconds }),
})

async function preview(q: URLSearchParams) {
  const format = FORMATS.get(q.get('f') ?? '')
  if (!format) return json({ ads: [] })
  const inv = await liveInventory()
  const sizes = sizesFor(format, q.get('d') === 'mobile' ? 'ANDROID' : 'DESKTOP', q.get('s'))
  const own = withUnitFirst(groupsFor(inv, format.kind, sizes), q.get('preview'))
  const pool = [...own, ...backupsFor(inv, format.key, format.kind, sizes)].find((g) => g.length) ?? []
  const start = Math.floor(Math.random() * pool.length)
  const ads = [...pool.slice(start), ...pool.slice(0, start)].slice(0, format.key === 'native-reco' ? 4 : 1)
  return json({ format: format.key, size: ads[0]?.size ?? undefined, ads: ads.map(publicAd) })
}
