import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { MAX_VIDEO, saveMedia } from '@/lib/uploads'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status })

// POST /api/admin/ads/upload - one image or video as the raw request body; returns its address
export async function POST(request: NextRequest) {
  if (!getAdminFromRequest(request)) return unauthorizedResponse()
  if (Number(request.headers.get('content-length') ?? 0) > MAX_VIDEO) return bad('This file is too large (max 50 MB)', 413)
  let input: Buffer
  try {
    input = Buffer.from(await request.arrayBuffer())
  } catch {
    return bad('The upload was interrupted. Try again.')
  }
  try {
    return NextResponse.json({ success: true, data: await saveMedia(input) }, { status: 201 })
  } catch (error) {
    // Node file errors carry a code; everything else is a message written for the admin.
    if (error instanceof Error && !('code' in error)) return bad(error.message)
    console.error('[admin/ads/upload]', error)
    return bad('The file could not be saved on the server', 500)
  }
}
