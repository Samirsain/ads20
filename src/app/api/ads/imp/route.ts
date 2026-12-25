import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rateLimit'
import { todayIST } from '@/lib/appTime'
import { bumpAdStat, liveInventory } from '@/lib/adServe'
import { adMetrics, logEvent } from '@/lib/adLog'
import { AD_FORMAT_KEYS } from '@/lib/bannerAds'
import { reducedShare } from '@/lib/impressionAdjustment'
import { Prisma } from '@prisma/client'
import { after } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i

function noContent() {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

// GET /api/ads/imp?c=<link code>&u=1&rq=<request id>&cr=<creative id> - fired by a2p.js once an ad
// has been 50% on screen for 1s. With rq the view is counted once per request and ad, however often
// the beacon arrives. Without it (sites running a cached older a2p.js) it is counted as before.
// Counts only: impressions never credit a publisher or charge an advertiser.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('c') ?? ''
  const unique = request.nextUrl.searchParams.get('u') === '1' ? 1 : 0
  const userAgent = request.headers.get('user-agent') ?? ''
  if (!/^[\w-]{1,64}$/.test(code) || !userAgent || BOT_UA.test(userAgent)) return noContent()

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    request.headers.get('x-real-ip') ??
    '127.0.0.1'
  // ponytail: per-instance memory limit, kept generous because Indian mobile carriers put many
  // users behind one IP (CGNAT). Move to a shared store if impressions ever become billable.
  if (!checkRateLimit(`imp:${ip}`, 6000, 60 * 60 * 1000).allowed) {
    adMetrics.rateLimited++
    return noContent()
  }

  const requestId = request.nextUrl.searchParams.get('rq') ?? ''
  const ad = request.nextUrl.searchParams.get('cr') ?? ''
  if (requestId) {
    // Reloading a page over and over does not add up: one visitor adds at most 10 views a minute to an ad.
    if (/^[\w-]{16}$/.test(requestId) && /^\w{1,40}$/.test(ad) && checkRateLimit(`seen:${ip}|${userAgent}|${ad}`, 10, 60_000).allowed) {
      const written = logEvent({ requestId, creativeId: ad, type: 'IMPRESSION', firstToday: unique === 1 })
      after(() => written)
    }
    return noContent()
  }

  const today = todayIST()
  // One statement: unknown, inactive or deleted codes insert nothing.
  after(() =>
    prisma.$executeRaw`
      INSERT INTO "BannerDailyStat" ("id", "trackingLinkId", "publisherId", "date", "impressions", "uniqueVisitors", "reduced")
      SELECT 'bds_' || l."id" || '_' || ${today}, l."id", l."publisherId", ${today}, 1, ${unique}::int,
        ${reducedShare(Prisma.sql`l."publisherId"`)}
      FROM "TrackingLink" l
      WHERE l."uniqueCode" = ${code} AND l."isActive" AND NOT l."isDeleted"
      ON CONFLICT ("trackingLinkId", "date") DO UPDATE SET
        "impressions" = "BannerDailyStat"."impressions" + 1,
        "uniqueVisitors" = "BannerDailyStat"."uniqueVisitors" + EXCLUDED."uniqueVisitors",
        "reduced" = "BannerDailyStat"."reduced" + EXCLUDED."reduced"
    `.catch((err) => console.error('[ads/imp]', err))
  )
  const format = request.nextUrl.searchParams.get('f') ?? ''
  if (/^\w{1,40}$/.test(ad) && AD_FORMAT_KEYS.has(format)) {
    after(() =>
      liveInventory()
        .then(({ creatives }) =>
          creatives.some((c) => c.id === ad) ? bumpAdStat(ad, format, today, 'viewable') : null
        )
        .catch((err) => console.error('[ads/imp cr]', err))
    )
  }

  return noContent()
}
