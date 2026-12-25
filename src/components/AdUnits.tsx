'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Copy, Eye, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import AdPreview from '@/components/AdPreview'
import { AD_FORMATS, UNIT_FORMATS, formatName, unitCode } from '@/lib/bannerAds'

type Row = {
  requests: number
  filled: number
  uniqueAds: number
  selected: number
  repeats: number
  impressions: number
  clicks: number
  ctr: number
  fillRate: number
  duplicateRate: number
}
type Report = {
  adjustment: { percent: number; reason: string; since: string } | null
  totals: Row & { measured: number; estimatedEarnings: number; confirmedEarnings: number; cpm: number }
  daily: (Row & { date: string })[]
  units: (Row & { adUnitId: string; format: string })[]
  ads: { id: string; title: string; kind: string | null; size: string | null; image: string; impressions: number; clicks: number; ctr: number }[]
}
type Unit = { id: string; name: string; format: string; isActive: boolean; trackingLinkId: string; networkUnitId?: string | null; source?: string | null }
type Offer = { id: string; name: string; format: string; title: string; description: string; ads: number }
type LinkOption = { id: string; name: string; uniqueCode: string }
type Range = 'day' | 'week' | 'month'

const FORMATS = AD_FORMATS.filter((f) => UNIT_FORMATS.includes(f.key))
const int = (n: number) => n.toLocaleString('en-IN')
const usd = (n: number) => `$${n.toFixed(n !== 0 && n < 1 ? 4 : 2)}`

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || 'Something went wrong. Try again.')
  return json.data as T
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

const adName = (a: Report['ads'][number]) =>
  a.title || (a.kind === 'BANNER' ? `${a.size} banner` : a.kind ? `${a.kind.charAt(0)}${a.kind.slice(1).toLowerCase()} ad` : 'Removed ad')

/** The publisher's own ads, most clicked first. */
function TopAdsList({ ads }: { ads: Report['ads'] }) {
  const most = Math.max(1, ...ads.map((a) => a.clicks))
  return (
    <ol className="divide-y divide-rule">
      {ads.map((a, i) => (
        <li key={a.id} className="flex items-center gap-3 py-2.5">
          <span className="num w-5 shrink-0 text-sm font-semibold text-ink-2">{i + 1}</span>
          {a.image
            // eslint-disable-next-line @next/next/no-img-element -- small copy of the ad itself
            ? <img src={a.image} alt="" loading="lazy" className="h-11 w-16 shrink-0 rounded bg-paper-2 object-contain" />
            : <span className="h-11 w-16 shrink-0 rounded bg-paper-3" aria-hidden />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{adName(a)}</p>
            <div className="mt-1.5 h-1.5 rounded-full bg-paper-3" aria-hidden>
              <div className="h-full rounded-full bg-accent" style={{ width: `${(a.clicks / most) * 100}%` }} />
            </div>
          </div>
          <div className="num shrink-0 text-right">
            <p className="text-sm font-bold text-ink">{int(a.clicks)} clicks</p>
            <p className="text-xs text-ink-2">{int(a.impressions)} views, {a.ctr}% CTR</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Dashboard card: which of my ads get the most clicks. */
export function TopAds() {
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    call<Report>('/api/publisher/ad-stats?range=month')
      .then((r) => { if (active) setReport(r) })
      .catch((e) => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [])
  const ads = report?.ads.slice(0, 5) ?? []
  return (
    <section aria-labelledby="topads-heading" className="rounded-[20px] border border-rule bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="topads-heading" className="text-base font-semibold text-ink">Most clicked ads</h2>
          <p className="mt-0.5 text-sm text-ink-2">Website ads, last 30 days</p>
        </div>
        <Link href="/publisher/website-ads" className="text-sm font-semibold text-accent hover:underline">All ad reports</Link>
      </div>
      <div className="mt-3">
        {error ? <p role="alert" className="text-sm text-error">{error}</p>
          : !report ? <div className="h-32 animate-pulse rounded-card bg-paper-3" />
          : ads.length ? <TopAdsList ads={ads} />
          : <p className="rounded-card bg-paper-2 p-5 text-sm text-ink-2">No website ads shown yet. Add the ad code to your website and your best ads appear here.</p>}
      </div>
    </section>
  )
}

/** Ad performance across all of the publisher's websites, by day and by ad unit or format. */
export function AdPerformance({ units }: { units: Unit[] }) {
  const [range, setRange] = useState<Range>('week')
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    call<Report>(`/api/publisher/ad-stats?range=${range}`)
      .then((r) => { if (active) { setReport(r); setError('') } })
      .catch((e) => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [range])

  const t = report?.totals
  const tiles: [string, string][] = [
    ['Ad requests', t ? int(t.requests) : '-'],
    ['Impressions', t ? int(t.impressions) : '-'],
    ['Unique ads served', t ? int(t.uniqueAds) : '-'],
    ['Clicks', t ? int(t.clicks) : '-'],
    ['CTR', t ? `${t.ctr}%` : '-'],
    ['CPM', t ? usd(t.cpm) : '-'],
    ['Estimated earnings', t ? usd(t.estimatedEarnings) : '-'],
    ['Confirmed earnings', t ? usd(t.confirmedEarnings) : '-'],
    ['Fill rate', t ? `${t.fillRate}%` : '-'],
    ['Duplicate ad rate', t ? `${t.duplicateRate}%` : '-'],
  ]
  const head = ['Requests', 'Fill rate', 'Impressions', 'Clicks', 'CTR', 'Unique ads']
  const cells = (r: Row) => [int(r.requests), `${r.fillRate}%`, int(r.impressions), int(r.clicks), `${r.ctr}%`, int(r.uniqueAds)]

  return (
    <section className="card space-y-4 p-5" aria-label="Ad performance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-ink">Ad performance</h2>
        <div className="flex gap-1" role="group" aria-label="Period">
          {([['day', 'Today'], ['week', '7 days'], ['month', '30 days']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={range === key}
              onClick={() => setRange(key)}
              className={`btn btn-sm ${range === key ? 'btn-primary' : 'btn-secondary'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-btn border border-rule bg-paper-2 p-3">
            <dt className="text-xs text-ink-2">{label}</dt>
            <dd className="num mt-1 text-lg font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {report && (report.adjustment || report.totals.measured !== report.totals.impressions) && (
        <p role="note" className="rounded-btn border border-rule bg-paper-2 p-3 text-xs text-ink-2">
          <strong className="text-ink">Impressions adjusted by Ads2Pub. </strong>
          {report.adjustment &&
            `${Math.abs(report.adjustment.percent)}% is ${report.adjustment.percent > 0 ? 'taken off' : 'added to'} new ad impressions. Reason: ${report.adjustment.reason}. `}
          In this period {int(report.totals.measured)} impressions were measured and {int(report.totals.impressions)} are
          shown. CTR and CPM use the number shown. Clicks and earnings are not changed. Questions? Contact Support.
        </p>
      )}
      <p className="text-xs text-muted">
        Earnings here come only from visitors who clicked an ad on your website, and are part of your normal balance.
        Confirmed is already in your wallet; estimated also includes what is still to be settled.
      </p>
      {report && report.ads.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-ink">Your most clicked ads</h3>
          <TopAdsList ads={report.ads} />
        </div>
      )}
      {report && report.totals.requests > 0 && (
        <div className="grid gap-5">
          {[
            {
              title: 'By ad unit',
              rows: report.units.map((r) => ({
                key: r.adUnitId || r.format,
                label: r.adUnitId ? (units.find((u) => u.id === r.adUnitId)?.name ?? 'Deleted ad unit') : formatName(r.format),
                r,
              })),
            },
            { title: 'By day', rows: report.daily.map((r) => ({ key: r.date, label: r.date, r })) },
          ].map(({ title, rows }) => (
            <div key={title} className="min-w-0 overflow-x-auto">
              <table className="table min-w-[560px]">
                <thead>
                  <tr>
                    <th scope="col">{title}</th>
                    {head.map((h) => <th key={h} scope="col" className="num">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ key, label, r }) => (
                    <tr key={key}>
                      <td className="whitespace-nowrap">{label}</td>
                      {cells(r).map((c, i) => <td key={head[i]} className="num">{c}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function useAdUnits() {
  const [units, setUnits] = useState<Unit[] | null>(null)
  const [available, setAvailable] = useState<Offer[]>([])
  const [error, setError] = useState('')
  const load = useCallback(
    () =>
      call<{ units: Unit[]; available: Offer[] }>('/api/publisher/ad-units').then(
        (d) => { setUnits(d.units); setAvailable(d.available); setError('') },
        (e) => setError(message(e))
      ),
    []
  )
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  return { units, available, error, reload: load }
}

/** Create, edit, pause and delete ad units, and copy their codes. */
export function AdUnitManager({
  units,
  available,
  loadError,
  links,
  linkId,
  origin,
  onChanged,
}: {
  units: Unit[] | null
  available: Offer[]
  origin: string
  loadError: string
  links: LinkOption[]
  linkId: string
  onChanged: () => Promise<void>
}) {
  const [form, setForm] = useState<{ id: string | null; name: string; format: string } | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [preview, setPreview] = useState('') // id of the unit or offer being previewed

  const act = async (key: string, url: string, method: string, body?: unknown) => {
    setBusy(key)
    setError('')
    try {
      await call(url, method, body)
      await onChanged()
      return true
    } catch (e) {
      setError(message(e))
      return false
    } finally {
      setBusy('')
    }
  }
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const { id, name, format } = form
    const ok = id
      ? await act('form', `/api/publisher/ad-units?id=${id}`, 'PATCH', format === units?.find((u) => u.id === id)?.format ? { name } : { name, format })
      : await act('form', '/api/publisher/ad-units', 'POST', { name, format, trackingLinkId: linkId })
    if (ok) setForm(null)
  }
  const copy = (u: Unit) => {
    void navigator.clipboard.writeText(unitCode(u, origin))
    setCopied(u.id)
    setTimeout(() => setCopied(''), 2000)
  }
  const linkOf = (id: string) => links.find((l) => l.id === id)

  return (
    <section className="card space-y-4 p-5" aria-label="Ad units">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-ink">3. Ad units inside your page</h2>
          <p className="mt-1 max-w-2xl text-xs text-ink-2">
            An ad unit is a named ad position with its own numbers. Paste its code where the ad should appear, as many
            times as you like: every position on a page gets a different ad while there are enough ads to show. Sticky,
            push, popunder and full-screen codes work from anywhere on the page. You can pause a unit here without
            touching your website.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setForm({ id: null, name: '', format: 'auto' })}>
          <Plus className="h-4 w-4" aria-hidden /> New ad unit
        </button>
      </div>
      {(error || loadError) && <p role="alert" className="text-sm text-error">{error || loadError}</p>}

      {form && (
        <form onSubmit={save} className="grid items-end gap-3 rounded-btn border border-rule bg-paper-2 p-4 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor="unit-name" className="label">Name</label>
            <input
              id="unit-name"
              className="field"
              required
              maxLength={80}
              placeholder="e.g. Article top"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="unit-format" className="label">Format</label>
            <select id="unit-format" className="field" value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
              {FORMATS.map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy === 'form'}>
              {busy === 'form' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {form.id ? 'Save changes' : 'Create'}
            </button>
          </div>
          {!form.id && (
            <p className="text-xs text-ink-2 sm:col-span-3">
              It belongs to the link chosen in step 1{linkOf(linkId) ? ` (${linkOf(linkId)!.name})` : ''}, so use it on the
              website that has that link&apos;s head code.
            </p>
          )}
        </form>
      )}

      {available.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-ink">Available from Ads2Pub</h3>
          <ul className="grid gap-3 md:grid-cols-2">
            {available.map((o) => (
              <li key={o.id} className={`space-y-3 rounded-btn border border-rule bg-paper-2 p-4 ${preview === o.id ? 'md:col-span-2' : ''}`}>
                <div>
                  <p className="font-semibold text-ink">{o.name}</p>
                  <p className="text-xs text-ink-2">{formatName(o.format)}{o.ads > 0 && `, ${o.ads} rotating ads`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy === o.id}
                    onClick={() => void act(o.id, '/api/publisher/ad-units', 'POST', { name: o.name.slice(0, 80), networkUnitId: o.id, trackingLinkId: linkId })}
                  >
                    {busy === o.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />} Get code
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" aria-expanded={preview === o.id} onClick={() => setPreview(preview === o.id ? '' : o.id)}>
                    <Eye className="h-3.5 w-3.5" aria-hidden /> Preview
                  </button>
                </div>
                {preview === o.id && <AdPreview format={o.format} unit={o.id} />}
              </li>
            ))}
          </ul>
        </div>
      )}

      <h3 className="text-sm font-bold text-ink">Your ad units</h3>
      {units === null ? (
        !loadError && <div className="h-16 animate-pulse rounded-btn bg-paper-3" />
      ) : units.length === 0 ? (
        <p className="text-sm text-ink-2">No ad units yet. Codes you already placed on your website keep working without one.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {units.map((u) => (
            <li key={u.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    {u.name}{' '}
                    <span className={u.isActive ? 'badge badge-success' : 'badge'}>{u.isActive ? 'Active' : 'Paused'}</span>
                  </p>
                  <p className="text-xs text-ink-2">
                    {formatName(u.format)}{u.source && u.source !== u.name ? ` (${u.source})` : ''} · {linkOf(u.trackingLinkId)?.name ?? 'link paused or deleted'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" aria-expanded={preview === u.id} onClick={() => setPreview(preview === u.id ? '' : u.id)}>
                    <Eye className="h-3.5 w-3.5" aria-hidden /> Preview
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy === u.id}
                    onClick={() => void act(u.id, `/api/publisher/ad-units?id=${u.id}`, 'PATCH', { isActive: !u.isActive })}
                  >
                    {u.isActive ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label={`Edit ${u.name}`}
                    onClick={() => setForm({ id: u.id, name: u.name, format: u.format })}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label={`Delete ${u.name}`}
                    disabled={busy === u.id}
                    onClick={() => {
                      if (window.confirm(`Delete "${u.name}"? Its code stops showing ads. Its past numbers stay in your reports.`))
                        void act(u.id, `/api/publisher/ad-units?id=${u.id}`, 'DELETE')
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-btn border border-rule bg-paper-2 p-2">
                <code className="min-w-0 flex-1 whitespace-pre-wrap break-all py-1.5 pl-1 font-mono text-xs text-ink">{unitCode(u, origin)}</code>
                <button type="button" className="btn btn-primary btn-sm" aria-label={`Copy the code of ${u.name}`} onClick={() => copy(u)}>
                  {copied === u.id ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                  {copied === u.id ? 'Copied' : 'Copy'}
                </button>
              </div>
              {preview === u.id && <AdPreview format={u.format} unit={u.networkUnitId} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
