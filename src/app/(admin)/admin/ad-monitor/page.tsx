'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import { Gauge, RefreshCw } from 'lucide-react'

type Rates = {
  requests: number; filled: number; uniqueAds: number; selected: number; repeats: number
  impressions: number; clicks: number; failed: number; ctr: number; fillRate: number; duplicateRate: number
}
type LogRow = {
  id: string; pageViewId: string; placement: number; format: string; outcome: string; reason: string
  creativeIds: string[]; country: string; device: string; latencyMs: number; createdAt: string
  uniqueCode: string | null; email: string | null; events: string[]
}
type PublisherRow = Rates & { publisherId: string; name: string | null; email: string | null; isActive: boolean | null; units: number; blocked: number }
type Data = {
  system: {
    startedAt: number; inFlight: number; peakInFlight: number; errors: number; unknownLinks: number; rateLimited: number
    flushMs: number; flushErrors: number; dropped: number; p50: number; p95: number; p99: number; queued: number
    activePages: number; dbMs: number; logDays: number
  }
  inventory: { format: string; name: string; ads: number; off: boolean }[]
  reasons: { outcome: string; reason: string; format: string; count: number }[]
  duplicates: { pages: number; unexpected: number }
  publishers: PublisherRow[]
  log: LogRow[]
  names: Record<string, string>
}
type Detail = {
  report: { totals: Rates & { estimatedEarnings: number; confirmedEarnings: number }; units: (Rates & { adUnitId: string; format: string })[] }
  units: { id: string; name: string; format: string; isActive: boolean; trackingLink: { uniqueCode: string; isActive: boolean; isDeleted: boolean } }[]
}

const REASON: Record<string, string> = {
  ALL_ON_PAGE: 'Every fitting ad was already on the page',
  NO_CREATIVES: 'No live ad in this format or size',
  NOT_TARGETED: 'No ad targets this visitor',
  FREQUENCY_CAP: 'Visitor reached the daily limit of every fitting ad',
  LINK_OFF: 'Link or publisher is switched off',
  UNIT_OFF: 'Ad unit is paused or deleted',
  UNKNOWN_UNIT: 'Ad unit does not belong to this link',
  FORMAT_OFF: 'Format is switched off',
}
const OUTCOME: Record<string, [string, string]> = {
  FILLED: ['Filled', 'badge badge-success'],
  REPEAT: ['Repeated', 'badge badge-warning'],
  NO_FILL: ['No ad', 'badge badge-error'],
  BLOCKED: ['Blocked', 'badge'],
}
const int = (n: number) => n.toLocaleString('en-IN')

export default function AdMonitorPage() {
  const [range, setRange] = useState('day')
  const [outcome, setOutcome] = useState('')
  const [text, setText] = useState('')
  const [find, setFind] = useState('')
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState('')
  const [detail, setDetail] = useState<Detail | null>(null)

  const get = useCallback(async (query: Record<string, string>) => {
    const res = await fetch(`/api/admin/ads/monitor?${new URLSearchParams(query)}`)
    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.success) throw new Error(json?.error || 'Failed to load the ad monitor')
    return json.data
  }, [])
  const load = useCallback(
    () => get({ range, outcome, find }).then((d) => { setData(d); setError('') }, (e: Error) => setError(e.message)),
    [get, range, outcome, find]
  )
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const toggle = (publisherId: string) => {
    if (open === publisherId) return setOpen('')
    setOpen(publisherId)
    setDetail(null)
    get({ publisherId, range }).then(setDetail, (e: Error) => setError(e.message))
  }

  const s = data?.system
  const tiles: [string, string, boolean?][] = s
    ? [
        ['Ad response, median', `${s.p50} ms`],
        ['Ad response, slowest 5%', `${s.p95} ms`, s.p95 > 500],
        ['Database round trip', `${s.dbMs} ms`, s.dbMs > 500],
        ['Requests in progress (peak)', `${s.inFlight} (${s.peakInFlight})`],
        ['Failed ad requests', int(s.errors), s.errors > 0],
        ['Tracking write errors', int(s.flushErrors), s.flushErrors > 0],
        ['Tracking rows lost', int(s.dropped), s.dropped > 0],
        ['Waiting to be written', `${int(s.queued)} (last batch ${s.flushMs} ms)`],
        ['Unknown link codes', int(s.unknownLinks)],
        ['Stopped by rate limit', int(s.rateLimited)],
        ['Page views in memory', int(s.activePages)],
      ]
    : []

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight text-ink">
            <Gauge className="h-8 w-8 text-accent" aria-hidden /> Ad Monitor
          </h1>
          <p className="mt-1 max-w-3xl text-ink-2">
            What the ad rotation served on publisher websites, and why a slot stayed empty.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
        </button>
      </div>
      {error && <p role="alert" className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</p>}
      {!data && !error && <div className="h-40 animate-pulse rounded-card bg-paper-3" />}

      {data && s && (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">System health</h2>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {tiles.map(([label, value, alarm]) => (
                <div key={label} className={`card p-3 ${alarm ? 'border-error/40 bg-error-subtle' : ''}`}>
                  <dt className="text-xs text-ink-2">{label}</dt>
                  <dd className={`num mt-1 text-lg font-semibold ${alarm ? 'text-error' : 'text-ink'}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted">Counted since the app started on {new Date(s.startedAt).toLocaleString('en-IN')}.</p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">Duplicate check, last 24 hours</h2>
            <p className="text-sm text-ink-2">
              {data.duplicates.unexpected
                ? <strong className="text-error">{int(data.duplicates.unexpected)} times the same ad was served twice on one page although it should not have been.</strong>
                : 'No ad was served twice on a page by mistake.'}{' '}
              {data.duplicates.pages > data.duplicates.unexpected &&
                `${int(data.duplicates.pages - data.duplicates.unexpected)} repeats were allowed, because the page had more slots than ads.`}
            </p>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="min-w-0 space-y-3">
              <h2 className="text-lg font-semibold text-ink">Live ads per format</h2>
              <div className="card max-h-96 overflow-auto">
                <table className="table">
                  <thead><tr><th scope="col">Format</th><th scope="col" className="num">Different ads</th></tr></thead>
                  <tbody>
                    {data.inventory.map((f) => (
                      <tr key={f.format}>
                        <td>{f.name}</td>
                        <td className="num">{f.off ? 'Off' : f.ads === 0 ? <span className="badge badge-error">None</span> : f.ads}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="min-w-0 space-y-3">
              <h2 className="text-lg font-semibold text-ink">Empty and repeated slots, last 24 hours</h2>
              <div className="card max-h-96 overflow-auto">
                {data.reasons.length === 0 ? (
                  <p className="p-4 text-sm text-ink-2">Every request was filled with a new ad.</p>
                ) : (
                  <table className="table">
                    <thead><tr><th scope="col">Result</th><th scope="col">Reason</th><th scope="col">Format</th><th scope="col" className="num">Times</th></tr></thead>
                    <tbody>
                      {data.reasons.map((x) => (
                        <tr key={x.outcome + x.reason + x.format}>
                          <td><span className={OUTCOME[x.outcome]?.[1]}>{OUTCOME[x.outcome]?.[0]}</span></td>
                          <td>{REASON[x.reason] ?? x.reason}</td>
                          <td>{x.format}</td>
                          <td className="num">{int(x.count)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink">Publishers</h2>
              <select aria-label="Period" className="field w-auto" value={range} onChange={(e) => { setRange(e.target.value); setOpen('') }}>
                <option value="day">Today</option>
                <option value="week">Last 7 days</option>
                <option value="month">Last 30 days</option>
              </select>
            </div>
            <div className="card overflow-x-auto">
              <table className="table min-w-[960px]">
                <thead>
                  <tr>
                    <th scope="col">Publisher</th>
                    {['Ad units', 'Requests', 'Fill rate', 'Impressions', 'Clicks', 'CTR', 'Unique ads', 'Repeats', 'Failed', 'Blocked'].map((h) => (
                      <th key={h} scope="col" className="num">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.publishers.length === 0 && <tr><td colSpan={11}>No ad requests in this period.</td></tr>}
                  {data.publishers.map((p) => (
                    <Fragment key={p.publisherId}>
                      <tr>
                        <td>
                          <button type="button" aria-expanded={open === p.publisherId} onClick={() => toggle(p.publisherId)} className="text-left font-semibold text-accent hover:underline">
                            {p.name ?? p.publisherId}
                          </button>
                          <p className="text-xs text-ink-2">{p.email}{p.isActive === false && ' (blocked)'}</p>
                        </td>
                        {[p.units, int(p.requests), `${p.fillRate}%`, int(p.impressions), int(p.clicks), `${p.ctr}%`, p.uniqueAds, `${p.duplicateRate}%`, int(p.failed), int(p.blocked)].map((v, i) => (
                          <td key={i} className="num">{v}</td>
                        ))}
                      </tr>
                      {open === p.publisherId && (
                        <tr>
                          <td colSpan={11} className="bg-paper-2">
                            {!detail ? 'Loading...' : (
                              <div className="space-y-2 py-2 text-sm">
                                <p>
                                  Earnings from website ads: estimated <strong>${detail.report.totals.estimatedEarnings.toFixed(4)}</strong>,
                                  confirmed <strong>${detail.report.totals.confirmedEarnings.toFixed(4)}</strong>
                                </p>
                                <ul className="space-y-1">
                                  {detail.units.map((u) => {
                                    const r = detail.report.units.find((x) => x.adUnitId === u.id)
                                    return (
                                      <li key={u.id}>
                                        <strong>{u.name}</strong> ({u.format}, link {u.trackingLink.uniqueCode}):{' '}
                                        {!u.trackingLink.isActive || u.trackingLink.isDeleted ? 'its link is switched off'
                                          : !u.isActive ? 'paused by the publisher'
                                          : !r ? 'no requests in this period, so the code is probably not on the website'
                                          : `${int(r.requests)} requests, ${r.fillRate}% filled, ${int(r.impressions)} impressions, ${int(r.clicks)} clicks`}
                                      </li>
                                    )
                                  })}
                                  {detail.report.units.filter((r) => !r.adUnitId).map((r) => (
                                    <li key={r.format}>
                                      Codes without an ad unit ({r.format}): {int(r.requests)} requests, {r.fillRate}% filled, {int(r.impressions)} impressions, {int(r.clicks)} clicks
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">Rotation log</h2>
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => { e.preventDefault(); setFind(text.trim()) }}
            >
              <input
                aria-label="Find a page view, request, link code or publisher email"
                placeholder="Page view, request, link code or publisher email"
                className="field max-w-md"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <select aria-label="Result" className="field w-auto" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                <option value="">All results</option>
                {Object.entries(OUTCOME).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <button type="submit" className="btn btn-secondary">Find</button>
              {find && <button type="button" className="btn btn-secondary" onClick={() => { setText(''); setFind('') }}>Clear</button>}
            </form>
            <p className="text-xs text-muted">Newest 60. Single requests are kept for {s.logDays} days, the daily numbers for good.</p>
            <div className="card overflow-x-auto">
              <table className="table min-w-[1000px]">
                <thead>
                  <tr>{['Time', 'Page view', 'Slot / request', 'Link', 'Format', 'Result', 'Ads', 'Events'].map((h) => <th key={h} scope="col">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {data.log.length === 0 && <tr><td colSpan={8}>Nothing found.</td></tr>}
                  {data.log.map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">{new Date(r.createdAt).toLocaleTimeString('en-IN')}<p className="text-xs text-ink-2">{r.latencyMs} ms, {r.country} {r.device.toLowerCase()}</p></td>
                      <td>
                        {r.pageViewId ? (
                          <button type="button" className="font-mono text-xs text-accent hover:underline" onClick={() => { setText(r.pageViewId); setFind(r.pageViewId) }}>
                            {r.pageViewId.slice(0, 10)}
                          </button>
                        ) : <span className="text-xs text-ink-2">old script copy</span>}
                      </td>
                      <td>{r.placement + 1}<p className="font-mono text-xs text-ink-2">{r.id}</p></td>
                      <td>{r.uniqueCode ?? '-'}<p className="text-xs text-ink-2">{r.email}</p></td>
                      <td>{r.format}</td>
                      <td><span className={OUTCOME[r.outcome]?.[1]}>{OUTCOME[r.outcome]?.[0]}</span>{r.reason && <p className="mt-1 text-xs text-ink-2">{REASON[r.reason] ?? r.reason}</p>}</td>
                      <td>{r.creativeIds.map((id) => <p key={id}>{data.names[id] ?? id}</p>)}</td>
                      <td className="text-xs">{r.events.map((e) => e.toLowerCase().replace('_', ' ')).join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
