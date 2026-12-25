import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { APP_TIMEZONE } from '@/lib/appTime'

// Publisher wallet history, read from the append-only ledger so it always matches walletBalance.
// Registration credits (and reversals) are one ledger row per registration; they are shown grouped
// per IST day and rate ("12 Valid Registrations x $0.05 = +$0.60"). Every other entry is its own row.
// A group's id is its earliest ledger id, so it stays the same as the day's group grows.

const GROUPED = ['REGISTRATION_CREDIT', 'REGISTRATION_REVERSAL']

export type WalletHistoryStatus = 'CREDITED' | 'REJECTED' | 'DEBITED' | 'PENDING' | 'PAID' | 'RELEASED'

export interface WalletHistoryItem {
  id: string
  entryType: string
  description: string
  status: WalletHistoryStatus
  /** Effect on the available wallet balance; 0 for a paid withdrawal (it leaves the reserved balance). */
  amount: number
  registrations: number | null
  rate: number | null
  note: string | null
  at: string
}

interface Row {
  id: string
  entryType: string
  direction: string
  referenceType: string
  gkey: string
  count: number
  total: string
  note: string | null
  lastAt: Date
}

function describe(r: Row): Pick<WalletHistoryItem, 'description' | 'status' | 'amount'> {
  const total = Number(r.total)
  const plural = r.count === 1 ? '' : 's'
  switch (r.entryType) {
    case 'REGISTRATION_CREDIT':
      return { description: `${r.count} Valid Registration${plural} × $${Number(r.gkey)}`, status: 'CREDITED', amount: total }
    case 'REGISTRATION_REVERSAL':
      return { description: `${r.count} Rejected Registration${plural} × $${Number(r.gkey)}`, status: 'REJECTED', amount: -total }
    case 'SETTLEMENT_CREDIT':
      return { description: 'Earnings settlement', status: 'CREDITED', amount: total }
    case 'ADJUSTMENT':
      if (r.referenceType === 'DAILY_SETTLEMENT') {
        return { description: 'Late earnings settlement', status: 'CREDITED', amount: total }
      }
      return r.direction === 'DEBIT'
        ? { description: 'Wallet adjustment', status: 'DEBITED', amount: -total }
        : { description: 'Wallet adjustment', status: 'CREDITED', amount: total }
    case 'LEADERBOARD_REWARD':
      return { description: 'Leaderboard reward', status: 'CREDITED', amount: total }
    case 'WITHDRAWAL_RESERVE':
      return { description: 'Withdrawal requested', status: 'PENDING', amount: -total }
    case 'WITHDRAWAL_PAID':
      return { description: 'Withdrawal paid', status: 'PAID', amount: 0 }
    case 'WITHDRAWAL_RELEASE':
      return { description: 'Withdrawal returned to wallet', status: 'RELEASED', amount: total }
    default:
      return {
        description: r.entryType.replace(/_/g, ' ').toLowerCase(),
        status: r.direction === 'DEBIT' ? 'DEBITED' : 'CREDITED',
        amount: r.direction === 'DEBIT' ? -total : total,
      }
  }
}

export async function getPublisherWalletHistory(
  publisherId: string,
  opts: { page: number; limit: number }
): Promise<{ items: WalletHistoryItem[]; total: number }> {
  // gkey: the rate for grouped registration rows, the row's own id for everything else.
  const groups = Prisma.sql`
    SELECT
      MIN("id") AS id,
      "entryType",
      "direction",
      MIN("referenceType") AS "referenceType",
      gkey,
      COUNT(*)::int AS count,
      SUM("amount")::text AS total,
      MIN("note") AS note,
      MAX("createdAt") AS "lastAt"
    FROM (
      SELECT *,
        to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${APP_TIMEZONE}, 'YYYY-MM-DD') AS day,
        CASE WHEN "entryType" IN (${Prisma.join(GROUPED)}) THEN "amount"::text ELSE "id" END AS gkey
      FROM "LedgerTransaction"
      WHERE "accountType" = 'PUBLISHER' AND "accountId" = ${publisherId} AND "direction" <> 'MEMO'
    ) t
    GROUP BY "entryType", "direction", day, gkey
  `
  const [rows, counted] = await Promise.all([
    prisma.$queryRaw<Row[]>`
      SELECT * FROM (${groups}) g
      ORDER BY "lastAt" DESC, id DESC
      LIMIT ${opts.limit} OFFSET ${(opts.page - 1) * opts.limit}
    `,
    prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM (${groups}) g`,
  ])

  const items = rows.map((r) => {
    const grouped = GROUPED.includes(r.entryType)
    return {
      id: r.id,
      entryType: r.entryType,
      ...describe(r),
      registrations: grouped ? r.count : null,
      rate: grouped ? Number(r.gkey) : null,
      note: grouped ? null : r.note,
      at: r.lastAt.toISOString(),
    }
  })
  return { items, total: counted[0]?.n ?? 0 }
}

/** What publishers get: amounts only. Registration counts, rates and the word itself are admin-only. */
export function hideRegistrations({ registrations, rate, ...item }: WalletHistoryItem) {
  if (registrations === null || rate === null) return item
  const credit = item.amount >= 0
  return { ...item, entryType: credit ? 'EARNINGS_CREDIT' : 'EARNINGS_REVERSAL', description: credit ? 'Ad earnings' : 'Ad earnings reversed' }
}
