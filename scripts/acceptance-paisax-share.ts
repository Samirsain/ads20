/**
 * Acceptance check for PaisaX traffic share: the admin sets a percent on Admin > PaisaX.in Offer,
 * ordinary publisher links follow it, and a PaisaX signup shows up in the admin lead count.
 *
 * Needs a running server and a DISPOSABLE seeded database (both local):
 *   DATABASE_URL=postgresql://postgres@localhost:5432/ads2pub_test DIRECT_URL=<same> \
 *   PAISAX_POSTBACK_SECRET=<32+ chars, same as the server> BASE_URL=http://localhost:3100 npm run test:paisax-share
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const DB = process.env.DIRECT_URL || process.env.DATABASE_URL || ''
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local BASE_URL ${BASE}`)
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(DB)) throw new Error('Refusing to run: DATABASE_URL/DIRECT_URL is not a local database')

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DB }) })
const OFFER = '/api/admin/offers/paisax'
const run = Date.now().toString(36)
let ip = 0

function api(path: string, opts: { method?: string; body?: unknown; token?: string } = {}) {
  ip++
  return fetch(BASE + path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    redirect: 'manual',
    headers: {
      ...(opts.body !== undefined && { 'content-type': 'application/json' }),
      ...(opts.token && { authorization: `Bearer ${opts.token}` }),
      'x-forwarded-for': `10.77.${Math.floor(ip / 250)}.${ip % 250}`,
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
}

async function main() {
  const login = await api('/api/auth/admin/login', {
    body: { email: process.env.ADMIN_EMAIL ?? 'admin@ads2pub.com', password: process.env.ADMIN_PASSWORD ?? 'admin123' },
  })
  assert.equal(login.status, 200, 'admin login (seed the database first)')
  const token = (await login.json()).data.token as string
  const share = (percent: unknown) => api(OFFER, { method: 'PUT', token, body: { percent } })
  const report = async () => (await api(`${OFFER}?period=today`, { token })).json()

  // Start as a site that never used the split.
  await prisma.globalConfig.deleteMany({ where: { key: { in: ['landing_page_url_b', 'landing_split_b_pct'] } } })
  assert.equal((await report()).trafficShare, 0)

  assert.equal((await api(OFFER, { method: 'PUT', body: { percent: 20 } })).status, 401)
  for (const bad of [-1, 101, 20.5, '20', null]) assert.equal((await share(bad)).status, 400, `rejects ${bad}`)
  assert.equal((await report()).trafficShare, 0, 'rejected input changes nothing')
  console.log('PASS  only an admin can set a whole percent from 0 to 100')

  const publisher = await prisma.publisher.create({
    data: { email: `share-${run}@paisax.test`, passwordHash: 'x', name: `Share ${run}` },
  })
  const link = await prisma.trackingLink.create({
    data: { publisherId: publisher.id, name: 'share', targetUrl: 'https://paisawin.online/register', uniqueCode: `sh${run}` },
  })
  const visit = async () => new URL((await api(`/t/${link.uniqueCode}`)).headers.get('location')!)

  assert.equal((await share(20)).status, 200)
  assert.equal((await report()).trafficShare, 20)
  let paisax = 0
  for (let i = 0; i < 20; i++) paisax += Number(
    (await Promise.all(Array.from({ length: 10 }, visit))).filter(url => url.hostname === 'www.paisax.in').length
  )
  // 200 visitors at 20%: 16 to 64 is more than four standard deviations either side.
  assert.ok(paisax >= 16 && paisax <= 64, `expected about 40 of 200 on PaisaX, got ${paisax}`)
  console.log(`PASS  20% share sent ${paisax} of 200 new visitors to PaisaX`)

  await share(0)
  assert.equal((await visit()).hostname, 'paisawin.online')
  await share(100)
  const landing = await visit()
  assert.equal(landing.hostname, 'www.paisax.in')
  console.log('PASS  0% and 100% apply to the next visitor')

  const before = (await report()).report.totals.leads
  const signup = await fetch(`${BASE}/api/postback/paisax`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.PAISAX_POSTBACK_SECRET}` },
    body: JSON.stringify({
      uid: `px_${randomUUID()}`, code: landing.searchParams.get('ref'), click_id: landing.searchParams.get('click_id'),
      publisher_id: landing.searchParams.get('publisher_id'), sub_id: null, status: 'registered',
    }),
  })
  assert.deepEqual(await signup.json(), { outcome: 'pending' })
  const after = await report()
  assert.equal(after.report.totals.leads, before + 1)
  assert.equal(after.report.publishers.find((row: { id: string }) => row.id === publisher.id)?.leads, 1)
  console.log('PASS  a PaisaX signup from split traffic raises the admin lead count by one')
  await share(0) // the other acceptance scripts expect PaisaWin traffic
}

main()
  .catch(error => { console.error(error); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
