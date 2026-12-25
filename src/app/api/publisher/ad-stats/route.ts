import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { publisherAdReport, reportRange } from '@/lib/adReport'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/publisher/ad-stats?range=day|week|month
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const range = reportRange(request.nextUrl.searchParams.get('range'))
    return NextResponse.json({ success: true, data: await publisherAdReport(auth.publisherId, range) })
  } catch (error) {
    console.error('[publisher/ad-stats GET]', error)
    return NextResponse.json({ success: false, error: 'Failed to load ad statistics' }, { status: 500 })
  }
}
