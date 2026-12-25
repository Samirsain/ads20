import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { forgetUnit } from '@/lib/adServe'
import { UNIT_FORMATS } from '@/lib/bannerAds'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const MAX_UNITS = 200
const fields = {
  name: z.string().trim().min(1, 'Give the ad unit a name').max(80),
  format: z.string().refine((f) => UNIT_FORMATS.includes(f), 'Pick an ad format'),
}
const createSchema = z
  .object({ name: fields.name, format: fields.format.optional(), networkUnitId: z.string().min(1).optional(), trackingLinkId: z.string().min(1, 'Pick a link') })
  .refine((v) => v.format || v.networkUnitId, 'Pick an ad format')
const updateSchema = z.object({ ...fields, isActive: z.boolean() }).partial()

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })
const failed = (where: string, error: unknown) => {
  console.error(`[publisher/ad-units ${where}]`, error)
  return bad('Internal server error', 500)
}
const select = { id: true, name: true, format: true, isActive: true, trackingLinkId: true, networkUnitId: true, createdAt: true }

// GET /api/publisher/ad-units - this publisher's ad units (numbers come from /api/publisher/ad-stats)
// and the ad units Ads2Pub offers
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const [units, available] = await Promise.all([
      prisma.adUnit.findMany({
        where: { publisherId: auth.publisherId, isDeleted: false },
        orderBy: { createdAt: 'desc' },
        select: { ...select, networkUnit: { select: { name: true, format: true } } },
      }),
      prisma.networkAdUnit.findMany({
        where: { isActive: true, isDeleted: false, OR: [{ endAt: null }, { endAt: { gt: new Date() } }] },
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        select: { id: true, name: true, format: true, title: true, description: true, _count: { select: { creatives: { where: { isActive: true } } } } },
      }),
    ])
    return NextResponse.json({
      success: true,
      data: { units: units.map(({ networkUnit: n, ...u }) => ({ ...u, format: n?.format ?? u.format, source: n?.name ?? null })), available: available.map(({ _count, ...u }) => ({ ...u, ads: _count.creatives })) },
    })
  } catch (error) {
    return failed('GET', error)
  }
}

// POST /api/publisher/ad-units {name, trackingLinkId, format | networkUnitId}
export async function POST(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()
    const parsed = createSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return bad(parsed.error.issues[0].message)
    const owned = { publisherId: auth.publisherId, isDeleted: false }
    const { networkUnitId, trackingLinkId, name } = parsed.data
    const [link, count, network] = await Promise.all([
      prisma.trackingLink.findFirst({ where: { ...owned, id: parsed.data.trackingLinkId }, select: { id: true } }),
      prisma.adUnit.count({ where: owned }),
      networkUnitId
        ? prisma.networkAdUnit.findFirst({ where: { id: networkUnitId, isActive: true, isDeleted: false }, select: { format: true } })
        : null,
    ])
    const format = network?.format ?? parsed.data.format
    if (!format || (networkUnitId && !network)) return bad('This ad unit is no longer available', 404)
    if (!link) return bad('Link not found', 404)
    if (count >= MAX_UNITS) return bad(`You can have up to ${MAX_UNITS} ad units. Delete one you no longer use.`)
    const unit = await prisma.adUnit.create({ data: { name, format, trackingLinkId, networkUnitId, publisherId: auth.publisherId }, select })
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
      // Choosing a format yourself detaches the placement from the Ads2Pub unit it was made from
      data: { ...parsed.data, ...(parsed.data.format && { networkUnitId: null }) },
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
