import { createHash } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { Prisma } from '@prisma/client'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { APP_TIMEZONE, addDays, dayRange, todayIST } from '@/lib/appTime'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

type Period = 'today' | '7d' | 'all'

interface RawLeaderboardRow {
  id: string
  name: string
  clicks: bigint | number
  activeLinks: bigint | number
  createdAt: Date
}

function parsePeriod(raw: string | null): Period {
  if (raw === '7d' || raw === 'all') return raw
  return 'today'
}

function safeDisplayName(rawName: string): string {
  const trimmed = rawName.trim()
  if (!trimmed) return 'Publisher'
  if (trimmed.includes('@')) {
    const local = trimmed.split('@')[0]?.trim()
    return local || 'Publisher'
  }
  return trimmed
}

function getInitials(displayName: string): string {
  const parts = displayName.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'P'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

function opaqueEntryKey(publisherId: string): string {
  return `pub_${createHash('sha256').update(publisherId).digest('hex').slice(0, 14)}`
}

export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const period = parsePeriod(request.nextUrl.searchParams.get('period'))
    const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? 25)
    const limit = Number.isFinite(limitParam) ? Math.max(5, Math.min(50, Math.floor(limitParam))) : 25

    const today = todayIST()
    const range =
      period === 'today'
        ? dayRange(today, today)!
        : period === '7d'
        ? dayRange(addDays(today, -6), today)!
        : null

    const rows =
      period === 'all'
        ? await prisma.$queryRaw<RawLeaderboardRow[]>`
            SELECT
              p."id",
              p."name",
              p."createdAt",
              GREATEST(
                COALESCE(click_agg."cnt", 0),
                COALESCE(link_agg."linkClicks", 0)
              )::bigint AS "clicks",
              COALESCE(link_agg."activeLinks", 0)::bigint AS "activeLinks"
            FROM "Publisher" p
            LEFT JOIN (
              SELECT "publisherId", COUNT(*)::bigint AS "cnt"
              FROM "Click"
              WHERE "isValid" = true
              GROUP BY 1
            ) click_agg ON click_agg."publisherId" = p."id"
            LEFT JOIN (
              SELECT
                "publisherId",
                COALESCE(SUM("clicks"), 0)::bigint AS "linkClicks",
                COUNT(*) FILTER (WHERE "isActive" = true AND "isDeleted" = false)::bigint AS "activeLinks"
              FROM "TrackingLink"
              GROUP BY 1
            ) link_agg ON link_agg."publisherId" = p."id"
            WHERE p."isActive" = true
            ORDER BY "clicks" DESC, "activeLinks" DESC, p."createdAt" ASC, p."id" ASC
          `
        : await prisma.$queryRaw<RawLeaderboardRow[]>`
            SELECT
              p."id",
              p."name",
              p."createdAt",
              COALESCE(click_agg."cnt", 0)::bigint AS "clicks",
              COALESCE(link_agg."activeLinks", 0)::bigint AS "activeLinks"
            FROM "Publisher" p
            LEFT JOIN (
              SELECT "publisherId", COUNT(*)::bigint AS "cnt"
              FROM "Click"
              WHERE "isValid" = true
                AND "timestamp" >= ${range!.gte}
                AND "timestamp" < ${range!.lt}
              GROUP BY 1
            ) click_agg ON click_agg."publisherId" = p."id"
            LEFT JOIN (
              SELECT
                "publisherId",
                COUNT(*) FILTER (WHERE "isActive" = true AND "isDeleted" = false)::bigint AS "activeLinks"
              FROM "TrackingLink"
              GROUP BY 1
            ) link_agg ON link_agg."publisherId" = p."id"
            WHERE p."isActive" = true
            ORDER BY "clicks" DESC, "activeLinks" DESC, p."createdAt" ASC, p."id" ASC
          `

    // Suppress SQL unused import warning check if Prisma wasn't referenced directly
    void Prisma.sql

    const normalized = rows.map((r, idx) => {
      const displayName = safeDisplayName(r.name)
      const clicks = Number(r.clicks ?? 0)
      return {
        rawId: r.id,
        key: opaqueEntryKey(r.id),
        rank: idx + 1,
        displayName,
        initials: getInitials(displayName),
        clicks,
        activeLinks: Number(r.activeLinks ?? 0),
        isMe: r.id === auth.publisherId,
      }
    })

    const topClicks = Math.max(1, normalized[0]?.clicks ?? 0)
    const entries = normalized.slice(0, limit).map((item) => ({
      key: item.key,
      rank: item.rank,
      displayName: item.displayName,
      initials: item.initials,
      clicks: item.clicks,
      activeLinks: item.activeLinks,
      sharePct: item.clicks > 0 ? Math.max(4, Math.round((item.clicks / topClicks) * 100)) : 0,
      isMe: item.isMe,
    }))

    const myIdx = normalized.findIndex((item) => item.isMe)
    const me = myIdx >= 0 ? normalized[myIdx] : null
    const above = myIdx > 0 ? normalized[myIdx - 1] : null

    const mySummary = me
      ? {
          key: me.key,
          rank: me.rank,
          clicks: me.clicks,
          activeLinks: me.activeLinks,
          totalPublishers: normalized.length,
          isTopRank: me.rank === 1,
          aboveRank: above?.rank ?? null,
          aboveName: above?.displayName ?? null,
          clicksToOvertakeAbove: above ? Math.max(1, above.clicks - me.clicks + 1) : 0,
        }
      : null

    return NextResponse.json({
      success: true,
      data: {
        period,
        timezone: APP_TIMEZONE,
        date: today,
        updatedAt: new Date().toISOString(),
        entries,
        mySummary,
      },
    })
  } catch (error) {
    console.error('[publisher/leaderboard GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

