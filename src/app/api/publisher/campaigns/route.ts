import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { getPublisherSharePct, publisherShareMicros, visitChargeMicros } from '@/lib/campaigns'
import { microsToNumber, toMicros } from '@/lib/money'

export const dynamic = 'force-dynamic'

// Active advertiser campaigns a publisher can promote. Advertiser identity and budgets stay private.
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const [campaigns, sharePct] = await Promise.all([
      prisma.campaign.findMany({
        where: { status: 'ACTIVE', advertiser: { isActive: true } },
        orderBy: { cpmRate: 'desc' },
        take: 100,
      }),
      getPublisherSharePct(),
    ])

    return NextResponse.json({
      success: true,
      data: {
        sharePct,
        campaigns: campaigns.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          campaignType: c.campaignType,
          trafficRequirements: c.trafficRequirements,
          targetCountry: c.targetCountry,
          targetDevice: c.targetDevice,
          destinationHost: new URL(c.destinationUrl).hostname,
          // What the publisher earns per 1,000 valid, targeted clicks.
          payoutPer1000: microsToNumber(publisherShareMicros(visitChargeMicros(c.cpmRate), sharePct) * 1000n, 2),
          budgetLeftPct: Math.max(
            0,
            Math.round(Number(((toMicros(c.totalBudget) - toMicros(c.spent)) * 100n) / (toMicros(c.totalBudget) || 1n)))
          ),
        })),
      },
    })
  } catch (error) {
    console.error('[publisher/campaigns GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
