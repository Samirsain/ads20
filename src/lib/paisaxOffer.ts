import { nanoid } from 'nanoid'
import { prisma } from '@/lib/prisma'

export const PAISAX_OFFER = 'paisax'
export const PAISAX_OFFER_NAME = 'PaisaX.in'
export const PAISAX_CLICK_MAX_AGE = 30 * 24 * 60 * 60 * 1000
const PRODUCTION_HOSTS = new Set(['paisax.in', 'www.paisax.in'])
const SUB_ID = /^[A-Za-z0-9._:-]{1,80}$/

export function paisaxLandingUrl() {
  const configured = process.env.PAISAX_OFFER_URL?.trim()
  if (configured) {
    try {
      const url = new URL(configured)
      if (url.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && url.protocol === 'http:')) return url
    } catch {
      // Use the published offer landing page when the override is invalid.
    }
  }
  return new URL('https://www.paisax.in/register')
}

export function isPaisaXLanding(url: URL) {
  return (url.protocol === 'https:' && PRODUCTION_HOSTS.has(url.hostname))
    || url.origin === paisaxLandingUrl().origin
}

// PaisaX's share of ordinary publisher traffic is the second landing of the visitor split
// (landingSplit.ts), the same two settings Admin > Settings edits.
export async function paisaxTrafficShare() {
  const rows = await prisma.globalConfig.findMany({
    where: { key: { in: ['landing_page_url_b', 'landing_split_b_pct'] } },
    select: { key: true, value: true },
  })
  const cfg = new Map(rows.map(row => [row.key, row.value]))
  const landing = cfg.get('landing_page_url_b')
  if (!landing || !isPaisaXLanding(new URL(landing))) return 0
  return Number(cfg.get('landing_split_b_pct') ?? 50)
}

export async function setPaisaxTrafficShare(percent: number) {
  const landing = await prisma.globalConfig.findUnique({ where: { key: 'landing_page_url_b' } })
  const routed = landing && isPaisaXLanding(new URL(landing.value))
  if (!routed && percent === 0) return
  const save = (key: string, value: string) =>
    prisma.globalConfig.upsert({ where: { key }, update: { value }, create: { key, value } })
  await prisma.$transaction([
    ...(routed ? [] : [save('landing_page_url_b', paisaxLandingUrl().toString())]),
    save('landing_split_b_pct', String(percent)),
  ])
}

export function readPaisaXSubId(params: URLSearchParams) {
  const value = params.get('sub_id') ?? params.get('subid')
  return value && SUB_ID.test(value) ? value : null
}

export function paisaxTrackingLink(publisherId: string) {
  const offer = { publisherId, offerKey: PAISAX_OFFER }
  return prisma.trackingLink.upsert({
    where: { publisherId_offerKey: offer },
    update: {},
    create: {
      ...offer,
      name: PAISAX_OFFER_NAME,
      targetUrl: paisaxLandingUrl().toString(),
      uniqueCode: nanoid(16),
    },
    select: { uniqueCode: true, isActive: true, isDeleted: true },
  })
}
