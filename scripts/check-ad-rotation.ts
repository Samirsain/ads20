// Run: npx tsx scripts/check-ad-rotation.ts   (no database needed)
import assert from 'node:assert/strict'
import { newPage, pageFor, selectAds, visitorBrowser, visitorOs, type Candidate, type PageState } from '../src/lib/adServe'

const c = (id: string, advertiser = 'house', extra: Partial<Candidate> = {}): Candidate => ({
  id, advertiser, weight: 1, targetCountry: 'ALL', targetDevice: 'ALL', targetBrowser: 'ALL', ...extra,
})
const v = { country: 'IN', device: 'ANDROID' as const, browser: 'CHROME', os: 'ANDROID' }
type Opts = { recent?: string[]; capped?: string[]; page?: PageState; repeat?: boolean; rand?: () => number }
const pick = (groups: Candidate[][], n = 1, o: Opts = {}) => {
  const r = selectAds(groups, n, v, {
    recent: new Set(o.recent), capped: new Set(o.capped), page: o.page ?? newPage(), repeat: o.repeat ?? false, rand: o.rand,
  })
  return { ...r, ids: r.ads.map((a) => a.id) }
}
const five = ['a', 'b', 'c', 'd', 'e'].map((id) => c(id))

// One page: five placements get five different ads, whatever the browser saw before
for (let i = 0; i < 200; i++) {
  const page = newPage()
  const ids = Array.from({ length: 5 }, () => pick([five], 1, { page, recent: ['a', 'b'] }).ids[0])
  assert.equal(new Set(ids).size, 5)
}
// Two ads, five placements: both unique first, then the policy decides and says why
{
  const page = newPage()
  const repeat = Array.from({ length: 5 }, () => pick([five.slice(0, 2)], 1, { page, repeat: true }))
  assert.equal(new Set(repeat.slice(0, 2).flatMap((r) => r.ids)).size, 2)
  assert.deepEqual(repeat.map((r) => r.repeated), [false, false, true, true, true])
  assert.equal(repeat[4].reason, 'ALL_ON_PAGE')
  assert.deepEqual([...page.shown.values()].sort(), [2, 3]) // repeats are spread evenly
  const empty = newPage()
  const left = Array.from({ length: 5 }, () => pick([five.slice(0, 2)], 1, { page: empty }).ids.length)
  assert.deepEqual(left, [1, 1, 0, 0, 0])
}
// Smaller sizes and packaged files are used before anything repeats
{
  const page = newPage()
  const ids = Array.from({ length: 3 }, () => pick([[c('big')], [c('small')], [c('file')]], 1, { page, repeat: true }).ids[0])
  assert.deepEqual(ids, ['big', 'small', 'file'])
}
// Page views are separate from each other, and expire
assert.equal(pageFor('x'), pageFor('x'))
assert.notEqual(pageFor('x'), pageFor('y'))
const old = pageFor('z')
old.at -= 10_000
assert.notEqual(pageFor('z', 5000), old)

// Across pages: static files cycle through every variant before repeating
{
  let recent: string[] = []
  const seen: string[] = []
  for (let i = 0; i < 10; i++) {
    const [id] = pick([five], 1, { recent, rand: () => 0 }).ids
    seen.push(id)
    recent = [id, ...recent.filter((x) => x !== id)]
  }
  assert.deepEqual(seen, ['a', 'b', 'c', 'd', 'e', 'a', 'b', 'c', 'd', 'e'])
}

// Targeting, schedule and frequency caps, with the reason reported
const day = 86_400_000
const never = [
  c('us', 'x', { targetCountry: 'US' }), c('ios', 'x', { targetDevice: 'IOS' }), c('win', 'x', { targetOs: 'WINDOWS' }),
  c('ff', 'x', { targetBrowser: 'FIREFOX' }),
]
assert.equal(pick([never], 1, { repeat: true }).reason, 'NOT_TARGETED')
const wrongTime = [c('later', 'x', { startAt: new Date(Date.now() + day) }), c('over', 'x', { endAt: new Date(Date.now() - day) }), c('off', 'x', { weight: 0 })]
assert.deepEqual(pick([wrongTime], 1, { repeat: true }), { ads: [], ids: [], repeated: false, reason: 'NO_CREATIVES' })
assert.equal(pick([[c('now', 'x', { startAt: new Date(Date.now() - day), endAt: new Date(Date.now() + day) })]]).ids[0], 'now')
assert.equal(pick([five], 1, { capped: ['a', 'b', 'c', 'd', 'e'], repeat: true }).reason, 'FREQUENCY_CAP')
{
  // A frequency-capped ad is never the one that repeats
  const page = newPage()
  const list = [c('cap', 'x', { dailyCap: 5 }), c('free', 'y')]
  const ids = Array.from({ length: 6 }, () => pick([list], 1, { page, repeat: true }).ids[0])
  assert.equal(ids.filter((id) => id === 'cap').length, 1)
}

// Priority first, then an advertiser not on the page yet, then weight (3x weight = about 3x share)
assert.equal(pick([[c('low', 'x', { weight: 100 }), c('high', 'x', { priority: 5 })]]).ids[0], 'high')
for (let i = 0; i < 200; i++) assert.ok(pick([[c('a', 'x'), c('b', 'x'), c('c', 'y')]], 2).ids.includes('c'))
let heavy = 0
for (let i = 0; i < 4000; i++) if (pick([[c('h', 'p', { weight: 3 }), c('l', 'q')]]).ids[0] === 'h') heavy++
assert.ok(heavy > 2800 && heavy < 3200, `weight 3 picked ${heavy}/4000`)

// Browser and OS detection
const samsung = 'Mozilla/5.0 (Linux; Android 14) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
assert.deepEqual([visitorBrowser(samsung), visitorOs(samsung)], ['SAMSUNG', 'ANDROID'])
assert.deepEqual([visitorBrowser(iphone), visitorOs(iphone)], ['SAFARI', 'IOS'])
assert.equal(visitorOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36'), 'WINDOWS')
assert.equal(visitorOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15'), 'MACOS')
console.log('ad rotation: all checks passed')
process.exit(0)
