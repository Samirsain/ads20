import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rateLimit'
import { todayIST } from '@/lib/appTime'
import { bumpAdStat, liveCreatives } from '@/lib/adServe'
import { AD_FORMAT_KEYS } from '@/lib/bannerAds'
import { after } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i

function noContent() {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

// GET /api/ads/imp?c=<link code>&u=1&cr=<creative id>&f=<format> — fired by a2p.js once an ad has
// been 50% on screen for 1s. cr/f are absent for the static fallback banners.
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
  if (!checkRateLimit(`imp:${ip}`, 600, 60 * 60 * 1000).allowed) return noContent()

  const today = todayIST()
  // One statement: unknown, inactive or deleted codes insert nothing.
  after(() =>
    prisma.$executeRaw`
      INSERT INTO "BannerDailyStat" ("id", "trackingLinkId", "publisherId", "date", "impressions", "uniqueVisitors")
      SELECT 'bds_' || l."id" || '_' || ${today}, l."id", l."publisherId", ${today}, 1, ${unique}::int
      FROM "TrackingLink" l
      WHERE l."uniqueCode" = ${code} AND l."isActive" AND NOT l."isDeleted"
      ON CONFLICT ("trackingLinkId", "date") DO UPDATE SET
        "impressions" = "BannerDailyStat"."impressions" + 1,
        "uniqueVisitors" = "BannerDailyStat"."uniqueVisitors" + EXCLUDED."uniqueVisitors"
    `.catch((err) => console.error('[ads/imp]', err))
  )
  const creativeId = request.nextUrl.searchParams.get('cr') ?? ''
  const format = request.nextUrl.searchParams.get('f') ?? ''
  if (/^\w{1,40}$/.test(creativeId) && AD_FORMAT_KEYS.has(format)) {
    after(() =>
      liveCreatives()
        .then(({ creatives }) =>
          creatives.some((c) => c.id === creativeId) ? bumpAdStat(creativeId, format, today, 'viewable') : null
        )
        .catch((err) => console.error('[ads/imp cr]', err))
    )
  }

  return noContent()
}
