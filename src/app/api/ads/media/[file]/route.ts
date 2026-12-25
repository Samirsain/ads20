import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { MEDIA_FILE, MEDIA_TYPES, UPLOAD_DIR } from '@/lib/uploads'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/ads/media/<hash>.<ext> - an uploaded ad picture or video. The name is a hash of the
// content, so Cloudflare and browsers may keep it for a year. Byte ranges are required by Safari
// for any video.
export async function GET(request: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  if (!MEDIA_FILE.test(file)) return new Response('Not found', { status: 404 })
  const full = path.join(UPLOAD_DIR, file)
  const size = await stat(full).then((s) => s.size, () => 0)
  if (!size) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const headers: Record<string, string> = {
    'Content-Type': MEDIA_TYPES[file.split('.')[1]],
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  }
  let start = 0
  let end = size - 1
  let status = 200
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '')
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1])
      if (range[2]) end = Math.min(end, Number(range[2]))
    } else start = Math.max(0, size - Number(range[2]))
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    status = 206
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  }
  headers['Content-Length'] = String(end - start + 1)
  return new Response(Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream, { status, headers })
}
