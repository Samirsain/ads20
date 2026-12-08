import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { isDateStr } from '@/lib/appTime'
import { getUsdInrRate } from '@/lib/payoutMethods'
import {
  RewardError,
  creditReward,
  finalizeDueRewards,
  getRewardSettings,
  saveRewardSettings,
  scheduleReward,
  serializeReward,
} from '@/lib/leaderboardRewards'

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

const amount = z
  .number()
  .finite()
  .min(0)
  .max(1000000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Amount can have at most 2 decimals')
const currency = z.enum(['USD', 'INR'])
const setting = z.object({ enabled: z.boolean(), amount, currency })
const boardType = z.enum(['DAILY', 'WEEKLY', 'MONTHLY'])

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save_settings'),
    settings: z.object({ DAILY: setting, WEEKLY: setting, MONTHLY: setting }),
  }),
  z.object({
    action: z.literal('schedule'),
    type: boardType,
    date: z.string().refine((d) => isDateStr(d), 'Pick a date inside the period (YYYY-MM-DD)'),
    amount: amount.refine((v) => v > 0, 'Reward amount must be greater than zero'),
    currency,
    publisherEmail: z.string().trim().email().optional().or(z.literal('')),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({ action: z.literal('retry'), id: z.string().min(1) }),
  z.object({ action: z.literal('cancel'), id: z.string().min(1) }),
  z.object({ action: z.literal('run') }),
])

export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const [settings, history, usdInrRate] = await Promise.all([
      getRewardSettings(),
      prisma.leaderboardReward.findMany({
        orderBy: [{ periodStart: 'desc' }, { type: 'asc' }],
        take: 300,
        include: { publisher: { select: { name: true, email: true } } },
      }),
      getUsdInrRate(),
    ])
    return NextResponse.json({
      success: true,
      data: { settings, usdInrRate, history: history.map((r) => serializeReward(r, { admin: true })) },
    })
  } catch (error) {
    console.error('[admin/leaderboard/rewards GET]', error)
    return bad('Internal server error', 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()
    const parsed = actionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const body = parsed.data

    const audit = (action: string, targetId: string | null, metadata: Record<string, unknown>) =>
      prisma.adminAuditLog.create({
        data: {
          actorAdminId: admin.adminId,
          actorEmail: admin.email,
          action,
          targetType: 'LEADERBOARD_REWARD',
          targetId,
          metadata: JSON.parse(JSON.stringify(metadata)),
        },
      })

    switch (body.action) {
      case 'save_settings': {
        for (const [t, s] of Object.entries(body.settings)) {
          if (s.enabled && s.amount <= 0) return bad(`Set an amount above zero to enable the ${t.toLowerCase()} reward.`)
        }
        const saved = await saveRewardSettings(body.settings)
        await audit('LEADERBOARD_REWARD_SETTINGS', null, saved)
        return NextResponse.json({ success: true, data: { settings: saved } })
      }
      case 'schedule': {
        let publisherId: string | null = null
        if (body.publisherEmail) {
          const pub = await prisma.publisher.findUnique({
            where: { email: body.publisherEmail.toLowerCase() },
            select: { id: true },
          })
          if (!pub) return bad('No publisher has that email.')
          publisherId = pub.id
        }
        const row = await scheduleReward({
          type: body.type,
          date: body.date,
          amount: body.amount,
          currency: body.currency,
          publisherId,
          note: body.note || null,
          adminId: admin.adminId,
        })
        await audit('LEADERBOARD_REWARD_SCHEDULE', row.id, { ...body, status: row.status })
        return NextResponse.json({ success: true, data: { status: row.status, failureReason: row.failureReason } })
      }
      case 'retry': {
        const row = await prisma.leaderboardReward.findUnique({ where: { id: body.id } })
        if (!row) return bad('Reward not found', 404)
        if (row.status !== 'FAILED') return bad('Only failed rewards can be retried.')
        await creditReward(row.id)
        const after = await prisma.leaderboardReward.findUniqueOrThrow({ where: { id: row.id } })
        await audit('LEADERBOARD_REWARD_RETRY', row.id, { status: after.status, failureReason: after.failureReason })
        return NextResponse.json({ success: true, data: { status: after.status, failureReason: after.failureReason } })
      }
      case 'cancel': {
        const res = await prisma.leaderboardReward.deleteMany({ where: { id: body.id, status: 'SCHEDULED' } })
        if (res.count !== 1) return bad('Only scheduled rewards that have not been decided can be cancelled.')
        await audit('LEADERBOARD_REWARD_CANCEL', body.id, {})
        return NextResponse.json({ success: true })
      }
      case 'run': {
        const result = await finalizeDueRewards()
        await audit('LEADERBOARD_REWARD_RUN', null, result)
        return NextResponse.json({ success: true, data: result })
      }
    }
  } catch (error) {
    if (error instanceof RewardError) return bad(error.message, 409)
    console.error('[admin/leaderboard/rewards POST]', error)
    return bad('Internal server error', 500)
  }
}
