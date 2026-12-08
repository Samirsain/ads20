import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getAdminFromRequest } from '@/lib/apiAuth'
import { finalizeDueRewards } from '@/lib/leaderboardRewards'

export const dynamic = 'force-dynamic'

/**
 * Decides finished leaderboard periods and credits configured rewards (idempotent).
 * Called by Vercel Cron just after IST midnight (Bearer CRON_SECRET) or by an admin.
 * Leaderboard traffic also triggers it, so a missed cron only delays crediting.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const isCron = Boolean(cronSecret && request.headers.get('authorization') === `Bearer ${cronSecret}`)
  if (!isCron && !getAdminFromRequest(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    return NextResponse.json({ success: true, data: await finalizeDueRewards() })
  } catch (error) {
    console.error('[cron/leaderboard-rewards]', error)
    return NextResponse.json({ success: false, error: 'Reward run failed' }, { status: 500 })
  }
}
