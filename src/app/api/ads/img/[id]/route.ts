import { prisma } from '@/lib/prisma'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/ads/img/:id.jpg?v=<updatedAt> (extension optional) - public image of an ad creative. a2p.js changes ?v= whenever
// the creative is edited, so a long immutable cache is safe.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const row = await prisma.adCreative.findUnique({ where: { id: id.replace(/\.jpg$/, '') }, select: { image: true } })
    const image = row?.image ?? ''
    // Relative on purpose: behind nginx the request's own origin is https://localhost:<port>, which
    // sent every visitor's browser to their own computer for the picture.
    if (image.startsWith('/')) return new Response(null, { status: 302, headers: { Location: encodeURI(image) } })
    const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(image)
    if (!match) return new Response('Not found', { status: 404 })
    return new Response(Buffer.from(match[2], 'base64'), {
      headers: {
        'Content-Type': match[1],
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('[ads/img GET]', error)
    return new Response('Internal server error', { status: 500 })
  }
}
