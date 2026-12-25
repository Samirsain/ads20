import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { addDays, todayIST } from '@/lib/appTime'
import { AD_FORMAT_KEYS, AD_KINDS, BANNER_SIZES, FORMATS_OFF_KEY, REPEAT_POLICY_KEY } from '@/lib/bannerAds'
import { BROWSERS, CREATIVE_DEVICES, TARGET_OS, clearCreativeCache } from '@/lib/adServe'
import { clickUrlSchema, countriesSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const MAX_IMAGE = 1_500_000 // characters of data URL, about 1.1 MB of image

const creativeSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    kind: z.enum(AD_KINDS as [string, ...string[]]),
    size: z.string().nullable().optional(),
    image: z
      .string()
      .max(MAX_IMAGE, 'Image is too large (max about 1 MB)')
      .regex(/^(data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+|\/[\w./-]+)$/, 'Upload a JPEG, PNG, WebP or GIF image')
      .optional(),
    title: z.string().trim().max(90).default(''),
    body: z.string().trim().max(200).default(''),
    cta: z.string().trim().max(24).default(''),
    campaignId: z.string().nullable().optional(),
    networkUnitId: z.string().nullable().optional(),
    clickUrl: clickUrlSchema.nullable().optional(),
    targetCountry: countriesSchema.default('ALL'),
    targetDevice: z.enum(CREATIVE_DEVICES).default('ALL'),
    targetBrowser: z.enum(BROWSERS).default('ALL'),
    targetOs: z.enum(TARGET_OS).default('ALL'),
    priority: z.coerce.number().int().min(0).max(100).default(0),
    startAt: z.iso.datetime().nullable().default(null),
    endAt: z.iso.datetime().nullable().default(null),
    videoUrl: z.string().trim().max(2000).regex(/^(https:\/\/\S+|\/api\/ads\/media\/[a-f0-9]{24}\.(mp4|webm))$/, 'Upload a video, or give an https:// link to an MP4 file').nullable().default(null),
    rewardSeconds: z.coerce.number().int().min(5).max(120).default(15),
    weight: z.coerce.number().int().min(0).max(100).default(1),
    dailyCap: z.coerce.number().int().min(0).max(100).default(0),
    isActive: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'BANNER' && !BANNER_SIZES.some((s) => s.size === v.size))
      ctx.addIssue({ code: 'custom', message: 'Pick a banner size' })
    // Inside an ad unit the unit's own headline is used when the ad has none.
    if (v.kind !== 'BANNER' && v.kind !== 'LINK' && !v.title && !v.networkUnitId)
      ctx.addIssue({ code: 'custom', message: 'Native, interstitial and video ads need a headline' })
    if (v.kind === 'VIDEO' && !v.videoUrl) ctx.addIssue({ code: 'custom', message: 'Upload a video or add the link to it' })
    if (v.startAt && v.endAt && v.startAt >= v.endAt)
      ctx.addIssue({ code: 'custom', message: 'The end must be after the start' })
  })

function bad(error: string, status = 400) {
  return NextResponse.json({ success: false, error }, { status })
}

/** The first thing the ad points to that does not exist, as a message. */
async function missing(d: { campaignId?: string | null; networkUnitId?: string | null }) {
  const [campaign, unit] = await Promise.all([
    d.campaignId ? prisma.campaign.findUnique({ where: { id: d.campaignId }, select: { id: true } }) : true,
    d.networkUnitId ? prisma.networkAdUnit.findFirst({ where: { id: d.networkUnitId, isDeleted: false }, select: { id: true } }) : true,
  ])
  return !campaign ? 'Campaign not found' : !unit ? 'Ad unit not found' : null
}

// GET /api/admin/ads - creatives with 7-day stats, format switches and campaigns to attach
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const since = addDays(todayIST(), -6)
    const [creatives, stats, config, campaigns] = await Promise.all([
      prisma.adCreative.findMany({
        orderBy: { createdAt: 'desc' },
        omit: { image: true },
        include: { campaign: { select: { name: true, status: true, advertiser: { select: { name: true } } } } },
      }),
      prisma.adDailyStat.groupBy({
        by: ['creativeId', 'format'],
        where: { date: { gte: since } },
        _sum: { served: true, viewable: true, clicks: true },
      }),
      prisma.globalConfig.findMany({ where: { key: { in: [FORMATS_OFF_KEY, REPEAT_POLICY_KEY] } } }),
      prisma.campaign.findMany({
        where: { status: { in: ['ACTIVE', 'APPROVED', 'PAUSED'] } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, status: true, advertiser: { select: { name: true } } },
      }),
    ])
    const sum = (rows: typeof stats) =>
      rows.reduce(
        (t, r) => ({
          served: t.served + (r._sum.served ?? 0),
          viewable: t.viewable + (r._sum.viewable ?? 0),
          clicks: t.clicks + (r._sum.clicks ?? 0),
        }),
        { served: 0, viewable: 0, clicks: 0 }
      )
    const byFormat = Object.fromEntries([...AD_FORMAT_KEYS].map((k) => [k, sum(stats.filter((s) => s.format === k))]))
    let formatsOff: string[] = []
    try {
      formatsOff = JSON.parse(config.find((c) => c.key === FORMATS_OFF_KEY)?.value ?? '[]')
    } catch {}
    return NextResponse.json({
      success: true,
      data: {
        creatives: creatives.map((c) => ({
          ...c,
          imageUrl: c.kind === 'LINK' ? '' : `/api/ads/img/${c.id}?v=${c.updatedAt.getTime()}`,
          stats: sum(stats.filter((s) => s.creativeId === c.id)),
        })),
        byFormat,
        formatsOff,
        repeatPolicy: config.find((c) => c.key === REPEAT_POLICY_KEY)?.value === 'empty' ? 'empty' : 'repeat',
        campaigns,
      },
    })
  } catch (error) {
    console.error('[admin/ads GET]', error)
    return bad('Internal server error', 500)
  }
}

// POST /api/admin/ads - add a creative
export async function POST(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const result = creativeSchema.safeParse(await request.json().catch(() => null))
    if (!result.success) return bad(result.error.issues[0].message)
    const { image, size, ...data } = result.data
    // A video without a poster shows its first frame instead
    if (!image && data.kind !== 'LINK' && data.kind !== 'VIDEO') return bad('Upload an image')
    const problem = await missing(data)
    if (problem) return bad(problem)
    const created = await prisma.adCreative.create({
      data: { ...data, image: image ?? '', size: data.kind === 'BANNER' ? size : null },
      select: { id: true },
    })
    clearCreativeCache()
    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (error) {
    console.error('[admin/ads POST]', error)
    return bad('Internal server error', 500)
  }
}

// PATCH /api/admin/ads?id=<id> - edit a creative; the image is kept when none is sent
export async function PATCH(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const result = creativeSchema.safeParse(await request.json().catch(() => null))
    if (!result.success) return bad(result.error.issues[0].message)
    const { image, size, ...data } = result.data
    const problem = await missing(data)
    if (problem) return bad(problem)
    const updated = await prisma.adCreative.updateMany({
      where: { id },
      data: { ...data, ...(image ? { image } : {}), size: data.kind === 'BANNER' ? size : null },
    })
    if (!updated.count) return bad('Creative not found', 404)
    clearCreativeCache()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[admin/ads PATCH]', error)
    return bad('Internal server error', 500)
  }
}

// DELETE /api/admin/ads?id=<id> - remove a creative (its stats rows stay)
export async function DELETE(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const id = request.nextUrl.searchParams.get('id') ?? ''
    // A packaged creative remains in the public catalog. Disable its record so
    // it cannot accidentally return through the static fallback.
    const packaged = await prisma.adCreative.findUnique({ where: { id }, select: { image: true } })
    if (packaged?.image.startsWith('/creatives/')) {
      await prisma.adCreative.update({ where: { id }, data: { isActive: false } })
    } else {
      await prisma.adCreative.deleteMany({ where: { id } })
    }
    clearCreativeCache()
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[admin/ads DELETE]', error)
    return bad('Internal server error', 500)
  }
}

// PUT /api/admin/ads - { formatsOff: string[] } turns placements off across every publisher site;
// { repeatPolicy: 'repeat' | 'empty' } sets what a slot shows once every fitting ad is on the page
export async function PUT(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const body = await request.json().catch(() => null)
    if (body?.repeatPolicy !== undefined) {
      const value = body.repeatPolicy
      if (value !== 'repeat' && value !== 'empty') return bad('repeatPolicy must be repeat or empty')
      await prisma.globalConfig.upsert({ where: { key: REPEAT_POLICY_KEY }, update: { value }, create: { key: REPEAT_POLICY_KEY, value } })
      clearCreativeCache()
      return NextResponse.json({ success: true, data: { repeatPolicy: value } })
    }
    const list = Array.isArray(body?.formatsOff) ? body.formatsOff.filter((k: unknown) => AD_FORMAT_KEYS.has(String(k))) : null
    if (!list) return bad('formatsOff must be a list of format keys')
    const value = JSON.stringify(list)
    await prisma.globalConfig.upsert({ where: { key: FORMATS_OFF_KEY }, update: { value }, create: { key: FORMATS_OFF_KEY, value } })
    clearCreativeCache()
    return NextResponse.json({ success: true, data: { formatsOff: list } })
  } catch (error) {
    console.error('[admin/ads PUT]', error)
    return bad('Internal server error', 500)
  }
}
