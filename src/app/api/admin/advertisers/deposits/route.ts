import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { resumeFundsPaused } from '@/lib/campaigns'
import { microsToNumber, toMicros } from '@/lib/money'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

// Deposit history across all advertisers; PENDING rows are the verification queue.
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const status = request.nextUrl.searchParams.get('status')
    const rows = await prisma.advertiserTransaction.findMany({
      where: { type: 'DEPOSIT', ...(status && status !== 'ALL' && { status }) },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { advertiser: { select: { name: true, email: true, companyName: true } } },
    })
    return NextResponse.json({
      success: true,
      data: {
        deposits: rows.map((t) => ({
          id: t.id,
          advertiserId: t.advertiserId,
          advertiserName: t.advertiser.companyName || t.advertiser.name,
          advertiserEmail: t.advertiser.email,
          amount: microsToNumber(toMicros(t.amount), 2),
          method: t.method,
          reference: t.reference,
          status: t.status,
          note: t.note,
          reviewNote: t.reviewNote,
          balanceAfter: t.balanceAfter ? microsToNumber(toMicros(t.balanceAfter), 4) : null,
          createdAt: t.createdAt,
          reviewedAt: t.reviewedAt,
        })),
      },
    })
  } catch (error) {
    console.error('[admin/advertisers/deposits GET]', error)
    return bad('Internal server error', 500)
  }
}

const reviewSchema = z.object({
  id: z.string().min(1),
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
})

// Approve credits the wallet exactly once: the PENDING -> COMPLETED claim is conditional.
export async function PATCH(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()
    const parsed = reviewSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const { id, action, note } = parsed.data
    if (action === 'reject' && !note) return bad('Give a reason so the advertiser knows why it was rejected.')

    const done = await prisma.$transaction(async (tx) => {
      const claim = await tx.advertiserTransaction.updateMany({
        where: { id, type: 'DEPOSIT', status: 'PENDING' },
        data: {
          status: action === 'approve' ? 'COMPLETED' : 'REJECTED',
          reviewNote: note ?? null,
          actorAdminId: admin.adminId,
          reviewedAt: new Date(),
        },
      })
      if (claim.count !== 1) return null
      const dep = await tx.advertiserTransaction.findUniqueOrThrow({ where: { id } })
      if (action === 'approve') {
        const adv = await tx.advertiser.update({
          where: { id: dep.advertiserId },
          data: { walletBalance: { increment: dep.amount }, totalDeposited: { increment: dep.amount } },
          select: { walletBalance: true },
        })
        await tx.advertiserTransaction.update({ where: { id }, data: { balanceAfter: adv.walletBalance } })
      }
      await tx.adminAuditLog.create({
        data: {
          actorAdminId: admin.adminId,
          actorEmail: admin.email,
          action: action === 'approve' ? 'ADVERTISER_DEPOSIT_APPROVE' : 'ADVERTISER_DEPOSIT_REJECT',
          targetType: 'ADVERTISER_TRANSACTION',
          targetId: id,
          reason: note ?? null,
          metadata: { advertiserId: dep.advertiserId, amount: Number(dep.amount), reference: dep.reference },
        },
      })
      return dep
    })
    if (!done) return bad('This deposit was already reviewed.', 409)
    if (action === 'approve') await resumeFundsPaused(done.advertiserId)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[admin/advertisers/deposits PATCH]', error)
    return bad('Internal server error', 500)
  }
}
