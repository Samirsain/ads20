// Run: npx tsx scripts/check-ad-rotation.ts   (no database needed)
import assert from 'node:assert/strict'
import { pickCreatives, pickStaticBanner, visitorBrowser, type Candidate } from '../src/lib/adServe'

const c = (id: string, advertiser: string, extra: Partial<Candidate> = {}): Candidate => ({
  id, advertiser, weight: 1, targetCountry: 'ALL', targetDevice: 'ALL', targetBrowser: 'ALL', ...extra,
})
const v = { country: 'IN', device: 'ANDROID' as const, browser: 'CHROME' }
const none = new Set<string>()
const list = [c('a', 'x'), c('b', 'x'), c('c', 'y'), c('d', 'house', { targetCountry: 'US' }), c('e', 'z', { targetDevice: 'IOS' })]

// Static banners cycle through every variant before repeating, using the same recent history.
const files = ['one.jpg', 'two.gif', 'three.png', 'four.jpg']
let recentStatic: string[] = []
const seen: string[] = []
for (let i = 0; i < 8; i++) {
  const banner = pickStaticBanner(files, new Set(recentStatic), () => 0)!
  seen.push(banner.img)
  recentStatic = [banner.rotationId, ...recentStatic.filter((id) => id !== banner.rotationId)]
}
assert.deepEqual(seen, [...files, ...files])

// Targeting: d (US only) and e (iOS only) never reach an Indian Android visitor
for (let i = 0; i < 200; i++) {
  for (const p of pickCreatives(list, 3, v, none, none)) assert.ok(!['d', 'e'].includes(p.id))
}
// Recently seen are skipped while fresh ones exist...
for (let i = 0; i < 200; i++) assert.equal(pickCreatives(list, 1, v, new Set(['a', 'b']), none)[0].id, 'c')
// ...but a slot is still filled when everything was seen
assert.equal(pickCreatives(list, 1, v, new Set(['a', 'b', 'c']), none).length, 1)
// Capped creatives are never shown, even when nothing else is left
assert.deepEqual(pickCreatives(list, 3, v, none, new Set(['a', 'b', 'c'])), [])
// One response prefers different advertisers: 2 picks from {a,b (x), c (y)} always include c
for (let i = 0; i < 200; i++) assert.ok(pickCreatives(list, 2, v, none, none).some((p) => p.id === 'c'))
// Weight 0 is off; weight 3 wins about 3x as often as weight 1
assert.deepEqual(pickCreatives([c('off', 'q', { weight: 0 })], 1, v, none, none), [])
let heavy = 0
for (let i = 0; i < 4000; i++) if (pickCreatives([c('h', 'p', { weight: 3 }), c('l', 'q')], 1, v, none, none)[0].id === 'h') heavy++
assert.ok(heavy > 2800 && heavy < 3200, `weight 3 picked ${heavy}/4000`)
// Browser detection
assert.equal(visitorBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'), 'CHROME')
assert.equal(visitorBrowser('Mozilla/5.0 (Linux; Android 14) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'), 'SAMSUNG')
assert.equal(visitorBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'SAFARI')
console.log('ad rotation: all checks passed')
