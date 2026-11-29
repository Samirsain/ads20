import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { getAccountFinancialSummary } from '@/lib/settlement'
import { WithdrawalError } from '@/lib/withdrawals'
import { requestWithdrawal } from '@/lib/payoutMethods'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// POST /api/publisher/withdraw — USDT ({amount, walletAddress, network}) or INR bank ({method: 'BANK_INR', amount})
export async function POST(request: NextRequest) {
  try {
    const publisher = getPublisherFromRequest(request)
    if (!publisher) return unauthorizedResponse()

    const body = await request.json().catch(() => null)
    const created = await requestWithdrawal('PUBLISHER', publisher.publisherId, body)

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
    console.error('[publisher/withdraw POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/publisher/withdraw — list publisher's withdrawals and balance summary
export async function GET(request: NextRequest) {
  try {
    const publisher = getPublisherFromRequest(request)
    if (!publisher) return unauthorizedResponse()

    const [withdrawals, summary] = await Promise.all([
      prisma.pubWithdrawal.findMany({
        where: { publisherId: publisher.publisherId },
        orderBy: { requestedAt: 'desc' },
        select: {
          id: true,
          amount: true,
          walletAddress: true,
          network: true,
          status: true,
          note: true,
          txReference: true,
          payoutBatchDate: true,
          requestedAt: true,
          approvedAt: true,
          processedAt: true,
        },
      }),
      getAccountFinancialSummary('PUBLISHER', publisher.publisherId),
    ])

    return NextResponse.json({
      success: true,
      data: withdrawals,
      summary,
    })
  } catch (error) {
    console.error('[publisher/withdraw GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
