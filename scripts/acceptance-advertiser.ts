/**
 * Advertiser panel, campaign billing and leaderboard rewards: end-to-end acceptance.
 * Runs only against a localhost server and a local PostgreSQL database.
 */
import 'dotenv/config'
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { addDays, startOfDay, todayIST } from '../src/lib/appTime'

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error(`Refusing non-local URL: ${BASE}`)
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL!
if (!/localhost|127\.0\.0\.1/.test(connectionString)) throw new Error('Refusing to run against a non-local DB.')
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

const run = Date.now().toString(36)
let ipSeq = Math.floor(Math.random() * 200) * 250
const passed: string[] = []
const pass = (l: string) => (passed.push(l), console.log(`PASS  ${l}`))
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'

type Res = { status: number; json: Record<string, unknown> | null; headers: Headers }
async function api(
  path: string,
  o: { method?: string; body?: unknown; token?: string; ua?: string; country?: string; ip?: string } = {}
): Promise<Res> {
  ipSeq++
  const res = await fetch(BASE + path, {
    method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'),
    redirect: 'manual',
    headers: {
      ...(o.body !== undefined && { 'content-type': 'application/json' }),
      ...(o.token && { authorization: `Bearer ${o.token}` }),
      'x-forwarded-for': o.ip ?? `10.77.${Math.floor(ipSeq / 250) % 250}.${ipSeq % 250}`,
      ...(o.ua && { 'user-agent': o.ua }),
      ...(o.country && { 'x-vercel-ip-country': o.country }),
    },
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  })
  const text = await res.text()
  let json: Record<string, unknown> | null = null
  try {
    json = JSON.parse(text)
  } catch {
    /* redirect / html */
  }
  return { status: res.status, json, headers: res.headers }
}
const data = <T>(r: Res) => r.json!.data as T

async function main() {
  // ── Setup ─────────────────────────────────────────────────────────────────
  const adminLogin = await api('/api/auth/admin/login', {
    body: { email: process.env.ADMIN_EMAIL ?? 'admin@ads2pub.com', password: process.env.ADMIN_PASSWORD ?? 'admin123' },
  })
  assert.equal(adminLogin.status, 200)
  const admin = data<{ token: string }>(adminLogin).token
  await api('/api/admin/config', { token: admin, body: { key: 'landing_page_url', value: 'https://paisawin.online/register' } })
  await api('/api/admin/config', { token: admin, body: { key: 'campaign_publisher_share', value: '70' } })
  await prisma.globalConfig.deleteMany({ where: { key: 'usd_inr_rate' } })

  const pub = async (tag: string) => {
    const r = await api('/api/auth/publisher/register', {
      body: { email: `adv-${tag}-${run}@test.local`, password: 'password123', name: `Lb ${tag} ${run}` },
    })
    assert.equal(r.status, 201)
    return data<{ token: string; publisher: { id: string } }>(r)
  }
  const p1 = await pub('p1')
  const p2 = await pub('p2')

  // ── 1. Advertiser auth and role separation ───────────────────────────────
  const regA = await api('/api/auth/advertiser/register', {
    body: { name: `Adv A ${run}`, email: `adv-a-${run}@test.local`, password: 'password123', companyName: `Brand A ${run}` },
  })
  assert.equal(regA.status, 201)
  const advA = data<{ token: string }>(regA).token
  assert.equal((await api('/api/auth/advertiser/register', { body: { name: 'x', email: `adv-a-${run}@test.local`, password: 'password123' } })).status, 400)
  assert.equal((await api('/api/auth/advertiser/register', { body: { name: 'Adv dup', email: `adv-a-${run}@test.local`, password: 'password123' } })).status, 409)
  const regB = await api('/api/auth/advertiser/register', { body: { name: `Adv B ${run}`, email: `adv-b-${run}@test.local`, password: 'password123' } })
  const advB = data<{ token: string }>(regB).token
  assert.equal((await api('/api/auth/advertiser/login', { body: { email: `adv-a-${run}@test.local`, password: 'wrong-pass' } })).status, 401)
  assert.equal((await api('/api/auth/advertiser/login', { body: { email: `adv-a-${run}@test.local`, password: 'password123' } })).status, 200)
  assert.equal((await api('/api/advertiser/dashboard')).status, 401)
  assert.equal((await api('/api/advertiser/dashboard', { token: p1.token })).status, 401, 'publisher token must not open advertiser API')
  assert.equal((await api('/api/publisher/dashboard', { token: advA })).status, 401, 'advertiser token must not open publisher API')
  assert.equal((await api('/api/admin/advertisers', { token: advA })).status, 401, 'advertiser token must not open admin API')
  assert.equal((await api('/api/admin/leaderboard', { token: p1.token })).status, 401)
  const page = await api('/advertiser/dashboard')
  assert.ok([307, 308].includes(page.status) && page.headers.get('location')?.includes('/advertiser/login'))
  pass('1. Advertiser register/login, duplicate email, and role isolation (advertiser / publisher / admin)')

  // ── 2. Campaign creation, validation, pending review ─────────────────────
  const base = {
    name: `Android IN ${run}`,
    destinationUrl: `https://advertiser-${run}.example.com/landing`,
    description: 'Test campaign',
    campaignType: 'APP_INSTALL',
    trafficRequirements: 'Telegram only',
    targetCountry: 'in',
    targetDevice: 'ANDROID',
    cpmRate: 2,
    dailyBudget: 5,
    totalBudget: 20,
  }
  for (const bad of [{ cpmRate: 2.05 }, { totalBudget: 4 }, { destinationUrl: 'ftp://x.example.com' }, { destinationUrl: 'https://ads2pub.com/x' }, { targetDevice: 'TV' }]) {
    assert.equal((await api('/api/advertiser/campaigns', { token: advA, body: { ...base, ...bad } })).status, 400, JSON.stringify(bad))
  }
  const c1r = await api('/api/advertiser/campaigns', { token: advA, body: base })
  assert.equal(c1r.status, 201)
  const c1 = data<{ campaign: { id: string; status: string; targetCountry: string } }>(c1r).campaign
  assert.equal(c1.status, 'PENDING')
  assert.equal(c1.targetCountry, 'IN')
  const offers0 = data<{ campaigns: { id: string }[] }>(await api('/api/publisher/campaigns', { token: p1.token })).campaigns
  assert.ok(!offers0.some((o) => o.id === c1.id), 'pending campaign is not offered')
  assert.equal((await api('/api/publisher/links', { token: p1.token, body: { name: 'x', campaignId: c1.id } })).status, 400)
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advB })).status, 404, 'other advertiser cannot read it')
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advB, method: 'PATCH', body: { action: 'pause' } })).status, 404)
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { action: 'resume' } })).status, 400)
  pass('2. Campaign validation, PENDING on submit, hidden from publishers, owner-only access')

  // ── 3. Approval without funds, deposits verified by admin ────────────────
  const appr = await api('/api/admin/campaigns', { token: admin, method: 'PATCH', body: { id: c1.id, action: 'approve' } })
  assert.equal(appr.status, 200)
  assert.equal(data<{ campaign: { status: string } }>(appr).campaign.status, 'APPROVED', 'no funds: waits as APPROVED')

  const ref = `UTR${run}A`.toUpperCase()
  const dep = await api('/api/advertiser/wallet', { token: advA, body: { amount: 20, method: 'UPI', reference: ref } })
  assert.equal(dep.status, 201)
  const depId = data<{ id: string }>(dep).id
  assert.equal((await api('/api/advertiser/wallet', { token: advB, body: { amount: 20, method: 'UPI', reference: ref } })).status, 409, 'reference used once')
  let wA = data<{ walletBalance: number; pendingDeposits: number }>(await api('/api/advertiser/wallet', { token: advA }))
  assert.equal(wA.walletBalance, 0, 'unverified deposit is not credited')
  assert.equal(wA.pendingDeposits, 20)
  assert.equal((await api('/api/admin/advertisers/deposits', { token: admin, method: 'PATCH', body: { id: depId, action: 'approve' } })).status, 200)
  assert.equal((await api('/api/admin/advertisers/deposits', { token: admin, method: 'PATCH', body: { id: depId, action: 'approve' } })).status, 409, 'no double credit')
  wA = data(await api('/api/advertiser/wallet', { token: advA }))
  assert.equal(wA.walletBalance, 20)
  const dep2 = data<{ id: string }>(await api('/api/advertiser/wallet', { token: advA, body: { amount: 15, method: 'USDT', reference: `TX${run}B` } }))
  assert.equal((await api('/api/admin/advertisers/deposits', { token: admin, method: 'PATCH', body: { id: dep2.id, action: 'reject' } })).status, 400, 'reason required')
  assert.equal((await api('/api/admin/advertisers/deposits', { token: admin, method: 'PATCH', body: { id: dep2.id, action: 'reject', note: 'Not received' } })).status, 200)
  wA = data(await api('/api/advertiser/wallet', { token: advA }))
  assert.equal(wA.walletBalance, 20, 'rejected deposit credits nothing')
  const advRow = await prisma.advertiser.findUniqueOrThrow({ where: { email: `adv-a-${run}@test.local` } })
  assert.equal(Number(advRow.totalDeposited), 20)
  pass('3. Approval without funds waits; deposits credit only after admin approval, exactly once; rejection credits nothing')

  // ── 4. Start, publisher promotion, billing, targeting and fallback ──────
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { action: 'resume' } })).status, 200)
  const offers = data<{ campaigns: { id: string; payoutPer1000: number }[] }>(await api('/api/publisher/campaigns', { token: p1.token })).campaigns
  const offer = offers.find((o) => o.id === c1.id)!
  assert.equal(offer.payoutPer1000, 1.4, '70% of $2.00 CPM')
  assert.ok(!('advertiserId' in offer) && !('totalBudget' in offer), 'advertiser data stays private')
  const linkR = await api('/api/publisher/links', { token: p1.token, body: { name: 'Promo', campaignId: c1.id, targetUrl: 'https://evil.example.com' } })
  assert.equal(linkR.status, 201)
  const link = data<{ id: string; uniqueCode: string; targetUrl: string }>(linkR)
  assert.equal(link.targetUrl, base.destinationUrl, 'campaign destination always wins')

  const hit = await api(`/t/${link.uniqueCode}`, { ua: ANDROID, country: 'IN', ip: `10.66.1.${run.length}` })
  assert.equal(hit.status, 302)
  assert.equal(hit.headers.get('location'), base.destinationUrl)
  await sleep(1500)
  let camp = await prisma.campaign.findUniqueOrThrow({ where: { id: c1.id } })
  assert.equal(camp.clicks, 1)
  assert.equal(camp.impressions, 1)
  assert.equal(Number(camp.spent), 0.002)
  const advAfter = await prisma.advertiser.findUniqueOrThrow({ where: { id: advRow.id } })
  assert.equal(Number(advAfter.walletBalance), 19.998)
  assert.equal(Number(advAfter.totalSpent), 0.002)
  const share = await prisma.conversion.findMany({ where: { campaignId: c1.id } })
  assert.equal(share.length, 1)
  assert.equal(Number(share[0].amount), 0.0014)
  assert.ok(share[0].externalUserId.startsWith('cmp_') && share[0].publisherId === p1.publisher.id && share[0].isValid)

  // Same visitor again: delivered, not billed.
  const again = await api(`/t/${link.uniqueCode}`, { ua: ANDROID, country: 'IN', ip: `10.66.1.${run.length}` })
  assert.equal(again.headers.get('location'), base.destinationUrl)
  // Off-target visitors fall back to the default offer with attribution, unbilled.
  for (const v of [{ ua: IPHONE, country: 'IN' }, { ua: ANDROID, country: 'US' }, { ua: 'Googlebot/2.1', country: 'IN' }]) {
    const r = await api(`/t/${link.uniqueCode}`, v)
    const loc = new URL(r.headers.get('location')!)
    assert.equal(loc.hostname, 'paisawin.online', JSON.stringify(v))
    assert.equal(loc.searchParams.get('ref'), link.uniqueCode)
    assert.ok(loc.searchParams.get('click_id'))
  }
  await sleep(1500)
  camp = await prisma.campaign.findUniqueOrThrow({ where: { id: c1.id } })
  assert.equal(camp.clicks, 1, 'repeat and off-target visits are not billed')
  assert.equal(camp.impressions, 2, 'repeat visit still counts as a delivered impression')
  const stat = await prisma.campaignDailyStat.findUniqueOrThrow({ where: { campaignId_date: { campaignId: c1.id, date: todayIST() } } })
  assert.equal(stat.clicks, 1)
  assert.equal(Number(stat.spend), 0.002)
  // Campaign revenue share is earnings, not a lead.
  const conv = data<{ conversions: { externalUserId: string }[] }>(await api('/api/admin/conversions?limit=100', { token: admin }))
  assert.ok(!conv.conversions.some((c) => c.externalUserId.startsWith('cmp_')), 'admin leads exclude campaign rows')
  // Publisher cannot re-point a campaign link.
  await api(`/api/publisher/links/${link.id}`, { token: p1.token, method: 'PATCH', body: { name: 'Promo2', targetUrl: 'https://evil.example.com' } })
  assert.equal((await prisma.trackingLink.findUniqueOrThrow({ where: { id: link.id } })).targetUrl, base.destinationUrl)
  pass('4. Campaign link bills CPM/1000 once per valid targeted visitor, credits 70% to the publisher, falls back off-target')

  // ── 5. Auto-pause on wallet and budget exhaustion; auto-resume on top-up ─
  assert.equal((await api('/api/admin/advertisers', { token: admin, method: 'PATCH', body: { action: 'adjust_wallet', advertiserId: advRow.id, direction: 'DEBIT', amount: 25, reason: 'test overdraw' } })).status, 400, 'debit cannot overdraw')
  await prisma.advertiser.update({ where: { id: advRow.id }, data: { walletBalance: '0.0010' } })
  const poor = await api(`/t/${link.uniqueCode}`, { ua: ANDROID, country: 'IN' })
  assert.equal(new URL(poor.headers.get('location')!).hostname, 'paisawin.online', 'no funds: fallback')
  await sleep(1200)
  camp = await prisma.campaign.findUniqueOrThrow({ where: { id: c1.id } })
  assert.equal(camp.status, 'PAUSED')
  assert.equal(camp.pausedBy, 'FUNDS')
  const credit = await api('/api/admin/advertisers', { token: admin, method: 'PATCH', body: { action: 'adjust_wallet', advertiserId: advRow.id, direction: 'CREDIT', amount: 5, reason: 'Goodwill credit' } })
  assert.equal(credit.status, 200)
  camp = await prisma.campaign.findUniqueOrThrow({ where: { id: c1.id } })
  assert.equal(camp.status, 'ACTIVE', 'top-up restarts a funds-paused campaign')

  const c2 = data<{ campaign: { id: string } }>(
    await api('/api/advertiser/campaigns', { token: advA, body: { ...base, name: `Budget ${run}`, targetDevice: 'ALL', targetCountry: 'ALL', cpmRate: 100, dailyBudget: 1, totalBudget: 1 } })
  ).campaign
  await api('/api/admin/campaigns', { token: admin, method: 'PATCH', body: { id: c2.id, action: 'approve' } })
  const link2 = data<{ uniqueCode: string }>(await api('/api/publisher/links', { token: p2.token, body: { name: 'Budget', campaignId: c2.id } }))
  for (let i = 0; i < 10; i++) {
    await api(`/t/${link2.uniqueCode}`, { ua: ANDROID, country: 'IN' })
    await sleep(150)
  }
  await sleep(1500)
  let c2row = await prisma.campaign.findUniqueOrThrow({ where: { id: c2.id } })
  assert.equal(Number(c2row.spent), 1)
  assert.equal(c2row.status, 'PAUSED')
  assert.equal(c2row.pausedBy, 'BUDGET')
  const over = await api(`/t/${link2.uniqueCode}`, { ua: ANDROID, country: 'IN' })
  assert.equal(new URL(over.headers.get('location')!).hostname, 'paisawin.online')
  await sleep(800)
  c2row = await prisma.campaign.findUniqueOrThrow({ where: { id: c2.id } })
  assert.equal(Number(c2row.spent), 1, 'never spends past the total budget')
  assert.equal((await api(`/api/advertiser/campaigns/${c2.id}`, { token: advA, method: 'PATCH', body: { totalBudget: 0.5 } })).status, 400, 'below spent')
  const raise = await api(`/api/advertiser/campaigns/${c2.id}`, { token: advA, method: 'PATCH', body: { totalBudget: 3 } })
  assert.equal(data<{ campaign: { status: string } }>(raise).campaign.status, 'ACTIVE', 'raising the budget restarts it')
  assert.equal(c2row.clicks, 10)
  // Daily cap: today's spend already equals the $1 daily budget, so it serves nothing more today.
  const capped = await api(`/t/${link2.uniqueCode}`, { ua: ANDROID, country: 'IN' })
  assert.equal(new URL(capped.headers.get('location')!).hostname, 'paisawin.online', 'daily cap reached')
  pass('5. Auto-pause on empty wallet and used-up budget, auto-resume on top-up / budget raise, daily cap enforced')

  // ── 6. Pause/resume rules, re-review on edit, block/unblock, stop ────────
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { action: 'pause' } })).status, 200)
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { action: 'resume' } })).status, 200)
  await api('/api/admin/campaigns', { token: admin, method: 'PATCH', body: { id: c1.id, action: 'pause', reason: 'Quality check' } })
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { action: 'resume' } })).status, 400, 'admin pause wins')
  assert.equal((await api('/api/admin/campaigns', { token: admin, method: 'PATCH', body: { id: c1.id, action: 'resume' } })).status, 200)
  const edit = await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { destinationUrl: `https://advertiser-${run}.example.com/v2` } })
  assert.equal(data<{ campaign: { status: string } }>(edit).campaign.status, 'PENDING', 'URL change goes back to review')
  await api('/api/admin/campaigns', { token: admin, method: 'PATCH', body: { id: c1.id, action: 'approve' } })

  assert.equal((await api('/api/admin/advertisers', { token: admin, method: 'PATCH', body: { action: 'block', advertiserId: advRow.id } })).status, 200)
  assert.equal((await api('/api/advertiser/dashboard', { token: advA })).status, 401, 'blocked advertiser is refused at once')
  assert.equal((await api('/api/auth/advertiser/login', { body: { email: `adv-a-${run}@test.local`, password: 'password123' } })).status, 403)
  assert.equal((await prisma.campaign.findUniqueOrThrow({ where: { id: c1.id } })).status, 'PAUSED')
  await api('/api/admin/advertisers', { token: admin, method: 'PATCH', body: { action: 'unblock', advertiserId: advRow.id } })
  assert.equal((await api(`/api/advertiser/campaigns/${c1.id}`, { token: advA, method: 'PATCH', body: { action: 'resume' } })).status, 200)

  await api('/api/admin/advertisers', { token: admin, method: 'PATCH', body: { action: 'reset_password', advertiserId: advRow.id, newPassword: 'new-password-9' } })
  assert.equal((await api('/api/auth/advertiser/login', { body: { email: `adv-a-${run}@test.local`, password: 'new-password-9' } })).status, 200)

  assert.equal((await api('/api/admin/campaigns', { token: admin, method: 'PATCH', body: { id: c1.id, action: 'stop' } })).status, 200)
  const stopped = await api(`/t/${link.uniqueCode}`, { ua: ANDROID, country: 'IN' })
  assert.equal(new URL(stopped.headers.get('location')!).hostname, 'paisawin.online', 'stopped campaign links fall back')
  const audit = await prisma.adminAuditLog.count({ where: { targetId: { in: [c1.id, advRow.id] } } })
  assert.ok(audit >= 8, 'admin actions are audited')
  pass('6. Pause/resume rules, re-review on edit, block/unblock, password reset, stop, audit trail')

  // ── 7. Leaderboard ranking, periods, privacy ─────────────────────────────
  const today = todayIST()
  const yesterday = addDays(today, -1)
  const twoDaysAgo = addDays(today, -2)
  const p2Link = await prisma.trackingLink.findFirstOrThrow({ where: { publisherId: p2.publisher.id } })
  const at = (d: string) => new Date(startOfDay(d).getTime() + 6 * 3600_000)
  // Grows through the day, so a re-run's publisher always out-earns earlier runs in the same DB.
  const bigEarning = 10000 + (Math.floor(Date.now() / 1000) % 86400)
  await prisma.conversion.create({
    data: { publisherId: p2.publisher.id, trackingLinkId: p2Link.id, externalUserId: `lb-y-${run}`, amount: bigEarning, createdAt: at(yesterday) },
  })
  // Invalid (fake) earnings never count.
  await prisma.conversion.create({
    data: { publisherId: p2.publisher.id, trackingLinkId: p2Link.id, externalUserId: `lb-y2-${run}`, amount: 99999, isValid: false, createdAt: at(twoDaysAgo) },
  })
  const yBoard = data<{ period: { start: string; label: string }; entries: { displayName: string; rank: number; earnings: number }[] }>(
    await api(`/api/publisher/leaderboard?type=DAILY&date=${yesterday}`, { token: p1.token })
  )
  assert.equal(yBoard.period.start, yesterday)
  assert.equal(yBoard.entries[0].displayName, `Lb p2 ${run}`)
  assert.equal(yBoard.entries[0].earnings, bigEarning)
  const wk = data<{ period: { start: string; end: string } }>(await api('/api/publisher/leaderboard?type=WEEKLY', { token: p1.token }))
  assert.equal(new Date(`${wk.period.start}T00:00:00Z`).getUTCDay(), 1, 'weeks start on Monday')
  assert.equal(addDays(wk.period.start, 6), wk.period.end)
  const mo = data<{ period: { start: string } }>(await api('/api/publisher/leaderboard?type=MONTHLY&date=2026-02-14', { token: p1.token }))
  assert.equal(mo.period.start, '2026-02-01')
  const two = data<{ entries: { displayName: string }[] }>(await api(`/api/publisher/leaderboard?type=DAILY&date=${twoDaysAgo}`, { token: p1.token }))
  assert.ok(!two.entries.some((e) => e.displayName === `Lb p2 ${run}`), 'invalid earnings never rank')
  const summary = data<Record<string, { rank: number | null }>>(await api('/api/publisher/leaderboard/summary', { token: p1.token }))
  assert.ok(summary.DAILY && summary.WEEKLY && summary.MONTHLY)
  const adminBoard = data<{ rows: { email: string | null }[] }>(await api(`/api/admin/leaderboard?type=DAILY&date=${yesterday}`, { token: admin }))
  assert.ok(adminBoard.rows.some((r) => r.email === `adv-p2-${run}@test.local`), 'admin sees emails')
  pass('7. Daily / weekly (Mon-Sun) / monthly periods with date filter, earnings ranking, invalid earnings excluded')

  // ── 8. Rewards: auto credit once, notification, overrides, INR retry ────
  await prisma.leaderboardReward.deleteMany({ where: { type: 'DAILY', periodStart: { in: [yesterday, twoDaysAgo, today] } } })
  await prisma.ledgerTransaction.deleteMany({ where: { idempotencyKey: { in: [yesterday, twoDaysAgo].map((d) => `leaderboard_reward:DAILY:${d}`) } } })
  // Enabled during yesterday: yesterday's period ended after that, two days ago did not.
  const enabledAt = new Date(startOfDay(yesterday).getTime() + 3600_000).toISOString()
  const settings = {
    DAILY: { enabled: true, amount: 10, currency: 'USD', enabledAt },
    WEEKLY: { enabled: false, amount: 0, currency: 'USD', enabledAt },
    MONTHLY: { enabled: true, amount: 100, currency: 'USD', enabledAt: startOfDay('2026-12-01').toISOString() },
  }
  await prisma.globalConfig.upsert({ where: { key: 'leaderboard_rewards' }, update: { value: JSON.stringify(settings) }, create: { key: 'leaderboard_rewards', value: JSON.stringify(settings) } })

  const walletBefore = Number((await prisma.publisher.findUniqueOrThrow({ where: { id: p2.publisher.id } })).walletBalance)
  assert.equal((await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'run' } })).status, 200)
  assert.equal((await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'run' } })).status, 200)
  assert.equal((await api('/api/cron/leaderboard-rewards', { token: admin })).status, 200)
  const yReward = await prisma.leaderboardReward.findUniqueOrThrow({ where: { type_periodStart: { type: 'DAILY', periodStart: yesterday } } })
  assert.equal(yReward.status, 'CREDITED')
  assert.equal(yReward.publisherId, p2.publisher.id)
  const walletAfter = Number((await prisma.publisher.findUniqueOrThrow({ where: { id: p2.publisher.id } })).walletBalance)
  assert.equal(walletAfter - walletBefore, 10, 'credited exactly once despite three runs')
  const ledger = await prisma.ledgerTransaction.findMany({ where: { idempotencyKey: `leaderboard_reward:DAILY:${yesterday}` } })
  assert.equal(ledger.length, 1)
  assert.equal(ledger[0].id, yReward.ledgerTransactionId)
  assert.equal(ledger[0].entryType, 'LEADERBOARD_REWARD')
  assert.equal(await prisma.leaderboardReward.count({ where: { type: 'DAILY', periodStart: twoDaysAgo } }), 0, 'periods before enabling are not auto-paid')
  assert.equal(await prisma.leaderboardReward.count({ where: { type: 'MONTHLY', periodStart: '2026-11-01' } }), 0, 'November predates the bonus launch')
  await assert.rejects(
    prisma.ledgerTransaction.create({
      data: { accountType: 'PUBLISHER', accountId: p2.publisher.id, entryType: 'LEADERBOARD_REWARD', direction: 'CREDIT', amount: 10, balanceAfter: 0, reservedAfter: 0, referenceType: 'LEADERBOARD_REWARD', referenceId: yReward.id, idempotencyKey: `leaderboard_reward:DAILY:${yesterday}` },
    }),
    'database rejects a second credit for the same period'
  )

  const rw = data<{ unseen: { id: string; amount: number }[]; rewards: { status: string }[] }>(await api('/api/publisher/rewards', { token: p2.token }))
  assert.ok(rw.unseen.some((u) => u.id === yReward.id && u.amount === 10))
  await api('/api/publisher/rewards', { token: p2.token, method: 'POST' })
  assert.equal(data<{ unseen: unknown[] }>(await api('/api/publisher/rewards', { token: p2.token })).unseen.length, 0)
  const winners = data<{ winners: { winnerName: string; amount: number }[] }>(await api('/api/publisher/leaderboard?type=DAILY', { token: p1.token })).winners
  assert.ok(winners.some((w) => w.winnerName === `Lb p2 ${run}`))
  assert.ok(!JSON.stringify(winners).includes('@test.local'), 'winners list shows no emails')

  // Re-scheduling an already credited period is refused.
  assert.equal((await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'schedule', type: 'DAILY', date: yesterday, amount: 50, currency: 'USD' } })).status, 409)
  // Admin-selected winner, INR without a rate: fails safely, then retry credits after the rate is set.
  const sch = await api('/api/admin/leaderboard/rewards', {
    token: admin,
    body: { action: 'schedule', type: 'DAILY', date: twoDaysAgo, amount: 845, currency: 'INR', publisherEmail: `adv-p1-${run}@test.local`, note: 'Manual' },
  })
  assert.equal(sch.status, 200)
  assert.equal(data<{ status: string }>(sch).status, 'FAILED')
  const failed = await prisma.leaderboardReward.findUniqueOrThrow({ where: { type_periodStart: { type: 'DAILY', periodStart: twoDaysAgo } } })
  assert.ok(failed.failureReason?.includes('INR'))
  await api('/api/admin/config', { token: admin, body: { key: 'usd_inr_rate', value: '84.50' } })
  const p1Before = Number((await prisma.publisher.findUniqueOrThrow({ where: { id: p1.publisher.id } })).walletBalance)
  const retry = await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'retry', id: failed.id } })
  assert.equal(data<{ status: string }>(retry).status, 'CREDITED')
  const p1After = Number((await prisma.publisher.findUniqueOrThrow({ where: { id: p1.publisher.id } })).walletBalance)
  assert.equal(Number((p1After - p1Before).toFixed(4)), 10, '₹845 at 84.50 = $10.00')
  assert.equal((await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'retry', id: failed.id } })).status, 400, 'credited rewards cannot be retried')

  // A reward for the running period stays SCHEDULED until it ends, and can be cancelled.
  const fut = await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'schedule', type: 'DAILY', date: today, amount: 25, currency: 'USD' } })
  assert.equal(data<{ status: string }>(fut).status, 'SCHEDULED')
  const futRow = await prisma.leaderboardReward.findUniqueOrThrow({ where: { type_periodStart: { type: 'DAILY', periodStart: today } } })
  assert.equal((await api('/api/admin/leaderboard/rewards', { token: admin, body: { action: 'cancel', id: futRow.id } })).status, 200)
  assert.equal((await api('/api/admin/leaderboard/rewards', { token: p1.token, body: { action: 'run' } })).status, 401)
  pass('8. Rank 1 reward credited to the wallet once (unique ledger key), notification, history, INR fail + retry, scheduling')

  await prisma.globalConfig.deleteMany({ where: { key: { in: ['usd_inr_rate', 'leaderboard_rewards'] } } })
  console.log(`\nALL ${passed.length} ADVERTISER / LEADERBOARD CHECKS PASSED.`)
}

main()
  .catch((err) => {
    console.error('\nFAILED:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
