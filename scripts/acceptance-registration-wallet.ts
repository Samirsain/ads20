/**
 * Acceptance check for the registration wallet PRD (2026-12-21): per-publisher USD rate, instant
 * wallet credit on a valid registration, once only, admin reject/approve and audited adjustments,
 * wallet history and the CSV report. Settlement must never credit an instantly credited row again,
 * and every publisher's ledger must add up to its walletBalance.
 *
 * Needs a running server and a DISPOSABLE seeded database (both local):
 *   DATABASE_URL=postgresql://postgres@localhost:5432/ads2pub_test DIRECT_URL=<same> \
 *   BASE_URL=http://localhost:3100 npm run test:registration-wallet
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { addDays, todayIST } from '../src/lib/appTime'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const DB = process.env.DIRECT_URL || process.env.DATABASE_URL || ''
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local BASE_URL ${BASE}`)
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(DB)) throw new Error('Refusing to run: DATABASE_URL/DIRECT_URL is not a local database')

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DB }) })
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@ads2pub.com'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123'
const run = Date.now().toString(36)
const SECRET = `regwallet-${run}-secret`
let ip = 0

const pass = (name: string) => console.log(`PASS  ${name}`)

async function api(path: string, opts: { method?: string; body?: unknown; token?: string } = {}) {
  ip++
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    redirect: 'manual',
    headers: {
      ...(opts.body !== undefined && { 'content-type': 'application/json' }),
      ...(opts.token && { authorization: `Bearer ${opts.token}` }),
      'x-forwarded-for': `10.88.${Math.floor(ip / 250)}.${ip % 250}`,
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const text = await res.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* CSV or redirect */ }
  return { status: res.status, json, text }
}

const balance = async (id: string) =>
  Number((await prisma.publisher.findUniqueOrThrow({ where: { id }, select: { walletBalance: true } })).walletBalance)

// Wallet effect of each ledger entry type (WITHDRAWAL_PAID leaves the reserved balance, not the wallet).
async function ledgerMatchesWallet(id: string) {
  const rows = await prisma.ledgerTransaction.findMany({ where: { accountType: 'PUBLISHER', accountId: id } })
  let sum = 0
  for (const r of rows) {
    const a = Number(r.amount)
    if (r.direction === 'CREDIT' || r.direction === 'RELEASE') sum += a
    else if (r.direction === 'RESERVE' || (r.direction === 'DEBIT' && r.entryType !== 'WITHDRAWAL_PAID')) sum -= a
  }
  assert.equal(sum.toFixed(4), (await balance(id)).toFixed(4), `ledger must add up to walletBalance for ${id}`)
}

async function main() {
  const login = await api('/api/auth/admin/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
  assert.equal(login.status, 200, 'admin login (seed the database first)')
  const admin = login.json.data.token as string
  await api('/api/admin/config', { token: admin, body: { key: 'postback_secret', value: SECRET } })
  await api('/api/admin/config', { token: admin, body: { key: 'pub_earn_amount', value: '0.05' } })

  async function publisher(tag: string) {
    const r = await api('/api/auth/publisher/register', {
      body: { email: `${tag}-${run}@regwallet.test`, password: 'regwallet-pass', name: `Pub ${tag} ${run}` },
    })
    assert.equal(r.status, 201, `register ${tag}`)
    const token = r.json.data.token as string
    const link = await api('/api/publisher/links', { token, body: { linkType: 'direct' } })
    assert.equal(link.status, 201)
    return { id: r.json.data.publisher.id as string, token, code: link.json.data.uniqueCode as string }
  }
  const A = await publisher('a')
  const B = await publisher('b')
  const C = await publisher('c')

  // ── Per-publisher rates (PRD example: ₹1 / ₹2 / ₹5, here in USD) ──
  for (const [p, rate] of [[A, '0.01'], [B, '0.02'], [C, '0.05']] as const) {
    const r = await api('/api/admin/registration-wallet', { method: 'PATCH', token: admin, body: { publisherId: p.id, registrationRate: rate } })
    assert.equal(r.status, 200, `set rate ${rate}`)
  }
  assert.equal((await api('/api/admin/registration-wallet', { method: 'PATCH', token: admin, body: { publisherId: A.id, registrationRate: '-1' } })).status, 400)
  assert.equal((await api('/api/admin/registration-wallet', { method: 'PATCH', body: { publisherId: A.id, registrationRate: '1' } })).status, 401)
  pass('admin sets a USD rate per publisher (validated, admin only)')

  const postback = (code: string, uid: string, status = 'game_completed') => api('/api/postback', { body: { secret: SECRET, code, uid, status } })
  const fire = async (p: { code: string }, n: number, tag: string) => {
    for (let i = 0; i < n; i++) assert.equal((await postback(p.code, `${tag}-${run}-${i}`)).status, 200)
  }
  const pendingUid = `a-${run}-0`
  const pending = await postback(A.code, pendingUid, 'registration_pending')
  assert.equal(pending.json.pending, true)
  await postback(A.code, pendingUid, 'registered')
  assert.equal((await balance(A.id)).toFixed(4), '0.0000', 'signup alone never credits the wallet')
  const pendingReport = await api('/api/publisher/dashboard', { token: A.token })
  assert.doesNotMatch(JSON.stringify(pendingReport.json), /registration|game/i, 'publisher must not see registrations or games')
  await fire(A, 10, 'a')
  await fire(B, 10, 'b')
  await fire(C, 10, 'c')
  assert.equal((await balance(A.id)).toFixed(4), '0.1000')
  assert.equal((await balance(B.id)).toFixed(4), '0.2000')
  assert.equal((await balance(C.id)).toFixed(4), '0.5000')
  pass('10 registrations each credit 10 x rate to the wallet instantly')

  // ── Once only: a repeat and a concurrent burst of the same registration ──
  await postback(A.code, `a-${run}-0`)
  const burstUid = `a-${run}-burst`
  await Promise.all(Array.from({ length: 6 }, () => postback(A.code, burstUid)))
  assert.equal((await balance(A.id)).toFixed(4), '0.1100', 'a repeated or concurrent registration credits once')
  pass('duplicate and concurrent postbacks never double credit')

  // ── Publisher sees the credit in wallet history, with count, rate and a unique id ──
  const hist = await api('/api/publisher/wallet-history', { token: A.token })
  assert.equal(hist.status, 200)
  assert.doesNotMatch(JSON.stringify(hist.json), /registration|game|"rate"/i, 'counts and rates are admin-only')
  const regRow = hist.json.data.items.find((i: any) => i.entryType === 'EARNINGS_CREDIT')
  assert.equal(regRow.amount.toFixed(4), '0.1100')
  assert.equal(regRow.status, 'CREDITED')
  assert.equal(regRow.description, 'Ad earnings')
  const adminHist = await api(`/api/admin/registration-wallet?publisherId=${A.id}`, { token: admin })
  assert.ok(adminHist.json.data.history.items.some((i: any) => i.description === '11 Valid Registrations × $0.01' && i.registrations === 11))
  assert.ok(regRow.id && regRow.at)
  const dash = await api('/api/publisher/dashboard', { token: A.token })
  assert.equal(Number(dash.json.data.availableBalance).toFixed(2), '0.11', 'dashboard shows the credited balance')
  assert.equal((await api('/api/publisher/wallet-history')).status, 401)
  pass('wallet history: publisher sees "Ad earnings +$0.11" only, admin sees "11 Valid Registrations × $0.01"')

  // ── Settlement must skip instantly credited rows (move B's rows to an earlier day) ──
  const past = addDays(todayIST(), -2)
  await prisma.conversion.updateMany({
    where: { publisherId: B.id },
    data: { createdAt: new Date(`${past}T06:30:00.000Z`) },
  })
  const settle = await api('/api/admin/settlement', { token: admin, body: { action: 'run_settlement', targetDate: past } })
  assert.equal(settle.status, 200)
  assert.equal((await balance(B.id)).toFixed(4), '0.2000', 'settlement must not credit B again')
  pass('next-day settlement does not credit instantly credited registrations again')

  // ── Admin reject / approve ──
  const conv = await prisma.conversion.findUniqueOrThrow({ where: { externalUserId: `c-${run}-0` } })
  const patch = (valid: boolean, reason = 'acceptance check') =>
    api('/api/admin/conversions', { method: 'PATCH', token: admin, body: { conversionId: conv.id, valid, reason } })
  assert.equal((await patch(false)).status, 200)
  assert.equal((await balance(C.id)).toFixed(4), '0.4500', 'reject takes the credit back')
  assert.equal((await patch(false)).status, 409, 'cannot reject twice')
  const [r1, r2] = await Promise.all([patch(true), patch(true)])
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409], 'concurrent approvals: exactly one wins')
  assert.equal((await balance(C.id)).toFixed(4), '0.5000', 'approve credits it back once')
  assert.equal((await patch(false, 'x')).status, 400, 'reason required')
  const cHist = await api('/api/publisher/wallet-history', { token: C.token })
  assert.ok(cHist.json.data.items.some((i: any) => i.status === 'REJECTED' && i.description === 'Ad earnings reversed'))
  const audit = await prisma.adminAuditLog.count({ where: { targetId: conv.id, action: { in: ['REGISTRATION_REJECT', 'REGISTRATION_APPROVE'] } } })
  assert.equal(audit, 2)
  pass('admin reject reverses, approve re-credits, each once and audited')

  // ── Audited adjustment, idempotent on its request key ──
  const requestKey = randomUUID()
  const adjust = (amount: string, key = requestKey) =>
    api('/api/admin/registration-wallet', { token: admin, body: { publisherId: A.id, amount, note: 'acceptance correction', requestKey: key } })
  assert.equal((await adjust('0.5')).status, 200)
  assert.equal((await adjust('0.5')).json.data.duplicate, true)
  assert.equal((await balance(A.id)).toFixed(4), '0.6100')
  assert.equal((await adjust('-0.25', randomUUID())).status, 200)
  assert.equal((await balance(A.id)).toFixed(4), '0.3600')
  assert.equal((await adjust('0', randomUUID())).status, 400)
  const aHist = await api('/api/publisher/wallet-history', { token: A.token })
  assert.ok(aHist.json.data.items.some((i: any) => i.description === 'Wallet adjustment' && i.status === 'DEBITED' && i.note === 'acceptance correction'))
  pass('adjustments credit/debit once per request key and show in history')

  // ── A new rate applies to new registrations only ──
  await api('/api/admin/registration-wallet', { method: 'PATCH', token: admin, body: { publisherId: A.id, registrationRate: '0.03' } })
  await postback(A.code, `a-${run}-after-rate`)
  assert.equal((await balance(A.id)).toFixed(4), '0.3900')
  const after = await api(`/api/admin/registration-wallet?publisherId=${A.id}`, { token: admin })
  const regs = after.json.data.history.items.filter((i: any) => i.entryType === 'REGISTRATION_CREDIT')
  assert.deepEqual(regs.map((i: any) => [i.registrations, i.rate]).sort(), [[1, 0.03], [11, 0.01]])
  // Clearing the rate falls back to the global default.
  await api('/api/admin/registration-wallet', { method: 'PATCH', token: admin, body: { publisherId: A.id, registrationRate: null } })
  await postback(A.code, `a-${run}-global`)
  assert.equal((await balance(A.id)).toFixed(4), '0.4400')
  pass('rate change applies to new registrations only; cleared rate uses the global default')

  // ── Report + CSV ──
  const report = await api('/api/admin/registration-wallet', { token: admin })
  const row = report.json.data.rows.find((r: any) => r.publisherId === C.id)
  assert.equal(row.validRegistrations, 10)
  assert.equal(Number(row.netCredited).toFixed(4), '0.5000')
  const csv = await api('/api/admin/registration-wallet?format=csv', { token: admin })
  assert.equal(csv.status, 200)
  assert.ok(csv.text.split('\r\n')[0].startsWith('"Publisher ID","Name","Email","Rate (USD)"'))
  assert.ok(csv.text.includes(`"${C.id}"`))
  assert.equal((await api('/api/admin/registration-wallet', { token: A.token })).status, 401)
  pass('admin report and CSV export, admin only')

  for (const p of [A, B, C]) await ledgerMatchesWallet(p.id)
  pass('every wallet balance equals the sum of its ledger')
}

main()
  .then(() => console.log('\nAll registration wallet checks passed'))
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
