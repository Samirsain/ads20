import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { REPORT_DAYS, publisherAdReport, reportRange, withRates } from '@/lib/adReport'
import { activePages, inventoryByFormat, liveInventory } from '@/lib/adServe'
import { RAW_LOG_DAYS, metricsSnapshot } from '@/lib/adLog'
import { addDays, todayIST } from '@/lib/appTime'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const OUTCOMES = ['FILLED', 'REPEAT', 'NO_FILL', 'BLOCKED']

// GET /api/admin/ads/monitor?range=day|week|month&outcome=&find=<page view, request, link code or email>
// GET /api/admin/ads/monitor?publisherId=<id>&range= - one publisher's units and numbers
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const q = request.nextUrl.searchParams
    const range = reportRange(q.get('range'))

    const publisherId = q.get('publisherId')
    if (publisherId) {
      const [report, units] = await Promise.all([
        publisherAdReport(publisherId, range, true),
        prisma.adUnit.findMany({
          where: { publisherId, isDeleted: false },
          select: { id: true, name: true, format: true, isActive: true, trackingLink: { select: { uniqueCode: true, isActive: true, isDeleted: true } } },
        }),
      ])
      return NextResponse.json({ success: true, data: { report, units } })
    }

    const from = addDays(todayIST(), 1 - REPORT_DAYS[range])
    const outcome = q.get('outcome') ?? ''
    const find = (q.get('find') ?? '').trim().slice(0, 100)
    const byOutcome = OUTCOMES.includes(outcome) ? Prisma.sql`AND r."outcome" = ${outcome}` : Prisma.empty
    const byText = find
      ? Prisma.sql`AND (r."pageViewId" = ${find} OR r."id" = ${find} OR l."uniqueCode" = ${find} OR p."email" = ${find.toLowerCase()})`
      : Prisma.empty

    const pingAt = performance.now()
    await prisma.$queryRaw`SELECT 1`
    const dbMs = Math.round((performance.now() - pingAt) * 10) / 10

    const [log, reasons, duplicates, publishers, inventory] = await Promise.all([
      prisma.$queryRaw<{ creativeIds: string[] }[]>`
        SELECT r.*, l."uniqueCode", p."email",
          COALESCE((SELECT array_agg(e."type" ORDER BY e."createdAt") FROM "AdEvent" e WHERE e."requestId" = r."id"), '{}') AS "events"
        FROM "AdRequest" r
        LEFT JOIN "TrackingLink" l ON l."id" = r."trackingLinkId"
        LEFT JOIN "Publisher" p ON p."id" = r."publisherId"
        WHERE true ${byOutcome} ${byText}
        ORDER BY r."createdAt" DESC LIMIT 60`,
      prisma.$queryRaw`
        SELECT "outcome", "reason", "format", count(*)::int AS "count" FROM "AdRequest"
        WHERE "outcome" <> 'FILLED' AND "createdAt" > now() AT TIME ZONE 'UTC' - interval '24 hours'
        GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 30`,
      // Checked from the log itself, not from what the engine says it did. "unexpected" repeats were
      // not chosen by the fallback policy and must stay at 0.
      prisma.$queryRaw<{ pages: number; unexpected: number }[]>`
        SELECT count(*)::int AS "pages", count(*) FILTER (WHERE d."first" > 1)::int AS "unexpected" FROM (
          SELECT count(*) FILTER (WHERE r."outcome" = 'FILLED') AS "first"
          FROM "AdRequest" r, unnest(r."creativeIds") c
          WHERE r."pageViewId" <> '' AND r."createdAt" > now() AT TIME ZONE 'UTC' - interval '24 hours'
          GROUP BY r."pageViewId", r."trackingLinkId", c HAVING count(*) > 1
        ) d`,
      prisma.$queryRaw<Parameters<typeof withRates>[0][]>`
        SELECT s."publisherId", p."name", p."email", p."isActive",
          (SELECT count(*)::int FROM "AdUnit" u WHERE u."publisherId" = s."publisherId" AND NOT u."isDeleted") AS "units",
          SUM(s."requests")::int AS "requests", SUM(s."filled")::int AS "filled", SUM(s."blocked")::int AS "blocked",
          COUNT(DISTINCT s."creativeId") FILTER (WHERE s."selected" > 0)::int AS "uniqueAds",
          SUM(s."selected")::int AS "selected", SUM(s."repeats")::int AS "repeats",
          SUM(s."impressions")::int AS "impressions", SUM(s."clicks")::int AS "clicks", SUM(s."failed")::int AS "failed"
        FROM "AdSlotDailyStat" s LEFT JOIN "Publisher" p ON p."id" = s."publisherId"
        WHERE s."date" >= ${from} GROUP BY s."publisherId", p."name", p."email", p."isActive"
        ORDER BY "requests" DESC LIMIT 100`,
      liveInventory(),
    ])
    const names = await prisma.adCreative.findMany({
      where: { id: { in: [...new Set(log.flatMap((r) => r.creativeIds))] } },
      select: { id: true, name: true },
    })
    return NextResponse.json({
      success: true,
      data: {
        system: { ...metricsSnapshot(), activePages: activePages(), dbMs, logDays: RAW_LOG_DAYS },
        inventory: inventoryByFormat(inventory),
        reasons,
        duplicates: duplicates[0],
        publishers: publishers.map(withRates),
        log,
        names: Object.fromEntries(names.map((n) => [n.id, n.name])),
      },
    })
  } catch (error) {
    console.error('[admin/ads/monitor GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
