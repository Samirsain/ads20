import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { serializeCampaign } from '@/lib/campaigns'
import { microsToNumber, toMicros } from '@/lib/money'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const n = (d: Parameters<typeof toMicros>[0]) => microsToNumber(toMicros(d), 4)

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const { id } = await ctx.params
    const a = await prisma.advertiser.findUnique({
      where: { id },
      include: {
        campaigns: { orderBy: { createdAt: 'desc' } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 200 },
      },
    })
    if (!a) return NextResponse.json({ success: false, error: 'Advertiser not found' }, { status: 404 })

    return NextResponse.json({
      success: true,
      data: {
        advertiser: {
          id: a.id,
          name: a.name,
          email: a.email,
          companyName: a.companyName,
          phone: a.phone,
          isActive: a.isActive,
          walletBalance: n(a.walletBalance),
          totalDeposited: n(a.totalDeposited),
          totalSpent: n(a.totalSpent),
          createdAt: a.createdAt,
        },
        campaigns: a.campaigns.map(serializeCampaign),
        transactions: a.transactions.map((t) => ({
          id: t.id,
          type: t.type,
          direction: t.direction,
          amount: n(t.amount),
          status: t.status,
          method: t.method,
          reference: t.reference,
          balanceAfter: t.balanceAfter ? n(t.balanceAfter) : null,
          note: t.note,
          reviewNote: t.reviewNote,
          createdAt: t.createdAt,
          reviewedAt: t.reviewedAt,
        })),
      },
    })
  } catch (error) {
    console.error('[admin/advertisers/[id] GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
