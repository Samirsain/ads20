import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { addDays, todayIST } from '@/lib/appTime'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/publisher/banner-stats — website banner views per link for the last 7 IST days
export async function GET(request: NextRequest) {
  try {
    const publisher = getPublisherFromRequest(request)
    if (!publisher) return unauthorizedResponse()

    const today = todayIST()
    const rows = await prisma.bannerDailyStat.findMany({
      where: { publisherId: publisher.publisherId, date: { gte: addDays(today, -6) } },
      select: { trackingLinkId: true, date: true, impressions: true, uniqueVisitors: true, reduced: true },
    })
    return NextResponse.json({ success: true, data: { today, rows: rows.map(({ reduced, ...r }) => ({ ...r, impressions: Math.round(r.impressions - Number(reduced)) })) } })
  } catch (error) {
    console.error('[publisher/banner-stats GET]', error)
    return NextResponse.json({ success: false, error: 'Failed to load banner stats' }, { status: 500 })
  }
}
