import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { paginationSchema } from '@/lib/validators'
import { getPublisherWalletHistory, hideRegistrations } from '@/lib/walletHistory'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/publisher/wallet-history?page=&limit= : the signed-in publisher's own ledger, newest first.
export async function GET(request: NextRequest) {
  const publisher = getPublisherFromRequest(request)
  if (!publisher) return unauthorizedResponse()
  try {
    const sp = request.nextUrl.searchParams
    const parsed = paginationSchema.safeParse({
      page: sp.get('page') ?? undefined,
      limit: sp.get('limit') ?? undefined,
    })
    const { page, limit } = parsed.success ? parsed.data : { page: 1, limit: 20 }
    const { items, total } = await getPublisherWalletHistory(publisher.publisherId, { page, limit })
    return NextResponse.json({
      success: true,
      data: { items: items.map(hideRegistrations), pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    })
  } catch (error) {
    console.error('[publisher/wallet-history GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
