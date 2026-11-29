import { prisma } from '@/lib/prisma'
import { getTrafficUserFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { getAccountFinancialSummary } from '@/lib/settlement'
import { WithdrawalError } from '@/lib/withdrawals'
import { requestWithdrawal } from '@/lib/payoutMethods'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// POST /api/traffic/withdraw — USDT ({amount, walletAddress, network}) or INR bank ({method: 'BANK_INR', amount})
export async function POST(request: NextRequest) {
  try {
    const user = getTrafficUserFromRequest(request)
    if (!user) return unauthorizedResponse()

    const body = await request.json().catch(() => null)
    const created = await requestWithdrawal('TRAFFIC', user.userId, body)

    return NextResponse.json(
      {
        success: true,
        withdrawalId: created.withdrawalId,
        deduplicated: created.deduplicated,
      },
      { status: created.deduplicated ? 200 : 201 }
    )
  } catch (error) {
    if (error instanceof WithdrawalError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    }
    console.error('[traffic/withdraw POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/traffic/withdraw — list traffic user's withdrawals and summary
export async function GET(request: NextRequest) {
  try {
    const user = getTrafficUserFromRequest(request)
    if (!user) return unauthorizedResponse()

    const [withdrawals, summary] = await Promise.all([
      prisma.trafficWithdrawal.findMany({
        where: { userId: user.userId },
        orderBy: { requestedAt: 'desc' },
      }),
      getAccountFinancialSummary('TRAFFIC', user.userId),
    ])

    return NextResponse.json({ success: true, data: withdrawals, summary })
  } catch (error) {
    console.error('[traffic/withdraw GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
