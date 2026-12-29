'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import type { PaisaXOfferCounts, paisaxOfferReport, paisaxOfferReview } from '@/lib/paisaxOfferReport'

type Report = Awaited<ReturnType<typeof paisaxOfferReport>>
type Review = Awaited<ReturnType<typeof paisaxOfferReview>>
type Payload = { report: Report; review?: Review; trafficShare?: number; trackingUrl?: string | null }
type Period = 'today' | 'week' | 'month'

const number = new Intl.NumberFormat('en-IN')
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })
const periodOptions = [
  ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'Last 30 days'],
] as const
const statusLabel = { PENDING: 'Pending', CREDITED: 'Approved', REJECTED: 'Rejected' }
const statusClass = { PENDING: 'badge-warning', CREDITED: 'badge-success', REJECTED: 'badge-error' }

function CountsTable({ heading, firstLabel, rows }: {
  heading: string
  firstLabel: string
  rows: (PaisaXOfferCounts & { key: string; label: string })[]
}) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-ink">{heading}</h2>
      <div role="region" aria-label={heading} tabIndex={0} className="card overflow-x-auto">
        <table className="table min-w-[32rem]">
          <thead>
            <tr>
              <th scope="col">{firstLabel}</th>
              <th scope="col" className="num">Clicks</th>
              <th scope="col" className="num">Leads</th>
              <th scope="col" className="num">Pending</th>
              <th scope="col" className="num">Approved</th>
              <th scope="col" className="num">Rejected</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6}>No activity for this period.</td></tr>}
            {rows.map(row => (
              <tr key={row.key}>
                <td className="font-medium">{row.label}</td>
                {[row.clicks, row.leads, row.pending, row.approved, row.rejected].map((value, i) => (
                  <td key={i} className="num">{number.format(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function TrackingLink({ url }: { url: string | null | undefined }) {
  const [subId, setSubId] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const valid = subId === '' || /^[A-Za-z0-9._:-]{1,80}$/.test(subId)
  const link = url ? `${url}${subId && valid ? `?sub_id=${encodeURIComponent(subId)}` : ''}` : ''
  if (!url) return <p className="hint" role="status">Your offer tracking link is unavailable.</p>

  return (
    <section className="card grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:p-5">
      <div className="min-w-0">
        <label className="label" htmlFor="paisax-tracking-link">Your PaisaX tracking link</label>
        <div className="flex flex-wrap gap-2 sm:flex-nowrap">
          <input id="paisax-tracking-link" className="field min-w-0 flex-1 font-mono" value={link} readOnly onFocus={event => event.currentTarget.select()} />
          <button type="button" disabled={!valid} className="btn btn-primary shrink-0" onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
              setCopyMessage('Tracking link copied.')
            } catch {
              setCopyMessage('Select the link and copy it from the field.')
            }
          }}>
            {copyMessage === 'Tracking link copied.' ? <Check size={16} /> : <Copy size={16} />}
            Copy link
          </button>
        </div>
        <p className="hint mt-2" role="status">{copyMessage || 'Share this link to send visitors to PaisaX registration.'}</p>
      </div>
      <div>
        <label className="label" htmlFor="paisax-subid">Sub ID <span className="text-ink-2">(optional)</span></label>
        <input id="paisax-subid" className="field" maxLength={80} aria-invalid={!valid}
          value={subId} onChange={event => { setSubId(event.target.value); setCopyMessage('') }}
          placeholder="e.g. telegram" />
        {!valid && <p className="hint mt-2">Use letters, digits, dots, colons, dashes or underscores.</p>}
      </div>
    </section>
  )
}

function TrafficShare({ endpoint, live, onSaved }: { endpoint: string; live: number; onSaved: () => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const value = draft ?? String(live)
  const valid = /^\d{1,3}$/.test(value) && Number(value) <= 100

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!valid || saving) return
    setSaving(true)
    setMessage('')
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ percent: Number(value) }),
      })
      const reply = await response.json().catch(() => null)
      if (!response.ok) throw new Error(reply?.error || 'Could not save the traffic share.')
      setMessage(`Saved. PaisaX now gets ${Number(value)}% of new visitors.`)
      onSaved()
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'Could not save the traffic share.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card p-4 sm:p-5" onSubmit={save}>
      <label className="label" htmlFor="paisax-share">Traffic to PaisaX (%)</label>
      <div className="flex gap-2">
        <input id="paisax-share" className="field num max-w-28" type="number" inputMode="numeric" min={0} max={100} step={1} required
          aria-invalid={!valid} aria-describedby="paisax-share-hint" value={value}
          onChange={event => { setDraft(event.target.value); setMessage('') }} />
        <button type="submit" className="btn btn-primary shrink-0" disabled={!valid || saving || Number(value) === live}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      <p id="paisax-share-hint" className="hint mt-2">
        {live > 0 ? `Now ${live}% PaisaX, ${100 - live}% PaisaWin.` : 'Now off. All of this traffic goes to PaisaWin.'} Applies to publisher links that use the default landing page. A visitor stays on the same site for 7 days, so a change reaches new visitors first.
      </p>
      {message && <p role="status" className="mt-2 text-sm font-medium text-ink">{message}</p>}
    </form>
  )
}

export default function PaisaXOfferDashboard({ admin = false }: { admin?: boolean }) {
  const [period, setPeriod] = useState<Period>(admin ? 'month' : 'week')
  const [through, setThrough] = useState('')
  const [page, setPage] = useState(1)
  const [publisher, setPublisher] = useState('')
  const [status, setStatus] = useState('')
  const [data, setData] = useState<Payload | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [rejectId, setRejectId] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const endpoint = admin ? '/api/admin/offers/paisax' : '/api/publisher/offers/paisax'

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ period })
    if (admin) {
      params.set('page', String(page))
      if (through) params.set('through', through)
      if (publisher) params.set('publisher', publisher)
      if (status) params.set('status', status)
    }
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const response = await fetch(`${endpoint}?${params}`, { cache: 'no-store', signal: controller.signal })
        if (response.status === 401) throw new Error('Sign in again to view this offer.')
        if (!response.ok) throw new Error('Could not load offer data. Try refreshing.')
        setData(await response.json() as Payload)
        setError('')
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load offer data.')
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 15_000)
      }
    }
    void load()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [admin, endpoint, page, period, through, publisher, refresh, status])

  async function decide(id: string, action: 'approve' | 'reject') {
    if (saving) return
    setSaving(true)
    setFeedback('')
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, ...(action === 'reject' ? { reason } : {}) }),
      })
      const reply = await response.json().catch(() => null)
      if (!response.ok) throw new Error(reply?.error || 'Could not save the decision.')
      setFeedback(action === 'approve' ? 'Lead approved.' : 'Lead rejected.')
      setRejectId('')
      setReason('')
      setRefresh(value => value + 1)
    } catch (failure) {
      setFeedback(failure instanceof Error ? failure.message : 'Could not save the decision.')
    } finally {
      setSaving(false)
    }
  }

  const totals = data?.report.totals
  const review = data?.review
  const metrics = totals ? [
    ['Total clicks', number.format(totals.clicks)],
    [admin ? 'Total registrations' : 'Total leads', number.format(totals.leads)],
    ['Pending', number.format(totals.pending)],
    ['Approved', number.format(totals.approved)],
    ['Rejected', number.format(totals.rejected)],
    ['Conversion rate', `${totals.cr.toFixed(2)}%`],
    ['Earnings per click', money.format(totals.epc)],
  ] : []

  function submitRejection(event: FormEvent) {
    event.preventDefault()
    if (reason.trim()) void decide(rejectId, 'reject')
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">PaisaX.in</h1>
          <p className="mt-1 text-sm text-ink-2">Registration offer · CPL · Advertiser PaisaX.in</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {admin && <div>
            <label className="label" htmlFor="paisax-through">Period ending</label>
            <input id="paisax-through" type="date" className="field" value={through || data?.report.range.through || ''} onChange={event => {
              setThrough(event.target.value); setPage(1); setPublisher('')
            }} />
          </div>}
          <div>
            <label className="label" htmlFor="paisax-period">Report period</label>
            <select id="paisax-period" className="field" value={period} onChange={event => {
              setPeriod(event.target.value as Period); setPage(1); setData(null)
            }}>
              {periodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
      </header>

      {error && <p role="alert" className="rounded-card border border-rule bg-error-subtle p-3 text-sm text-error">{error} <button type="button" className="ml-2 underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
      {!data && !error && <p role="status" className="card p-4 text-sm text-ink-2">Loading PaisaX activity…</p>}

      {data && (
        <>
          {!admin && <TrackingLink url={data.trackingUrl} />}
          {data.trafficShare !== undefined && (
            <TrafficShare endpoint={endpoint} live={data.trafficShare} onSaved={() => setRefresh(value => value + 1)} />
          )}
          <section aria-label="Offer totals" className="card p-4 sm:p-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 xl:grid-cols-7">
              {metrics.map(([label, value]) => <div key={label}>
                <dt className="text-sm text-ink-2 xl:min-h-10">{label}</dt><dd className="num mt-1 text-xl font-semibold text-ink">{value}</dd>
              </div>)}
            </dl>
            <p className="hint mt-4">Clicks from {data.report.range.from} through {data.report.range.through} · {data.report.timezone}. Earnings per click uses approved leads.</p>
          </section>

          {admin && review && (
            <section className="space-y-4" aria-labelledby="paisax-registrations">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="paisax-registrations" className="text-lg font-semibold text-ink">Review registrations</h2>
                <div className="flex flex-wrap gap-3">
                  <label className="text-sm text-ink-2">Publisher
                    <select className="field mt-1" value={publisher} onChange={event => { setPublisher(event.target.value); setPage(1) }}>
                      <option value="">All publishers</option>
                      {data.report.publishers.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
                    </select>
                  </label>
                  <label className="text-sm text-ink-2">Status
                    <select className="field mt-1" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}>
                      <option value="">All statuses</option>
                      {Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                </div>
              </div>
              {feedback && <p role="status" className="hint">{feedback}</p>}
              <div role="region" aria-label="Registrations" tabIndex={0} className="card overflow-x-auto">
                <table className="table min-w-[44rem]">
                  <thead>
                    <tr><th>Publisher</th><th>Registration and click</th><th>Registered</th><th>Status</th><th>Review</th></tr>
                  </thead>
                  <tbody>
                    {review.leads.length === 0 && <tr><td colSpan={5}>No registrations match these filters.</td></tr>}
                    {review.leads.map(lead => (
                      <tr key={lead.id}>
                        <td className="font-medium">{lead.publisher}</td>
                        <td>
                          <div className="font-mono text-xs">{lead.userId}</div>
                          <div className="mt-1 font-mono text-xs text-ink-2">{lead.clickId}{lead.subId ? ` · ${lead.subId}` : ''}</div>
                        </td>
                        <td><time dateTime={String(lead.registeredAt)}>{new Intl.DateTimeFormat('en-IN', {
                          dateStyle: 'medium', timeStyle: 'short', timeZone: data.report.timezone,
                        }).format(new Date(lead.registeredAt))}</time></td>
                        <td>
                          <span className={`badge ${statusClass[lead.status]}`}>{statusLabel[lead.status]}</span>
                          {lead.rejectionReason && <p className="hint mt-1 max-w-48 break-words">{lead.rejectionReason}</p>}
                        </td>
                        <td>
                          {rejectId === lead.id ? (
                            <form className="min-w-52 space-y-2" onSubmit={submitRejection}>
                              <label className="label" htmlFor={`reason-${lead.id}`}>Rejection reason</label>
                              <textarea id={`reason-${lead.id}`} className="field" required maxLength={500} value={reason}
                                onChange={event => setReason(event.target.value)} />
                              <div className="flex gap-2">
                                <button className="btn btn-danger" type="submit" disabled={saving || !reason.trim()}>Reject</button>
                                <button className="btn btn-secondary" type="button" onClick={() => { setRejectId(''); setReason('') }}>Cancel</button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {lead.status !== 'CREDITED' && <button className="btn btn-secondary" type="button" disabled={saving} onClick={() => void decide(lead.id, 'approve')}>Approve</button>}
                              {lead.status !== 'REJECTED' && <button className="btn btn-secondary" type="button" disabled={saving} onClick={() => { setRejectId(lead.id); setReason('') }}>Reject…</button>}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {review.pages > 1 && <div className="flex items-center justify-end gap-3">
                <button className="btn btn-secondary" type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button>
                <span className="num text-sm">{review.page} / {review.pages}</span>
                <button className="btn btn-secondary" type="button" disabled={page >= review.pages} onClick={() => setPage(value => value + 1)}>Next</button>
              </div>}
            </section>
          )}

          <CountsTable heading="Activity by click date" firstLabel="Date" rows={data.report.daily.map(row => ({ ...row, key: row.date, label: row.date }))} />
          {admin && (
            <>
              <CountsTable heading="Publisher breakdown" firstLabel="Publisher" rows={data.report.publishers.map(row => ({ ...row, key: row.id, label: row.name }))} />
              {review && (
                <section aria-labelledby="paisax-flags">
                  <h2 id="paisax-flags" className="mb-3 text-lg font-semibold text-ink">Duplicate and invalid callbacks</h2>
                  <dl className="mb-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
                    {([['Duplicate', review.duplicate], ['Invalid', review.invalid], ['Attribution mismatch', review.fraud]] as const).map(([label, count]) => (
                      <div key={label} className="flex items-center gap-2"><dt>{label}</dt><dd className="num font-semibold text-ink">{number.format(count)}</dd></div>
                    ))}
                  </dl>
                  <div role="region" aria-label="Callback audit" tabIndex={0} className="card overflow-x-auto">
                    <table className="table min-w-[36rem]">
                      <thead><tr><th>Outcome</th><th>Reason</th><th>Click ID</th><th>Publisher ID</th></tr></thead>
                      <tbody>
                        {review.audit.length === 0 && <tr><td colSpan={4}>No flagged callbacks for this period.</td></tr>}
                        {review.audit.map(event => (
                          <tr key={event.id}>
                            <td>{event.outcome === 'FRAUD' ? 'Attribution mismatch' : event.outcome === 'DUPLICATE' ? 'Duplicate' : 'Invalid'}</td>
                            <td>{event.reason}</td><td className="font-mono text-xs">{event.clickId || '—'}</td>
                            <td className="font-mono text-xs">{event.publisherId || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
