import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { serializeCampaign, startBlocker } from '@/lib/campaigns'
import { toMicros } from '@/lib/money'
import { updateCampaignSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const status = request.nextUrl.searchParams.get('status')
    const [campaigns, counts] = await Promise.all([
      prisma.campaign.findMany({
        where: status && status !== 'ALL' ? { status } : undefined,
        orderBy: [{ createdAt: 'desc' }],
        take: 500,
        include: {
          advertiser: { select: { id: true, name: true, email: true, companyName: true, walletBalance: true, isActive: true } },
          _count: { select: { trackingLinks: true } },
        },
      }),
      prisma.campaign.groupBy({ by: ['status'], _count: { _all: true } }),
    ])
    return NextResponse.json({
      success: true,
      data: {
        counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
        campaigns: campaigns.map((c) => ({
          ...serializeCampaign(c),
          publisherLinks: c._count.trackingLinks,
          advertiser: {
            id: c.advertiser.id,
            name: c.advertiser.companyName || c.advertiser.name,
            email: c.advertiser.email,
            walletBalance: Number(c.advertiser.walletBalance),
            isActive: c.advertiser.isActive,
          },
        })),
      },
    })
  } catch (error) {
    console.error('[admin/campaigns GET]', error)
    return bad('Internal server error', 500)
  }
}

const actionSchema = z.object({
  id: z.string().min(1),
  action: z.enum(['approve', 'reject', 'pause', 'resume', 'stop', 'update_budget']),
  reason: z.string().trim().max(300).optional(),
  dailyBudget: z.number().optional(),
  totalBudget: z.number().optional(),
  cpmRate: z.number().optional(),
})

export async function PATCH(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()
    const parsed = actionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const { id, action, reason } = parsed.data

    const c = await prisma.campaign.findUnique({
      where: { id },
      include: { advertiser: { select: { walletBalance: true, isActive: true } } },
    })
    if (!c) return bad('Campaign not found', 404)

    let data: Record<string, unknown>
    switch (action) {
      case 'approve': {
        if (c.status !== 'PENDING') return bad('Only pending campaigns can be approved.')
        // Starts at once when wallet and budget allow it; otherwise waits as APPROVED.
        const blocker = !c.advertiser.isActive ? 'Advertiser account is blocked.' : startBlocker(c, c.advertiser.walletBalance)
        data = blocker
          ? { status: 'APPROVED', statusReason: `Approved. Waiting to start: ${blocker}`, pausedBy: null }
          : { status: 'ACTIVE', statusReason: null, pausedBy: null }
        Object.assign(data, { reviewedAt: new Date(), reviewedByAdminId: admin.adminId })
        break
      }
      case 'reject':
        if (c.status !== 'PENDING') return bad('Only pending campaigns can be rejected.')
        if (!reason) return bad('Give a reason so the advertiser can fix and resubmit.')
        data = { status: 'REJECTED', statusReason: reason, reviewedAt: new Date(), reviewedByAdminId: admin.adminId }
        break
      case 'pause':
        if (c.status !== 'ACTIVE' && c.status !== 'APPROVED') return bad('Only active or approved campaigns can be paused.')
        data = { status: 'PAUSED', pausedBy: 'ADMIN', statusReason: reason || 'Paused by Ads2Pub' }
        break
      case 'resume': {
        if (c.status !== 'PAUSED' && c.status !== 'APPROVED') return bad('Only paused or approved campaigns can be resumed.')
        if (!c.advertiser.isActive) return bad('Unblock the advertiser first.')
        const blocker = startBlocker(c, c.advertiser.walletBalance)
        if (blocker) return bad(blocker)
        data = { status: 'ACTIVE', pausedBy: null, statusReason: null }
        break
      }
      case 'stop':
        if (c.status === 'COMPLETED') return bad('Campaign is already completed.')
        data = { status: 'COMPLETED', pausedBy: null, statusReason: reason || 'Stopped by Ads2Pub' }
        break
      case 'update_budget': {
        if (c.status === 'COMPLETED') return bad('Completed campaigns cannot be changed.')
        const b = updateCampaignSchema.safeParse({
          dailyBudget: parsed.data.dailyBudget,
          totalBudget: parsed.data.totalBudget,
          cpmRate: parsed.data.cpmRate,
        })
        if (!b.success) return bad(b.error.issues[0].message)
        const { dailyBudget, totalBudget, cpmRate } = b.data
        const daily = dailyBudget ?? Number(c.dailyBudget)
        const total = totalBudget ?? Number(c.totalBudget)
        if (total < daily) return bad('Total budget cannot be less than the daily budget.')
        if (toMicros(total.toFixed(2)) < toMicros(c.spent)) return bad('Total budget cannot be below the amount already spent.')
        data = Object.fromEntries(Object.entries({ dailyBudget, totalBudget, cpmRate }).filter(([, v]) => v !== undefined))
        if (
          c.status === 'PAUSED' &&
          c.pausedBy === 'BUDGET' &&
          !startBlocker({ ...c, totalBudget: total }, c.advertiser.walletBalance)
        ) {
          Object.assign(data, { status: 'ACTIVE', pausedBy: null, statusReason: null })
        }
        break
      }
    }

    const [updated] = await prisma.$transaction([
      prisma.campaign.update({ where: { id }, data }),
      prisma.adminAuditLog.create({
        data: {
          actorAdminId: admin.adminId,
          actorEmail: admin.email,
          action: `CAMPAIGN_${action.toUpperCase()}`,
          targetType: 'CAMPAIGN',
          targetId: id,
          reason: reason ?? null,
          metadata: JSON.parse(JSON.stringify({ from: c.status, ...data })),
        },
      }),
    ])
    return NextResponse.json({ success: true, data: { campaign: serializeCampaign(updated) } })
  } catch (error) {
    console.error('[admin/campaigns PATCH]', error)
    return bad('Internal server error', 500)
  }
}
