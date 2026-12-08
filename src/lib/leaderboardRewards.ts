import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { addDays, startOfDay, todayIST } from '@/lib/appTime'
import { microsToDecimal, microsToNumber, toMicros } from '@/lib/money'
import { getUsdInrRate } from '@/lib/payoutMethods'
import {
  BOARD_TYPES,
  type BoardType,
  type Period,
  computeBoard,
  displayName,
  periodFor,
  previousPeriod,
} from '@/lib/leaderboard'

export const REWARD_SETTINGS_KEY = 'leaderboard_rewards'
export type RewardCurrency = 'USD' | 'INR'

export interface RewardSetting {
  enabled: boolean
  amount: number
  currency: RewardCurrency
  // Periods that ended at or before this instant are never auto-rewarded, so enabling a
  // reward (or first deploying) cannot pay out historic periods.
  enabledAt: string
}
export type RewardSettings = Record<BoardType, RewardSetting>

// Monthly $100 bonus is on by default from the December 2026 period onwards.
const LAUNCH = startOfDay('2026-12-01').toISOString()
const DEFAULTS: RewardSettings = {
  DAILY: { enabled: false, amount: 0, currency: 'USD', enabledAt: LAUNCH },
  WEEKLY: { enabled: false, amount: 0, currency: 'USD', enabledAt: LAUNCH },
  MONTHLY: { enabled: true, amount: 100, currency: 'USD', enabledAt: LAUNCH },
}

export const REWARD_LABEL: Record<BoardType, string> = {
  DAILY: 'Daily Leaderboard',
  WEEKLY: 'Weekly Leaderboard',
  MONTHLY: 'Monthly Leaderboard',
}

export async function getRewardSettings(): Promise<RewardSettings> {
  const row = await prisma.globalConfig.findUnique({ where: { key: REWARD_SETTINGS_KEY } })
  let stored: Partial<RewardSettings> = {}
  try {
    stored = row ? (JSON.parse(row.value) as Partial<RewardSettings>) : {}
  } catch {
    stored = {}
  }
  return Object.fromEntries(
    BOARD_TYPES.map((t) => [t, { ...DEFAULTS[t], ...(stored[t] ?? {}) }])
  ) as RewardSettings
}

export async function saveRewardSettings(
  next: Record<BoardType, Omit<RewardSetting, 'enabledAt'>>
): Promise<RewardSettings> {
  const prev = await getRewardSettings()
  const now = new Date().toISOString()
  const merged = Object.fromEntries(
    BOARD_TYPES.map((t) => [
      t,
      {
        enabled: next[t].enabled,
        amount: next[t].amount,
        currency: next[t].currency,
        enabledAt: next[t].enabled && !prev[t].enabled ? now : prev[t].enabledAt,
      },
    ])
  ) as RewardSettings
  await prisma.globalConfig.upsert({
    where: { key: REWARD_SETTINGS_KEY },
    update: { value: JSON.stringify(merged) },
    create: { key: REWARD_SETTINGS_KEY, value: JSON.stringify(merged) },
  })
  return merged
}

class RewardError extends Error {}

function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
}

/** Rank-1 publisher with eligible (valid, > 0) earnings for a finished period. */
async function findWinner(period: Period) {
  const top = (await computeBoard(period))[0]
  return top && top.earningsMicros > 0n ? top : null
}

/**
 * Credits one reward to the winner's wallet. Safe to call repeatedly or concurrently:
 * the row is claimed with a conditional update and the ledger idempotency key is unique.
 * On failure the row becomes FAILED with a reason and can be retried.
 */
export async function creditReward(rewardId: string): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const r = await tx.leaderboardReward.findUnique({ where: { id: rewardId } })
      if (!r || (r.status !== 'PENDING' && r.status !== 'FAILED')) return
      if (!r.publisherId) throw new RewardError('No winning publisher selected')

      const pub = await tx.publisher.findUnique({
        where: { id: r.publisherId },
        select: { isActive: true },
      })
      if (!pub) throw new RewardError('Winning publisher no longer exists')
      if (!pub.isActive) throw new RewardError('Winning publisher account is blocked')

      let usdMicros = toMicros(r.amount)
      if (r.currency === 'INR') {
        const rate = await getUsdInrRate()
        if (!rate) throw new RewardError('Set the USD to INR rate in Admin > Settings to credit INR rewards')
        const rateMicros = toMicros(rate.toFixed(4))
        usdMicros = (toMicros(r.amount) * 10000n + rateMicros / 2n) / rateMicros
      }
      if (usdMicros <= 0n) throw new RewardError('Reward amount must be greater than zero')

      const claimed = await tx.leaderboardReward.updateMany({
        where: { id: r.id, status: r.status },
        data: { status: 'CREDITED', failureReason: null, creditedAt: new Date(), creditedUsd: microsToDecimal(usdMicros) },
      })
      if (claimed.count !== 1) return

      const amount = microsToDecimal(usdMicros)
      const wallet = await tx.publisher.update({
        where: { id: r.publisherId },
        data: { walletBalance: { increment: amount } },
        select: { walletBalance: true, reservedBalance: true },
      })
      const ledger = await tx.ledgerTransaction.create({
        data: {
          accountType: 'PUBLISHER',
          accountId: r.publisherId,
          entryType: 'LEADERBOARD_REWARD',
          direction: 'CREDIT',
          amount,
          balanceAfter: wallet.walletBalance,
          reservedAfter: wallet.reservedBalance,
          referenceType: 'LEADERBOARD_REWARD',
          referenceId: r.id,
          idempotencyKey: `leaderboard_reward:${r.type}:${r.periodStart}`,
          actorAdminId: r.createdByAdminId,
          note: `${REWARD_LABEL[r.type as BoardType]} rank #${r.rank} reward for ${r.periodStart}${
            r.periodEnd !== r.periodStart ? ` to ${r.periodEnd}` : ''
          } (IST)`,
        },
      })
      await tx.leaderboardReward.update({
        where: { id: r.id },
        data: { ledgerTransactionId: ledger.id },
      })
    })
  } catch (e) {
    const reason =
      e instanceof RewardError
        ? e.message
        : isUniqueViolation(e)
          ? 'A wallet credit for this period already exists'
          : 'Wallet credit failed, retry later'
    if (!(e instanceof RewardError)) console.error('[leaderboard reward credit]', e)
    await prisma.leaderboardReward.updateMany({
      where: { id: rewardId, status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'FAILED', failureReason: reason },
    })
  }
}

/** Turns a SCHEDULED (admin-configured) reward for a finished period into a credit. */
async function finalizeScheduled(id: string): Promise<void> {
  const r = await prisma.leaderboardReward.findUnique({ where: { id } })
  if (!r || r.status !== 'SCHEDULED') return
  const board = await computeBoard(periodFor(r.type as BoardType, r.periodStart))
  const top = board[0] && board[0].earningsMicros > 0n ? board[0] : null
  const publisherId = r.publisherId ?? top?.publisherId ?? null
  const row = board.find((x) => x.publisherId === publisherId)
  const eligible = publisherId ? microsToDecimal(row?.earningsMicros ?? 0n) : null
  const moved = await prisma.leaderboardReward.updateMany({
    where: { id, status: 'SCHEDULED' },
    data: publisherId
      ? { status: 'PENDING', publisherId, eligibleEarnings: eligible }
      : { status: 'SKIPPED', failureReason: 'No publisher had eligible earnings in this period' },
  })
  if (moved.count === 1 && publisherId) await creditReward(id)
}

/**
 * Finalizes every finished period that should carry a reward and credits the winners.
 * Idempotent: unique(type, periodStart) means each period is decided exactly once.
 */
export async function finalizeDueRewards(now = new Date()) {
  const settings = await getRewardSettings()
  const today = todayIST(now)
  let created = 0

  for (const type of BOARD_TYPES) {
    const s = settings[type]
    if (!s.enabled || s.amount <= 0) continue
    const enabledAt = new Date(s.enabledAt)
    const due: Period[] = []
    // ponytail: catches up at most 62 missed periods per run; ample for a daily cron.
    for (let p = previousPeriod(periodFor(type, today)), i = 0; i < 62; p = previousPeriod(p), i++) {
      if (startOfDay(addDays(p.end, 1)) <= enabledAt) break
      due.push(p)
    }
    if (due.length === 0) continue

    const existing = new Set(
      (
        await prisma.leaderboardReward.findMany({
          where: { type, periodStart: { in: due.map((p) => p.start) } },
          select: { periodStart: true },
        })
      ).map((r) => r.periodStart)
    )

    for (const period of due.filter((p) => !existing.has(p.start))) {
      const winner = await findWinner(period)
      try {
        const row = await prisma.leaderboardReward.create({
          data: {
            type,
            periodStart: period.start,
            periodEnd: period.end,
            amount: s.amount,
            currency: s.currency,
            ...(winner
              ? { status: 'PENDING', publisherId: winner.publisherId, eligibleEarnings: microsToDecimal(winner.earningsMicros) }
              : { status: 'SKIPPED', failureReason: 'No publisher had eligible earnings in this period' }),
          },
        })
        created++
        if (winner) await creditReward(row.id)
      } catch (e) {
        if (!isUniqueViolation(e)) throw e // another worker decided this period first
      }
    }
  }

  // Admin-scheduled rewards whose period has ended, and credits interrupted mid-way.
  const [scheduled, pending] = await Promise.all([
    prisma.leaderboardReward.findMany({ where: { status: 'SCHEDULED', periodEnd: { lt: today } }, select: { id: true } }),
    prisma.leaderboardReward.findMany({ where: { status: 'PENDING' }, select: { id: true } }),
  ])
  for (const r of scheduled) await finalizeScheduled(r.id)
  for (const r of pending) await creditReward(r.id)

  return { created, scheduled: scheduled.length, retried: pending.length }
}

// Called on leaderboard/dashboard traffic so rewards land promptly even without a cron run.
let lastLazyRun = 0
export function maybeFinalizeRewards(): Promise<void> {
  if (Date.now() - lastLazyRun < 10 * 60_000) return Promise.resolve()
  lastLazyRun = Date.now()
  return finalizeDueRewards()
    .then(() => undefined)
    .catch((e) => console.error('[leaderboard rewards lazy finalize]', e))
}

/**
 * Admin: set the reward for one specific period (amount, currency, optional winner).
 * Past periods are decided and credited immediately; current/future ones on period end.
 */
export async function scheduleReward(input: {
  type: BoardType
  date: string
  amount: number
  currency: RewardCurrency
  publisherId: string | null
  note: string | null
  adminId: string
}) {
  const period = periodFor(input.type, input.date)
  const existing = await prisma.leaderboardReward.findUnique({
    where: { type_periodStart: { type: input.type, periodStart: period.start } },
  })
  if (existing && (existing.status === 'CREDITED' || existing.status === 'PENDING')) {
    throw new RewardError(
      existing.status === 'CREDITED'
        ? 'This period has already been credited. A reward is never paid twice.'
        : 'This period is being credited right now.'
    )
  }
  const data = {
    amount: input.amount,
    currency: input.currency,
    publisherId: input.publisherId,
    winnerSelectedBy: input.publisherId ? 'ADMIN' : 'AUTO',
    status: 'SCHEDULED',
    failureReason: null,
    eligibleEarnings: null,
    note: input.note,
    createdByAdminId: input.adminId,
  }
  const row = existing
    ? await prisma.leaderboardReward.update({ where: { id: existing.id }, data })
    : await prisma.leaderboardReward.create({
        data: { ...data, type: input.type, periodStart: period.start, periodEnd: period.end },
      })
  if (period.end < todayIST()) await finalizeScheduled(row.id)
  return prisma.leaderboardReward.findUniqueOrThrow({ where: { id: row.id } })
}

export { RewardError }

export function serializeReward(
  r: Prisma.LeaderboardRewardGetPayload<{ include: { publisher: { select: { name: true; email: true } } } }>,
  opts: { admin: boolean }
) {
  return {
    id: r.id,
    type: r.type as BoardType,
    name: `${REWARD_LABEL[r.type as BoardType]} reward`,
    period: periodFor(r.type as BoardType, r.periodStart).label,
    periodStart: r.periodStart,
    periodEnd: r.periodEnd,
    rank: r.rank,
    winnerName: r.publisher ? displayName(r.publisher.name) : null,
    ...(opts.admin && { winnerEmail: r.publisher?.email ?? null, publisherId: r.publisherId }),
    winnerSelectedBy: r.winnerSelectedBy,
    eligibleEarnings: r.eligibleEarnings ? microsToNumber(toMicros(r.eligibleEarnings), 4) : null,
    amount: microsToNumber(toMicros(r.amount), 2),
    currency: r.currency,
    creditedUsd: r.creditedUsd ? microsToNumber(toMicros(r.creditedUsd), 2) : null,
    status: r.status,
    failureReason: r.failureReason,
    ...(opts.admin && { ledgerTransactionId: r.ledgerTransactionId, note: r.note }),
    creditedAt: r.creditedAt,
    createdAt: r.createdAt,
  }
}
