import { after, NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { todayIST } from '@/lib/appTime'
import { BOARD_TYPES, getBoard, periodFor } from '@/lib/leaderboard'
import { maybeFinalizeRewards } from '@/lib/leaderboardRewards'

export const dynamic = 'force-dynamic'

// Dashboard card: my position, earnings, CPM and traffic for today, this week and this month.
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    after(maybeFinalizeRewards)

    const today = todayIST()
    const periods = await Promise.all(
      BOARD_TYPES.map(async (type) => {
        const period = periodFor(type, today)
        const board = await getBoard(period)
        const me = board.find((r) => r.publisherId === auth.publisherId)
        return [
          type,
          {
            label: period.label,
            rank: me?.rank ?? null,
            participants: board.length,
            earnings: me?.earnings ?? 0,
            cpm: me?.cpm ?? 0,
            clicks: me?.clicks ?? 0,
            impressions: me?.impressions ?? 0,
          },
        ] as const
      })
    )
    return NextResponse.json({ success: true, data: Object.fromEntries(periods) })
  } catch (error) {
    console.error('[publisher/leaderboard/summary GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
