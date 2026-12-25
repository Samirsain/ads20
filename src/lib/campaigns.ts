import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { todayIST } from '@/lib/appTime'
import { formatMicros, microsToNumber, toMicros } from '@/lib/money'

export const CAMPAIGN_TYPES = ['WEBSITE_TRAFFIC', 'APP_INSTALL', 'LEAD_GENERATION', 'BRAND_AWARENESS'] as const
export const TARGET_DEVICES = ['ALL', 'ANDROID', 'IOS', 'DESKTOP'] as const
export const CAMPAIGN_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'ACTIVE', 'PAUSED', 'COMPLETED'] as const

export const PUBLISHER_SHARE_KEY = 'campaign_publisher_share'
export const PAYMENT_INSTRUCTIONS_KEY = 'advertiser_payment_instructions'
const DEFAULT_SHARE_PCT = 70

/** Percent (0 to 100) of each billed visit credited to the promoting publisher. */
export async function getPublisherSharePct(): Promise<number> {
  const row = await prisma.globalConfig.findUnique({ where: { key: PUBLISHER_SHARE_KEY } })
  const n = Number(row?.value)
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : DEFAULT_SHARE_PCT
}

/** Exact charge for one billed visit: CPM / 1000, in $0.0001 units. */
export function visitChargeMicros(cpmRate: Prisma.Decimal | number | string): bigint {
  return toMicros(cpmRate) / 1000n
}

/** Publisher share of one visit, rounded down to $0.0001 (the remainder stays with Ads2Pub). */
export function publisherShareMicros(chargeMicros: bigint, sharePct: number): bigint {
  return (chargeMicros * BigInt(sharePct)) / 100n
}

export type VisitorDevice = 'ANDROID' | 'IOS' | 'DESKTOP' | 'BOT'
export function visitorDevice(ua: string): VisitorDevice {
  const u = ua.toLowerCase()
  if (!u || /bot|crawl|spider|slurp|facebookexternalhit|preview|curl|wget|python|headless/.test(u)) return 'BOT'
  if (u.includes('android')) return 'ANDROID'
  if (/iphone|ipad|ipod/.test(u)) return 'IOS'
  return 'DESKTOP'
}

export interface ServableCampaign {
  id: string
  advertiserId: string
  destinationUrl: string
  targetCountry: string
  targetDevice: string
  cpmRate: Prisma.Decimal
  dailyBudget: Prisma.Decimal
  totalBudget: Prisma.Decimal
  spent: Prisma.Decimal
  spentToday: Prisma.Decimal
  spendDate: string | null
  status: string
  startAt?: Date | null
  endAt?: Date | null
  advertiser: { walletBalance: Prisma.Decimal; isActive: boolean }
}

export const servableCampaignSelect = {
  id: true,
  advertiserId: true,
  destinationUrl: true,
  targetCountry: true,
  targetDevice: true,
  cpmRate: true,
  dailyBudget: true,
  totalBudget: true,
  spent: true,
  spentToday: true,
  spendDate: true,
  status: true,
  startAt: true,
  endAt: true,
  advertiser: { select: { walletBalance: true, isActive: true } },
} satisfies Prisma.CampaignSelect

/** True inside an optional delivery window (null = no limit on that side). */
export function inSchedule(w: { startAt?: Date | null; endAt?: Date | null }, now = Date.now()) {
  return (!w.startAt || w.startAt.getTime() <= now) && (!w.endAt || w.endAt.getTime() > now)
}

/**
 * Decides where a visit on a campaign link goes. Visits the campaign cannot pay for
 * (not active, outside its schedule, out of budget/funds, outside targeting, bots) fall back to the default
 * partner offer, so the publisher's traffic is still monetised there.
 */
export function routeCampaignVisit(c: ServableCampaign, visitor: { country: string; device: VisitorDevice }) {
  const charge = visitChargeMicros(c.cpmRate)
  const today = todayIST()
  const spentToday = c.spendDate === today ? toMicros(c.spentToday) : 0n
  const fundsOk = c.advertiser.isActive && toMicros(c.advertiser.walletBalance) >= charge
  const totalOk = toMicros(c.spent) + charge <= toMicros(c.totalBudget)
  const dailyOk = spentToday + charge <= toMicros(c.dailyBudget)
  const targeted =
    visitor.device !== 'BOT' &&
    (c.targetDevice === 'ALL' || c.targetDevice === visitor.device) &&
    (c.targetCountry === 'ALL' || c.targetCountry === visitor.country.toUpperCase())
  return {
    serve: c.status === 'ACTIVE' && inSchedule(c) && fundsOk && totalOk && dailyOk && targeted,
    exhausted: c.status === 'ACTIVE' ? (!fundsOk ? 'FUNDS' : !totalOk ? 'BUDGET' : null) : null,
  } as const
}

const PAUSE_REASON = {
  FUNDS: 'Paused automatically: wallet balance is used up. Add funds to resume.',
  BUDGET: 'Paused automatically: total budget is used up. Raise the total budget to resume.',
} as const

/** Auto-pause: one campaign on total budget, or every campaign the wallet can no longer pay for. */
export async function autoPause(kind: 'FUNDS' | 'BUDGET', campaignId: string, advertiserId: string) {
  if (kind === 'BUDGET') {
    await prisma.campaign.updateMany({
      where: { id: campaignId, status: 'ACTIVE' },
      data: { status: 'PAUSED', pausedBy: 'BUDGET', statusReason: PAUSE_REASON.BUDGET },
    })
    return
  }
  await prisma.$executeRaw`
    UPDATE "Campaign" c SET "status" = 'PAUSED', "pausedBy" = 'FUNDS', "statusReason" = ${PAUSE_REASON.FUNDS}, "updatedAt" = now()
    FROM "Advertiser" a
    WHERE c."advertiserId" = a."id" AND a."id" = ${advertiserId} AND c."status" = 'ACTIVE'
      AND (a."isActive" = false OR a."walletBalance" < c."cpmRate" / 1000)
  `
}

/** After a wallet credit: restart campaigns that were paused only because funds ran out. */
export async function resumeFundsPaused(advertiserId: string) {
  await prisma.$executeRaw`
    UPDATE "Campaign" c SET "status" = 'ACTIVE', "pausedBy" = NULL, "statusReason" = NULL, "updatedAt" = now()
    FROM "Advertiser" a
    WHERE c."advertiserId" = a."id" AND a."id" = ${advertiserId} AND a."isActive" = true
      AND c."status" = 'PAUSED' AND c."pausedBy" = 'FUNDS' AND a."walletBalance" >= c."cpmRate" / 1000
  `
}

/** Every visit delivered to the destination counts as an impression. */
export async function recordCampaignImpression(campaignId: string) {
  const today = todayIST()
  await prisma.$transaction([
    prisma.campaign.update({ where: { id: campaignId }, data: { impressions: { increment: 1 } } }),
    prisma.$executeRaw`
      INSERT INTO "CampaignDailyStat" ("id", "campaignId", "date", "impressions")
      VALUES (${`cds_${campaignId}_${today}`}, ${campaignId}, ${today}, 1)
      ON CONFLICT ("campaignId", "date") DO UPDATE SET "impressions" = "CampaignDailyStat"."impressions" + 1
    `,
  ])
}

class BillingStop extends Error {
  constructor(public kind: 'FUNDS' | 'BUDGET') {
    super(kind)
  }
}

/**
 * Bills one valid, targeted visit atomically: debits the advertiser wallet (never below zero),
 * adds campaign spend within the daily and total budgets, records daily stats, and credits the
 * publisher's revenue share as a valid Conversion (cmp_<clickId>, unique) that settles next day
 * like every other earning. Any failed condition rolls the whole visit back unbilled.
 */
export async function billCampaignVisit(v: {
  campaignId: string
  advertiserId: string
  cpmRate: Prisma.Decimal
  clickId: string
  publisherId: string
  trackingLinkId: string
}): Promise<'BILLED' | 'FUNDS' | 'BUDGET'> {
  const chargeMicros = visitChargeMicros(v.cpmRate)
  if (chargeMicros <= 0n) return 'BUDGET'
  const payoutMicros = publisherShareMicros(chargeMicros, await getPublisherSharePct())
  const charge = formatMicros(chargeMicros, 4)
  const payout = formatMicros(payoutMicros, 4)
  const today = todayIST()

  try {
    const after = await prisma.$transaction(async (tx) => {
      const adv = await tx.$queryRaw<{ walletBalance: string }[]>`
        UPDATE "Advertiser"
        SET "walletBalance" = "walletBalance" - ${charge}::numeric,
            "totalSpent" = "totalSpent" + ${charge}::numeric, "updatedAt" = now()
        WHERE "id" = ${v.advertiserId} AND "isActive" = true AND "walletBalance" >= ${charge}::numeric
        RETURNING "walletBalance"::text AS "walletBalance"
      `
      if (adv.length !== 1) throw new BillingStop('FUNDS')

      const cmp = await tx.$queryRaw<{ remaining: string }[]>`
        UPDATE "Campaign"
        SET "spent" = "spent" + ${charge}::numeric,
            "spentToday" = CASE WHEN "spendDate" = ${today} THEN "spentToday" + ${charge}::numeric ELSE ${charge}::numeric END,
            "spendDate" = ${today},
            "clicks" = "clicks" + 1, "impressions" = "impressions" + 1, "updatedAt" = now()
        WHERE "id" = ${v.campaignId} AND "status" = 'ACTIVE'
          AND "spent" + ${charge}::numeric <= "totalBudget"
          AND (CASE WHEN "spendDate" = ${today} THEN "spentToday" ELSE 0 END) + ${charge}::numeric <= "dailyBudget"
        RETURNING ("totalBudget" - "spent")::text AS remaining
      `
      if (cmp.length !== 1) throw new BillingStop('BUDGET')

      await tx.$executeRaw`
        INSERT INTO "CampaignDailyStat" ("id", "campaignId", "date", "impressions", "clicks", "spend", "publisherPayout")
        VALUES (${`cds_${v.campaignId}_${today}`}, ${v.campaignId}, ${today}, 1, 1, ${charge}::numeric, ${payout}::numeric)
        ON CONFLICT ("campaignId", "date") DO UPDATE SET
          "impressions" = "CampaignDailyStat"."impressions" + 1,
          "clicks" = "CampaignDailyStat"."clicks" + 1,
          "spend" = "CampaignDailyStat"."spend" + ${charge}::numeric,
          "publisherPayout" = "CampaignDailyStat"."publisherPayout" + ${payout}::numeric
      `
      if (payoutMicros > 0n) {
        await tx.conversion.create({
          data: {
            publisherId: v.publisherId,
            trackingLinkId: v.trackingLinkId,
            clickId: v.clickId,
            externalUserId: `cmp_${v.clickId}`,
            amount: payout,
            status: 'CONFIRMED',
            isValid: true,
            campaignId: v.campaignId,
          },
        })
      }
      return { wallet: toMicros(adv[0].walletBalance), remaining: toMicros(cmp[0].remaining) }
    })

    // Pause as soon as the next visit could not be paid for.
    if (after.remaining < chargeMicros) await autoPause('BUDGET', v.campaignId, v.advertiserId)
    if (after.wallet < chargeMicros) await autoPause('FUNDS', v.campaignId, v.advertiserId)
    return 'BILLED'
  } catch (e) {
    if (!(e instanceof BillingStop)) throw e
    // Daily cap reached is not a pause: the campaign resumes tomorrow on its own.
    const c = await prisma.campaign.findUnique({ where: { id: v.campaignId }, select: { spent: true, totalBudget: true } })
    if (e.kind === 'FUNDS') await autoPause('FUNDS', v.campaignId, v.advertiserId)
    else if (c && toMicros(c.spent) + chargeMicros > toMicros(c.totalBudget)) {
      await autoPause('BUDGET', v.campaignId, v.advertiserId)
    }
    await recordCampaignImpression(v.campaignId)
    return e.kind
  }
}

const n4 = (d: Prisma.Decimal | null) => (d === null ? null : microsToNumber(toMicros(d), 4))

export function serializeCampaign(c: Prisma.CampaignGetPayload<object>) {
  const today = todayIST()
  return {
    id: c.id,
    name: c.name,
    destinationUrl: c.destinationUrl,
    description: c.description,
    campaignType: c.campaignType,
    trafficRequirements: c.trafficRequirements,
    targetCountry: c.targetCountry,
    targetDevice: c.targetDevice,
    cpmRate: n4(c.cpmRate)!,
    dailyBudget: n4(c.dailyBudget)!,
    totalBudget: n4(c.totalBudget)!,
    spent: n4(c.spent)!,
    spentToday: c.spendDate === today ? n4(c.spentToday)! : 0,
    remainingBudget: microsToNumber(toMicros(c.totalBudget) - toMicros(c.spent), 4),
    impressions: c.impressions,
    clicks: c.clicks,
    status: c.status,
    statusReason: c.statusReason,
    startAt: c.startAt,
    endAt: c.endAt,
    pausedBy: c.pausedBy,
    reviewedAt: c.reviewedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }
}

/** Why a campaign cannot be (re)started right now, or null if it can. */
export function startBlocker(
  c: { cpmRate: Prisma.Decimal; spent: Prisma.Decimal; totalBudget: Prisma.Decimal | number },
  walletBalance: Prisma.Decimal
): string | null {
  const charge = visitChargeMicros(c.cpmRate)
  if (toMicros(c.spent) + charge > toMicros(c.totalBudget)) return 'Total budget is used up. Raise the total budget first.'
  if (toMicros(walletBalance) < charge) return 'Wallet balance is too low. Add funds first.'
  return null
}

// Changing what is advertised, where it goes or who sees it needs a fresh admin review.
export const REVIEW_FIELDS = [
  'name',
  'destinationUrl',
  'description',
  'campaignType',
  'trafficRequirements',
  'targetCountry',
  'targetDevice',
  'cpmRate',
] as const
