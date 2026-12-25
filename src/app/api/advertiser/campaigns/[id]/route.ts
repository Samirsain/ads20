import { prisma } from '@/lib/prisma'
import { getActiveAdvertiser, unauthorizedResponse } from '@/lib/apiAuth'
import { isSelfAppUrl } from '@/lib/appUrl'
import { microsToNumber, toMicros } from '@/lib/money'
import { REVIEW_FIELDS, serializeCampaign, startBlocker } from '@/lib/campaigns'
import { updateCampaignSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

async function load(request: NextRequest, ctx: Ctx) {
  const advertiser = await getActiveAdvertiser(request)
  if (!advertiser) return { error: unauthorizedResponse() }
  const { id } = await ctx.params
  const campaign = await prisma.campaign.findFirst({ where: { id, advertiserId: advertiser.id } })
  if (!campaign) return { error: bad('Campaign not found', 404) }
  return { advertiser, campaign }
}

export async function GET(request: NextRequest, ctx: Ctx) {
  try {
    const r = await load(request, ctx)
    if ('error' in r) return r.error
    const stats = await prisma.campaignDailyStat.findMany({
      where: { campaignId: r.campaign.id },
      orderBy: { date: 'desc' },
      take: 60,
    })
    return NextResponse.json({
      success: true,
      data: {
        campaign: serializeCampaign(r.campaign),
        dailyStats: stats.map((s) => ({
          date: s.date,
          impressions: s.impressions,
          clicks: s.clicks,
          spend: microsToNumber(toMicros(s.spend), 4),
        })),
      },
    })
  } catch (error) {
    console.error('[advertiser/campaigns/[id] GET]', error)
    return bad('Internal server error', 500)
  }
}

const actionSchema = z.object({ action: z.enum(['pause', 'resume']) })

export async function PATCH(request: NextRequest, ctx: Ctx) {
  try {
    const r = await load(request, ctx)
    if ('error' in r) return r.error
    const { advertiser, campaign: c } = r
    const body = await request.json().catch(() => null)

    // ── Pause / resume ──────────────────────────────────────────────
    const action = actionSchema.safeParse(body)
    if (action.success) {
      if (action.data.action === 'pause') {
        if (c.status !== 'ACTIVE') return bad('Only active campaigns can be paused.')
        const updated = await prisma.campaign.update({
          where: { id: c.id },
          data: { status: 'PAUSED', pausedBy: 'ADVERTISER', statusReason: 'Paused by you' },
        })
        return NextResponse.json({ success: true, data: { campaign: serializeCampaign(updated) } })
      }
      if (c.status !== 'APPROVED' && c.status !== 'PAUSED') {
        return bad('Only approved or paused campaigns can be resumed.')
      }
      if (c.pausedBy === 'ADMIN') return bad('This campaign was paused by Ads2Pub. Contact support to resume it.')
      const blocker = startBlocker(c, advertiser.walletBalance)
      if (blocker) return bad(blocker)
      const updated = await prisma.campaign.update({
        where: { id: c.id },
        data: { status: 'ACTIVE', pausedBy: null, statusReason: null },
      })
      return NextResponse.json({ success: true, data: { campaign: serializeCampaign(updated) } })
    }

    // ── Edit ────────────────────────────────────────────────────────
    if (c.status === 'COMPLETED') return bad('Completed campaigns cannot be edited.')
    const parsed = updateCampaignSchema.safeParse(body)
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const d = parsed.data
    if (d.destinationUrl && isSelfAppUrl(d.destinationUrl, request)) {
      return bad('Destination URL must be your own site, not an Ads2Pub address.')
    }

    const daily = d.dailyBudget ?? Number(c.dailyBudget)
    const total = d.totalBudget ?? Number(c.totalBudget)
    if (total < daily) return bad('Total budget cannot be less than the daily budget.')
    if (toMicros(total.toFixed(2)) < toMicros(c.spent)) {
      return bad(`Total budget cannot be below the amount already spent ($${Number(c.spent).toFixed(2)}).`)
    }

    const startAt = d.startAt === undefined ? c.startAt : d.startAt && new Date(d.startAt)
    const endAt = d.endAt === undefined ? c.endAt : d.endAt && new Date(d.endAt)
    if (startAt && endAt && startAt >= endAt) return bad('The end must be after the start')

    // Changing what is advertised, where it goes or who sees it sends the campaign back for review.
    const needsReview =
      c.status === 'REJECTED' ||
      REVIEW_FIELDS.some((k) => d[k] !== undefined && String(d[k]) !== String(c[k]))

    const data: Record<string, unknown> = { ...d }
    if (needsReview) {
      Object.assign(data, { status: 'PENDING', pausedBy: null, statusReason: null, reviewedAt: null, reviewedByAdminId: null })
    } else if (c.status === 'PAUSED' && c.pausedBy === 'BUDGET' && d.totalBudget !== undefined) {
      // Raising the total budget restarts a campaign that stopped only because the budget ran out.
      if (!startBlocker({ ...c, totalBudget: d.totalBudget }, advertiser.walletBalance)) {
        Object.assign(data, { status: 'ACTIVE', pausedBy: null, statusReason: null })
      }
    }

    const updated = await prisma.campaign.update({ where: { id: c.id }, data })
    return NextResponse.json({
      success: true,
      data: { campaign: serializeCampaign(updated), resubmitted: needsReview },
    })
  } catch (error) {
    console.error('[advertiser/campaigns/[id] PATCH]', error)
    return bad('Internal server error', 500)
  }
}
