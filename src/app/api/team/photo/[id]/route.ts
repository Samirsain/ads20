import { readLeadershipTeam } from '@/lib/team'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/team/photo/:id?v=<version> - public, serves an admin-uploaded leadership photo.
// The homepage changes ?v= on every save, so a long immutable cache is safe.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { members } = await readLeadershipTeam()
    const photo = members.find((m) => m.id === id)?.photo ?? ''
    const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(photo)
    if (!match) return new Response('Not found', { status: 404 })

    return new Response(Buffer.from(match[2], 'base64'), {
      headers: {
        'Content-Type': match[1],
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('[team/photo GET]', error)
    return new Response('Internal server error', { status: 500 })
  }
}
