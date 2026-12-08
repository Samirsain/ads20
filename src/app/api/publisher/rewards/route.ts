import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { serializeReward } from '@/lib/leaderboardRewards'

export const dynamic = 'force-dynamic'

// My leaderboard rewards; `unseen` drives the "Congratulations" notification.
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const rows = await prisma.leaderboardReward.findMany({
      where: { publisherId: auth.publisherId, status: { in: ['PENDING', 'CREDITED', 'FAILED'] } },
      orderBy: { periodStart: 'desc' },
      take: 100,
      include: { publisher: { select: { name: true, email: true } } },
    })
    return NextResponse.json({
      success: true,
      data: {
        rewards: rows.map((r) => serializeReward(r, { admin: false })),
        unseen: rows
          .filter((r) => r.status === 'CREDITED' && !r.seenAt)
          .map((r) => serializeReward(r, { admin: false })),
      },
    })
  } catch (error) {
    console.error('[publisher/rewards GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// Dismiss reward notifications.
export async function POST(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    await prisma.leaderboardReward.updateMany({
      where: { publisherId: auth.publisherId, status: 'CREDITED', seenAt: null },
      data: { seenAt: new Date() },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[publisher/rewards POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
