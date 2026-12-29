import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { dayRange } from '@/lib/appTime'
import { paginationSchema } from '@/lib/validators'
import { getPublisherWalletHistory } from '@/lib/walletHistory'
import { pendingRegistrations } from '@/lib/registrationProgress'
import {
  adjustPublisherWallet,
  DEFAULT_REGISTRATION_RATE,
  MAX_ADJUSTMENT_USD,
} from '@/lib/registrationCredit'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

// GET /api/admin/registration-wallet?from=&to=&format=csv&publisherId=&page=
//   Publisher-wise registration earnings and wallet credits. With publisherId, also that
//   publisher's wallet history. format=csv downloads the report.
export async function GET(request: NextRequest) {
  const admin = getAdminFromRequest(request)
  if (!admin) return unauthorizedResponse()
  try {
    const sp = request.nextUrl.searchParams
    const range = dayRange(sp.get('from'), sp.get('to'))
    const publisherId = sp.get('publisherId')?.trim() || undefined

    const [publishers, regCounts, ledgerSums, config, pending] = await Promise.all([
      prisma.publisher.findMany({
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, registrationRate: true, walletBalance: true },
      }),
      prisma.conversion.groupBy({
        by: ['publisherId', 'isValid'],
        where: { campaignId: null, status: { not: 'PENDING' }, ...(range && { createdAt: range }) },
        _count: { _all: true },
      }),
      prisma.ledgerTransaction.groupBy({
        by: ['accountId', 'entryType'],
        where: {
          accountType: 'PUBLISHER',
          entryType: { in: ['REGISTRATION_CREDIT', 'REGISTRATION_REVERSAL'] },
          ...(range && { createdAt: range }),
        },
        _sum: { amount: true },
      }),
      prisma.globalConfig.findUnique({ where: { key: 'pub_earn_amount' } }),
      pendingRegistrations(undefined, range ?? undefined),
    ])
    const globalRate = config?.value ?? DEFAULT_REGISTRATION_RATE

    const count = (id: string, valid: boolean) =>
      regCounts.find((r) => r.publisherId === id && r.isValid === valid)?._count._all ?? 0
    const sum = (id: string, type: string) =>
      ledgerSums.find((r) => r.accountId === id && r.entryType === type)?._sum.amount ?? new Prisma.Decimal(0)

    const rows = publishers.map((p) => {
      const credited = sum(p.id, 'REGISTRATION_CREDIT')
      const reversed = sum(p.id, 'REGISTRATION_REVERSAL')
      return {
        publisherId: p.id,
        name: p.name,
        email: p.email,
        registrationRate: p.registrationRate?.toString() ?? null,
        effectiveRate: p.registrationRate?.toString() ?? globalRate,
        validRegistrations: count(p.id, true),
        rejectedRegistrations: count(p.id, false),
        pendingRegistrations: pending.get(p.id) ?? 0,
        credited: credited.toString(),
        reversed: reversed.toString(),
        netCredited: credited.minus(reversed).toString(),
        walletBalance: p.walletBalance.toString(),
      }
    })

    if (sp.get('format') === 'csv') {
      const head = ['Publisher ID', 'Name', 'Email', 'Rate (USD)', 'Valid registrations',
        'Rejected registrations', 'Pending game', 'Credited (USD)', 'Reversed (USD)', 'Net credited (USD)', 'Wallet balance (USD)']
      const cell = (v: string | number) => {
        const s = String(v)
        // Quote, and defuse spreadsheet formulas in user-entered text (names, emails).
        const safe = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s
        return `"${safe.replace(/"/g, '""')}"`
      }
      const lines = rows.map((r) => [r.publisherId, r.name, r.email, r.effectiveRate, r.validRegistrations,
        r.rejectedRegistrations, r.pendingRegistrations, r.credited, r.reversed, r.netCredited, r.walletBalance].map(cell).join(','))
      const name = `registration-wallet-${sp.get('from') ?? 'all'}-${sp.get('to') ?? 'now'}.csv`.replace(/[^\w.-]/g, '')
      return new Response([head.map(cell).join(','), ...lines].join('\r\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${name}"`,
        },
      })
    }

    let history = null
    if (publisherId) {
      const parsed = paginationSchema.safeParse({ page: sp.get('page') ?? undefined, limit: sp.get('limit') ?? undefined })
      const { page, limit } = parsed.success ? parsed.data : { page: 1, limit: 20 }
      const { items, total } = await getPublisherWalletHistory(publisherId, { page, limit })
      history = { publisherId, items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
    }

    const totals = rows.reduce(
      (t, r) => ({
        validRegistrations: t.validRegistrations + r.validRegistrations,
        rejectedRegistrations: t.rejectedRegistrations + r.rejectedRegistrations,
        pendingRegistrations: t.pendingRegistrations + r.pendingRegistrations,
        netCredited: t.netCredited.plus(r.netCredited),
      }),
      { validRegistrations: 0, rejectedRegistrations: 0, pendingRegistrations: 0, netCredited: new Prisma.Decimal(0) }
    )

    return NextResponse.json({
      success: true,
      data: {
        globalRate,
        totals: { ...totals, netCredited: totals.netCredited.toString() },
        rows,
        history,
      },
    })
  } catch (error) {
    console.error('[admin/registration-wallet GET]', error)
    return bad('Internal server error', 500)
  }
}

const money = z.union([z.number(), z.string()]).transform((v, ctx) => {
  const s = String(v).trim()
  if (!/^-?\d+(\.\d{1,4})?$/.test(s)) {
    ctx.addIssue({ code: 'custom', message: 'Use a USD amount with up to 4 decimals' })
    return z.NEVER
  }
  return new Prisma.Decimal(s)
})

const rateSchema = z.object({
  publisherId: z.string().min(1).max(64),
  // null clears the publisher's own rate, so the global rate applies again.
  registrationRate: money.nullable().refine((d) => d === null || (d.gte(0) && d.lte(100)), 'Rate must be $0 to $100'),
})

// PATCH: set (or clear) one publisher's per-registration rate. Applies to new registrations only.
export async function PATCH(request: NextRequest) {
  const admin = getAdminFromRequest(request)
  if (!admin) return unauthorizedResponse()
  const parsed = rateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'Invalid request')
  const { publisherId, registrationRate } = parsed.data
  try {
    const before = await prisma.publisher.findUnique({ where: { id: publisherId }, select: { registrationRate: true } })
    if (!before) return bad('Publisher not found', 404)
    await prisma.$transaction([
      prisma.publisher.update({ where: { id: publisherId }, data: { registrationRate } }),
      prisma.adminAuditLog.create({
        data: {
          actorAdminId: admin.adminId,
          actorEmail: admin.email ?? null,
          action: 'REGISTRATION_RATE_SET',
          targetType: 'PUBLISHER',
          targetId: publisherId,
          affectedCount: 1,
          metadata: { from: before.registrationRate?.toString() ?? null, to: registrationRate?.toString() ?? null },
        },
      }),
    ])
    return NextResponse.json({ success: true, data: { publisherId, registrationRate: registrationRate?.toString() ?? null } })
  } catch (error) {
    console.error('[admin/registration-wallet PATCH]', error)
    return bad('Internal server error', 500)
  }
}

const adjustSchema = z.object({
  publisherId: z.string().min(1).max(64),
  amount: money.refine((d) => !d.isZero() && d.abs().lte(MAX_ADJUSTMENT_USD), `Amount must be non-zero and at most $${MAX_ADJUSTMENT_USD}`),
  note: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(300),
  // Client-generated per submit, so a retried request cannot apply twice.
  requestKey: z.string().regex(/^[\w-]{8,64}$/),
})

// POST: audited wallet adjustment (positive credits, negative debits).
export async function POST(request: NextRequest) {
  const admin = getAdminFromRequest(request)
  if (!admin) return unauthorizedResponse()
  const parsed = adjustSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'Invalid request')
  try {
    const exists = await prisma.publisher.findUnique({ where: { id: parsed.data.publisherId }, select: { id: true } })
    if (!exists) return bad('Publisher not found', 404)
    const { entry, duplicate } = await adjustPublisherWallet({ ...parsed.data, admin })
    return NextResponse.json({
      success: true,
      data: { ledgerId: entry.id, balanceAfter: entry.balanceAfter.toString(), duplicate },
    })
  } catch (error) {
    console.error('[admin/registration-wallet POST]', error)
    return bad('Internal server error', 500)
  }
}
