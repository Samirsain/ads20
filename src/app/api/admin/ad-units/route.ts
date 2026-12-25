import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { REPORT_DAYS, reportRange, withRates } from '@/lib/adReport'
import { addDays, startOfDay, todayIST } from '@/lib/appTime'
import { UNIT_FORMATS } from '@/lib/bannerAds'
import { CREATIVE_DEVICES, clearCreativeCache, forgetUnit } from '@/lib/adServe'
import { clickUrlSchema, countriesSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const fields = {
  name: z.string().trim().min(1, 'Give the ad unit a name').max(100),
  format: z.string().refine((f) => UNIT_FORMATS.includes(f), 'Pick an ad unit type'),
  title: z.string().trim().max(90),
  description: z.string().trim().max(200),
  cta: z.string().trim().max(24),
  clickUrl: clickUrlSchema.nullable(),
  isActive: z.boolean(),
  priority: z.coerce.number().int().min(0).max(100),
  dailyCap: z.coerce.number().int().min(0).max(100),
  targetCountry: countriesSchema,
  targetDevice: z.enum(CREATIVE_DEVICES),
  startAt: z.iso.datetime().nullable(),
  endAt: z.iso.datetime().nullable(),
}
const updateSchema = z.object(fields).partial()
const createSchema = updateSchema.required({ name: true, format: true })

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const failed = (where: string, error: unknown) => {
  console.error(`[admin/ad-units ${where}]`, error)
  return bad('Internal server error', 500)
}
const live = () => {
  clearCreativeCache()
  forgetUnit()
}

type Counts = { id: string; requests: number; filled: number; impressions: number; clicks: number }

// GET /api/admin/ad-units?range=day|week|month - every ad unit with its ads and its report
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const range = reportRange(request.nextUrl.searchParams.get('range'))
    const from = addDays(todayIST(), 1 - REPORT_DAYS[range])
    const [units, counts, ads, money] = await Promise.all([
      prisma.networkAdUnit.findMany({
        where: { isDeleted: false },
        orderBy: { createdAt: 'desc' },
        include: {
          creatives: {
            orderBy: { createdAt: 'desc' },
            omit: { image: true },
          },
          _count: { select: { placements: { where: { isDeleted: false } } } },
        },
      }),
      // A unit's numbers: everything in the placements made from it, plus its own ads wherever else
      // they were shown (older codes of the same kind), where each showing is one filled request.
      prisma.$queryRaw<Counts[]>`
        SELECT x."id", SUM(x."requests")::int AS "requests", SUM(x."filled")::int AS "filled",
          SUM(x."impressions")::int AS "impressions", SUM(x."clicks")::int AS "clicks"
        FROM (
          SELECT p."networkUnitId" AS "id", s."requests", s."filled", s."impressions", s."clicks"
          FROM "AdSlotDailyStat" s JOIN "AdUnit" p ON p."id" = s."adUnitId"
          WHERE p."networkUnitId" IS NOT NULL AND s."date" >= ${from}
          UNION ALL
          SELECT c."networkUnitId", s."selected", s."selected", s."impressions", s."clicks"
          FROM "AdSlotDailyStat" s JOIN "AdCreative" c ON c."id" = s."creativeId"
            LEFT JOIN "AdUnit" p ON p."id" = s."adUnitId"
          WHERE c."networkUnitId" IS NOT NULL AND p."networkUnitId" IS DISTINCT FROM c."networkUnitId" AND s."date" >= ${from}
        ) x GROUP BY 1`,
      prisma.$queryRaw<{ id: string; impressions: number; clicks: number }[]>`
        SELECT s."creativeId" AS "id", SUM(s."impressions")::int AS "impressions", SUM(s."clicks")::int AS "clicks"
        FROM "AdSlotDailyStat" s JOIN "AdCreative" c ON c."id" = s."creativeId"
        WHERE c."networkUnitId" IS NOT NULL AND s."date" >= ${from} GROUP BY 1`,
      prisma.$queryRaw<{ id: string; revenue: number }[]>`
        SELECT u."id", SUM(v."amount")::float8 AS "revenue"
        FROM "Conversion" v JOIN "Click" k ON k."id" = v."clickId"
          LEFT JOIN "AdUnit" p ON p."id" = k."adUnitId" LEFT JOIN "AdCreative" c ON c."id" = k."adCreativeId"
          JOIN "NetworkAdUnit" u ON u."id" = p."networkUnitId" OR u."id" = c."networkUnitId"
        WHERE v."isValid" AND k."adFormat" IS NOT NULL AND v."createdAt" >= ${startOfDay(from).toISOString()}::timestamp
        GROUP BY 1`,
    ])
    const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]))
    const [countOf, adOf, moneyOf] = [byId(counts), byId(ads), byId(money)]
    return NextResponse.json({
      success: true,
      data: {
        units: units.map(({ creatives, _count, ...u }) => {
          const c = countOf.get(u.id) ?? { requests: 0, filled: 0, impressions: 0, clicks: 0 }
          const { ctr, fillRate } = withRates({ ...c, uniqueAds: 0, selected: 0, repeats: 0, failed: 0 })
          return {
            ...u,
            placements: _count.placements,
            report: { ...c, id: undefined, ctr, fillRate, revenue: moneyOf.get(u.id)?.revenue ?? 0 },
            creatives: creatives.map(({ updatedAt, ...a }) => ({
              ...a,
              imageUrl: a.kind === 'LINK' ? '' : `/api/ads/img/${a.id}?v=${updatedAt.getTime()}`,
              impressions: adOf.get(a.id)?.impressions ?? 0,
              clicks: adOf.get(a.id)?.clicks ?? 0,
            })),
          }
        }),
      },
    })
  } catch (error) {
    return failed('GET', error)
  }
}

const dates = (d: { startAt?: string | null; endAt?: string | null }) => !d.startAt || !d.endAt || d.startAt < d.endAt

export async function POST(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const parsed = createSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    if (!dates(parsed.data)) return bad('The end must be after the start')
    const unit = await prisma.networkAdUnit.create({ data: parsed.data, select: { id: true } })
    live()
    return NextResponse.json({ success: true, data: unit }, { status: 201 })
  } catch (error) {
    return failed('POST', error)
  }
}

// PATCH /api/admin/ad-units?id= - live on every website within seconds. The format can only change
// while the unit has no ads, because their pictures were made for it.
export async function PATCH(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const parsed = updateSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const unit = await prisma.networkAdUnit.findFirst({ where: { id, isDeleted: false }, include: { _count: { select: { creatives: true } } } })
    if (!unit) return bad('Ad unit not found', 404)
    if (parsed.data.format && parsed.data.format !== unit.format && unit._count.creatives)
      return bad('This ad unit already has ads made for its type. Create a new ad unit for another type.')
    const merged = { startAt: unit.startAt?.toISOString() ?? null, endAt: unit.endAt?.toISOString() ?? null, ...parsed.data }
    if (!dates(merged)) return bad('The end must be after the start')
    await prisma.networkAdUnit.update({ where: { id }, data: parsed.data })
    live()
    return NextResponse.json({ success: true })
  } catch (error) {
    return failed('PATCH', error)
  }
}

// DELETE /api/admin/ad-units?id= - its ads stop and its codes stop filling; reports are kept
export async function DELETE(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const { count } = await prisma.networkAdUnit.updateMany({
      where: { id, isDeleted: false },
      data: { isDeleted: true, isActive: false },
    })
    if (!count) return bad('Ad unit not found', 404)
    live()
    return NextResponse.json({ success: true })
  } catch (error) {
    return failed('DELETE', error)
  }
}
