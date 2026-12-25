import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { REPORT_DAYS, reportRange } from '@/lib/adReport'
import { ALL_PUBLISHERS } from '@/lib/impressionAdjustment'
import { addDays, todayIST } from '@/lib/appTime'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const ACTION = 'IMPRESSION_ADJUSTMENT_SET'
const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

type Setting = { percent: unknown; isActive: boolean; reason: string; updatedAt: Date }
const view = (s: Setting | null | undefined) =>
  s ? { percent: Number(s.percent), isActive: s.isActive, reason: s.reason, updatedAt: s.updatedAt } : null

// GET /api/admin/impressions?range=day|week|month|all - every publisher, with or without website data
// GET /api/admin/impressions?publisherId=<id>&range= - that publisher's links, days, sites and changes
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const q = request.nextUrl.searchParams
    const from = q.get('range') === 'all' ? '' : addDays(todayIST(), 1 - REPORT_DAYS[reportRange(q.get('range'))])

    const publisherId = q.get('publisherId')
    if (publisherId) {
      const [links, days, sites, history] = await Promise.all([
        prisma.$queryRaw`
          SELECT l."id", l."name", l."uniqueCode", SUM(b."impressions")::int AS "original",
            ROUND(SUM(b."impressions" - b."reduced"))::int AS "adjusted", SUM(b."uniqueVisitors")::int AS "visitors"
          FROM "BannerDailyStat" b JOIN "TrackingLink" l ON l."id" = b."trackingLinkId"
          WHERE b."publisherId" = ${publisherId} AND b."date" >= ${from}
          GROUP BY l."id", l."name", l."uniqueCode" ORDER BY "original" DESC`,
        prisma.$queryRaw`
          SELECT "date", SUM("impressions")::int AS "original",
            ROUND(SUM("impressions" - "reduced"))::int AS "adjusted", SUM("uniqueVisitors")::int AS "visitors"
          FROM "BannerDailyStat" WHERE "publisherId" = ${publisherId} AND "date" >= ${from}
          GROUP BY "date" ORDER BY "date" DESC LIMIT 60`,
        // Websites are known from the page a visitor clicked an ad on.
        prisma.$queryRaw`
          SELECT substring("referrer" from '^https?://([^/:?#]+)') AS "site", count(*)::int AS "clicks"
          FROM "Click" WHERE "publisherId" = ${publisherId} AND "adFormat" IS NOT NULL AND "referrer" LIKE 'http%'
            AND to_char("timestamp" + interval '330 minutes', 'YYYY-MM-DD') >= ${from}
          GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
        prisma.adminAuditLog.findMany({
          where: { action: ACTION, targetId: { in: [publisherId, ALL_PUBLISHERS] } },
          orderBy: { createdAt: 'desc' },
          take: 30,
          select: { id: true, actorEmail: true, targetId: true, reason: true, metadata: true, createdAt: true },
        }),
      ])
      return NextResponse.json({ success: true, data: { links, days, sites, history } })
    }

    const [publishers, stats, clicks, settings] = await Promise.all([
      prisma.publisher.findMany({ select: { id: true, name: true, email: true, isActive: true }, orderBy: { createdAt: 'desc' } }),
      prisma.$queryRaw<{ publisherId: string; original: number; adjusted: number; visitors: number; links: number }[]>`
        SELECT "publisherId", SUM("impressions")::int AS "original",
          ROUND(SUM("impressions" - "reduced"))::int AS "adjusted", SUM("uniqueVisitors")::int AS "visitors",
          COUNT(DISTINCT "trackingLinkId")::int AS "links"
        FROM "BannerDailyStat" WHERE "date" >= ${from} GROUP BY 1`,
      prisma.$queryRaw<{ publisherId: string; clicks: number }[]>`
        SELECT "publisherId", SUM("clicks")::int AS "clicks" FROM "AdSlotDailyStat" WHERE "date" >= ${from} GROUP BY 1`,
      prisma.impressionAdjustment.findMany(),
    ])
    const statOf = new Map(stats.map((s) => [s.publisherId, s]))
    const clicksOf = new Map(clicks.map((c) => [c.publisherId, c.clicks]))
    const settingOf = new Map(settings.map((s) => [s.publisherId, s]))
    const global = settingOf.get(ALL_PUBLISHERS)
    const rows = publishers
      .map((p) => {
        const s = statOf.get(p.id)
        const own = settingOf.get(p.id)
        const applied = own ?? global
        return {
          ...p,
          original: s?.original ?? 0,
          adjusted: s?.adjusted ?? 0,
          visitors: s?.visitors ?? 0,
          links: s?.links ?? 0,
          clicks: clicksOf.get(p.id) ?? 0,
          own: view(own),
          effectivePercent: applied?.isActive ? Number(applied.percent) : 0,
        }
      })
      .sort((a, b) => b.original - a.original)
    return NextResponse.json({ success: true, data: { global: view(global), rows } })
  } catch (error) {
    console.error('[admin/impressions GET]', error)
    return bad('Internal server error', 500)
  }
}

const schema = z.object({
  publisherId: z.string().min(1).max(64), // or 'ALL' for the global setting
  // null removes the publisher's own setting, so the global one applies again.
  percent: z
    .number('Enter a percentage')
    // Positive = not counted, negative = added on top
    .min(-500, 'At most 500% can be added')
    .max(100, 'At most 100% can be taken off')
    .refine((n) => /^-?\d+(\.\d{1,2})?$/.test(String(n)), 'Use at most 2 decimals')
    .nullable(),
  isActive: z.boolean().default(true),
  reason: z.string().trim().min(5, 'Give the reason (at least 5 characters). The publisher sees it.').max(300),
})

// PUT: set, switch on/off or clear an adjustment. Applies to impressions counted from now on.
export async function PUT(request: NextRequest) {
  const admin = getAdminFromRequest(request)
  if (!admin) return unauthorizedResponse()
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'Invalid request')
  const { publisherId, percent, isActive, reason } = parsed.data
  try {
    if (publisherId !== ALL_PUBLISHERS && !(await prisma.publisher.findUnique({ where: { id: publisherId }, select: { id: true } })))
      return bad('Publisher not found', 404)
    await prisma.$transaction(async (tx) => {
      const before = await tx.impressionAdjustment.findUnique({ where: { publisherId } })
      if (percent === null) await tx.impressionAdjustment.deleteMany({ where: { publisherId } })
      else {
        const data = { percent, isActive, reason }
        await tx.impressionAdjustment.upsert({ where: { publisherId }, create: { publisherId, ...data }, update: data })
      }
      await tx.adminAuditLog.create({
        data: {
          actorAdminId: admin.adminId,
          actorEmail: admin.email ?? null,
          action: ACTION,
          targetType: 'PUBLISHER',
          targetId: publisherId,
          affectedCount: 1,
          reason,
          metadata: {
            from: before && { percent: Number(before.percent), isActive: before.isActive },
            to: percent === null ? null : { percent, isActive },
          },
        },
      })
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[admin/impressions PUT]', error)
    return bad('Internal server error', 500)
  }
}
