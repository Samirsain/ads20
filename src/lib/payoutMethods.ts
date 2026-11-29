import { z } from 'zod'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { unauthorizedResponse } from '@/lib/apiAuth'
import { toMicros, microsToNumber } from '@/lib/money'
import { withdrawalSchema } from '@/lib/validators'
import { createWithdrawalRequest, WithdrawalError } from '@/lib/withdrawals'

export type PayoutAccountType = 'PUBLISHER' | 'TRAFFIC'

export const USD_INR_RATE_KEY = 'usd_inr_rate'

// RBI IFSC format: 4-letter bank code, a reserved 0, then a 6-character branch code.
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/

export const bankDetailsSchema = z.object({
  holderName: z
    .string()
    .trim()
    .min(2, 'Enter the account holder name as printed on your passbook')
    .max(100, 'Name is too long')
    .regex(/^[A-Za-z][A-Za-z .'-]*$/, 'Use letters, spaces, dots, apostrophes or hyphens only'),
  accountNumber: z.string().trim().regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits'),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .regex(IFSC_RE, 'IFSC is 11 characters: 4 letters, then 0, then 6 letters or digits (for example SBIN0001234)'),
})

export const bankWithdrawalSchema = z.object({
  method: z.literal('BANK_INR'),
  amount: z.number().finite('Invalid amount').positive('Amount must be positive').min(15, 'Minimum withdrawal is $15.00'),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
})

export class IfscError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

export interface IfscInfo {
  ifsc: string
  bank: string
  branch: string
  city: string
  state: string
}

/** Verifies an IFSC against Razorpay's open IFSC registry (built from RBI's published list). */
export async function lookupIfsc(code: string): Promise<IfscInfo> {
  const ifsc = code.trim().toUpperCase()
  if (!IFSC_RE.test(ifsc)) throw new IfscError('Invalid IFSC format', 400)
  let res: Response
  try {
    // no-store: Next's data cache mishandles the registry's 404, turning "not found" into a fetch failure.
    res = await fetch(`https://ifsc.razorpay.com/${ifsc}`, {
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })
  } catch {
    throw new IfscError('Could not verify the IFSC right now. Please try again in a minute.', 503)
  }
  if (res.status === 404) throw new IfscError('IFSC not found. Check the code on your cheque book or passbook.', 400)
  if (!res.ok) throw new IfscError('Could not verify the IFSC right now. Please try again in a minute.', 503)
  const d = (await res.json()) as Record<string, unknown>
  return {
    ifsc,
    bank: String(d.BANK ?? ''),
    branch: String(d.BRANCH ?? ''),
    city: String(d.CITY ?? ''),
    state: String(d.STATE ?? ''),
  }
}

/** Admin-set conversion rate (Admin > Settings). Null when INR payouts are not configured. */
export async function getUsdInrRate(): Promise<number | null> {
  const row = await prisma.globalConfig.findUnique({ where: { key: USD_INR_RATE_KEY } })
  const n = Number(row?.value)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Exact USD -> INR on scaled integers (4 dp in, half-up to 2 dp out). */
export function usdToInr(usd: number, rate: number): number {
  const inrMicros = (toMicros(usd.toFixed(2)) * toMicros(rate.toFixed(4)) + 5000n) / 10000n
  return microsToNumber(inrMicros, 2)
}

export const maskAccount = (n: string) => `•••• ${n.slice(-4)}`

const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * The immutable payout instruction stored on the withdrawal (walletAddress column, network BANK_INR).
 * Fields are separated by " | " so the admin view can lay them out; none of them can contain "|".
 */
export function bankSnapshot(
  b: { holderName: string; accountNumber: string; ifsc: string; bankName: string; branch: string },
  usd: number,
  rate: number
) {
  const bank = [b.bankName, b.branch].filter(Boolean).join(', ').replaceAll('|', '/')
  return `${b.holderName} | A/C ${b.accountNumber} | IFSC ${b.ifsc} | ${bank} | INR ${inr(usdToInr(usd, rate))} @ ${rate}/USD`
}

/** Saved methods for the account owner. The account number is masked; only admins see it in full. */
export async function getSavedPayoutMethods(accountType: PayoutAccountType, accountId: string) {
  const [rows, rate] = await Promise.all([
    prisma.payoutMethod.findMany({ where: { accountType, accountId } }),
    getUsdInrRate(),
  ])
  const usdt = rows.find((r) => r.kind === 'USDT')
  const bank = rows.find((r) => r.kind === 'BANK_INR')
  return {
    usdt: usdt?.walletAddress ? { walletAddress: usdt.walletAddress, network: usdt.network ?? 'TRC20' } : null,
    bank: bank?.accountNumber
      ? {
          holderName: bank.holderName ?? '',
          accountNumberMasked: maskAccount(bank.accountNumber),
          ifsc: bank.ifsc ?? '',
          bankName: bank.bankName ?? '',
          branch: bank.branch ?? '',
        }
      : null,
    usdInrRate: rate,
  }
}

export async function saveBankDetails(accountType: PayoutAccountType, accountId: string, input: unknown) {
  const parsed = bankDetailsSchema.safeParse(input)
  if (!parsed.success) throw new IfscError(parsed.error.issues[0].message, 400)
  const info = await lookupIfsc(parsed.data.ifsc)
  const data = {
    holderName: parsed.data.holderName,
    accountNumber: parsed.data.accountNumber,
    ifsc: info.ifsc,
    bankName: info.bank,
    branch: info.branch,
  }
  await prisma.payoutMethod.upsert({
    where: { accountType_accountId_kind: { accountType, accountId, kind: 'BANK_INR' } },
    update: data,
    create: { accountType, accountId, kind: 'BANK_INR', ...data },
  })
}

type AccountResolver = (request: NextRequest) => { accountType: PayoutAccountType; accountId: string } | null

/** GET/PUT handlers for /api/{publisher,traffic}/payout-method, shared so both portals behave the same. */
export function payoutMethodRoutes(resolve: AccountResolver) {
  return {
    async GET(request: NextRequest) {
      const account = resolve(request)
      if (!account) return unauthorizedResponse()
      try {
        return NextResponse.json({ success: true, data: await getSavedPayoutMethods(account.accountType, account.accountId) })
      } catch (error) {
        console.error('[payout-method GET]', error)
        return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
      }
    },
    async PUT(request: NextRequest) {
      const account = resolve(request)
      if (!account) return unauthorizedResponse()
      try {
        await saveBankDetails(account.accountType, account.accountId, await request.json().catch(() => null))
        return NextResponse.json({ success: true, data: await getSavedPayoutMethods(account.accountType, account.accountId) })
      } catch (error) {
        if (error instanceof IfscError) return NextResponse.json({ success: false, error: error.message }, { status: error.status })
        console.error('[payout-method PUT]', error)
        return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
      }
    },
  }
}

/**
 * One entry point for both portals. BANK_INR uses the saved, IFSC-verified bank account and the
 * admin rate; anything else is the existing USDT request, whose wallet is then remembered.
 */
export async function requestWithdrawal(accountType: PayoutAccountType, accountId: string, body: unknown) {
  if ((body as { method?: string } | null)?.method === 'BANK_INR') {
    const r = bankWithdrawalSchema.safeParse(body)
    if (!r.success) throw new WithdrawalError(r.error.issues[0].message, 400)
    const [bank, rate] = await Promise.all([
      prisma.payoutMethod.findUnique({
        where: { accountType_accountId_kind: { accountType, accountId, kind: 'BANK_INR' } },
      }),
      getUsdInrRate(),
    ])
    if (!rate) throw new WithdrawalError('INR bank withdrawals are not available yet. Please use USDT for now.', 400)
    if (!bank?.accountNumber || !bank.holderName || !bank.ifsc) {
      throw new WithdrawalError('Save your bank account details before requesting an INR withdrawal.', 400)
    }
    return createWithdrawalRequest({
      accountType,
      accountId,
      amount: r.data.amount,
      walletAddress: bankSnapshot(
        { holderName: bank.holderName, accountNumber: bank.accountNumber, ifsc: bank.ifsc, bankName: bank.bankName ?? '', branch: bank.branch ?? '' },
        r.data.amount,
        rate
      ),
      network: 'BANK_INR',
      idempotencyKey: r.data.idempotencyKey,
    })
  }

  const r = withdrawalSchema.safeParse(body)
  if (!r.success) throw new WithdrawalError(r.error.issues[0].message, 400)
  const created = await createWithdrawalRequest({ accountType, accountId, ...r.data })
  // Remember the wallet so the next request is prefilled. Best effort: the money is already
  // reserved, so a failure here must not turn a successful request into an error the client retries.
  try {
    await prisma.payoutMethod.upsert({
      where: { accountType_accountId_kind: { accountType, accountId, kind: 'USDT' } },
      update: { walletAddress: r.data.walletAddress, network: r.data.network },
      create: { accountType, accountId, kind: 'USDT', walletAddress: r.data.walletAddress, network: r.data.network },
    })
  } catch (error) {
    console.error('[payoutMethods] could not remember USDT wallet', error)
  }
  return created
}
