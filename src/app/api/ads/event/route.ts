import { checkRateLimit } from '@/lib/rateLimit'
import { visitorDevice } from '@/lib/campaigns'
import { adMetrics, logEvent, type AdEventType } from '@/lib/adLog'
import { after } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const TYPES: Record<string, AdEventType> = { start: 'VIDEO_START', complete: 'VIDEO_COMPLETE', fail: 'FAILED' }

// GET /api/ads/event?rq=<request id>&cr=<creative id>&t=start|complete|fail - beacons from a2p.js.
// Impressions go to /api/ads/imp, clicks through /t/<code>, rewards to /api/ads/reward.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams
  const requestId = q.get('rq') ?? ''
  const creativeId = q.get('cr') ?? ''
  const type = TYPES[q.get('t') ?? '']
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? request.headers.get('x-real-ip') ?? '127.0.0.1'
  if (
    type &&
    /^[\w-]{16}$/.test(requestId) &&
    /^\w{1,40}$/.test(creativeId) &&
    visitorDevice(request.headers.get('user-agent') ?? '') !== 'BOT'
  ) {
    if (checkRateLimit(`event:${ip}`, 6000, 60 * 60 * 1000).allowed) {
      const written = logEvent({ requestId, creativeId, type })
      after(() => written)
    } else adMetrics.rateLimited++
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}
