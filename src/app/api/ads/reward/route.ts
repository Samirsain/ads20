import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rateLimit'
import { eventId, logEvent } from '@/lib/adLog'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }
const RQ = /^[\w-]{16}$/
const no = (reason: string, status = 200) => Response.json({ ok: false, reason }, { status, headers })

// Rewards are granted by the publisher's site to its own visitor; Ads2Pub only confirms that the
// video was really watched. No Ads2Pub balance changes here.

// POST /api/ads/reward {rq, cr} (text/plain JSON, so browsers skip the CORS preflight) - a2p.js
// claims the reward after the video. The watch time is checked against server timestamps.
export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? request.headers.get('x-real-ip') ?? '127.0.0.1'
    if (!checkRateLimit(`reward:${ip}`, 300, 60 * 60 * 1000).allowed) return no('RATE_LIMITED', 429)
    const body = (await request.json().catch(() => null)) as { rq?: unknown; cr?: unknown } | null
    const requestId = String(body?.rq ?? '')
    const creativeId = String(body?.cr ?? '')
    if (!RQ.test(requestId) || !/^\w{1,40}$/.test(creativeId)) return no('INVALID', 400)

    const claim = { requestId, creativeId, type: 'REWARD' as const }
    const [ad, creative, start] = await Promise.all([
      prisma.adRequest.findUnique({ where: { id: requestId }, select: { format: true, creativeIds: true } }),
      prisma.adCreative.findUnique({ where: { id: creativeId }, select: { rewardSeconds: true } }),
      prisma.adEvent.findUnique({
        where: { id: eventId({ requestId, creativeId, type: 'VIDEO_START' }) },
        select: { createdAt: true },
      }),
    ])
    if (ad?.format !== 'rewarded' || !creative || !ad.creativeIds.includes(creativeId)) return no('INVALID', 400)
    // 1 second of tolerance for the start beacon arriving late
    if (!start || Date.now() - start.createdAt.getTime() < (creative.rewardSeconds - 1) * 1000) return no('NOT_WATCHED')

    await logEvent(claim)
    const saved = await prisma.adEvent.findUnique({ where: { id: eventId(claim) }, select: { id: true } })
    return saved ? Response.json({ ok: true, rewardId: requestId }, { headers }) : no('NOT_SAVED', 503)
  } catch (error) {
    console.error('[ads/reward POST]', error)
    return no('ERROR', 500)
  }
}

// GET /api/ads/reward?id=<rewardId>&c=<link code> - the publisher's server checks a reward before
// granting it. A reward id stays valid for 2 days; the publisher must accept each id only once.
export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const code = request.nextUrl.searchParams.get('c') ?? ''
    if (!RQ.test(id) || !/^[\w-]{1,64}$/.test(code)) return no('INVALID', 400)
    const [event, link] = await Promise.all([
      prisma.adEvent.findFirst({ where: { requestId: id, type: 'REWARD' }, select: { createdAt: true, trackingLinkId: true } }),
      prisma.trackingLink.findUnique({ where: { uniqueCode: code }, select: { id: true } }),
    ])
    if (!event || event.trackingLinkId !== link?.id) return no('NOT_FOUND', 404)
    return Response.json({ ok: true, rewardId: id, completedAt: event.createdAt }, { headers })
  } catch (error) {
    console.error('[ads/reward GET]', error)
    return no('ERROR', 500)
  }
}
