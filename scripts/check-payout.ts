// Self-check for INR bank payouts (money path). Run: npx tsx scripts/check-payout.ts
// Pass --live to also verify one real IFSC against the Razorpay registry.
import assert from 'node:assert/strict'
import { IFSC_RE, bankDetailsSchema, bankSnapshot, lookupIfsc, maskAccount, usdToInr } from '../src/lib/payoutMethods'

// IFSC: 4 letters, a literal 0, 6 alphanumerics (RBI format)
assert.ok(IFSC_RE.test('SBIN0001234'))
assert.ok(IFSC_RE.test('HDFC0CAGSBK'))
assert.ok(!IFSC_RE.test('SBIN1001234'), '5th char must be 0')
assert.ok(!IFSC_RE.test('SBI00001234'), 'bank code is 4 letters')
assert.ok(!IFSC_RE.test('SBIN000123'), '11 characters')

// Schema trims, upper-cases IFSC, rejects bad account numbers and names
const ok = bankDetailsSchema.safeParse({ holderName: ' Example Name ', accountNumber: '000123456789', ifsc: 'sbin0001234' })
assert.ok(ok.success && ok.data.ifsc === 'SBIN0001234' && ok.data.holderName === 'Example Name')
assert.ok(!bankDetailsSchema.safeParse({ holderName: 'A|B', accountNumber: '000123456789', ifsc: 'SBIN0001234' }).success)
assert.ok(!bankDetailsSchema.safeParse({ holderName: 'Example', accountNumber: '12345678', ifsc: 'SBIN0001234' }).success, '9+ digits')
assert.ok(!bankDetailsSchema.safeParse({ holderName: 'Example', accountNumber: '1234567890123456789', ifsc: 'SBIN0001234' }).success, '18 digits max')

// Exact conversion, half-up to paise
assert.equal(usdToInr(15, 84.5), 1267.5)
assert.equal(usdToInr(15.55, 83.3333), 1295.83) // 1295.832...
assert.equal(usdToInr(100, 84.4567), 8445.67)
assert.equal(usdToInr(0.01, 84.5), 0.85) // 0.845 -> 0.85

assert.equal(maskAccount('000123456789'), '•••• 6789')

const snap = bankSnapshot({ holderName: 'Example Name', accountNumber: '000123456789', ifsc: 'SBIN0001234', bankName: 'State Bank of India', branch: 'Main' }, 15, 84.5)
assert.equal(snap, 'Example Name | A/C 000123456789 | IFSC SBIN0001234 | State Bank of India, Main | INR 1,267.50 @ 84.5/USD')
assert.equal(snap.split(' | ').length, 5, 'admin view splits on " | "')

void (async () => {
  if (process.argv.includes('--live')) {
    const info = await lookupIfsc('SBIN0000001')
    assert.match(info.bank, /State Bank of India/i)
    await assert.rejects(lookupIfsc('ZZZZ0000000'), /not found/i)
    console.log('live IFSC lookup ok:', info.bank, '/', info.branch)
  }
  console.log('check-payout: all assertions passed')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
