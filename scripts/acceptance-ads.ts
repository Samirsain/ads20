/**
 * Smart ad engine: end-to-end acceptance (rotation, tracking, ad units, reports, rewards).
 * Runs only against a localhost server and a local PostgreSQL database.
 *   DATABASE_URL=... BASE_URL=http://localhost:3000 npm run test:ads
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { todayIST } from '../src/lib/appTime'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local URL: ${BASE}`)
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL!
if (!/localhost|127\.0\.0\.1/.test(connectionString)) throw new Error('Refusing to run against a non-local DB.')
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

const run = Date.now().toString(36)
const pass = (l: string) => console.log(`PASS  ${l}`)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
const flushed = () => sleep(1800)
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

let ipSeq = Math.floor(Math.random() * 60_000)
const newIp = () => `10.99.${Math.floor(++ipSeq / 250) % 250}.${ipSeq % 250}`
async function http(path: string, o: { method?: string; body?: unknown; token?: string; ua?: string; ip?: string; country?: string } = {}) {
  const res = await fetch(BASE + path, {
    method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'),
    redirect: 'manual',
    headers: {
      ...(o.body !== undefined && { 'content-type': 'application/json' }),
      ...(o.token && { authorization: `Bearer ${o.token}` }),
      'x-forwarded-for': o.ip ?? newIp(),
      'user-agent': o.ua ?? ANDROID,
      'x-country-code': o.country ?? 'IN',
    },
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* redirect or image */ }
  return { status: res.status, json, headers: res.headers }
}
type Ad = { id: string; rotationId: string; img: string; video?: string }
type Served = { rq: string; format: string; size?: string; ads: Ad[] }
const serve = async (q: Record<string, string | number>, o: Parameters<typeof http>[1] = {}) =>
  (await http(`/api/ads/serve?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`, o)).json as Served
const pageView = () => `pv${run}${Math.random().toString(36).slice(2, 12)}`
const idsOf = (list: Served[]) => list.flatMap((s) => s.ads.map((a) => a.rotationId))
const five = (c: string, f: string, extra = {}) =>
  Promise.all([0, 1, 2, 3, 4].map((p) => serve({ c, f, p, ...extra })))

async function main() {
  const admin = (await http('/api/auth/admin/login', { body: { email: 'admin@ads2pub.com', password: 'admin123' } })).json.data.token as string
  const publisher = async (tag: string) => {
    const r = await http('/api/auth/publisher/register', { body: { email: `ads-${tag}-${run}@test.local`, password: 'password123', name: `Ads ${tag}` } })
    assert.equal(r.status, 201)
    const token = r.json.data.token as string
    const link = await http('/api/publisher/links', { token, body: { name: 'Site' } })
    assert.equal(link.status, 201, JSON.stringify(link.json))
    const row = await prisma.trackingLink.findUniqueOrThrow({ where: { id: link.json.data.id ?? link.json.data.link.id } })
    return { token, link: row, code: row.uniqueCode, id: row.publisherId }
  }
  const [pub, other, blocked] = [await publisher('a'), await publisher('b'), await publisher('c')]
  // Start from a known inventory
  await prisma.adCreative.updateMany({ data: { isActive: false } })
  const creative = async (name: string, extra: object = {}) => {
    const r = await http('/api/admin/ads', { token: admin, body: { name: `${name} ${run}`, kind: 'NATIVE', title: name, image: PIXEL, ...extra } })
    assert.equal(r.status, 201, JSON.stringify(r.json))
    return r.json.data.id as string
  }
  const policy = async (repeatPolicy: string) =>
    assert.equal((await http('/api/admin/ads', { method: 'PUT', token: admin, body: { repeatPolicy } })).status, 200)
  await policy('repeat')
  const native: string[] = []
  for (let i = 1; i <= 5; i++) native.push(await creative(`Native ${i}`))
  const two = [await creative('Sky 1', { kind: 'BANNER', size: '160x600' }), await creative('Sky 2', { kind: 'BANNER', size: '160x600' })]

  // ── Smart rotation ────────────────────────────────────────────────────────
  {
    const pv = pageView()
    const ads = idsOf(await Promise.all([serve({ c: pub.code, f: 'native-feed', pv, p: 0 }), serve({ c: pub.code, f: 'native-article', pv, p: 1 })]))
    assert.equal(new Set(ads).size, 2)
    pass('Test 1: two native units on a page show two different ads')
  }
  {
    const pages = await Promise.all(Array.from({ length: 40 }, async () => five(pub.code, 'native-feed', { pv: pageView() })))
    for (const page of pages) assert.equal(new Set(idsOf(page)).size, 5)
    assert.equal(new Set(pages.flat().map((s) => s.rq)).size, 200)
    pass('Tests 2, 3 and 5: 40 visitors x 5 parallel slots of one code: 5 different ads each, 200 unique request ids')
  }
  {
    const pv = pageView()
    const page = await five(pub.code, 'banner-160x600', { pv })
    assert.equal(idsOf(page).length, 5)
    assert.equal(new Set(idsOf(page)).size, 2)
    await flushed()
    const rows = await prisma.adRequest.findMany({ where: { pageViewId: pv } })
    assert.deepEqual(rows.map((r) => r.outcome).sort(), ['FILLED', 'FILLED', 'REPEAT', 'REPEAT', 'REPEAT'])
    assert.ok(rows.filter((r) => r.outcome === 'REPEAT').every((r) => r.reason === 'ALL_ON_PAGE'))
    await policy('empty')
    const strict = await five(pub.code, 'banner-160x600', { pv: pageView() })
    assert.deepEqual(idsOf(strict).sort(), [...two].sort())
    await policy('repeat')
    pass('Test 4: two ads, five slots: both ads first, then the fallback policy, with the reason logged')
  }
  {
    const ip = newIp()
    const old = await Promise.all([0, 1, 2, 3, 4].map(() => serve({ c: pub.code, f: 'native-feed', n: 1, r: '', k: '' }, { ip })))
    assert.equal(new Set(idsOf(old)).size, 5)
    pass('Sites running an older cached a2p.js also get different ads')
  }
  {
    const reco = await serve({ c: pub.code, f: 'native-reco', n: 4, pv: pageView() })
    assert.equal(new Set(idsOf([reco])).size, 4)
    // Static fallback files keep the reply shape older loaders expect
    const file = await serve({ c: pub.code, f: 'auto', s: '300x250', pv: pageView() })
    if (file.ads[0]) assert.deepEqual([file.ads[0].id, file.size], ['', '300x250'])
    const cross = pageView()
    const mixed = idsOf(await Promise.all([
      serve({ c: pub.code, f: 'native-feed', pv: cross }), serve({ c: pub.code, f: 'native-reco', n: 4, pv: cross }),
    ]))
    assert.equal(new Set(mixed).size, 5)
    pass('Uniqueness holds across different formats on one page')
  }

  // ── Eligibility ───────────────────────────────────────────────────────────
  {
    const hour = 3_600_000
    const iso = (d: number) => new Date(Date.now() + d).toISOString()
    const sky = { kind: 'BANNER', size: '970x250' }
    await creative('Later', { ...sky, startAt: iso(hour) })
    await creative('Ended', { ...sky, endAt: iso(-hour) })
    await creative('US', { ...sky, targetCountry: 'US' })
    await creative('Win', { ...sky, targetOs: 'WINDOWS' })
    const ask = (o = {}) => serve({ c: pub.code, f: 'banner-970x250', pv: pageView() }, o)
    assert.equal((await ask()).ads.length, 0)
    assert.equal((await ask({ ua: WINDOWS })).ads.length, 1)
    assert.equal((await ask({ country: 'US' })).ads.length, 1)
    const cap = await creative('Capped', { kind: 'BANNER', size: '468x60', dailyCap: 1 })
    assert.equal((await serve({ c: pub.code, f: 'banner-468x60', pv: pageView() })).ads.length, 1)
    assert.equal((await serve({ c: pub.code, f: 'banner-468x60', pv: pageView(), k: cap })).ads.length, 0)
    assert.equal((await five(pub.code, 'banner-468x60', { pv: pageView() })).filter((s) => s.ads.length).length, 1)
    assert.equal((await http('/api/admin/ads', { token: admin, body: { name: 'x', kind: 'VIDEO', title: 't', image: PIXEL } })).status, 400)
    pass('Schedule, country, operating system and frequency caps are enforced')

    await prisma.publisher.update({ where: { id: blocked.id }, data: { isActive: false } })
    assert.equal((await serve({ c: blocked.code, f: 'native-feed', pv: pageView() })).ads.length, 0)
    assert.deepEqual((await serve({ c: 'nope-nope', f: 'native-feed' })).ads, [])
    assert.deepEqual((await serve({ c: pub.code, f: 'bogus' })).ads, [])
    assert.deepEqual((await serve({ c: pub.code, f: 'native-feed' }, { ua: 'Googlebot/2.1' })).ads, [])
    pass('Blocked publishers, unknown links and formats, and bots get no ads')
  }

  // ── Campaign ad: click, billing and earnings through the existing money path ──
  const advertiser = await prisma.advertiser.create({
    data: { email: `adv-${run}@test.local`, passwordHash: 'x', name: 'Adv', walletBalance: 10 },
  })
  const campaign = await prisma.campaign.create({
    data: {
      advertiserId: advertiser.id, name: 'Camp', destinationUrl: 'https://example.com/landing', campaignType: 'WEBSITE_TRAFFIC',
      cpmRate: 10, dailyBudget: 5, totalBudget: 5, status: 'ACTIVE',
    },
  })
  const board = { kind: 'BANNER', size: '970x90', campaignId: campaign.id }
  const campAd = await creative('Campaign ad', board)
  const visitor = newIp()
  const shown = await serve({ c: pub.code, f: 'banner-970x90', pv: pageView() }, { ip: visitor })
  assert.equal(shown.ads[0].id, campAd)
  {
    const imp = `/api/ads/imp?c=${pub.code}&u=1&rq=${shown.rq}&cr=${campAd}`
    await Promise.all([http(imp, { ip: visitor }), http(imp, { ip: visitor }), http(imp, { ip: visitor })])
    await flushed()
    await http(imp, { ip: visitor })
    await http(`/api/ads/imp?c=${pub.code}&rq=${shown.rq}&cr=${native[0]}`) // an ad this request never handed out
    await http(`/api/ads/imp?c=${pub.code}&rq=AAAAAAAAAAAAAAAA&cr=${campAd}`) // a made-up request
    await http(`/api/ads/event?rq=${shown.rq}&cr=${campAd}&t=fail`)
    const click = `/t/${pub.code}?cr=${campAd}&f=banner-970x90&rq=${shown.rq}`
    const first = await http(click, { ip: visitor })
    assert.equal(first.headers.get('location'), 'https://example.com/landing')
    await http(click, { ip: visitor })
    await flushed()
    const events = await prisma.adEvent.findMany({ where: { requestId: shown.rq } })
    assert.deepEqual(events.map((e) => e.type).sort(), ['CLICK', 'FAILED', 'IMPRESSION'])
    const stat = await prisma.adSlotDailyStat.findFirstOrThrow({ where: { trackingLinkId: pub.link.id, creativeId: campAd } })
    assert.deepEqual([stat.selected, stat.impressions, stat.clicks, stat.failed], [1, 1, 1, 1])
    const banner = await prisma.bannerDailyStat.findFirstOrThrow({ where: { trackingLinkId: pub.link.id } })
    assert.deepEqual([banner.impressions, banner.uniqueVisitors], [1, 1])
    const daily = await prisma.adDailyStat.findFirstOrThrow({ where: { creativeId: campAd } })
    assert.deepEqual([daily.served, daily.viewable, daily.clicks], [1, 1, 1])
    pass('Impressions, clicks and failures count once; forged events are ignored')

    // 10 USD CPM = 0.01 per visit, 70% to the publisher: unchanged rules
    const share = Number((await prisma.globalConfig.findUnique({ where: { key: 'campaign_publisher_share' } }))?.value ?? 70)
    const conv = await prisma.conversion.findMany({ where: { publisherId: pub.id } })
    assert.equal(conv.length, 1)
    near(Number(conv[0].amount), (0.01 * share) / 100)
    const spent = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } })
    assert.equal(Number(spent.spent), 0.01)
    const stats = (await http('/api/publisher/ad-stats?range=day', { token: pub.token })).json.data
    near(stats.totals.estimatedEarnings, (0.01 * share) / 100)
    assert.equal(stats.totals.confirmedEarnings, 0)
    pass('An ad click bills the campaign once and pays the publisher by the existing rules')

    // The old loader reports without a request id
    const before = (await prisma.bannerDailyStat.findFirstOrThrow({ where: { trackingLinkId: pub.link.id } })).impressions
    await http(`/api/ads/imp?c=${pub.code}&u=0&cr=${campAd}&f=banner-970x90`)
    await sleep(500)
    assert.equal((await prisma.bannerDailyStat.findFirstOrThrow({ where: { trackingLinkId: pub.link.id } })).impressions, before + 1)
    pass('Impressions from older a2p.js copies still count')

    await prisma.campaign.update({ where: { id: campaign.id }, data: { spent: 5 } })
    await policy('repeat') // clears the inventory cache
    assert.equal((await serve({ c: pub.code, f: 'banner-970x90', pv: pageView() })).ads.length, 0)
    await prisma.campaign.update({ where: { id: campaign.id }, data: { spent: 0, endAt: new Date(Date.now() - 1000) } })
    await policy('repeat')
    assert.equal((await serve({ c: pub.code, f: 'banner-970x90', pv: pageView() })).ads.length, 0)
    pass('A campaign with no budget left, or past its end date, stops serving')
  }

  // ── Ad units ──────────────────────────────────────────────────────────────
  {
    const url = '/api/publisher/ad-units'
    assert.equal((await http(url)).status, 401)
    assert.equal((await http(url, { token: other.token, body: { name: 'x', format: 'native-feed', trackingLinkId: pub.link.id } })).status, 404)
    assert.equal((await http(url, { token: pub.token, body: { name: 'x', format: 'in-page', trackingLinkId: pub.link.id } })).status, 400)
    const made = await http(url, { token: pub.token, body: { name: 'Top', format: 'native-feed', trackingLinkId: pub.link.id } })
    const u = made.json.data.unit.id as string
    const page = await five(pub.code, 'native-feed', { u, pv: pageView() })
    assert.equal(new Set(idsOf(page)).size, 5)
    assert.equal((await http(`${url}?id=${u}`, { method: 'PATCH', token: other.token, body: { name: 'stolen' } })).status, 404)
    await http(`${url}?id=${u}`, { method: 'PATCH', token: pub.token, body: { format: 'banner-160x600' } })
    assert.equal((await serve({ c: pub.code, f: 'native-feed', u, pv: pageView() })).format, 'banner-160x600')
    await http(`${url}?id=${u}`, { method: 'PATCH', token: pub.token, body: { isActive: false } })
    assert.equal((await serve({ c: pub.code, f: 'native-feed', u, pv: pageView() })).ads.length, 0)
    assert.equal((await serve({ c: other.code, f: 'native-feed', u, pv: pageView() })).ads.length, 0)
    await http(`${url}?id=${u}`, { method: 'DELETE', token: pub.token })
    assert.equal((await http(url, { token: pub.token })).json.data.units.length, 0)
    await flushed()
    const units = (await http('/api/publisher/ad-stats?range=week', { token: pub.token })).json.data.units
    const row = units.find((r: { adUnitId: string }) => r.adUnitId === u)
    assert.deepEqual([row.requests, row.filled, row.fillRate], [6, 6, 100]) // paused requests are not eligible
    pass('Ad units: create, edit, pause, delete, ownership and their own numbers')
  }

  // ── Video and rewards ─────────────────────────────────────────────────────
  {
    const vid = await creative('Video', { kind: 'VIDEO', videoUrl: 'https://example.com/ad.mp4', rewardSeconds: 5 })
    const v = await serve({ c: pub.code, f: 'rewarded', pv: pageView() })
    assert.equal(v.ads[0].video, 'https://example.com/ad.mp4')
    const claim = () => http('/api/ads/reward', { body: { rq: v.rq, cr: vid } })
    await http(`/api/ads/event?rq=${v.rq}&cr=${vid}&t=start`)
    await flushed()
    assert.equal((await claim()).json.reason, 'NOT_WATCHED')
    await sleep(3500)
    const [a, b] = await Promise.all([claim(), claim()])
    assert.deepEqual([a.json.ok, b.json.ok, a.json.rewardId], [true, true, v.rq])
    assert.equal((await http(`/api/ads/reward?id=${v.rq}&c=${pub.code}`)).json.ok, true)
    assert.equal((await http(`/api/ads/reward?id=${v.rq}&c=${other.code}`)).status, 404)
    const inPage = await serve({ c: pub.code, f: 'video', pv: pageView() })
    await flushed()
    assert.equal((await http('/api/ads/reward', { body: { rq: inPage.rq, cr: vid } })).status, 400)
    const stat = await prisma.adSlotDailyStat.findFirstOrThrow({ where: { creativeId: vid, format: 'rewarded' } })
    assert.deepEqual([stat.videoStarts, stat.rewards], [1, 1])
    pass('Rewarded video: too early is refused, a full watch is confirmed once and can be verified')
  }

  // ── Reports ───────────────────────────────────────────────────────────────
  {
    const t = (await http('/api/publisher/ad-stats?range=month', { token: pub.token })).json.data.totals
    const rows = await prisma.adRequest.findMany({ where: { publisherId: pub.id } })
    const eligible = rows.filter((r) => r.outcome !== 'BLOCKED')
    const filled = eligible.filter((r) => r.creativeIds.length)
    const picked = rows.flatMap((r) => r.creativeIds)
    assert.deepEqual([t.requests, t.filled, t.selected, t.uniqueAds], [eligible.length, filled.length, picked.length, new Set(picked).size])
    assert.equal(t.fillRate, Math.round((filled.length / eligible.length) * 10_000) / 100)
    assert.equal(t.repeats, rows.filter((r) => r.outcome === 'REPEAT').length)
    const none = (await http('/api/publisher/ad-stats', { token: other.token })).json.data.totals
    assert.equal(none.selected, 0)
    assert.equal((await http('/api/admin/ads/monitor', { token: pub.token })).status, 401)
    const m = (await http('/api/admin/ads/monitor?range=day', { token: admin })).json.data
    assert.equal(m.duplicates.unexpected, 0)
    assert.equal(m.system.dropped, 0)
    assert.equal(m.system.flushErrors, 0)
    assert.ok(m.publishers.some((p: { publisherId: string }) => p.publisherId === pub.id))
    assert.equal((await http(`/api/admin/ads/monitor?publisherId=${pub.id}`, { token: admin })).json.data.report.totals.requests, t.requests)
    assert.ok((await http(`/api/admin/ads/monitor?find=${shown.rq}`, { token: admin })).json.data.log[0].events.includes('CLICK'))
    assert.equal(await prisma.adSlotDailyStat.count({ where: { publisherId: pub.id, date: { not: todayIST() } } }), 0)
    pass('Publisher and admin reports match the raw log')
  }
  {
    const img = await http(`/api/ads/img/${native[0]}.jpg?v=1`)
    assert.deepEqual([img.status, img.headers.get('content-type')], [200, 'image/png'])
    assert.equal((await http(`/api/ads/img/${native[0]}`)).status, 200)
    pass('Ad images load with and without the .jpg ending')
  }
  console.log('\nsmart ad engine: all checks passed')
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
