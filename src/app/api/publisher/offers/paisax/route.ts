import type { NextRequest } from 'next/server'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { getAppUrl } from '@/lib/appUrl'
import { PAISAX_OFFER_NAME, paisaxTrackingLink } from '@/lib/paisaxOffer'
import { paisaxOfferReport } from '@/lib/paisaxOfferReport'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = getPublisherFromRequest(request)
  if (!session) return unauthorizedResponse()
  const { publisherId } = session
  const publisher = await prisma.publisher.findUnique({ where: { id: publisherId }, select: { isActive: true } })
  if (!publisher?.isActive) return unauthorizedResponse()

  const [link, report] = await Promise.all([
    paisaxTrackingLink(publisherId),
    paisaxOfferReport(request.nextUrl.searchParams, publisherId),
  ])
  return Response.json({
    name: PAISAX_OFFER_NAME,
    trackingUrl: link.isActive && !link.isDeleted ? `${getAppUrl(request)}/t/${link.uniqueCode}` : null,
    report,
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}
