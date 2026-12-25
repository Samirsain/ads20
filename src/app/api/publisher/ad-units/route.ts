import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { forgetUnit } from '@/lib/adServe'
import { AD_FORMATS } from '@/lib/bannerAds'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const MAX_UNITS = 200
const SLOT_FORMATS = AD_FORMATS.filter((f) => f.slot).map((f) => f.key)
const fields = {
  name: z.string().trim().min(1, 'Give the ad unit a name').max(80),
  format: z.string().refine((f) => SLOT_FORMATS.includes(f), 'Pick an ad format'),
}
const createSchema = z.object({ ...fields, trackingLinkId: z.string().min(1, 'Pick a link') })
const updateSchema = z.object({ ...fields, isActive: z.boolean() }).partial()

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const failed = (where: string, error: unknown) => {
  console.error(`[publisher/ad-units ${where}]`, error)
  return bad('Internal server error', 500)
}
const select = { id: true, name: true, format: true, isActive: true, trackingLinkId: true, createdAt: true }

// GET /api/publisher/ad-units - this publisher's ad units (numbers come from /api/publisher/ad-stats)
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const units = await prisma.adUnit.findMany({
      where: { publisherId: auth.publisherId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      select,
    })
    return NextResponse.json({ success: true, data: { units } })
  } catch (error) {
    return failed('GET', error)
  }
}

// POST /api/publisher/ad-units {name, format, trackingLinkId}
export async function POST(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const parsed = createSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const owned = { publisherId: auth.publisherId, isDeleted: false }
    const [link, count] = await Promise.all([
      prisma.trackingLink.findFirst({ where: { ...owned, id: parsed.data.trackingLinkId }, select: { id: true } }),
      prisma.adUnit.count({ where: owned }),
    ])
    if (!link) return bad('Link not found', 404)
    if (count >= MAX_UNITS) return bad(`You can have up to ${MAX_UNITS} ad units. Delete one you no longer use.`)
    const unit = await prisma.adUnit.create({ data: { ...parsed.data, publisherId: auth.publisherId }, select })
    return NextResponse.json({ success: true, data: { unit } }, { status: 201 })
  } catch (error) {
    return failed('POST', error)
  }
}

// PATCH /api/publisher/ad-units?id=<id> {name?, format?, isActive?} - the code on the site stays the same
export async function PATCH(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const parsed = updateSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const { count } = await prisma.adUnit.updateMany({
      where: { id, publisherId: auth.publisherId, isDeleted: false },
      data: parsed.data,
    })
    if (!count) return bad('Ad unit not found', 404)
    forgetUnit(id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return failed('PATCH', error)
  }
}

// DELETE /api/publisher/ad-units?id=<id> - hides the unit and stops its ads; its reports stay
export async function DELETE(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const { count } = await prisma.adUnit.updateMany({
      where: { id, publisherId: auth.publisherId, isDeleted: false },
      data: { isDeleted: true, isActive: false },
    })
    if (!count) return bad('Ad unit not found', 404)
    forgetUnit(id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return failed('DELETE', error)
  }
}
