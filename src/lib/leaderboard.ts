import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { addDays, dayRange, isDateStr, todayIST } from '@/lib/appTime'
import { microsToNumber, toMicros } from '@/lib/money'

export type BoardType = 'DAILY' | 'WEEKLY' | 'MONTHLY'
export const BOARD_TYPES: BoardType[] = ['DAILY', 'WEEKLY', 'MONTHLY']

export interface Period {
  type: BoardType
  start: string // IST YYYY-MM-DD
  end: string // IST YYYY-MM-DD, inclusive
  label: string
}

export function parseBoardType(raw: string | null | undefined, fallback: BoardType = 'DAILY'): BoardType {
  const v = (raw ?? '').toUpperCase()
  return v === 'DAILY' || v === 'WEEKLY' || v === 'MONTHLY' ? v : fallback
}

const fmtDay = (d: string, withYear = true) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' }),
  })

/** The daily / weekly (Monday to Sunday) / monthly IST period that contains `anchor`. */
export function periodFor(type: BoardType, anchor: string): Period {
  const [y, m, d] = anchor.split('-').map(Number)
  if (type === 'DAILY') return { type, start: anchor, end: anchor, label: fmtDay(anchor) }
  if (type === 'WEEKLY') {
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
    const start = addDays(anchor, -((dow + 6) % 7))
    const end = addDays(start, 6)
    return { type, start, end, label: `${fmtDay(start, false)} – ${fmtDay(end)}` }
  }
  const start = `${anchor.slice(0, 7)}-01`
  const end = addDays(new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10), -1)
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  })
  return { type, start, end, label }
}

export function previousPeriod(p: Period): Period {
  return periodFor(p.type, addDays(p.start, -1))
}

/** Period for a user-supplied date, clamped to today (future periods have no data). */
export function resolvePeriod(type: BoardType, date: string | null | undefined): Period {
  const today = todayIST()
  const anchor = isDateStr(date) && date <= today ? date : today
  return periodFor(type, anchor)
}

export interface BoardRow {
  publisherId: string
  name: string
  rank: number
  impressions: number // every tracked visit
  clicks: number // valid (unique, non-duplicate) clicks
  earningsMicros: bigint // valid conversions + billed campaign revenue share
  earnings: number
  cpm: number // earnings per 1,000 valid clicks
}

interface RawRow {
  id: string
  name: string
  impressions: bigint | number | null
  clicks: bigint | number | null
  earnings: string | null
}

/**
 * Ranking for one period. Only active publishers with activity in the period take part.
 * Eligible earnings = valid conversions (isValid = true, so invalid / fake traffic is excluded),
 * which already include billed campaign revenue share. Highest earnings = rank 1.
 */
export async function computeBoard(period: Period): Promise<BoardRow[]> {
  const range = dayRange(period.start, period.end)!
  const rows = await prisma.$queryRaw<RawRow[]>`
    WITH clk AS (
      SELECT "publisherId",
             COUNT(*)::bigint AS impressions,
             COUNT(*) FILTER (WHERE "isValid" = true)::bigint AS clicks
      FROM "Click"
      WHERE "timestamp" >= ${range.gte} AND "timestamp" < ${range.lt}
      GROUP BY 1
    ), earn AS (
      SELECT "publisherId", SUM("amount") AS earnings
      FROM "Conversion"
      WHERE "isValid" = true AND "createdAt" >= ${range.gte} AND "createdAt" < ${range.lt}
      GROUP BY 1
    )
    SELECT p."id", p."name", clk.impressions, clk.clicks, earn.earnings::text AS earnings
    FROM "Publisher" p
    LEFT JOIN clk ON clk."publisherId" = p."id"
    LEFT JOIN earn ON earn."publisherId" = p."id"
    WHERE p."isActive" = true AND (clk."publisherId" IS NOT NULL OR earn."publisherId" IS NOT NULL)
    ORDER BY COALESCE(earn.earnings, 0) DESC, COALESCE(clk.clicks, 0) DESC, p."createdAt" ASC, p."id" ASC
  `
  return rows.map((r, i) => {
    const earningsMicros = toMicros(r.earnings)
    const earnings = microsToNumber(earningsMicros, 4)
    const clicks = Number(r.clicks ?? 0)
    return {
      publisherId: r.id,
      name: r.name,
      rank: i + 1,
      impressions: Number(r.impressions ?? 0),
      clicks,
      earningsMicros,
      earnings,
      cpm: clicks > 0 ? Number(((earnings / clicks) * 1000).toFixed(2)) : 0,
    }
  })
}

// ponytail: per-instance memo so polling publishers share one query; move to a shared cache if load grows.
const cache = new Map<string, { at: number; rows: BoardRow[] }>()
export async function getBoard(period: Period): Promise<BoardRow[]> {
  const key = `${period.type}:${period.start}`
  const ttl = period.end >= todayIST() ? 20_000 : 300_000
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < ttl) return hit.rows
  const rows = await computeBoard(period)
  cache.set(key, { at: Date.now(), rows })
  if (cache.size > 200) cache.delete(cache.keys().next().value!)
  return rows
}

/** Public name only, never the email. Names that look like emails keep only the local part. */
export function displayName(raw: string): string {
  const t = raw.trim()
  if (!t) return 'Publisher'
  return t.includes('@') ? t.split('@')[0].trim() || 'Publisher' : t
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'P'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

/** Stable opaque key so the client can animate rows without seeing publisher IDs. */
export function opaqueKey(publisherId: string): string {
  return `pub_${createHash('sha256').update(publisherId).digest('hex').slice(0, 14)}`
}

/** Row shape every publisher may see: no IDs, emails, phones or payment details. */
export function publicRow(r: BoardRow, viewerId?: string) {
  const name = displayName(r.name)
  return {
    key: opaqueKey(r.publisherId),
    rank: r.rank,
    displayName: name,
    initials: initials(name),
    cpm: r.cpm,
    clicks: r.clicks,
    impressions: r.impressions,
    earnings: r.earnings,
    isMe: r.publisherId === viewerId,
  }
}
