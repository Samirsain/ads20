import { after, NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { APP_TIMEZONE, todayIST } from '@/lib/appTime'
import { getBoard, parseBoardType, publicRow, resolvePeriod } from '@/lib/leaderboard'
import { getRewardSettings, maybeFinalizeRewards, serializeReward } from '@/lib/leaderboardRewards'

export const dynamic = 'force-dynamic'

// GET /api/publisher/leaderboard?type=DAILY|WEEKLY|MONTHLY&date=YYYY-MM-DD&limit=50
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    after(maybeFinalizeRewards)

    const sp = request.nextUrl.searchParams
    const type = parseBoardType(sp.get('type'))
    const period = resolvePeriod(type, sp.get('date'))
    const limitParam = Number(sp.get('limit') ?? 50)
    const limit = Number.isFinite(limitParam) ? Math.max(3, Math.min(200, Math.floor(limitParam))) : 50

    const [board, settings, winners] = await Promise.all([
      getBoard(period),
      getRewardSettings(),
      prisma.leaderboardReward.findMany({
        where: { type, status: 'CREDITED' },
        orderBy: { periodStart: 'desc' },
        take: 6,
        include: { publisher: { select: { name: true, email: true } } },
      }),
    ])

    const meIdx = board.findIndex((r) => r.publisherId === auth.publisherId)
    const me = meIdx >= 0 ? board[meIdx] : null
    const above = meIdx > 0 ? board[meIdx - 1] : null
    const reward = settings[type]

    return NextResponse.json({
      success: true,
      data: {
        type,
        period: { start: period.start, end: period.end, label: period.label },
        isCurrent: period.end >= todayIST(),
        timezone: APP_TIMEZONE,
        updatedAt: new Date().toISOString(),
        participants: board.length,
        entries: board.slice(0, limit).map((r) => publicRow(r, auth.publisherId)),
        me: me
          ? {
              ...publicRow(me, auth.publisherId),
              participants: board.length,
              earningsToNextRank: above ? Number((above.earnings - me.earnings + 0.0001).toFixed(4)) : 0,
            }
          : null,
        reward: { enabled: reward.enabled && reward.amount > 0, amount: reward.amount, currency: reward.currency },
        winners: winners.map((w) => serializeReward(w, { admin: false })),
      },
    })
  } catch (error) {
    console.error('[publisher/leaderboard GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
