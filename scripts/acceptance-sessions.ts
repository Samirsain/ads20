/**
 * Staying signed in: renewal of logins in all four portals. Localhost server and local database only.
 *   DATABASE_URL=... BASE_URL=http://localhost:3000 npm run test:sessions   (same JWT_SECRET_* as the server)
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { SESSION_COOKIE, signToken, type Role } from '../src/lib/auth'
import { ADMIN_SESSION_VERSION } from '../src/lib/adminSession'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local URL: ${BASE}`)
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL!
if (!/localhost|127\.0\.0\.1/.test(connectionString)) throw new Error('Refusing to run against a non-local DB.')
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
const DAY = 86_400
const run = Date.now().toString(36)

const secret: Record<Role, string> = {
  admin: `${process.env.JWT_SECRET_ADMIN}:${ADMIN_SESSION_VERSION}`,
  publisher: process.env.JWT_SECRET_PUBLISHER!,
  traffic: process.env.JWT_SECRET_TRAFFIC!,
  advertiser: process.env.JWT_SECRET_ADVERTISER || `${process.env.JWT_SECRET_PUBLISHER}:advertiser`,
}
/** The same token as if it had been issued `days` ago. */
const aged = (token: string, role: Role, days: number, keepMark = true) => {
  const { pw, exp, iat, ...rest } = jwt.verify(token, secret[role]) as Record<string, unknown> & { iat: number; exp: number }
  const then = iat - days * DAY
  return jwt.sign({ ...rest, ...(keepMark && { pw }), iat: then, exp: then + (exp - iat) }, secret[role])
}
async function renew(role: string, token = '') {
  const res = await fetch(`${BASE}/api/auth/renew`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: `${SESSION_COOKIE[role as Role] ?? 'x'}=${token}` },
    body: JSON.stringify({ role }),
  })
  return { status: res.status, signedIn: (await res.json()).data?.signedIn, cookie: res.headers.get('set-cookie') ?? '' }
}
const opens = async (role: Role, token: string) =>
  (await fetch(`${BASE}/${role}/dashboard`, { redirect: 'manual', headers: { cookie: `${SESSION_COOKIE[role]}=${token}` } })).status === 200

async function main() {
  const passwordHash = await bcrypt.hash('password123', 4)
  const data = { email: `session-${run}@test.local`, passwordHash, name: 'Session' }
  const accounts = {
    admin: await prisma.admin.create({ data: { email: data.email, passwordHash } }),
    publisher: await prisma.publisher.create({ data }),
    traffic: await prisma.trafficUser.create({ data }),
    advertiser: await prisma.advertiser.create({ data }),
  }
  for (const role of Object.keys(accounts) as Role[]) {
    const days = role === 'admin' ? 7 : 30
    const login = await fetch(`${BASE}/api/auth/${role}/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: data.email, password: 'password123' }),
    })
    const cookie = login.headers.get('set-cookie') ?? ''
    assert.match(cookie, new RegExp(`${SESSION_COOKIE[role]}=.*Max-Age=${days * DAY};.*HttpOnly`, 'i'))
    const token = /=([^;]+)/.exec(cookie)![1]
    assert.deepEqual(await renew(role, token), { status: 200, signedIn: true, cookie: '' }) // fresh: nothing to do

    const old = aged(token, role, days - 1)
    const renewed = await renew(role, old)
    assert.equal(renewed.signedIn, true)
    const next = /=([^;]+)/.exec(renewed.cookie)![1]
    const { exp } = jwt.verify(next, secret[role]) as { exp: number }
    assert.ok(exp - Date.now() / 1000 > (days - 0.01) * DAY)
    assert.ok(await opens(role, next))
    // Logins made before this feature carry no password mark and must keep working
    assert.match((await renew(role, aged(token, role, 6, false))).cookie, new RegExp(`Max-Age=${days * DAY}`, 'i'))

    const expired = aged(token, role, days + 1)
    assert.equal((await renew(role, expired)).signedIn, false)
    assert.equal(await opens(role, expired), false)
    assert.equal((await renew(role, old.slice(0, -4) + 'AAAA')).signedIn, false)
    console.log(`PASS  ${role}: a login lasts ${days} days and every visit starts it again; expired and forged ones do not renew`)

    const id = accounts[role].id
    const model = { admin: prisma.admin, publisher: prisma.publisher, traffic: prisma.trafficUser, advertiser: prisma.advertiser }[role] as typeof prisma.publisher
    await model.update({ where: { id }, data: { passwordHash: await bcrypt.hash('changed-password', 4) } })
    const reset = await renew(role, old)
    assert.equal(reset.signedIn, false)
    assert.match(reset.cookie, /Max-Age=0/i)
    if (role !== 'admin') {
      await model.update({ where: { id }, data: { passwordHash, isActive: false } })
      assert.equal((await renew(role, old)).signedIn, false)
    }
    await model.delete({ where: { id } })
    assert.equal((await renew(role, old)).signedIn, false)
    console.log(`PASS  ${role}: ${role === 'admin' ? '' : 'blocked, '}deleted or password-changed accounts are logged out`)
  }
  assert.equal((await renew('publisher', signToken({ id: 'x', email: 'x' }, 'traffic'))).signedIn, false)
  assert.equal((await renew('constructor')).status, 400)
  assert.equal((await renew('publisher')).signedIn, false)
  console.log('PASS  wrong role, unknown role and no login are refused\n\nstaying signed in: all checks passed')
}
main()
  .catch((e) => { console.error(e); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
