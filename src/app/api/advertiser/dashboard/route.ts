import { prisma } from '@/lib/prisma'
import { getActiveAdvertiser, unauthorizedResponse } from '@/lib/apiAuth'
import { serializeCampaign } from '@/lib/campaigns'
import { microsToNumber, toMicros } from '@/lib/money'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const a = await getActiveAdvertiser(request)
    if (!a) return unauthorizedResponse()

    const [campaigns, pendingDeposits] = await Promise.all([
      prisma.campaign.findMany({ where: { advertiserId: a.id }, orderBy: { createdAt: 'desc' } }),
      prisma.advertiserTransaction.aggregate({
        where: { advertiserId: a.id, status: 'PENDING' },
        _sum: { amount: true },
      }),
    ])

    // Remaining budget only counts campaigns that can still spend.
    const live = campaigns.filter((c) => !['REJECTED', 'COMPLETED'].includes(c.status))
    const remaining = live.reduce((s, c) => s + (toMicros(c.totalBudget) - toMicros(c.spent)), 0n)

    return NextResponse.json({
      success: true,
      data: {
        advertiser: { name: a.name, email: a.email, companyName: a.companyName },
        stats: {
          totalDeposit: microsToNumber(toMicros(a.totalDeposited), 2),
          availableBalance: microsToNumber(toMicros(a.walletBalance), 4),
          totalCampaigns: campaigns.length,
          activeCampaigns: campaigns.filter((c) => c.status === 'ACTIVE').length,
          pendingCampaigns: campaigns.filter((c) => c.status === 'PENDING').length,
          totalClicks: campaigns.reduce((s, c) => s + c.clicks, 0),
          totalImpressions: campaigns.reduce((s, c) => s + c.impressions, 0),
          totalSpent: microsToNumber(toMicros(a.totalSpent), 4),
          remainingBudget: microsToNumber(remaining, 4),
          pendingDeposits: microsToNumber(toMicros(pendingDeposits._sum.amount), 2),
        },
        campaigns: campaigns.map(serializeCampaign),
      },
    })
  } catch (error) {
    console.error('[advertiser/dashboard GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
