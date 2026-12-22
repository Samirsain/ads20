import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rateLimit'
import { todayIST } from '@/lib/appTime'
import { visitorDevice } from '@/lib/campaigns'
import { AD_FORMATS, BANNER_SIZES } from '@/lib/bannerAds'
import { bumpAdStat, liveCreatives, pickCreatives, pickStaticBanner, visitorBrowser } from '@/lib/adServe'
import { after } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const FORMATS = new Map(AD_FORMATS.map((f) => [f.key, f]))
const STATIC = new Map(BANNER_SIZES.map((s) => [s.size, s.files]))
const IDS = /^[\w-]{1,40}$/

function json(body: unknown) {
  return Response.json(body, {
    headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' },
  })
}

// ponytail: per-instance memo of which link codes are live, so serving costs no query per ad.
const liveLinks = new Map<string, { ok: boolean; at: number }>()
async function linkIsLive(code: string) {
  const hit = liveLinks.get(code)
  if (hit && Date.now() - hit.at < 60_000) return hit.ok
  const link = await prisma.trackingLink.findUnique({
    where: { uniqueCode: code },
    select: { isActive: true, isDeleted: true },
  })
  const ok = Boolean(link?.isActive && !link.isDeleted)
  if (liveLinks.size > 50_000) liveLinks.clear()
  liveLinks.set(code, { ok, at: Date.now() })
  return ok
}

function ids(param: string | null) {
  return new Set((param ?? '').split(',').filter((id) => IDS.test(id)).slice(0, 50))
}

// GET /api/ads/serve?c=<link code>&f=<format>&n=<count>&r=<recently seen ids>&k=<capped ids>
// Called by a2p.js for every slot. Returns { ads: [] } when nothing fits, so a2p.js hides the slot.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams
  const code = q.get('c') ?? ''
  const format = FORMATS.get(q.get('f') ?? '')
  const ua = request.headers.get('user-agent') ?? ''
  const device = visitorDevice(ua)
  if (!/^[\w-]{1,64}$/.test(code) || !format || device === 'BOT') return json({ ads: [] })

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? request.headers.get('x-real-ip') ?? '127.0.0.1'
  if (!checkRateLimit(`serve:${ip}`, 1200, 60 * 60 * 1000).allowed) return json({ ads: [] })
  if (!(await linkIsLive(code))) return json({ ads: [] })

  const { creatives, off, managedFiles } = await liveCreatives()
  if (off.has(format.key)) return json({ ads: [] })

  // Sticky picks its size from the screen; every other banner format has a fixed size.
  const size = format.key === 'sticky' ? (device === 'DESKTOP' ? '728x90' : '320x50') : format.size
  const n = Math.min(Math.max(Number(q.get('n')) || 1, 1), 6)
  const country = (request.headers.get('cf-ipcountry') || request.headers.get('x-country-code') || 'XX').trim()
  const visitor = { country, device, browser: visitorBrowser(ua) }
  const fitting = creatives.filter((c) => c.kind === format.kind && (format.kind !== 'BANNER' || c.size === size))
  const recent = ids(q.get('r'))
  const picked = pickCreatives(fitting, n, visitor, recent, ids(q.get('k')))

  if (picked.length) {
    const today = todayIST()
    after(() =>
      Promise.all(picked.map((c) => bumpAdStat(c.id, format.key, today, 'served'))).catch((err) =>
        console.error('[ads/serve stat]', err)
      )
    )
    return json({
      size,
      ads: picked.map((c) => ({
        id: c.id,
        img: `/api/ads/img/${c.id}?v=${c.version}`,
        title: c.title,
        body: c.body,
        cta: c.cta,
        cap: c.dailyCap,
      })),
    })
  }

  // No admin creative fits: banners fall back to the static files from public/creatives.
  const files = size ? STATIC.get(size)?.filter((file) => !managedFiles.has(file)) : undefined
  if (format.kind === 'BANNER' && files?.length) {
    const banner = pickStaticBanner(files, recent)
    if (banner) return json({ size, ads: [{ id: '', ...banner, title: '', body: '', cta: '', cap: 0 }] })
  }
  return json({ ads: [] })
}
