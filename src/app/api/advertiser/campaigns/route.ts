import { prisma } from '@/lib/prisma'
import { getActiveAdvertiser, unauthorizedResponse } from '@/lib/apiAuth'
import { isSelfAppUrl } from '@/lib/appUrl'
import { serializeCampaign } from '@/lib/campaigns'
import { createCampaignSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const advertiser = await getActiveAdvertiser(request)
    if (!advertiser) return unauthorizedResponse()

    const campaigns = await prisma.campaign.findMany({
      where: { advertiserId: advertiser.id },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ success: true, data: { campaigns: campaigns.map(serializeCampaign) } })
  } catch (error) {
    console.error('[advertiser/campaigns GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// New campaigns always start as PENDING: nothing serves until an admin approves it.
export async function POST(request: NextRequest) {
  try {
    const advertiser = await getActiveAdvertiser(request)
    if (!advertiser) return unauthorizedResponse()

    const parsed = createCampaignSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0].message }, { status: 400 })
    }
    if (isSelfAppUrl(parsed.data.destinationUrl, request)) {
      return NextResponse.json(
        { success: false, error: 'Destination URL must be your own site, not an Ads2Pub address.' },
        { status: 400 }
      )
    }

    const campaign = await prisma.campaign.create({
      data: { ...parsed.data, advertiserId: advertiser.id, status: 'PENDING' },
    })
    return NextResponse.json({ success: true, data: { campaign: serializeCampaign(campaign) } }, { status: 201 })
  } catch (error) {
    console.error('[advertiser/campaigns POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
