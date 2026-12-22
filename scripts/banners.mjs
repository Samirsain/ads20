// Banner creatives: import new files and rebuild src/lib/bannerCreatives.json (read by bannerAds.ts).
//   npm run banners -- path/to/banners.zip   (or a folder): copies every image into
//     public/creatives/<width>x<height>/ by its real pixel size, then rebuilds the list
//   npm run banners                          : only rebuilds the list (also runs before every build)
// Full how-to: WEBSITE-ADS.md
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'creatives')
const LIST = path.join(ROOT, 'src', 'lib', 'bannerCreatives.json')
// Keep in step with BANNER_SIZES in src/lib/bannerAds.ts
const SIZES = ['300x250', '728x90', '320x50', '300x600', '336x280', '160x600', '970x250', '320x100', '970x90', '468x60']
const IMAGE = /\.(gif|png|jpe?g|webp)$/i
const MAX_KB = 150

// [width, height] from the file header, or null when the format is not recognised.
export function imageSize(b) {
  if (b.length < 30) return null
  if (b.toString('ascii', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)]
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16)
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
    if (kind === 'VP8L') {
      const n = b.readUInt32LE(21)
      return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]
    }
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
    return null
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    // Walk JPEG segments to the first start-of-frame marker (C0-CF except C4, C8, CC).
    for (let i = 2; i + 9 < b.length; i += 2 + b.readUInt16BE(i + 2)) {
      if (b[i] !== 0xff) return null
      const m = b[i + 1]
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
      }
    }
  }
  return null
}

const sizeOf = (buf) => {
  const d = imageSize(buf)
  return d ? `${d[0]}x${d[1]}` : null
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.') || e.name === '__MACOSX') return []
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : [p]
  })

function importFrom(src) {
  if (!fs.existsSync(src)) throw new Error(`Not found: ${src}`)
  const zip = /\.zip$/i.test(src)
  const dir = zip ? fs.mkdtempSync(path.join(os.tmpdir(), 'banners-')) : src
  try {
    if (zip) {
      // Windows' own tar.exe reads zip files; elsewhere use unzip.
      if (process.platform === 'win32') {
        execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', src, '-C', dir])
      } else {
        execFileSync('unzip', ['-q', '-o', src, '-d', dir])
      }
    }
    const lines = []
    for (const file of walk(dir).filter((f) => IMAGE.test(f))) {
      const buf = fs.readFileSync(file)
      const size = sizeOf(buf)
      const name = path.basename(file)
      if (!size || !SIZES.includes(size)) {
        lines.push(`SKIPPED  ${name}: ${size ?? 'unreadable image'} is not a supported banner size`)
        continue
      }
      const safe = name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')
      fs.mkdirSync(path.join(OUT, size), { recursive: true })
      // Same name with different bytes (e.g. v1/banner.gif and v2/banner.gif) gets a -2, -3 suffix.
      let target = path.join(OUT, size, safe)
      for (let n = 2; fs.existsSync(target) && !fs.readFileSync(target).equals(buf); n++) {
        target = path.join(OUT, size, safe.replace(/(\.\w+)$/, `-${n}$1`))
      }
      fs.writeFileSync(target, buf)
      const kb = Math.round(buf.length / 1024)
      lines.push(`ADDED    ${size}/${path.basename(target)}${kb > MAX_KB ? `  (warning: ${kb} KB, limit is ${MAX_KB} KB)` : ''}`)
    }
    console.log(lines.join('\n') || 'No GIF, PNG, JPG or WebP files found.')
  } finally {
    if (zip) fs.rmSync(dir, { recursive: true, force: true })
  }
}

function rebuildList() {
  const list = {}
  for (const size of SIZES) {
    const dir = path.join(OUT, size)
    if (!fs.existsSync(dir)) continue
    const files = fs.readdirSync(dir).filter((f) => IMAGE.test(f)).sort()
    const ok = files.filter((f) => {
      const actual = sizeOf(fs.readFileSync(path.join(dir, f)))
      if (actual !== size) console.warn(`IGNORED  ${size}/${f}: image is ${actual ?? 'unreadable'}`)
      return actual === size
    })
    if (ok.length) list[size] = ok.map((f) => `/creatives/${size}/${f}`)
  }
  fs.writeFileSync(LIST, JSON.stringify(list, null, 2) + '\n')
  console.log(`Banners live per size: ${SIZES.map((s) => `${s}=${list[s]?.length ?? 0}`).join(', ')}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2]) importFrom(path.resolve(process.argv[2]))
  rebuildList()
}
