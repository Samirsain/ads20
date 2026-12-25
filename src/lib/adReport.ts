import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { addDays, startOfDay, todayIST } from '@/lib/appTime'
import { currentAdjustment } from '@/lib/impressionAdjustment'

export const REPORT_DAYS = { day: 1, week: 7, month: 30 } as const
export type ReportRange = keyof typeof REPORT_DAYS
export const reportRange = (v: string | null): ReportRange => (v && v in REPORT_DAYS ? (v as ReportRange) : 'week')

type Counts = {
  requests: number
  filled: number
  uniqueAds: number
  selected: number
  repeats: number
  impressions: number
  measured?: number // before the traffic-quality adjustment
  clicks: number
  failed: number
}
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 10_000) / 100 : 0)
/** CTR = clicks / impressions, fill rate = filled / eligible requests, duplicate rate = repeats / ads served. */
export const withRates = <T extends Counts>(c: T) => ({
  ...c,
  ctr: pct(c.clicks, c.impressions),
  fillRate: pct(c.filled, c.requests),
  duplicateRate: pct(c.repeats, c.selected),
})

const COUNTS = (original: boolean) => Prisma.sql`
  COALESCE(SUM("requests"), 0)::int AS "requests", COALESCE(SUM("filled"), 0)::int AS "filled",
  COUNT(DISTINCT "creativeId") FILTER (WHERE "selected" > 0)::int AS "uniqueAds",
  COALESCE(SUM("selected"), 0)::int AS "selected", COALESCE(SUM("repeats"), 0)::int AS "repeats",
  COALESCE(ROUND(SUM("impressions" ${original ? Prisma.empty : Prisma.sql`- "reduced"`})), 0)::int AS "impressions",
  COALESCE(SUM("impressions"), 0)::int AS "measured", COALESCE(SUM("clicks"), 0)::int AS "clicks",
  COALESCE(SUM("failed"), 0)::int AS "failed"`

/**
 * Website-ad performance of one publisher over the last 1, 7 or 30 IST days, today included.
 * Impressions (and so CTR and CPM) are the counted ones; `original` gives the measured ones instead.
 */
export async function publisherAdReport(publisherId: string, range: ReportRange, original = false) {
  const counts = COUNTS(original)
  const from = addDays(todayIST(), 1 - REPORT_DAYS[range])
  const where = Prisma.sql`"publisherId" = ${publisherId} AND "date" >= ${from}`
  const [totals, daily, units, money, adjustment] = await Promise.all([
    prisma.$queryRaw<Counts[]>`SELECT ${counts} FROM "AdSlotDailyStat" WHERE ${where}`,
    prisma.$queryRaw<(Counts & { date: string })[]>`
      SELECT "date", ${counts} FROM "AdSlotDailyStat" WHERE ${where} GROUP BY "date" ORDER BY "date" DESC`,
    prisma.$queryRaw<(Counts & { adUnitId: string; format: string })[]>`
      SELECT "adUnitId", CASE WHEN "adUnitId" = '' THEN "format" ELSE '' END AS "format", ${counts}
      FROM "AdSlotDailyStat" WHERE ${where} GROUP BY 1, 2 ORDER BY "requests" DESC`,
    // Existing earning rows, unchanged: those whose click came from a website ad. Confirmed = the
    // money is already in the wallet; estimated = confirmed plus what is still to be settled.
    prisma.$queryRaw<{ estimated: number; confirmed: number }[]>`
      SELECT COALESCE(SUM(c."amount"), 0)::float8 AS "estimated",
        COALESCE(SUM(c."amount") FILTER (WHERE c."creditedAt" IS NOT NULL OR c."settlementId" IS NOT NULL), 0)::float8 AS "confirmed"
      FROM "Conversion" c JOIN "Click" k ON k."id" = c."clickId"
      WHERE c."publisherId" = ${publisherId} AND c."isValid" AND c."createdAt" >= ${startOfDay(from).toISOString()}::timestamp
        AND k."adFormat" IS NOT NULL`,
    currentAdjustment(publisherId),
  ])
  const { estimated, confirmed } = money[0]
  return {
    range,
    from,
    adjustment,
    totals: {
      ...withRates(totals[0]),
      estimatedEarnings: estimated,
      confirmedEarnings: confirmed,
      cpm: totals[0].impressions ? (estimated / totals[0].impressions) * 1000 : 0,
    },
    daily: daily.map(withRates),
    units: units.map(withRates),
  }
}
