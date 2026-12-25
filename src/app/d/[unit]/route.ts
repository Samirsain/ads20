import { visitorDevice } from '@/lib/campaigns'
import { checkRateLimit } from '@/lib/rateLimit'
import { backupsFor, groupsFor, linkInfo, liveInventory, pageFor, selectAds, unitInfo, visitorBrowser, visitorOs, withUnitFirst } from '@/lib/adServe'
import { logRequest } from '@/lib/adLog'
import { after } from 'next/server'
import { nanoid } from 'nanoid'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const go = (location: string) => new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } })

// GET /d/<ad unit id> - direct link: picks an ad and hands the visit to /t/<code>, which records,
// bills and redirects it like every other ad click. With nothing to show, or on any trouble, the
// visitor still gets the publisher's normal link.
export async function GET(request: NextRequest, { params }: { params: Promise<{ unit: string }> }) {
  const { unit: id } = await params
  if (!/^[\w-]{1,40}$/.test(id)) return new Response('Not found', { status: 404 })
  let code = ''
  try {
    const unit = await unitInfo(id)
    if (unit.format !== 'direct') return new Response('Not found', { status: 404 })
    code = unit.code
    const h = request.headers
    const ip = h.get('x-forwarded-for')?.split(',')[0].trim() ?? h.get('x-real-ip') ?? '127.0.0.1'
    const ua = h.get('user-agent') ?? ''
    const device = visitorDevice(ua)
    const [link, inv] = await Promise.all([linkInfo(code), liveInventory()])
    if (link.id === null || !link.ok || !unit.ok || inv.off.has('direct') || device === 'BOT' || !checkRateLimit(`direct:${ip}`, 100).allowed)
      return go(`/t/${code}`)

    const country = (h.get('cf-ipcountry') || h.get('x-country-code') || 'XX').trim().slice(0, 8)
    // The same visitor gets a different ad on each visit for half an hour.
    const { ads, repeated, reason } = selectAds(
      [...withUnitFirst(groupsFor(inv, 'LINK', []), unit.networkUnitId), ...backupsFor(inv, 'direct', 'LINK', [])],
      1,
      { country, device, browser: visitorBrowser(ua), os: visitorOs(ua) },
      { recent: new Set(), capped: new Set(), page: pageFor(`direct:${id}|${ip}|${ua}`), repeat: true }
    )
    const rq = nanoid(16)
    const written = logRequest({
      id: rq, pageViewId: '', placement: 0, trackingLinkId: link.id, publisherId: link.publisherId, adUnitId: id,
      format: 'direct', outcome: repeated ? 'REPEAT' : ads.length ? 'FILLED' : 'NO_FILL', reason: reason ?? '',
      creativeIds: ads.map((a) => a.id), country, device, latencyMs: 0,
    })
    after(() => written)
    return go(ads.length ? `/t/${code}?cr=${ads[0].id}&f=direct&rq=${rq}&u=${id}` : `/t/${code}`)
  } catch (err) {
    console.error('[d/[unit]]', err)
    return code ? go(`/t/${code}`) : new Response('Temporarily unavailable', { status: 503 })
  }
}
