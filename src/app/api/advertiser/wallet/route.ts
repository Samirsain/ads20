import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getActiveAdvertiser, unauthorizedResponse } from '@/lib/apiAuth'
import { PAYMENT_INSTRUCTIONS_KEY } from '@/lib/campaigns'
import { microsToNumber, toMicros } from '@/lib/money'
import { getUsdInrRate } from '@/lib/payoutMethods'
import { depositRequestSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const n = (d: Prisma.Decimal | null) => (d === null ? null : microsToNumber(toMicros(d), 4))

export async function GET(request: NextRequest) {
  try {
    const advertiser = await getActiveAdvertiser(request)
    if (!advertiser) return unauthorizedResponse()

    const [transactions, spend, instructions, usdInrRate] = await Promise.all([
      prisma.advertiserTransaction.findMany({
        where: { advertiserId: advertiser.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.campaignDailyStat.findMany({
        where: { campaign: { advertiserId: advertiser.id }, OR: [{ clicks: { gt: 0 } }, { impressions: { gt: 0 } }] },
        orderBy: [{ date: 'desc' }],
        take: 120,
        include: { campaign: { select: { name: true } } },
      }),
      prisma.globalConfig.findUnique({ where: { key: PAYMENT_INSTRUCTIONS_KEY } }),
      getUsdInrRate(),
    ])

    const pending = transactions
      .filter((t) => t.status === 'PENDING')
      .reduce((s, t) => s + toMicros(t.amount), 0n)

    return NextResponse.json({
      success: true,
      data: {
        walletBalance: n(advertiser.walletBalance),
        totalDeposited: n(advertiser.totalDeposited),
        totalSpent: n(advertiser.totalSpent),
        pendingDeposits: microsToNumber(pending, 2),
        paymentInstructions: instructions?.value ?? null,
        usdInrRate,
        transactions: transactions.map((t) => ({
          id: t.id,
          type: t.type,
          direction: t.direction,
          amount: n(t.amount),
          status: t.status,
          method: t.method,
          reference: t.reference,
          balanceAfter: n(t.balanceAfter),
          note: t.note,
          reviewNote: t.reviewNote,
          createdAt: t.createdAt,
          reviewedAt: t.reviewedAt,
        })),
        spendHistory: spend.map((s) => ({
          date: s.date,
          campaignId: s.campaignId,
          campaignName: s.campaign.name,
          impressions: s.impressions,
          clicks: s.clicks,
          spend: n(s.spend),
        })),
      },
    })
  } catch (error) {
    console.error('[advertiser/wallet GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// No payment gateway exists yet: the advertiser pays using the published instructions and
// submits the reference here. Nothing is credited until an admin verifies the payment.
export async function POST(request: NextRequest) {
  try {
    const advertiser = await getActiveAdvertiser(request)
    if (!advertiser) return unauthorizedResponse()

    const parsed = depositRequestSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })
    }

    const openRequests = await prisma.advertiserTransaction.count({
      where: { advertiserId: advertiser.id, status: 'PENDING' },
    })
    if (openRequests >= 5) {
      return NextResponse.json(
        { success: false, error: 'You already have 5 deposits awaiting verification. Please wait for them to be reviewed.' },
        { status: 429 }
      )
    }

    const { amount, method, reference, note } = parsed.data
    try {
      const tx = await prisma.advertiserTransaction.create({
        data: {
          advertiserId: advertiser.id,
          type: 'DEPOSIT',
          direction: 'CREDIT',
          amount,
          status: 'PENDING',
          method,
          reference: reference.toUpperCase(),
          note: note || null,
        },
      })
      return NextResponse.json({ success: true, data: { id: tx.id, status: tx.status } }, { status: 201 })
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return NextResponse.json(
          { success: false, error: 'This payment reference has already been submitted.' },
          { status: 409 }
        )
      }
      throw e
    }
  } catch (error) {
    console.error('[advertiser/wallet POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
