/**
 * Publisher impression adjustment: end-to-end acceptance. Local server and local database only.
 *   DATABASE_URL=... BASE_URL=http://localhost:3000 npm run test:impressions
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { addDays, todayIST } from '../src/lib/appTime'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local URL: ${BASE}`)
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL || ''
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(connectionString)) throw new Error('Refusing to run against a non-local DB.')
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

const run = Date.now().toString(36)
const pass = (l: string) => console.log(`PASS  ${l}`)
const flushed = () => new Promise((r) => setTimeout(r, 1800))
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
let ipSeq = Math.floor(Math.random() * 60_000)

async function http(path: string, o: { method?: string; body?: unknown; token?: string } = {}) {
  const res = await fetch(BASE + path, {
    method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'),
    headers: {
      ...(o.body !== undefined && { 'content-type': 'application/json' }),
      ...(o.token && { authorization: `Bearer ${o.token}` }),
      'x-forwarded-for': `10.98.${Math.floor(++ipSeq / 250) % 250}.${ipSeq % 250}`,
      'user-agent': UA,
      'x-country-code': 'IN',
    },
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  })
  const text = await res.text()
  return { status: res.status, json: text.startsWith('{') ? JSON.parse(text) : null }
}

async function main() {
  await prisma.impressionAdjustment.deleteMany()
  const admin = (await http('/api/auth/admin/login', { body: { email: 'admin@ads2pub.com', password: 'admin123' } })).json.data.token as string
  const publisher = async (tag: string) => {
    const r = await http('/api/auth/publisher/register', { body: { email: `imp-${tag}-${run}@test.local`, password: 'password123', name: `Imp ${tag}` } })
    const token = r.json.data.token as string
    assert.equal((await http('/api/publisher/links', { token, body: { name: 'Site' } })).status, 201)
    const link = await prisma.trackingLink.findFirstOrThrow({ where: { publisher: { email: `imp-${tag}-${run}@test.local` } } })
    return { token, link: link.id, code: link.uniqueCode, id: link.publisherId }
  }
  const [a, b] = [await publisher('a'), await publisher('b')]
  assert.equal((await http('/api/admin/ads', { token: admin, body: { name: `Ad ${run}`, kind: 'NATIVE', title: 'Ad', image: PIXEL } })).status, 201)

  const set = (publisherId: string, percent: unknown, isActive = true, reason = 'Low viewability traffic') =>
    http('/api/admin/impressions', { method: 'PUT', token: admin, body: { publisherId, percent, isActive, reason } })
  /** n new ads seen once each; every beacon is sent twice, as a retry would. */
  const view = async (p: typeof a, n: number) => {
    await Promise.all(Array.from({ length: n }, async (_, i) => {
      const s = (await http(`/api/ads/serve?c=${p.code}&f=native-feed&pv=pv${run}${Math.random().toString(36).slice(2, 12)}&p=${i % 5}`)).json
      const url = `/api/ads/imp?c=${p.code}&u=1&rq=${s.rq}&cr=${s.ads[0].rotationId}`
      await Promise.all([http(url), http(url)])
    }))
    await flushed()
  }
  const adminRow = async (p: typeof a, range = 'day') =>
    (await http(`/api/admin/impressions?range=${range}`, { token: admin })).json.data.rows.find((r: { id: string }) => r.id === p.id)
  const both = async (p: typeof a) => { const r = await adminRow(p); return [r.original, r.adjusted] }

  assert.equal((await http('/api/admin/impressions')).status, 401)
  assert.equal((await http('/api/admin/impressions', { token: a.token })).status, 401)
  assert.equal((await http('/api/admin/impressions', { method: 'PUT', token: a.token, body: { publisherId: a.id, percent: 0, reason: 'let me in' } })).status, 401)
  for (const bad of [-500.5, 100.5, 12.345, -1.234, '20', undefined]) assert.equal((await set(a.id, bad)).status, 400, String(bad))
  assert.equal((await set(a.id, 20, true, ' ')).status, 400)
  assert.equal((await set('nobody', 20)).status, 404)
  assert.equal(await prisma.impressionAdjustment.count(), 0)
  pass('Only admins can read or change it; bad percentages, a missing reason and unknown publishers are refused')

  // A past day, written before any adjustment existed
  await prisma.bannerDailyStat.create({ data: { trackingLinkId: a.link, publisherId: a.id, date: addDays(todayIST(), -2), impressions: 10_000 } })
  await view(a, 10)
  assert.deepEqual(await both(a), [10, 10])
  assert.equal((await set(a.id, 20)).status, 200)
  assert.deepEqual(await both(a), [10, 10])
  await view(a, 10)
  await view(b, 5)
  assert.deepEqual(await both(a), [20, 18])
  assert.deepEqual(await both(b), [5, 5])
  const week = await adminRow(a, 'week')
  assert.deepEqual([week.original, week.adjusted], [10_020, 10_018])
  pass('20% applies to new impressions only, once each, for that publisher only; past counts do not move')

  const report = (await http('/api/publisher/ad-stats?range=day', { token: a.token })).json.data
  assert.deepEqual([report.totals.impressions, report.totals.measured], [18, 20])
  assert.deepEqual([report.adjustment.percent, report.adjustment.reason], [20, 'Low viewability traffic'])
  const banner = (await http('/api/publisher/banner-stats', { token: a.token })).json.data
  assert.equal(banner.rows.find((r: { date: string }) => r.date === banner.today).impressions, 18)
  assert.equal((await http('/api/publisher/ad-stats?range=day', { token: b.token })).json.data.adjustment, null)
  const monitor = (await http(`/api/admin/ads/monitor?range=day&publisherId=${a.id}`, { token: admin })).json.data.report.totals
  assert.equal(monitor.impressions, 20)
  pass('Publisher sees counted impressions with the percentage and reason; the ad monitor keeps the original')

  await set('ALL', 50)
  await view(b, 4)
  await view(a, 10)
  assert.deepEqual(await both(b), [9, 7])
  assert.deepEqual(await both(a), [30, 26])
  await set(a.id, 20, false)
  await view(a, 2)
  assert.deepEqual(await both(a), [32, 28])
  await set(a.id, null)
  await view(a, 2)
  assert.deepEqual(await both(a), [34, 29])
  pass('Global setting covers the others; own setting wins, even switched off; clearing it returns to global')

  await set(b.id, 100)
  await http(`/api/ads/imp?c=${b.code}&u=0`) // an older cached a2p.js
  await flushed()
  assert.deepEqual(await both(b), [10, 7])
  await set(b.id, 12.5)
  await view(b, 8)
  assert.deepEqual(await both(b), [18, 14])
  pass('100%, decimals and beacons from older a2p.js copies')

  {
    const c = await publisher('c')
    assert.equal((await set(c.id, -50, true, 'Counting gap on their site')).status, 200)
    await view(c, 10)
    assert.deepEqual(await both(c), [10, 15])
    const shown = (await http('/api/publisher/ad-stats?range=day', { token: c.token })).json.data
    assert.deepEqual([shown.totals.impressions, shown.totals.measured, shown.adjustment.percent, shown.adjustment.reason], [15, 10, -50, 'Counting gap on their site'])
    // One row per ad, each rounded
    const perAd = shown.ads.reduce((n: number, x: { impressions: number }) => n + x.impressions, 0)
    assert.ok(Math.abs(perAd - 15) <= shown.ads.length / 2, String(perAd))
    assert.equal((await http(`/api/admin/ads/monitor?range=day&publisherId=${c.id}`, { token: admin })).json.data.report.totals.impressions, 10)
    assert.equal(await prisma.conversion.count({ where: { publisherId: c.id } }), 0)
    pass('An increase raises the shown number, with the measured number, percentage and reason next to it')
  }

  const slots = await prisma.adSlotDailyStat.aggregate({ where: { publisherId: a.id }, _sum: { impressions: true, reduced: true } })
  assert.deepEqual([slots._sum.impressions, Number(slots._sum.reduced)], [34, 5])
  assert.equal(await prisma.adEvent.count({ where: { trackingLinkId: a.link, type: 'IMPRESSION' } }), 34)
  assert.equal(await prisma.conversion.count({ where: { publisherId: { in: [a.id, b.id] } } }), 0)
  pass('Both daily reports agree with the raw event log, and no money moved')

  const detail = (await http(`/api/admin/impressions?range=week&publisherId=${a.id}`, { token: admin })).json.data
  assert.equal(detail.days.length, 2)
  assert.equal(detail.links[0].original, 10_034)
  const log = detail.history.filter((h: { targetId: string }) => h.targetId === a.id)
  assert.deepEqual(log.map((h: { metadata: unknown }) => h.metadata), [
    { from: { percent: 20, isActive: false }, to: null },
    { from: { percent: 20, isActive: true }, to: { percent: 20, isActive: false } },
    { from: null, to: { percent: 20, isActive: true } },
  ])
  assert.ok(log.every((h: { actorEmail: string; createdAt: string; reason: string }) => h.actorEmail && h.createdAt && h.reason))
  pass('Every change is in the audit log with admin, time, reason, old and new value')
  await prisma.impressionAdjustment.deleteMany()
  console.log('\nimpression adjustment: all checks passed')
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
