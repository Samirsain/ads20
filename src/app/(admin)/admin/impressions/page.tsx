'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { Percent, Search } from 'lucide-react'

type Setting = { percent: number; isActive: boolean; reason: string; updatedAt: string }
type Counts = { original: number; adjusted: number; visitors: number }
type Row = Counts & {
  id: string; name: string; email: string; isActive: boolean; links: number; clicks: number
  own: Setting | null; effectivePercent: number
}
type Overview = { global: Setting | null; rows: Row[] }
type Change = { percent: number; isActive: boolean } | null
type Detail = {
  links: (Counts & { id: string; name: string; uniqueCode: string })[]
  days: (Counts & { date: string })[]
  sites: { site: string; clicks: number }[]
  history: { id: string; actorEmail: string | null; targetId: string; reason: string | null; metadata: { from: Change; to: Change }; createdAt: string }[]
}

const RANGES = [['day', 'Today'], ['week', '7 days'], ['month', '30 days'], ['all', 'All time']] as const
const int = (n: number) => n.toLocaleString('en-IN')
const when = (d: string) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
// Stored positive = taken off, negative = added
const signed = (p: number) => (p === 0 ? '0%' : p > 0 ? `-${p}%` : `+${-p}%`)
const describe = (c: Change) => (c ? `${signed(c.percent)}${c.isActive ? '' : ' (off)'}` : 'not set')
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

async function call<T>(query: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin/impressions${query}`, body === undefined ? undefined : {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || 'Something went wrong')
  return json.data as T
}

function AdjustmentForm({ publisherId, setting, onSaved }: { publisherId: string; setting: Setting | null; onSaved: () => Promise<void> }) {
  const [percent, setPercent] = useState(setting ? String(Math.abs(setting.percent)) : '')
  const [up, setUp] = useState((setting?.percent ?? 0) < 0)
  const [isActive, setIsActive] = useState(setting?.isActive ?? true)
  const [reason, setReason] = useState(setting?.reason ?? '')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  const save = async (value: number | null) => {
    setBusy(true)
    setNote(null)
    try {
      await call('', { publisherId, percent: value, isActive, reason })
      if (value === null) setPercent('')
      setNote({ ok: true, text: 'Saved. New impressions use this from now on.' })
      await onSaved()
    } catch (e) {
      setNote({ ok: false, text: message(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => { e.preventDefault(); void save(percent.trim() === '' ? NaN : Number(percent) * (up ? -1 : 1) || 0) }}
    >
      <label className="text-xs font-semibold text-ink-2">
        Direction
        <select value={up ? 'up' : 'down'} onChange={(e) => setUp(e.target.value === 'up')} className="field mt-1 block text-sm">
          <option value="down">Decrease</option>
          <option value="up">Increase</option>
        </select>
      </label>
      <label className="text-xs font-semibold text-ink-2">
        By (%)
        <input
          type="number" min={0} max={up ? 500 : 100} step={0.01} required value={percent}
          onChange={(e) => setPercent(e.target.value)} className="field mt-1 block w-28 text-sm"
        />
      </label>
      <label className="min-w-56 flex-1 text-xs font-semibold text-ink-2">
        Reason (the publisher sees this)
        <input
          required minLength={5} maxLength={300} value={reason}
          onChange={(e) => setReason(e.target.value)} className="field mt-1 block w-full text-sm"
        />
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
        Adjustment on
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary btn-sm">{busy ? 'Saving…' : 'Save'}</button>
      {setting && publisherId !== 'ALL' && (
        <button type="button" disabled={busy} onClick={() => void save(null)} className="btn btn-secondary btn-sm">Use global setting</button>
      )}
      {note && <p role="status" className={`w-full text-sm ${note.ok ? 'text-success' : 'text-error'}`}>{note.text}</p>}
    </form>
  )
}

function CountTable({ title, rows }: { title: string; rows: (Counts & { key: string; label: string })[] }) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="table min-w-[360px]">
        <thead>
          <tr>
            <th scope="col">{title}</th>
            {['Original', 'Adjusted', 'Visitors'].map((h) => <th key={h} scope="col" className="num">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>{r.label}</td>
              <td className="num">{int(r.original)}</td>
              <td className="num">{int(r.adjusted)}</td>
              <td className="num">{int(r.visitors)}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={4} className="text-muted">No website ad impressions in this period.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

function PublisherDetail({ row, range, onSaved }: { row: Row; range: string; onSaved: () => Promise<void> }) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    call<Detail>(`?publisherId=${encodeURIComponent(row.id)}&range=${range}`)
      .then((d) => { if (active) { setDetail(d); setError('') } })
      .catch((e) => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [row.id, range, version])

  return (
    <div className="space-y-5 py-2">
      <AdjustmentForm publisherId={row.id} setting={row.own} onSaved={async () => { setVersion((v) => v + 1); await onSaved() }} />
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      {!detail && !error && <p className="text-sm text-muted">Loading…</p>}
      {detail && (
        <>
          <p className="text-sm text-ink-2">
            <strong className="text-ink">Websites (from ad clicks): </strong>
            {detail.sites.length ? detail.sites.map((s) => `${s.site} (${int(s.clicks)})`).join(', ') : 'none seen in this period'}
          </p>
          <div className="grid gap-5 2xl:grid-cols-2">
            <CountTable title="Link" rows={detail.links.map((l) => ({ ...l, key: l.id, label: `${l.name} (${l.uniqueCode})` }))} />
            <CountTable title="Day (IST)" rows={detail.days.map((d) => ({ ...d, key: d.date, label: d.date }))} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Change history</h3>
            <ul className="mt-2 space-y-1 text-xs text-ink-2">
              {detail.history.map((h) => (
                <li key={h.id}>
                  {when(h.createdAt)}: {h.targetId === 'ALL' ? 'global setting, ' : ''}{describe(h.metadata.from)} → {describe(h.metadata.to)} by{' '}
                  {h.actorEmail ?? 'admin'}. {h.reason}
                </li>
              ))}
              {detail.history.length === 0 && <li>No changes yet.</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  )
}

export default function AdminImpressionsPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [range, setRange] = useState<string>('week')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    call<Overview>(`?range=${range}`)
      .then((d) => { if (active) { setData(d); setError('') } })
      .catch((e) => { if (active) setError(message(e)) })
    return () => { active = false }
  }, [range])
  const reload = useCallback(async () => setData(await call<Overview>(`?range=${range}`)), [range])

  const q = search.trim().toLowerCase()
  const rows = (data?.rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
  const sum = (key: 'original' | 'adjusted' | 'visitors' | 'clicks') => rows.reduce((n, r) => n + r[key], 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-ink">
          <Percent className="h-6 w-6 text-accent" />
          Publisher Impressions
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-ink-2">
          Website ad impressions of every publisher. The original count is always kept. An adjustment lowers
          or raises the number the publisher sees from now on, and past days stay as they are. The publisher also sees
          the measured number, the percentage and the reason. It does not change advertiser billing or publisher earnings, which are per valid visit.
        </p>
      </div>
      {error && <p role="alert" className="rounded-btn border border-error/30 bg-error-subtle p-4 text-sm text-error">{error}</p>}

      <section className="card space-y-3 p-5" aria-label="Global adjustment">
        <h2 className="text-sm font-bold text-ink">
          All publishers: {data ? (data.global ? describe(data.global) : 'no global adjustment') : '…'}
        </h2>
        <p className="text-xs text-ink-2">Applies to every publisher without a setting of their own.</p>
        {data && <AdjustmentForm publisherId="ALL" setting={data.global} onSaved={reload} />}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1" role="group" aria-label="Period">
          {RANGES.map(([key, label]) => (
            <button
              key={key} type="button" aria-pressed={range === key} onClick={() => setRange(key)}
              className={`btn btn-sm ${range === key ? 'btn-primary' : 'btn-secondary'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search publishers"
            placeholder="Search publisher name or email"
            className="w-full rounded-btn border border-rule-strong bg-paper py-2 pl-9 pr-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="table min-w-[900px]">
          <thead>
            <tr>
              <th scope="col">Publisher</th>
              {['Original', 'Adjustment', 'Adjusted', 'Visitors', 'Ad clicks', 'Links'].map((h) => (
                <th key={h} scope="col" className="num">{h}</th>
              ))}
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {data && (
              <tr className="font-semibold">
                <td>Total ({int(rows.length)} publishers)</td>
                <td className="num">{int(sum('original'))}</td>
                <td />
                <td className="num">{int(sum('adjusted'))}</td>
                <td className="num">{int(sum('visitors'))}</td>
                <td className="num">{int(sum('clicks'))}</td>
                <td colSpan={2} />
              </tr>
            )}
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr>
                  <td>
                    <div className="font-semibold text-ink">{r.name}{!r.isActive && <span className="badge ml-2">Blocked</span>}</div>
                    <div className="text-xs text-muted">{r.email}</div>
                  </td>
                  <td className="num">{int(r.original)}</td>
                  <td className="num">
                    {signed(r.effectivePercent)}
                    <div className="text-xs text-muted">
                      {r.effectivePercent !== 0 ? 'Active' : 'Off'}, {r.own ? 'own setting' : 'global'}
                    </div>
                  </td>
                  <td className="num">{int(r.adjusted)}</td>
                  <td className="num">{int(r.visitors)}</td>
                  <td className="num">{int(r.clicks)}</td>
                  <td className="num">{int(r.links)}</td>
                  <td>
                    <button
                      type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? '' : r.id)}
                      className="btn btn-secondary btn-sm whitespace-nowrap"
                    >
                      {open === r.id ? 'Close' : 'View & edit'}
                    </button>
                  </td>
                </tr>
                {open === r.id && <tr><td colSpan={8}><PublisherDetail row={r} range={range} onSaved={reload} /></td></tr>}
              </Fragment>
            ))}
            {!data && !error && <tr><td colSpan={8} className="text-muted">Loading…</td></tr>}
            {data && rows.length === 0 && <tr><td colSpan={8} className="text-muted">No publishers found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
