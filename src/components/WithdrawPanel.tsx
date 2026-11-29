'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle,
  Clock,
  AlertCircle,
  Loader2,
  CalendarClock,
  Info,
  Copy,
  ShieldCheck,
  Landmark,
  Pencil,
  ArrowLeft,
} from 'lucide-react'

type Portal = 'publisher' | 'traffic'

interface Withdrawal {
  id: string
  amount: string
  walletAddress: string
  network: string
  status: string
  note: string | null
  txReference: string | null
  requestedAt: string
}

interface Summary {
  availableBalance: number
  pendingPayment: number
  totalPaid: number
  todayEarnings: number
  minWithdrawal: number
  canWithdraw: boolean
  shortfallToMin: number
}

interface SavedMethods {
  usdt: { walletAddress: string; network: string } | null
  bank: { holderName: string; accountNumberMasked: string; ifsc: string; bankName: string; branch: string } | null
  usdInrRate: number | null
}

const NETWORKS = [
  { value: 'TRC20', label: 'TRC20 (Tron)' },
  { value: 'ERC20', label: 'ERC20 (Ethereum)' },
  { value: 'BEP20', label: 'BEP20 (BSC)' },
]
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/

const usd = (n: number, dp = 2) => `$${n.toFixed(dp)}`
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Bank snapshots store the full account number for the admin; the owner sees it masked. */
function describeDestination(w: Withdrawal) {
  if (w.network !== 'BANK_INR') return { label: `USDT ${w.network}`, detail: w.walletAddress, copy: w.walletAddress }
  const [holder, acct = '', ifsc = '', bank = '', payout = ''] = w.walletAddress.split(' | ')
  const masked = acct.replace(/A\/C (\d+)/, (_, d: string) => `A/C •••• ${d.slice(-4)}`)
  return { label: 'Bank (INR)', detail: [holder, bank, masked, ifsc, payout].filter(Boolean).join(', '), copy: null }
}

export default function WithdrawPanel({ portal, backHref }: { portal: Portal; backHref?: string }) {
  const api = `/api/${portal}`
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [saved, setSaved] = useState<SavedMethods | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [method, setMethod] = useState<'USDT' | 'BANK_INR'>('USDT')
  const [amount, setAmount] = useState('')
  const [walletAddress, setWalletAddress] = useState('')
  const [network, setNetwork] = useState('TRC20')
  const [requesting, setRequesting] = useState(false)
  const [formError, setFormError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Bank details form
  const [editingBank, setEditingBank] = useState(false)
  const [holderName, setHolderName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountConfirm, setAccountConfirm] = useState('')
  const [ifsc, setIfsc] = useState('')
  // Last registry answer, keyed by the code it answered, so status is derived, never stale.
  const [lookup, setLookup] = useState<{ code: string; ok: boolean; bank?: string; branch?: string; msg?: string } | null>(null)
  const [savingBank, setSavingBank] = useState(false)
  const [bankError, setBankError] = useState('')

  const load = useCallback(async () => {
    const [wRes, mRes] = await Promise.all([fetch(`${api}/withdraw`), fetch(`${api}/payout-method`)])
    const [wJson, mJson] = await Promise.all([wRes.json(), mRes.json()])
    if (!wRes.ok || !wJson.success) throw new Error(wJson.error || 'Failed to load withdrawals')
    return {
      withdrawals: (wJson.data || []) as Withdrawal[],
      summary: (wJson.summary ?? null) as Summary | null,
      saved: mRes.ok && mJson.success ? (mJson.data as SavedMethods) : null,
    }
  }, [api])

  const apply = useCallback((d: Awaited<ReturnType<typeof load>>) => {
    setWithdrawals(d.withdrawals)
    setSummary(d.summary)
    setSaved(d.saved)
  }, [])

  useEffect(() => {
    let active = true
    load()
      .then((d) => {
        if (!active) return
        apply(d)
        if (d.saved?.usdt) {
          setWalletAddress(d.saved.usdt.walletAddress)
          setNetwork(d.saved.usdt.network)
        }
      })
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : 'Something went wrong'))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [load, apply])

  // Live IFSC verification once all 11 characters are in
  const ifscFormatOk = IFSC_RE.test(ifsc)
  useEffect(() => {
    if (!ifscFormatOk) return
    let active = true
    fetch(`/api/ifsc/${ifsc}`)
      .then(async (res) => {
        const json = await res.json()
        if (!active) return
        setLookup(
          res.ok && json.success
            ? { code: ifsc, ok: true, bank: json.data.bank, branch: json.data.branch }
            : { code: ifsc, ok: false, msg: json.error || 'Could not verify this IFSC' }
        )
      })
      .catch(() => active && setLookup({ code: ifsc, ok: false, msg: 'Could not verify this IFSC right now' }))
    return () => {
      active = false
    }
  }, [ifsc, ifscFormatOk])

  const current = lookup?.code === ifsc ? lookup : null
  const ifscState: 'idle' | 'checking' | 'ok' | 'error' = !ifscFormatOk
    ? ifsc.length >= 11 ? 'error' : 'idle'
    : !current ? 'checking' : current.ok ? 'ok' : 'error'
  const ifscMsg = !ifscFormatOk ? 'IFSC is 4 letters, then 0, then 6 letters or digits.' : current?.msg ?? ''
  const ifscInfo = current?.ok ? { bank: current.bank ?? '', branch: current.branch ?? '' } : null

  const minW = summary?.minWithdrawal ?? 15
  const available = summary?.availableBalance ?? 0
  const canWithdraw = (summary?.canWithdraw ?? false) && available >= minW
  const progressPct = Math.min(100, Math.round((available / minW) * 100))
  const rate = saved?.usdInrRate ?? null
  const bankReady = !!saved?.bank && !editingBank
  const parsedAmount = parseFloat(amount)
  const inrEstimate = rate && Number.isFinite(parsedAmount) ? parsedAmount * rate : null
  const showBankForm = method === 'BANK_INR' && rate !== null && (!saved?.bank || editingBank)

  const saveBank = async (e: React.FormEvent) => {
    e.preventDefault()
    setBankError('')
    if (accountNumber !== accountConfirm) {
      setBankError('Account numbers do not match.')
      return
    }
    if (ifscState !== 'ok') {
      setBankError('Enter a valid IFSC; we verify it before saving.')
      return
    }
    setSavingBank(true)
    try {
      const res = await fetch(`${api}/payout-method`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ holderName, accountNumber, ifsc }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not save bank details')
      setSaved(json.data)
      setEditingBank(false)
      setAccountNumber('')
      setAccountConfirm('')
    } catch (err: unknown) {
      setBankError(err instanceof Error ? err.message : 'Could not save bank details')
    } finally {
      setSavingBank(false)
    }
  }

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canWithdraw) {
      setFormError(`Available settled balance must be at least ${usd(minW)} to withdraw.`)
      return
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount < minW) {
      setFormError(`Minimum withdrawal amount is ${usd(minW)}.`)
      return
    }
    if (parsedAmount > available) {
      setFormError(`Amount exceeds available settled balance (${usd(available)}).`)
      return
    }
    if (method === 'BANK_INR' && !bankReady) {
      setFormError('Save your bank account details first.')
      return
    }

    setRequesting(true)
    setFormError('')
    setSuccessMsg('')
    try {
      const idempotencyKey = `${portal === 'publisher' ? 'pubw' : 'trw'}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      const body =
        method === 'BANK_INR'
          ? { method: 'BANK_INR', amount: parsedAmount, idempotencyKey }
          : { amount: parsedAmount, walletAddress: walletAddress.trim(), network, idempotencyKey }
      const res = await fetch(`${api}/withdraw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Withdrawal request failed')
      setSuccessMsg('Withdrawal requested and funds reserved for the daily payout.')
      setAmount('')
      apply(await load())
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Error requesting withdrawal')
    } finally {
      setRequesting(false)
    }
  }

  const copyAddress = (addr: string, id: string) => {
    void navigator.clipboard.writeText(addr).then(() => {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1500)
    })
  }

  const submitDisabled = !canWithdraw || requesting || (method === 'BANK_INR' && (!bankReady || !rate))

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">Withdraw funds</h1>
          <p className="mt-1 text-sm text-ink-2">
            Daily payouts processed 12:00 PM to 2:00 PM IST. Minimum {usd(minW)}.
          </p>
        </div>
        {backHref && (
          <Link href={backHref} className="link-arrow text-sm">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to dashboard
          </Link>
        )}
      </div>

      {/* Balances */}
      <dl className="card grid grid-cols-2 divide-rule lg:grid-cols-4 lg:divide-x [&>div:nth-child(n+3)]:border-t [&>div:nth-child(n+3)]:border-rule lg:[&>div:nth-child(n+3)]:border-t-0">
        {[
          { label: 'Available balance', value: usd(available), hint: 'Eligible to withdraw', strong: true },
          { label: 'Pending payment', value: usd(summary?.pendingPayment ?? 0), hint: 'Reserved in requests' },
          { label: 'Total paid', value: usd(summary?.totalPaid ?? 0), hint: 'Completed payouts' },
          { label: "Today's earnings", value: usd(summary?.todayEarnings ?? 0, 4), hint: 'Settles tomorrow (IST)' },
        ].map((s) => (
          <div key={s.label} className="flex flex-col p-4 sm:p-5">
            <dt className="order-1 text-sm text-ink-2">{s.label}</dt>
            <dd className={`order-2 mt-1 font-display text-2xl font-semibold num ${s.strong ? 'text-accent' : 'text-ink'}`}>
              {loading ? <span className="skeleton inline-block h-7 w-24" /> : s.value}
            </dd>
            <dd className="order-3 mt-0.5 text-xs text-muted">{s.hint}</dd>
          </div>
        ))}
      </dl>

      {/* Payout window */}
      <div className="flex flex-col justify-between gap-4 rounded-card border border-rule bg-paper-2 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-ink">Daily payments: 12:00 PM to 2:00 PM IST, every day</p>
            <p className="mt-0.5 text-sm text-ink-2">
              Minimum withdrawal {usd(minW)} USD. Today&apos;s validated earnings become withdrawable the next day. Balances below {usd(minW)} carry forward automatically.
            </p>
          </div>
        </div>
        <div className="w-full shrink-0 sm:w-56">
          <div className="mb-1 flex justify-between text-xs font-medium text-ink-2">
            <span>Progress to {usd(minW)}</span>
            <span className="num">{progressPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-paper-3" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-accent" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Request */}
        <div className="lg:col-span-5">
          <div className="card space-y-5 p-5 sm:p-6 lg:sticky lg:top-6">
            <h2 className="text-lg font-semibold text-ink">Request payout</h2>

            <div role="radiogroup" aria-label="Payout method" className="grid grid-cols-2 gap-1 rounded-btn bg-paper-2 p-1">
              {(['USDT', 'BANK_INR'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  onClick={() => {
                    setMethod(m)
                    setFormError('')
                  }}
                  className={`flex min-h-10 items-center justify-center gap-2 rounded-[4px] text-sm font-semibold transition-colors duration-[var(--dur-hover)] ${
                    method === m ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {m === 'USDT' ? 'USDT' : (<><Landmark className="h-4 w-4" aria-hidden /> Bank (INR)</>)}
                </button>
              ))}
            </div>

            {formError && (
              <p role="alert" className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{formError}</p>
            )}
            {successMsg && (
              <p role="status" className="flex items-center gap-2 rounded-btn border border-success/30 bg-success-subtle p-3 text-sm text-success">
                <CheckCircle className="h-4 w-4 shrink-0" aria-hidden /> {successMsg}
              </p>
            )}

            {/* Bank account: saved summary or the verified form */}
            {method === 'BANK_INR' && rate === null && !loading && (
              <p className="rounded-btn border border-warning/30 bg-warning-subtle p-3 text-sm text-warning">
                INR bank withdrawals are not available yet. Please use USDT for now.
              </p>
            )}
            {method === 'BANK_INR' && bankReady && saved?.bank && (
              <div className="border-y border-rule py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-ink">{saved.bank.holderName}</p>
                    <p className="mt-0.5 text-ink-2">{[saved.bank.bankName, saved.bank.branch].filter(Boolean).join(', ')}</p>
                    <p className="mt-1 text-ink-2 num">
                      A/C {saved.bank.accountNumberMasked} <span className="text-muted">IFSC {saved.bank.ifsc}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBank(true)
                      setHolderName(saved.bank?.holderName ?? '')
                      setIfsc(saved.bank?.ifsc ?? '')
                    }}
                    className="btn btn-secondary btn-sm shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                  </button>
                </div>
              </div>
            )}

            {showBankForm && (
              <form onSubmit={saveBank} className="space-y-4 border-y border-rule py-4" noValidate>
                <p className="text-sm font-semibold text-ink">{saved?.bank ? 'Update bank account' : 'Add bank account'}</p>
                {bankError && <p role="alert" className="text-sm text-error">{bankError}</p>}
                <div>
                  <label htmlFor={`${portal}-holder`} className="label">Account holder name</label>
                  <input id={`${portal}-holder`} className="field" autoComplete="name" value={holderName} onChange={(e) => setHolderName(e.target.value)} placeholder="As printed on your passbook" required />
                </div>
                <div>
                  <label htmlFor={`${portal}-acct`} className="label">Account number</label>
                  <input id={`${portal}-acct`} className="field num" inputMode="numeric" autoComplete="off" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 18))} placeholder="9 to 18 digits" required />
                </div>
                <div>
                  <label htmlFor={`${portal}-acct2`} className="label">Confirm account number</label>
                  <input
                    id={`${portal}-acct2`}
                    className="field num"
                    inputMode="numeric"
                    autoComplete="off"
                    value={accountConfirm}
                    onChange={(e) => setAccountConfirm(e.target.value.replace(/\D/g, '').slice(0, 18))}
                    onPaste={(e) => e.preventDefault()}
                    aria-invalid={accountConfirm.length > 0 && accountConfirm !== accountNumber}
                    required
                  />
                  {accountConfirm.length > 0 && accountConfirm !== accountNumber && <p className="hint mt-1 text-error">Account numbers do not match.</p>}
                </div>
                <div>
                  <label htmlFor={`${portal}-ifsc`} className="label">IFSC code</label>
                  <input
                    id={`${portal}-ifsc`}
                    className="field uppercase num"
                    autoComplete="off"
                    maxLength={11}
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
                    placeholder="e.g. SBIN0001234"
                    aria-invalid={ifscState === 'error'}
                    aria-describedby={`${portal}-ifsc-hint`}
                    required
                  />
                  <p id={`${portal}-ifsc-hint`} className="hint mt-1" aria-live="polite">
                    {ifscState === 'checking' && 'Verifying IFSC…'}
                    {ifscState === 'ok' && ifscInfo && (
                      <span className="text-success">{[ifscInfo.bank, ifscInfo.branch].filter(Boolean).join(', ')}</span>
                    )}
                    {ifscState === 'error' && <span className="text-error">{ifscMsg}</span>}
                    {ifscState === 'idle' && 'Printed on your cheque book or passbook. We verify it with the RBI bank register.'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="submit" disabled={savingBank} className="btn btn-primary flex-1">
                    {savingBank ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Saving…</> : 'Save bank details'}
                  </button>
                  {saved?.bank && (
                    <button type="button" className="btn btn-secondary" onClick={() => setEditingBank(false)}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}

            <form onSubmit={handleWithdraw} className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor={`${portal}-amount`} className="label mb-0">Amount (USD)</label>
                  {canWithdraw && (
                    <button type="button" onClick={() => setAmount(available.toFixed(2))} className="text-sm font-semibold text-accent hover:underline">
                      Max ({usd(available)})
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden>$</span>
                  <input
                    id={`${portal}-amount`}
                    type="number"
                    required
                    min={minW}
                    max={available > 0 ? available : undefined}
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    disabled={!canWithdraw || requesting}
                    className="field num pl-7"
                    placeholder={minW.toFixed(2)}
                  />
                </div>
                <p className="hint mt-1.5">
                  Minimum {usd(minW)}. Available {usd(available)}.
                  {method === 'BANK_INR' && rate && (
                    <> You receive {inrEstimate ? <strong className="text-ink num">{inr(inrEstimate)}</strong> : 'INR'} at ₹{rate}/USD.</>
                  )}
                </p>
              </div>

              {method === 'USDT' && (
                <>
                  <fieldset>
                    <legend className="label">Network</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {NETWORKS.map((n) => (
                        <button
                          key={n.value}
                          type="button"
                          aria-pressed={network === n.value}
                          onClick={() => setNetwork(n.value)}
                          className={`min-h-10 rounded-btn border text-sm font-semibold transition-colors duration-[var(--dur-hover)] ${
                            network === n.value ? 'border-accent bg-accent-subtle text-ink' : 'border-rule text-ink-2 hover:border-rule-strong'
                          }`}
                        >
                          {n.value}
                        </button>
                      ))}
                    </div>
                    <p className="hint mt-1.5">{NETWORKS.find((n) => n.value === network)?.label}</p>
                  </fieldset>
                  <div>
                    <label htmlFor={`${portal}-wallet`} className="label">USDT wallet address</label>
                    <input
                      id={`${portal}-wallet`}
                      type="text"
                      required
                      value={walletAddress}
                      onChange={(e) => setWalletAddress(e.target.value)}
                      disabled={!canWithdraw || requesting}
                      className="field font-mono text-sm"
                      placeholder={network === 'TRC20' ? 'T...' : '0x...'}
                    />
                    <p className="hint mt-1.5">{saved?.usdt ? 'Your saved wallet is filled in.' : 'We remember this wallet for your next withdrawal.'}</p>
                  </div>
                </>
              )}

              <p className="flex items-start gap-2 rounded-btn bg-paper-2 p-3 text-sm text-ink-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                {canWithdraw
                  ? 'Funds are reserved immediately on submission and processed in the daily 12:00 PM to 2:00 PM IST payout batch after admin approval.'
                  : `You need at least ${usd(minW)} in settled available balance to submit a withdrawal.`}
              </p>

              <button type="submit" disabled={submitDisabled} className="btn btn-primary btn-lg w-full">
                {requesting ? (
                  <><Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Reserving…</>
                ) : !canWithdraw ? (
                  <>Need {usd(summary?.shortfallToMin ?? minW)} more</>
                ) : (
                  'Submit request'
                )}
              </button>
            </form>
          </div>
        </div>

        {/* History */}
        <div className="lg:col-span-7">
          <div className="card p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-ink">Payment history</h2>
            <div className="mt-4">
              {error ? (
                <p role="alert" className="rounded-btn border border-error/30 bg-error-subtle p-4 text-sm text-error">{error}</p>
              ) : loading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="skeleton h-20 rounded-card" />
                  ))}
                </div>
              ) : withdrawals.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="font-medium text-ink">No withdrawal requests yet</p>
                  <p className="mt-1 text-sm text-ink-2">Your payouts appear here once you request one.</p>
                </div>
              ) : (
                <ul className="divide-y divide-rule border-y border-rule">
                  {withdrawals.map((w) => {
                    const dest = describeDestination(w)
                    return (
                      <li key={w.id} className="space-y-1.5 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-display text-lg font-semibold text-ink num">{usd(Number(w.amount))}</span>
                            <span className="badge">{dest.label}</span>
                          </div>
                          <WithdrawalStatus status={w.status} />
                        </div>
                        <div className="flex items-center gap-2">
                          <p className={`min-w-0 flex-1 truncate text-sm text-ink-2 ${dest.copy ? 'font-mono' : ''}`}>{dest.detail}</p>
                          {dest.copy && (
                            <button
                              type="button"
                              onClick={() => copyAddress(dest.copy!, w.id)}
                              className="shrink-0 rounded-btn p-1.5 text-muted transition-colors hover:bg-paper-2 hover:text-ink"
                              aria-label="Copy wallet address"
                            >
                              {copiedId === w.id ? <CheckCircle className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                          <span>
                            Requested{' '}
                            {new Date(w.requestedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}
                          </span>
                          {w.txReference && <span className="badge badge-success font-mono">TxRef {w.txReference}</span>}
                          {w.note && <span className="text-ink-2">{w.note}</span>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WithdrawalStatus({ status }: { status: string }) {
  const map: Record<string, { cls: string; icon: React.ReactNode; text: string }> = {
    PENDING: { cls: 'badge-warning', icon: <Clock className="h-3 w-3" />, text: 'Pending' },
    APPROVED: { cls: 'badge-info', icon: <ShieldCheck className="h-3 w-3" />, text: 'Approved' },
    PROCESSING: { cls: 'badge-info', icon: <Loader2 className="h-3 w-3 animate-spin" />, text: 'Processing' },
    PAID: { cls: 'badge-success', icon: <CheckCircle className="h-3 w-3" />, text: 'Paid' },
    REJECTED: { cls: 'badge-error', icon: <AlertCircle className="h-3 w-3" />, text: 'Rejected (refunded)' },
  }
  const s = map[status] ?? { cls: 'badge-warning', icon: <AlertCircle className="h-3 w-3" />, text: status }
  return (
    <span className={`badge ${s.cls}`}>
      {s.icon}
      {s.text}
    </span>
  )
}
