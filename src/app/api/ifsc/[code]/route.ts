import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getPublisherFromRequest, getTrafficUserFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { checkRateLimit } from '@/lib/rateLimit'
import { IfscError, lookupIfsc } from '@/lib/payoutMethods'

export const dynamic = 'force-dynamic'

// GET /api/ifsc/:code — live bank + branch lookup for the withdraw form. Signed-in users only, rate limited,
// so this never becomes an open proxy.
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const publisher = getPublisherFromRequest(request)
  const traffic = publisher ? null : getTrafficUserFromRequest(request)
  const who = publisher?.publisherId ?? traffic?.userId
  if (!who) return unauthorizedResponse()

  if (!checkRateLimit(`ifsc:${who}`, 30, 10 * 60 * 1000).allowed) {
    return NextResponse.json({ success: false, error: 'Too many lookups. Please wait a few minutes.' }, { status: 429 })
  }

  try {
    const { code } = await params
    return NextResponse.json({ success: true, data: await lookupIfsc(code) })
  } catch (error) {
    if (error instanceof IfscError) return NextResponse.json({ success: false, error: error.message }, { status: error.status })
    console.error('[ifsc GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
