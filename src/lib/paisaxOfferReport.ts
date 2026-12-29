import { Prisma } from '@prisma/client'
import { addDays, APP_TIMEZONE, enumerateDateRange, isDateStr, startOfDay, todayIST } from '@/lib/appTime'
import { PAISAX_OFFER } from '@/lib/paisaxOffer'
import { prisma } from '@/lib/prisma'

export function paisaxReportingPeriod(query: URLSearchParams) {
  const period = query.get('period')
  const days = period === 'today' ? 1 : period === 'month' ? 30 : 7
  const end = query.get('through')
  const through = end && isDateStr(end) ? end : todayIST()
  const from = addDays(through, 1 - days)
  return { from, through, since: startOfDay(from), until: startOfDay(addDays(through, 1)) }
}

export interface PaisaXOfferCounts {
  clicks: number
  leads: number
  pending: number
  approved: number
  rejected: number
  earnings: number
}

type RawCount = {
  day: string | null
  publisherId: string | null
  publisherName: string | null
  clicks: bigint
  leads: bigint
  pending: bigint
  approved: bigint
  rejected: bigint
  earnings: Prisma.Decimal
}

function emptyCounts(): PaisaXOfferCounts {
  return { clicks: 0, leads: 0, pending: 0, approved: 0, rejected: 0, earnings: 0 }
}

function toCounts(row?: RawCount): PaisaXOfferCounts {
  return row ? {
    clicks: Number(row.clicks), leads: Number(row.leads), pending: Number(row.pending),
    approved: Number(row.approved), rejected: Number(row.rejected), earnings: Number(row.earnings),
  } : emptyCounts()
}

export async function paisaxOfferReport(query: URLSearchParams, publisherId?: string) {
  const { from, through, since, until } = paisaxReportingPeriod(query)
  const breakdown = publisherId ? Prisma.sql`GROUP BY GROUPING SETS ((), (day))`
    : Prisma.sql`GROUP BY GROUPING SETS ((), (day), ("publisherId", "publisherName"))`
  const rows = await prisma.$queryRaw<RawCount[]>`
    WITH cohort AS (
      SELECT
        to_char((k."timestamp" AT TIME ZONE 'UTC') AT TIME ZONE ${APP_TIMEZONE}, 'YYYY-MM-DD') AS day,
        k."publisherId", p.name AS "publisherName", c.id AS lead, c.status, c.amount
      FROM "Click" k
      JOIN "Publisher" p ON p.id = k."publisherId"
      LEFT JOIN "Conversion" c ON c."clickId" = k.id AND c."offerKey" = ${PAISAX_OFFER}
      WHERE k."offerKey" = ${PAISAX_OFFER}
        AND k."timestamp" >= ${since} AND k."timestamp" < ${until}
        ${publisherId ? Prisma.sql`AND k."publisherId" = ${publisherId}` : Prisma.empty}
    )
    SELECT day, ${publisherId ? Prisma.sql`NULL::text AS "publisherId", NULL::text AS "publisherName"` : Prisma.sql`"publisherId", "publisherName"`},
      count(*) AS clicks, count(lead) AS leads,
      count(*) FILTER (WHERE status = 'PENDING') AS pending,
      count(*) FILTER (WHERE status = 'CREDITED') AS approved,
      count(*) FILTER (WHERE status = 'REJECTED') AS rejected,
      coalesce(sum(amount) FILTER (WHERE status = 'CREDITED'), 0) AS earnings
    FROM cohort ${breakdown}
  `
  const totals = toCounts(rows.find(row => !row.day && !row.publisherId))
  const dailyCounts = new Map(rows.filter(row => row.day).map(row => [row.day, toCounts(row)]))
  const publishers = rows
    .filter(row => row.publisherId)
    .map(row => ({ id: row.publisherId!, name: row.publisherName!, ...toCounts(row) }))
    .sort((left, right) => right.leads - left.leads || right.clicks - left.clicks || left.name.localeCompare(right.name))

  return {
    timezone: APP_TIMEZONE,
    range: { from, through },
    totals: {
      ...totals,
      cr: totals.clicks ? totals.leads / totals.clicks * 100 : 0,
      epc: totals.clicks ? totals.earnings / totals.clicks : 0,
    },
    daily: enumerateDateRange(from, through).map(date => ({ date, ...(dailyCounts.get(date) ?? emptyCounts()) })),
    publishers,
  }
}

type ReviewLead = {
  id: string
  clickId: string
  subId: string | null
  userId: string
  publisher: string
  publisherId: string
  status: 'PENDING' | 'CREDITED' | 'REJECTED'
  amount: Prisma.Decimal
  clickedAt: Date
  registeredAt: Date
  rejectionReason: string | null
}

export async function paisaxOfferReview(query: URLSearchParams) {
  const { since, until } = paisaxReportingPeriod(query)
  const rawPage = Number(query.get('page'))
  const page = Number.isSafeInteger(rawPage) ? Math.max(1, Math.min(rawPage, 1000)) : 1
  const limit = 25
  const publisherId = query.get('publisher')?.slice(0, 64)
  const requested = query.get('status')
  const status = requested === 'PENDING' || requested === 'CREDITED' || requested === 'REJECTED' ? requested : undefined
  const cohort = Prisma.sql`
    FROM "Conversion" l JOIN "Click" k ON k.id = l."clickId"
    JOIN "Publisher" p ON p.id = l."publisherId"
    WHERE l."offerKey" = ${PAISAX_OFFER} AND k."timestamp" >= ${since} AND k."timestamp" < ${until}
      ${publisherId ? Prisma.sql`AND l."publisherId" = ${publisherId}` : Prisma.empty}
      ${status ? Prisma.sql`AND l.status = ${status}` : Prisma.empty}
  `
  const events = {
    offerKey: PAISAX_OFFER,
    outcome: { in: ['DUPLICATE', 'INVALID', 'FRAUD'] },
    createdAt: { gte: since, lt: until },
  }

  const [leads, counts, flags, audit] = await prisma.$transaction([
    prisma.$queryRaw<ReviewLead[]>`
      SELECT l.id, l."clickId", l."subId", l."externalUserId" AS "userId",
        p.name AS publisher, l."publisherId", l.status, l.amount, k."timestamp" AS "clickedAt",
        l."createdAt" AS "registeredAt", l."rejectionReason"
      ${cohort}
      ORDER BY l."createdAt" DESC, l.id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}
    `,
    prisma.$queryRaw<{ total: bigint }[]>`SELECT count(*) AS total ${cohort}`,
    prisma.$queryRaw<{ outcome: string; total: bigint }[]>`
      SELECT outcome, count(*) AS total FROM "ConversionEvent"
      WHERE "offerKey" = ${PAISAX_OFFER} AND "createdAt" >= ${since} AND "createdAt" < ${until}
        AND outcome IN ('DUPLICATE', 'INVALID', 'FRAUD')
      GROUP BY outcome
    `,
    prisma.conversionEvent.findMany({
      where: events, take: 25, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, outcome: true, reason: true, clickId: true, publisherId: true, createdAt: true, subId: true },
    }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })

  const flagCounts = new Map(flags.map(row => [row.outcome, Number(row.total)]))
  return {
    leads: leads.map(row => ({ ...row, amount: Number(row.amount) })),
    page,
    pages: Math.max(1, Math.ceil(Number(counts[0].total) / limit)),
    duplicate: flagCounts.get('DUPLICATE') ?? 0,
    invalid: flagCounts.get('INVALID') ?? 0,
    fraud: flagCounts.get('FRAUD') ?? 0,
    audit,
  }
}
