// Run: npx tsx scripts/check-landing-split.ts
import assert from 'node:assert/strict'
import { pickLanding } from '../src/lib/landingSplit'

const A = 'https://paisawin.online/register'
const B = 'https://www.paisax.in/register'
const base = { target: A, landingA: A, landingB: B, pctB: 50, cookie: undefined as string | undefined }

// Split off: no B, or 0%
assert.deepEqual(pickLanding({ ...base, landingB: '', rand: 0 }), { url: A, variant: null })
assert.deepEqual(pickLanding({ ...base, pctB: 0, rand: 0 }), { url: A, variant: null })
// Custom destinations are never split
assert.deepEqual(pickLanding({ ...base, target: 'https://example.com/offer', rand: 0 }), { url: 'https://example.com/offer', variant: null })
// New visitor: rand decides
assert.deepEqual(pickLanding({ ...base, rand: 0.2 }), { url: B, variant: 'b' })
assert.deepEqual(pickLanding({ ...base, rand: 0.7 }), { url: A, variant: 'a' })
// Returning visitor keeps their site regardless of rand
assert.deepEqual(pickLanding({ ...base, cookie: 'a', rand: 0 }), { url: A, variant: 'a' })
assert.deepEqual(pickLanding({ ...base, cookie: 'b', rand: 0.99 }), { url: B, variant: 'b' })
// Legacy default link still splits after the A URL changes; trailing slash and case ignored
assert.equal(pickLanding({ ...base, landingA: 'https://paisawin.online/join', rand: 0.1 }).variant, 'b')
assert.equal(pickLanding({ ...base, target: 'https://PaisaWin.online/register/', rand: 0.1 }).variant, 'b')
// Roughly half of new visitors go to B
let b = 0
for (let i = 0; i < 10000; i++) if (pickLanding({ ...base, rand: Math.random() }).variant === 'b') b++
assert.ok(b > 4700 && b < 5300, `expected ~50% to B, got ${b / 100}%`)

console.log('landing split: all checks passed')
