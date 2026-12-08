import { after, NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { todayIST } from '@/lib/appTime'
import { microsToNumber } from '@/lib/money'
import { computeBoard, displayName, parseBoardType, resolvePeriod } from '@/lib/leaderboard'
import { maybeFinalizeRewards, serializeReward } from '@/lib/leaderboardRewards'

export const dynamic = 'force-dynamic'

// Full ranking for admins (includes email and publisher ID), always computed fresh.
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    after(maybeFinalizeRewards)

    const sp = request.nextUrl.searchParams
    const type = parseBoardType(sp.get('type'))
    const period = resolvePeriod(type, sp.get('date'))
    const [board, reward] = await Promise.all([
      computeBoard(period),
      prisma.leaderboardReward.findUnique({
        where: { type_periodStart: { type, periodStart: period.start } },
        include: { publisher: { select: { name: true, email: true } } },
      }),
    ])
    const emails = new Map(
      (
        await prisma.publisher.findMany({
          where: { id: { in: board.slice(0, 500).map((r) => r.publisherId) } },
          select: { id: true, email: true },
        })
      ).map((p) => [p.id, p.email])
    )

    return NextResponse.json({
      success: true,
      data: {
        type,
        period: { start: period.start, end: period.end, label: period.label },
        isCurrent: period.end >= todayIST(),
        participants: board.length,
        totals: {
          earnings: microsToNumber(board.reduce((s, r) => s + r.earningsMicros, 0n), 4),
          clicks: board.reduce((s, r) => s + r.clicks, 0),
          impressions: board.reduce((s, r) => s + r.impressions, 0),
        },
        rows: board.slice(0, 500).map((r) => ({
          publisherId: r.publisherId,
          rank: r.rank,
          name: displayName(r.name),
          email: emails.get(r.publisherId) ?? null,
          cpm: r.cpm,
          clicks: r.clicks,
          impressions: r.impressions,
          earnings: r.earnings,
        })),
        reward: reward ? serializeReward(reward, { admin: true }) : null,
      },
    })
  } catch (error) {
    console.error('[admin/leaderboard GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
