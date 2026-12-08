import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { resumeFundsPaused } from '@/lib/campaigns'
import { formatMicros, microsToNumber, toMicros } from '@/lib/money'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const n = (d: Parameters<typeof toMicros>[0]) => microsToNumber(toMicros(d), 4)
const BLOCK_REASON = 'Advertiser account blocked by Ads2Pub'

export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const q = request.nextUrl.searchParams.get('q')?.trim()

    const advertisers = await prisma.advertiser.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { companyName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        _count: { select: { campaigns: true } },
        campaigns: { where: { status: 'ACTIVE' }, select: { id: true } },
        transactions: { where: { status: 'PENDING' }, select: { amount: true } },
      },
    })

    return NextResponse.json({
      success: true,
      data: {
        advertisers: advertisers.map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          companyName: a.companyName,
          phone: a.phone,
          walletBalance: n(a.walletBalance),
          totalDeposited: n(a.totalDeposited),
          totalSpent: n(a.totalSpent),
          isActive: a.isActive,
          campaigns: a._count.campaigns,
          activeCampaigns: a.campaigns.length,
          pendingDeposits: microsToNumber(a.transactions.reduce((s, t) => s + toMicros(t.amount), 0n), 2),
          createdAt: a.createdAt,
        })),
      },
    })
  } catch (error) {
    console.error('[admin/advertisers GET]', error)
    return bad('Internal server error', 500)
  }
}

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('block'), advertiserId: z.string().min(1) }),
  z.object({ action: z.literal('unblock'), advertiserId: z.string().min(1) }),
  z.object({
    action: z.literal('reset_password'),
    advertiserId: z.string().min(1),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(200),
  }),
  z.object({
    action: z.literal('adjust_wallet'),
    advertiserId: z.string().min(1),
    direction: z.enum(['CREDIT', 'DEBIT']),
    amount: z
      .number()
      .finite()
      .positive('Amount must be greater than zero')
      .max(1000000)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Amount can have at most 2 decimals'),
    reason: z.string().trim().min(3, 'Give a reason for the adjustment').max(300),
  }),
])

export async function PATCH(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()
    const parsed = actionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const body = parsed.data

    const advertiser = await prisma.advertiser.findUnique({ where: { id: body.advertiserId } })
    if (!advertiser) return bad('Advertiser not found', 404)

    const audit = (action: string, metadata: Record<string, unknown> = {}, reason?: string) =>
      prisma.adminAuditLog.create({
        data: {
          actorAdminId: admin.adminId,
          actorEmail: admin.email,
          action,
          targetType: 'ADVERTISER',
          targetId: advertiser.id,
          reason: reason ?? null,
          metadata: metadata as object,
        },
      })

    if (body.action === 'block' || body.action === 'unblock') {
      const block = body.action === 'block'
      await prisma.$transaction([
        prisma.advertiser.update({ where: { id: advertiser.id }, data: { isActive: !block } }),
        block
          ? prisma.campaign.updateMany({
              where: { advertiserId: advertiser.id, status: { in: ['ACTIVE', 'APPROVED'] } },
              data: { status: 'PAUSED', pausedBy: 'ADMIN', statusReason: BLOCK_REASON },
            })
          : prisma.campaign.updateMany({
              where: { advertiserId: advertiser.id, status: 'PAUSED', statusReason: BLOCK_REASON },
              data: { pausedBy: 'ADVERTISER', statusReason: 'Paused while your account was blocked. Resume when ready.' },
            }),
      ])
      await audit(block ? 'ADVERTISER_BLOCK' : 'ADVERTISER_UNBLOCK')
      return NextResponse.json({ success: true })
    }

    if (body.action === 'reset_password') {
      await prisma.advertiser.update({
        where: { id: advertiser.id },
        data: { passwordHash: await bcrypt.hash(body.newPassword, 12) },
      })
      await audit('ADVERTISER_PASSWORD_RESET')
      return NextResponse.json({ success: true })
    }

    // adjust_wallet: atomic, never lets the balance go negative, always leaves a ledger row.
    const amount = formatMicros(toMicros(body.amount.toFixed(2)), 4)
    const credit = body.direction === 'CREDIT'
    const result = await prisma.$transaction(async (tx) => {
      const rows = credit
        ? await tx.$queryRaw<{ walletBalance: string }[]>`
            UPDATE "Advertiser" SET "walletBalance" = "walletBalance" + ${amount}::numeric, "updatedAt" = now()
            WHERE "id" = ${advertiser.id} RETURNING "walletBalance"::text AS "walletBalance"`
        : await tx.$queryRaw<{ walletBalance: string }[]>`
            UPDATE "Advertiser" SET "walletBalance" = "walletBalance" - ${amount}::numeric, "updatedAt" = now()
            WHERE "id" = ${advertiser.id} AND "walletBalance" >= ${amount}::numeric
            RETURNING "walletBalance"::text AS "walletBalance"`
      if (rows.length !== 1) return null
      return tx.advertiserTransaction.create({
        data: {
          advertiserId: advertiser.id,
          type: 'ADJUSTMENT',
          direction: body.direction,
          amount,
          status: 'COMPLETED',
          method: 'ADMIN',
          balanceAfter: rows[0].walletBalance,
          note: body.reason,
          actorAdminId: admin.adminId,
          reviewedAt: new Date(),
        },
      })
    })
    if (!result) return bad('Debit is larger than the available wallet balance.')
    if (credit) await resumeFundsPaused(advertiser.id)
    await audit('ADVERTISER_WALLET_ADJUST', { direction: body.direction, amount: body.amount, transactionId: result.id }, body.reason)
    return NextResponse.json({ success: true, data: { balanceAfter: n(result.balanceAfter) } })
  } catch (error) {
    console.error('[admin/advertisers PATCH]', error)
    return bad('Internal server error', 500)
  }
}
