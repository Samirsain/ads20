/**
 * Admin ad units, uploads, backup ads, direct links and live support chat: end-to-end acceptance.
 * Local server and local database only.
 *   DATABASE_URL=... BASE_URL=http://localhost:3000 npm run test:ad-units
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { AD_TYPES, UNIT_FORMATS, bannerSizeFor, unitCode } from '../src/lib/bannerAds'
import { fitInto } from '../src/lib/adServe'
import { shared } from '../src/lib/swr'
import { clickUrlSchema, countriesSchema } from '../src/lib/validators'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local URL: ${BASE}`)
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL || ''
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(connectionString)) throw new Error('Refusing to run against a non-local DB.')
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

const run = Date.now().toString(36)
const pass = (l: string) => console.log(`PASS  ${l}`)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const flushed = () => sleep(1800)
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'
let ipSeq = Math.floor(Math.random() * 60_000)
const newIp = () => `10.97.${Math.floor(++ipSeq / 250) % 250}.${ipSeq % 250}`

type Options = { method?: string; body?: unknown; raw?: Buffer; token?: string; ua?: string; ip?: string; country?: string; headers?: Record<string, string> }
async function http(path: string, o: Options = {}) {
  const body = o.raw ? new Uint8Array(o.raw) : o.body !== undefined ? JSON.stringify(o.body) : undefined
  const res = await fetch(BASE + path, {
    method: o.method ?? (body !== undefined ? 'POST' : 'GET'),
    redirect: 'manual',
    headers: {
      ...(o.body !== undefined && { 'content-type': 'application/json' }),
      ...(o.token && { authorization: `Bearer ${o.token}` }),
      'x-forwarded-for': o.ip ?? newIp(), 'user-agent': o.ua ?? PHONE, 'x-country-code': o.country ?? 'IN', ...o.headers,
    },
    body,
  })
  const bytes = Buffer.from(await res.arrayBuffer())
  const json = /json/.test(res.headers.get('content-type') ?? '') ? JSON.parse(bytes.toString()) : null
  return { status: res.status, json, bytes, headers: res.headers }
}
const picture = (width: number, height: number, i = 0) =>
  sharp({ create: { width, height, channels: 3, background: { r: (i * 37) % 255, g: (i * 91) % 255, b: (i * 53) % 255 } } }).png().toBuffer()

async function main() {
  // ── Pure rules ────────────────────────────────────────────────────────────
  assert.deepEqual([bannerSizeFor(300, 250, 'auto'), bannerSizeFor(672, 560, 'auto'), bannerSizeFor(600, 500, 'auto')], ['300x250', '336x280', '300x250'])
  assert.deepEqual([bannerSizeFor(640, 100, 'sticky'), bannerSizeFor(1600, 412, 'auto'), bannerSizeFor(300, 250, 'banner-728x90'), bannerSizeFor(100, 83, 'auto')], ['320x50', '970x250', null, null])
  assert.deepEqual([fitInto('300x250', '336x280'), fitInto('728x90', '970x90'), fitInto('300x600', '320x50'), fitInto('300x600', '300x600')], ['300x250', '728x90', null, '300x600'])
  assert.equal(countriesSchema.parse(' in, bd IN '), 'IN,BD')
  assert.equal(countriesSchema.parse(''), 'ALL')
  assert.ok(!countriesSchema.safeParse('INDIA').success)
  for (const [url, ok] of [['https://x.com/?a={click_id}', true], ['javascript:alert(1)', false], ['x.com', false]] as const)
    assert.equal(clickUrlSchema.safeParse(url).success, ok, url)
  {
    let calls = 0
    const get = shared<number>(50, 10_000)
    const load = async () => { await sleep(20); return ++calls }
    assert.deepEqual(await Promise.all([get('a', load), get('a', load), get('a', load)]), [1, 1, 1])
    await sleep(60)
    assert.equal(await get('a', load), 1) // the old answer at once, a new one behind it
    await sleep(40)
    assert.equal(await get('a', load), 2)
    const fail = shared<number>(50, 100)
    await assert.rejects(fail('b', async () => { throw new Error('x') }))
    assert.equal(await fail('b', async () => 7), 7)
  }
  assert.deepEqual([...new Set(AD_TYPES.flatMap((t) => t.formats))].sort(), [...UNIT_FORMATS].sort()) // every format can be created
  pass('Size detection, scaling, country and link rules, shared cache')

  const admin = (await http('/api/auth/admin/login', { body: { email: 'admin@ads2pub.com', password: 'admin123' } })).json.data.token as string
  const reg = await http('/api/auth/publisher/register', { body: { email: `units-${run}@test.local`, password: 'password123', name: `Units ${run}` } })
  const pub = reg.json.data.token as string
  assert.equal((await http('/api/publisher/links', { token: pub, body: { name: 'Site' } })).status, 201)
  const link = await prisma.trackingLink.findFirstOrThrow({ where: { publisher: { email: `units-${run}@test.local` } } })
  const reset = async () => {
    await prisma.adCreative.updateMany({ data: { isActive: false } })
    await prisma.networkAdUnit.updateMany({ data: { isActive: false } })
    await http('/api/admin/ads', { method: 'PUT', token: admin, body: { repeatPolicy: 'repeat' } }) // clears the caches
  }
  await reset()

  // ── Uploads ───────────────────────────────────────────────────────────────
  const up = async (raw: Buffer, token = admin) => http('/api/admin/ads/upload', { raw, token, headers: { 'content-type': 'application/octet-stream' } })
  {
    assert.equal((await up(await picture(300, 250), pub)).status, 401)
    assert.equal((await up(Buffer.from('<script>alert(1)</script> not an image'))).status, 400)
    assert.equal((await up(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100)]))).status, 400)
    const big = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#a33', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).jpeg({ quality: 95 }).toBuffer()
    const shrunk = (await up(big)).json.data
    assert.deepEqual([shrunk.type, shrunk.width, shrunk.height], ['image', 1600, 800])
    assert.ok(shrunk.bytes < big.length && shrunk.url.endsWith('.webp'))
    const got = await http(shrunk.url)
    assert.deepEqual([got.status, got.headers.get('content-type'), got.bytes.length], [200, 'image/webp', shrunk.bytes])
    assert.match(got.headers.get('cache-control') ?? '', /immutable/)
    for (const bad of ['..%2f..%2f.env', 'aaaa.webp', `${'a'.repeat(24)}.webp`, `${'a'.repeat(24)}.svg`]) assert.equal((await http(`/api/ads/media/${bad}`)).status, 404, bad)

    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(4_000_000, 7)])
    const video = (await up(mp4)).json.data
    assert.equal(video.type, 'video')
    const part = await http(video.url, { headers: { range: 'bytes=100-199' } })
    assert.deepEqual([part.status, part.bytes.length, part.headers.get('content-range')], [206, 100, `bytes 100-199/${mp4.length}`])
    const tail = await http(video.url, { headers: { range: 'bytes=-50' } })
    assert.deepEqual([tail.status, tail.bytes.length], [206, 50])
    assert.equal((await http(video.url, { headers: { range: `bytes=${mp4.length}-` } })).status, 416)
    pass('Uploads: admin only, checked by content, shrunk to WebP, cached, video byte ranges work')
  }

  // ── Units ─────────────────────────────────────────────────────────────────
  const unit = async (name: string, format: string, extra: object = {}) => {
    const r = await http('/api/admin/ad-units', { token: admin, body: { name: `${name} ${run}`, format, ...extra } })
    assert.equal(r.status, 201, JSON.stringify(r.json))
    return r.json.data.id as string
  }
  const ad = async (networkUnitId: string, extra: object) => {
    const r = await http('/api/admin/ads', { token: admin, body: { name: 'Ad', networkUnitId, ...extra } })
    assert.equal(r.status, 201, JSON.stringify(r.json))
    return r.json.data.id as string
  }
  const placement = async (networkUnitId: string) => {
    const r = await http('/api/publisher/ad-units', { token: pub, body: { name: 'Mine', networkUnitId, trackingLinkId: link.id } })
    assert.equal(r.status, 201, JSON.stringify(r.json))
    return r.json.data.unit as { id: string; format: string }
  }
  type Served = { format: string; size: string; rq: string; ads: { id: string; rotationId: string; kind: string; show?: string; title: string; video?: string }[] }
  const serve = async (p: Record<string, string | number>, o: Options = {}) =>
    (await http('/api/ads/serve?' + new URLSearchParams({ c: link.uniqueCode, v: '2', pv: `pv${run}${Math.random().toString(36).slice(2, 12)}`, p: '0', ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) }), o)).json as Served
  const change = (id: string, body: object) => http(`/api/admin/ad-units?id=${id}`, { method: 'PATCH', token: admin, body })

  assert.equal((await http('/api/admin/ad-units', { token: pub })).status, 401)
  assert.equal((await http('/api/admin/ad-units', { token: admin, body: { name: 'x', format: 'nope' } })).status, 400)
  assert.equal((await http('/api/admin/ad-units', { token: admin, body: { name: 'x', format: 'auto', clickUrl: 'javascript:1' } })).status, 400)

  const a = await unit('Banner A', 'banner-300x250', { clickUrl: 'https://example.com/a?cid={click_id}&r={ref}' })
  const b = await unit('Banner B', 'banner-300x250')
  const images = await Promise.all(Array.from({ length: 30 }, async (_, i) => (await up(await picture(300, 250, i + 1))).json.data.url as string))
  const adsA: string[] = []
  for (const image of images.slice(0, 25)) adsA.push(await ad(a, { kind: 'BANNER', size: '300x250', image }))
  const adsB: string[] = []
  for (const image of images.slice(25)) adsB.push(await ad(b, { kind: 'BANNER', size: '300x250', image }))
  const [pa, pb] = [await placement(a), await placement(b)]
  {
    const pv = `page${run}abcdef`
    const page = await Promise.all(Array.from({ length: 25 }, (_, p) => serve({ f: 'banner-300x250', u: pa.id, pv, p })))
    assert.deepEqual(page.map((s) => s.ads[0].id).sort(), [...adsA].sort())
    const first = new Set<string>()
    for (let i = 0; i < 40; i++) first.add((await serve({ f: 'banner-300x250', u: pa.id })).ads[0].id)
    assert.ok(first.size > 10, `only ${first.size} different ads for 40 visitors`)
    pass('25 ads in one unit: a page with 25 copies of the code shows every ad once, and visitors see different ads')

    const mixed = `mix${run}abcdef`
    const two = await Promise.all([0, 1, 2].flatMap((p) => [serve({ f: 'banner-300x250', u: pa.id, pv: mixed, p }), serve({ f: 'banner-300x250', u: pb.id, pv: mixed, p: p + 10 })]))
    assert.ok(two.every((s, i) => (i % 2 ? adsB : adsA).includes(s.ads[0].id)))
    assert.equal(new Set(two.map((s) => s.ads[0].id)).size, 6)
    const old = await Promise.all(Array.from({ length: 30 }, (_, p) => serve({ f: 'banner-300x250', pv: `old${run}abcdef`, p, v: '' })))
    assert.equal(new Set(old.map((s) => s.ads[0].id)).size, 30)
    pass('Two units on one page show their own ads; plain codes already on websites use the ads of every unit')
  }
  {
    const visitor = newIp()
    const s = await serve({ f: 'banner-300x250', u: pa.id }, { ip: visitor })
    const imp = `/api/ads/imp?c=${link.uniqueCode}&u=1&rq=${s.rq}&cr=${s.ads[0].id}`
    await http(imp, { ip: visitor })
    await http(imp, { ip: visitor })
    const go = await http(`/t/${link.uniqueCode}?cr=${s.ads[0].id}&f=banner-300x250&rq=${s.rq}&u=${pa.id}`, { ip: visitor })
    const to = new URL(go.headers.get('location')!)
    assert.equal(to.origin + to.pathname, 'https://example.com/a')
    assert.ok(to.searchParams.get('cid') && to.searchParams.get('r') === link.uniqueCode)
    await flushed()
    const click = await prisma.click.findFirstOrThrow({ where: { trackingLinkId: link.id }, orderBy: { timestamp: 'desc' } })
    assert.deepEqual([click.adCreativeId, click.adUnitId, click.adFormat], [s.ads[0].id, pa.id, 'banner-300x250'])
    const report = (await http('/api/admin/ad-units?range=day', { token: admin })).json.data.units.find((u: { id: string }) => u.id === a)
    assert.deepEqual([report.report.impressions, report.report.clicks, report.placements, report.creatives.length], [1, 1, 1, 25])
    assert.ok(report.report.requests >= 69 && report.report.fillRate === 100, JSON.stringify(report.report))
    const top = (await http('/api/publisher/ad-stats?range=day', { token: pub })).json.data.ads
    assert.deepEqual([top[0].id, top[0].clicks, top[0].impressions, top[0].ctr], [s.ads[0].id, 1, 1, 100])
    pass('Clicks go to the unit landing page with the click id; unit report and the publisher\'s most clicked ads add up')
  }
  {
    await change(a, { targetCountry: 'us, gb', targetDevice: 'MOBILE' })
    const own = async (o: Options) => adsA.includes((await serve({ f: 'banner-300x250', u: pa.id }, o)).ads[0].id)
    assert.deepEqual([await own({ country: 'GB' }), await own({ country: 'IN' }), await own({ country: 'GB', ua: DESKTOP })], [true, false, false])
    await change(a, { targetCountry: 'ALL', targetDevice: 'ALL', startAt: new Date(Date.now() + 3_600_000).toISOString() })
    assert.equal(await own({}), false)
    assert.equal((await change(a, { endAt: new Date().toISOString() })).status, 400)
    await change(a, { startAt: null, priority: 9 })
    const plain = await Promise.all(Array.from({ length: 10 }, () => serve({ f: 'banner-300x250' })))
    assert.ok(plain.every((s) => adsA.includes(s.ads[0].id)))
    assert.equal((await change(a, { format: 'sticky' })).status, 400)
    await change(a, { isActive: false })
    assert.equal((await serve({ f: 'banner-300x250', u: pa.id })).ads.length, 0)
    assert.ok(adsB.includes((await serve({ f: 'banner-300x250' })).ads[0].id))
    await change(a, { isActive: true })
    assert.equal((await serve({ f: 'banner-300x250', u: pa.id })).ads.length, 1)
    pass('Countries, devices, schedule, priority, pause and resume apply at once')
  }

  // ── Backups: nothing but 300x250 banners exists ───────────────────────────
  {
    const wide = '970x250,970x90,728x90,468x60,336x280,300x250,320x100,320x50'
    for (const f of ['auto', 'banner-336x280', 'banner-300x600', 'native-feed', 'native-reco', 'native-article', 'native-image', 'video', 'inter-full', 'inter-image', 'inter-mobile', 'inter-transition', 'push']) {
      const s = await serve({ f, s: wide, n: 4 })
      assert.ok(s.ads.length > 0, `${f} is empty`)
      assert.ok(s.ads.every((x) => x.kind === 'BANNER' && x.show), f)
      assert.equal(new Set(s.ads.map((x) => x.id)).size, s.ads.length)
    }
    assert.equal((await serve({ f: 'video', v: '' })).ads.length, 0) // an old cached a2p.js cannot draw them
    assert.equal((await serve({ f: 'rewarded' })).ads.length, 0)
    await prisma.adCreative.updateMany({ where: { networkUnitId: { in: [a, b] } }, data: { isActive: false } })
    await http('/api/admin/ads', { method: 'PUT', token: admin, body: { repeatPolicy: 'repeat' } })
    // Only the files packaged with the site can be left now
    assert.ok((await serve({ f: 'native-feed' })).ads.every((x) => x.rotationId.startsWith('static_')))
    pass('A format without ads of its own shows a fitting backup ad; rewarded video never does')
  }

  // ── The other types ───────────────────────────────────────────────────────
  {
    const native = await unit('Native', 'push', { title: 'Unit title', description: 'Unit text' })
    const n = await ad(native, { kind: 'NATIVE', image: images[0] })
    const s = await serve({ f: 'push', u: (await placement(native)).id })
    assert.deepEqual([s.format, s.ads[0].id, s.ads[0].title], ['push', n, 'Unit title'])

    const video = await unit('Video', 'rewarded', { title: 'Watch' })
    const file = (await up(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(2000, 3)]))).json.data.url
    const v = await ad(video, { kind: 'VIDEO', videoUrl: file })
    const r = await serve({ f: 'rewarded' })
    assert.deepEqual([r.ads[0].id, r.ads[0].video], [v, file])

    const direct = await unit('Direct', 'direct')
    const links = [await ad(direct, { kind: 'LINK', clickUrl: 'https://example.com/one' }), await ad(direct, { kind: 'LINK', clickUrl: 'https://example.com/two' })]
    const p = await placement(direct)
    assert.equal(unitCode(p, BASE), `${BASE}/d/${p.id}`)
    const visitor = newIp()
    const seen = []
    for (let i = 0; i < 2; i++) {
      const hop = await http(`/d/${p.id}`, { ip: visitor })
      assert.equal(hop.status, 302)
      const end = await http(hop.headers.get('location')!, { ip: visitor })
      seen.push(end.headers.get('location'))
    }
    assert.deepEqual(seen.sort(), ['https://example.com/one', 'https://example.com/two'])
    assert.equal((await http(`/d/${p.id}`, { ua: 'Googlebot/2.1' })).headers.get('location'), `/t/${link.uniqueCode}`)
    assert.equal((await http('/d/doesnotexist')).status, 404)
    assert.equal((await http(`/d/${pa.id}`)).status, 404)
    assert.equal(links.length, 2)
    const pop = await serve({ f: 'popunder' })
    assert.ok(links.includes(pop.ads[0].id))
    pass('Push, rewarded video, popunder and direct link units; a direct link rotates its landing pages')

    await flushed() // the requests above are still being written
    const before = await prisma.adRequest.count()
    const preview = (await http(`/api/ads/serve?preview=${native}&f=push`)).json
    assert.equal(preview.ads[0].id, n)
    await flushed()
    assert.equal(await prisma.adRequest.count(), before)
    await http(`/api/admin/ad-units?id=${native}`, { method: 'DELETE', token: admin })
    assert.ok(!(await http('/api/publisher/ad-units', { token: pub })).json.data.available.some((o: { id: string }) => o.id === native))
    pass('Previews are never logged; a deleted unit is no longer offered')
  }

  // ── Support chat ──────────────────────────────────────────────────────────
  {
    await prisma.globalConfig.deleteMany({ where: { key: 'support_agent_seen' } })
    const chat = (await http('/api/publisher/support', { token: pub, body: { message: 'Hello' } })).json.data.id as string
    const mine = (q = '') => http(`/api/publisher/support/${chat}${q}`, { token: pub }).then((r) => r.json.data)
    const theirs = (q = '') => http(`/api/admin/support/${chat}${q}`, { token: admin }).then((r) => r.json.data)
    assert.equal((await mine()).otherSeenAt, null)
    assert.ok((await http('/api/admin/support?summary=1', { token: admin })).json.data.unreadTotal >= 1)
    assert.equal((await mine()).presence.online, true)
    const read = await theirs('?typing=1')
    assert.deepEqual([read.messages.length, read.presence.online], [1, true])
    const seen = await mine()
    assert.ok(seen.otherTyping && seen.otherSeenAt >= seen.messages[0].createdAt)
    await http(`/api/admin/support/${chat}`, { token: admin, body: { message: 'Hi there' } })
    await theirs()
    const after = await mine('?typing=1')
    assert.deepEqual([after.messages.length, after.otherTyping, after.messages[1].senderType], [2, false, 'ADMIN'])
    assert.equal('publisher' in after, false)
    assert.equal((await theirs()).otherTyping, true)
    assert.ok((await theirs()).otherSeenAt >= after.messages[1].createdAt)
    const stranger = (await http('/api/auth/publisher/register', { body: { email: `other-${run}@test.local`, password: 'password123', name: 'Other' } })).json.data.token
    assert.equal((await http(`/api/publisher/support/${chat}`, { token: stranger })).status, 404)
    pass('Live chat: online, typing, read receipts, both directions, and nobody else can open it')
  }
  await reset()
  console.log('\nad units, uploads and live chat: all checks passed')
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(async () => { await prisma.$disconnect(); process.exit() })
