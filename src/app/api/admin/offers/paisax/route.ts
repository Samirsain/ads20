import type { NextRequest } from 'next/server'
import { z } from 'zod'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { PAISAX_OFFER, PAISAX_OFFER_NAME, paisaxTrafficShare, setPaisaxTrafficShare } from '@/lib/paisaxOffer'
import { paisaxOfferReport, paisaxOfferReview } from '@/lib/paisaxOfferReport'
import { RegistrationStateError, setRegistrationValidity } from '@/lib/registrationCredit'

export const dynamic = 'force-dynamic'

const decision = z.object({
  id: z.string().min(1).max(64),
  action: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional(),
})

const trafficShareInput = z.object({ percent: z.number().int().min(0).max(100) })

export async function GET(request: NextRequest) {
  if (!getAdminFromRequest(request)) return unauthorizedResponse()
  const query = request.nextUrl.searchParams
  const [report, review, trafficShare] = await Promise.all([paisaxOfferReport(query), paisaxOfferReview(query), paisaxTrafficShare()])
  return Response.json({ name: PAISAX_OFFER_NAME, report, review, trafficShare }, { headers: { 'Cache-Control': 'private, no-store' } })
}

// Percent of ordinary publisher traffic sent to PaisaX instead of PaisaWin. Applies to the next click.
export async function PUT(request: NextRequest) {
  if (!getAdminFromRequest(request)) return unauthorizedResponse()
  const input = trafficShareInput.safeParse(await request.json().catch(() => null))
  if (!input.success) return Response.json({ error: 'Enter a whole percent from 0 to 100' }, { status: 400 })
  try {
    await setPaisaxTrafficShare(input.data.percent)
    return Response.json({ ok: true })
  } catch (error) {
    console.error('[PaisaX traffic share]', error)
    return Response.json({ error: 'Could not save the traffic share' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const admin = getAdminFromRequest(request)
  if (!admin) return unauthorizedResponse()
  const input = decision.safeParse(await request.json().catch(() => null))
  if (!input.success) return Response.json({ error: 'Invalid review action' }, { status: 400 })
  const { id, action, reason } = input.data
  if (action === 'reject' && !reason) return Response.json({ error: 'Enter a rejection reason' }, { status: 400 })

  try {
    await setRegistrationValidity({
      conversionId: id,
      admin,
      valid: action === 'approve',
      reason: reason || 'Verified PaisaX registration',
      offerKey: PAISAX_OFFER,
    })
    return Response.json({ ok: true })
  } catch (error) {
    if (error instanceof RegistrationStateError) return Response.json({ error: error.message }, { status: 409 })
    console.error('[PaisaX offer review]', error)
    return Response.json({ error: 'Could not save the decision' }, { status: 500 })
  }
}
