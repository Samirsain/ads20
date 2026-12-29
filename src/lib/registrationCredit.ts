import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { PAISAX_OFFER } from '@/lib/paisaxOffer'

// Registration earnings go straight into the publisher's existing walletBalance the moment a
// valid registration is accepted (owner decision 2026-12-21). Every balance change writes one
// LedgerTransaction in the same database transaction, so wallet and history always agree.
//
// A registration's money state is derived from its row:
//   isValid && (creditedAt || settlementId)  -> money is in the wallet
//   !isValid                                 -> rejected, money (if any) was reversed
// State changes are guarded by updateMany on the expected isValid value, so two admins (or a retry)
// can never move the same registration's money twice.

type Tx = Prisma.TransactionClient

export const DEFAULT_REGISTRATION_RATE = '0.10'

/** USD earned per valid registration for this publisher: own rate, else the global pub_earn_amount. */
export async function getRegistrationRate(tx: Tx, publisherId: string): Promise<Prisma.Decimal> {
  const [pub, config] = await Promise.all([
    tx.publisher.findUnique({ where: { id: publisherId }, select: { registrationRate: true } }),
    tx.globalConfig.findUnique({ where: { key: 'pub_earn_amount' } }),
  ])
  if (pub?.registrationRate != null) return pub.registrationRate
  const global = Number(config?.value)
  return new Prisma.Decimal(Number.isFinite(global) && global >= 0 ? config!.value : DEFAULT_REGISTRATION_RATE)
}

async function ledgerSeq(tx: Tx, conversionId: string, entryType: string): Promise<number> {
  return tx.ledgerTransaction.count({
    where: { referenceType: 'CONVERSION', referenceId: conversionId, entryType },
  })
}

/** Credits one registration's amount to its publisher's wallet. Call inside the tx that created or re-validated it. */
export async function creditRegistrationInTx(
  tx: Tx,
  conv: { id: string; publisherId: string; amount: Prisma.Decimal },
  opts: { actorAdminId?: string | null; note?: string } = {}
) {
  const seq = await ledgerSeq(tx, conv.id, 'REGISTRATION_CREDIT')
  const pub = await tx.publisher.update({
    where: { id: conv.publisherId },
    data: { walletBalance: { increment: conv.amount } },
    select: { walletBalance: true, reservedBalance: true },
  })
  await tx.conversion.update({
    where: { id: conv.id },
    data: { creditedAt: new Date(), status: 'CREDITED' },
  })
  return tx.ledgerTransaction.create({
    data: {
      accountType: 'PUBLISHER',
      accountId: conv.publisherId,
      entryType: 'REGISTRATION_CREDIT',
      direction: 'CREDIT',
      amount: conv.amount,
      balanceAfter: pub.walletBalance,
      reservedAfter: pub.reservedBalance,
      referenceType: 'CONVERSION',
      referenceId: conv.id,
      idempotencyKey: `reg:credit:${conv.id}:${seq}`,
      actorAdminId: opts.actorAdminId ?? null,
      note: opts.note ?? 'Valid registration credited',
    },
  })
}

export class RegistrationStateError extends Error {}

/** Admin reject (valid=false) or re-approve (valid=true) of one registration, moving its money once. */
export async function setRegistrationValidity(opts: {
  conversionId: string
  valid: boolean
  admin: { adminId: string; email?: string | null }
  reason: string
  offerKey?: typeof PAISAX_OFFER
}) {
  return prisma.$transaction(async (tx) => {
    const conv = await tx.conversion.findUnique({
      where: { id: opts.conversionId },
      select: {
        id: true, publisherId: true, amount: true, isValid: true,
        creditedAt: true, settlementId: true, campaignId: true, offerKey: true, status: true,
      },
    })
    if (!conv) throw new RegistrationStateError('Registration not found')
    if (conv.campaignId) throw new RegistrationStateError('Campaign earnings are not registrations')
    if (conv.offerKey !== (opts.offerKey ?? null)) {
      throw new RegistrationStateError('Open the offer dashboard to review this registration')
    }
    const offer = opts.offerKey === PAISAX_OFFER
    const nextStatus = opts.valid ? 'CREDITED' : 'REJECTED'

    // Claim the transition first: only one caller can flip isValid.
    const claimed = await tx.conversion.updateMany({
      where: { id: conv.id, ...(offer ? { status: { equals: conv.status, not: nextStatus } } : { isValid: !opts.valid }) },
      data: {
        isValid: opts.valid, status: nextStatus,
        ...(offer && { reviewedAt: new Date(), rejectionReason: opts.valid ? null : opts.reason }),
      },
    })
    if (claimed.count === 0) {
      throw new RegistrationStateError(opts.valid ? 'Already approved' : 'Already rejected')
    }

    let ledgerId: string | null = null
    if (opts.valid) {
      const entry = await creditRegistrationInTx(tx, conv, {
        actorAdminId: opts.admin.adminId,
        note: `Registration re-approved by admin: ${opts.reason}`,
      })
      ledgerId = entry.id
    } else if ((!offer || conv.status === 'CREDITED') && (conv.creditedAt || conv.settlementId)) {
      const seq = await ledgerSeq(tx, conv.id, 'REGISTRATION_REVERSAL')
      const pub = await tx.publisher.update({
        where: { id: conv.publisherId },
        data: { walletBalance: { decrement: conv.amount } },
        select: { walletBalance: true, reservedBalance: true },
      })
      const entry = await tx.ledgerTransaction.create({
        data: {
          accountType: 'PUBLISHER',
          accountId: conv.publisherId,
          entryType: 'REGISTRATION_REVERSAL',
          direction: 'DEBIT',
          amount: conv.amount,
          balanceAfter: pub.walletBalance,
          reservedAfter: pub.reservedBalance,
          referenceType: 'CONVERSION',
          referenceId: conv.id,
          idempotencyKey: `reg:reverse:${conv.id}:${seq}`,
          actorAdminId: opts.admin.adminId,
          note: `Registration rejected by admin: ${opts.reason}`,
        },
      })
      ledgerId = entry.id
    }
    // A valid registration that was never credited (old next-day row not yet settled) just
    // drops out of settlement: no money moved, nothing to reverse.

    await tx.adminAuditLog.create({
      data: {
        actorAdminId: opts.admin.adminId,
        actorEmail: opts.admin.email ?? null,
        action: opts.valid ? 'REGISTRATION_APPROVE' : 'REGISTRATION_REJECT',
        targetType: 'CONVERSION',
        targetId: conv.id,
        affectedCount: 1,
        reason: opts.reason,
        metadata: { publisherId: conv.publisherId, amount: conv.amount.toString(), ledgerId },
      },
    })
    return { ledgerId }
  })
}

export const MAX_ADJUSTMENT_USD = 10000

/** Audited manual credit (amount > 0) or debit (amount < 0) to correct a publisher wallet. */
export async function adjustPublisherWallet(opts: {
  publisherId: string
  amount: Prisma.Decimal
  note: string
  requestKey: string
  admin: { adminId: string; email?: string | null }
}) {
  const idempotencyKey = `adjust:${opts.requestKey}`
  try {
    return await prisma.$transaction(async (tx) => {
      const credit = opts.amount.gt(0)
      const abs = opts.amount.abs()
      const pub = await tx.publisher.update({
        where: { id: opts.publisherId },
        data: { walletBalance: credit ? { increment: abs } : { decrement: abs } },
        select: { walletBalance: true, reservedBalance: true },
      })
      const entry = await tx.ledgerTransaction.create({
        data: {
          accountType: 'PUBLISHER',
          accountId: opts.publisherId,
          entryType: 'ADJUSTMENT',
          direction: credit ? 'CREDIT' : 'DEBIT',
          amount: abs,
          balanceAfter: pub.walletBalance,
          reservedAfter: pub.reservedBalance,
          referenceType: 'ADMIN_ADJUSTMENT',
          referenceId: opts.requestKey,
          idempotencyKey,
          actorAdminId: opts.admin.adminId,
          note: opts.note,
        },
      })
      await tx.adminAuditLog.create({
        data: {
          actorAdminId: opts.admin.adminId,
          actorEmail: opts.admin.email ?? null,
          action: 'WALLET_ADJUSTMENT',
          targetType: 'PUBLISHER',
          targetId: opts.publisherId,
          affectedCount: 1,
          reason: opts.note,
          metadata: { amount: opts.amount.toString(), ledgerId: entry.id, balanceAfter: pub.walletBalance.toString() },
        },
      })
      return { entry, duplicate: false }
    })
  } catch (error) {
    // Same request retried: the first one already applied.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const entry = await prisma.ledgerTransaction.findUnique({ where: { idempotencyKey } })
      if (entry) return { entry, duplicate: true }
    }
    throw error
  }
}
