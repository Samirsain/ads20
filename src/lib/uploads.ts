import { createHash } from 'node:crypto'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

// Ad pictures and videos are files, not database rows: the database is small and videos are not.
// Production sets UPLOAD_DIR to a folder that survives deploys (scripts/vps.sh).
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), 'uploads')
export const MEDIA_FILE = /^[a-f0-9]{24}\.(webp|jpg|png|gif|mp4|webm)$/
export const MEDIA_TYPES: Record<string, string> = {
  webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm',
}
const MB = 1024 * 1024
export const MAX_IMAGE = 8 * MB
export const MAX_VIDEO = 50 * MB

/** What a file really is, from its first bytes; the name and type the browser sends are not trusted. */
export function sniff(b: Buffer): string | null {
  if (b.length < 12) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  const ascii = (from: number, to: number) => b.toString('latin1', from, to)
  if (ascii(0, 4) === 'GIF8') return 'gif'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (ascii(4, 8) === 'ftyp') return 'mp4'
  if (b.readUInt32BE(0) === 0x1a45dfa3) return 'webm'
  return null
}

export type SavedMedia = { url: string; type: 'image' | 'video'; width: number; height: number; bytes: number }

/** Checks, shrinks and stores one upload. Throws an Error whose message the admin can read. */
export async function saveMedia(input: Buffer): Promise<SavedMedia> {
  let ext = sniff(input)
  if (!ext) throw new Error('Use a JPEG, PNG, WebP or GIF image, or an MP4 or WebM video')
  const video = ext === 'mp4' || ext === 'webm'
  if (input.length > (video ? MAX_VIDEO : MAX_IMAGE))
    throw new Error(`This file is too large (max ${(video ? MAX_VIDEO : MAX_IMAGE) / MB} MB)`)
  let data = input
  let [width, height] = [0, 0]
  if (!video) {
    try {
      const meta = await sharp(input, { limitInputPixels: 50_000_000, animated: ext === 'gif' }).metadata()
      // Phone photos can be stored sideways
      const turned = (meta.orientation ?? 1) >= 5
      ;[width, height] = turned ? [meta.height, meta.width] : [meta.width, meta.pageHeight ?? meta.height]
      if ((meta.pages ?? 1) === 1) {
        const { data: small, info } = await sharp(input, { limitInputPixels: 50_000_000 })
          .rotate()
          .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 84 })
          .toBuffer({ resolveWithObject: true })
        if (small.length < input.length || turned) {
          ;[data, ext, width, height] = [small, 'webp', info.width, info.height]
        }
      }
    } catch {
      throw new Error('This image is damaged or too large to read')
    }
  }
  const file = `${createHash('sha256').update(data).digest('hex').slice(0, 24)}.${ext}`
  await mkdir(UPLOAD_DIR, { recursive: true })
  // Written under another name first, so a visitor can never load half a file.
  const part = path.join(UPLOAD_DIR, `${file}.${process.pid}.${Date.now()}.part`)
  await writeFile(part, data)
  await rename(part, path.join(UPLOAD_DIR, file))
  return { url: `/api/ads/media/${file}`, type: video ? 'video' : 'image', width, height, bytes: data.length }
}
