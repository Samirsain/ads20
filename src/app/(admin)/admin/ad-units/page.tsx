'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, LayoutTemplate, Loader2, Pause, Pencil, Play, Plus, RefreshCcw, Trash2, Upload, X } from 'lucide-react'
import AdPreview from '@/components/AdPreview'
import { AD_TYPES, adFormat, bannerSizeFor, formatName, type AdKind } from '@/lib/bannerAds'
import { fromLocalInput, toLocalInput } from '@/lib/utils'

type Settings = {
  name: string; format: string; title: string; description: string; cta: string; clickUrl: string | null
  isActive: boolean; priority: number; dailyCap: number; targetCountry: string; targetDevice: string
  startAt: string | null; endAt: string | null
}
type Creative = {
  id: string; name: string; kind: AdKind; size: string | null; title: string; clickUrl: string | null
  isActive: boolean; imageUrl: string; videoUrl: string | null; impressions: number; clicks: number
}
type Report = { requests: number; filled: number; impressions: number; clicks: number; ctr: number; fillRate: number; revenue: number }
type Unit = Settings & { id: string; placements: number; report: Report; creatives: Creative[] }
type Media = { url: string; type: 'image' | 'video'; width: number; height: number }
type NewAd = { name: string; kind: AdKind; size?: string; image?: string; videoUrl?: string; clickUrl?: string }

const EMPTY: Settings = {
  name: '', format: 'banner-728x90', title: '', description: '', cta: '', clickUrl: null, isActive: true,
  priority: 0, dailyCap: 0, targetCountry: 'ALL', targetDevice: 'ALL', startAt: null, endAt: null,
}
const RANGES = [['day', 'Today'], ['week', '7 days'], ['month', '30 days']] as const
const int = (n: number) => n.toLocaleString('en-IN')
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')
const typeOf = (format: string) => AD_TYPES.find((t) => t.formats.includes(format)) ?? AD_TYPES[0]
const kindOf = (format: string) => adFormat(format)?.kind ?? 'BANNER'

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || 'Request failed. Try again.')
  return json.data as T
}
async function upload(file: File): Promise<Media> {
  const res = await fetch('/api/admin/ads/upload', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || 'The upload failed. Try again.')
  return json.data as Media
}

/** Uploads files, 3 at a time, and works out which ad each one is. Every problem names its file. */
async function readAds(files: File[], format: string, progress: (done: number) => void) {
  const kind = kindOf(format)
  const done: (Media & { base: string })[] = []
  const problems: string[] = []
  let next = 0
  let finished = 0
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < files.length) {
      const index = next++
      const file = files[index]
      try {
        done[index] = { ...(await upload(file)), base: file.name.replace(/\.[^.]+$/, '').slice(0, 100) || 'Ad' }
      } catch (e) {
        problems.push(`${file.name}: ${message(e)}`)
      }
      progress(++finished)
    }
  }))
  const media = done.filter(Boolean)
  if (kind === 'VIDEO') {
    const posters = media.filter((m) => m.type === 'image')
    const videos = media.filter((m) => m.type === 'video')
    if (!videos.length && !problems.length) problems.push('Choose at least one MP4 or WebM video')
    return {
      problems,
      ads: videos.map((v): NewAd => ({ name: v.base, kind, videoUrl: v.url, image: (posters.find((p) => p.base === v.base) ?? posters[0])?.url })),
    }
  }
  const ads: NewAd[] = []
  for (const m of media) {
    if (m.type === 'video') { problems.push(`${m.base}: this ad unit type takes images, not videos`); continue }
    if (kind !== 'BANNER') { ads.push({ name: m.base, kind, image: m.url }); continue }
    const size = bannerSizeFor(m.width, m.height, format)
    if (size) ads.push({ name: m.base, kind, size, image: m.url })
    else problems.push(`${m.base}: ${m.width}x${m.height} does not fit ${formatName(format)}. Use the exact size, or 2x.`)
  }
  return { ads, problems }
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block text-sm font-semibold text-ink ${wide ? 'md:col-span-2' : ''}`}>
      {label}
      <span className="mt-1 block font-normal">{children}</span>
    </label>
  )
}

function UnitForm({ unit, onDone, onCancel }: { unit: Unit | null; onDone: () => Promise<void>; onCancel: () => void }) {
  const [form, setForm] = useState<Settings>(() => (unit ? { ...unit } : EMPTY))
  const [files, setFiles] = useState<File[]>([])
  const [links, setLinks] = useState('')
  const [seconds, setSeconds] = useState(15)
  const [busy, setBusy] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  const set = (patch: Partial<Settings>) => setForm((f) => ({ ...f, ...patch }))
  const type = typeOf(form.format)
  const kind = kindOf(form.format)
  const locked = Boolean(unit?.creatives.length)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setProblems([])
    try {
      setBusy('Saving…')
      const body = Object.fromEntries((Object.keys(EMPTY) as (keyof Settings)[]).map((k) => [k, form[k]]))
      if (unit) {
        await call(`/api/admin/ad-units?id=${unit.id}`, 'PATCH', body)
        return await onDone()
      }
      // Files first: when one is wrong nothing has been created yet
      let ads: NewAd[] = []
      if (kind === 'LINK') {
        const urls = links.split(/\s+/).filter(Boolean)
        ads = (urls.length ? urls : form.clickUrl ? [undefined] : []).map((clickUrl, i) => ({ name: `Link ${i + 1}`, kind, clickUrl }))
      } else if (files.length) {
        const read = await readAds(files, form.format, (n) => setBusy(`Uploading ${n} of ${files.length}…`))
        if (read.problems.length) return setProblems(read.problems)
        ads = read.ads
      }
      if (kind !== 'BANNER' && kind !== 'LINK' && !form.title.trim()) return setProblems(['Add a title: this type shows it next to the picture'])
      const { id } = await call<{ id: string }>('/api/admin/ad-units', 'POST', body)
      const failed: string[] = []
      for (const [i, ad] of ads.entries()) {
        setBusy(`Adding ad ${i + 1} of ${ads.length}…`)
        await call('/api/admin/ads', 'POST', { ...ad, networkUnitId: id, rewardSeconds: seconds }).catch((err) => failed.push(`${ad.name}: ${message(err)}`))
      }
      await onDone()
      if (failed.length) window.alert(`The ad unit was created, but these ads were not added:\n${failed.join('\n')}`)
    } catch (err) {
      setProblems([message(err)])
    } finally {
      setBusy('')
    }
  }

  return (
    <form onSubmit={save} className="card space-y-5 p-5" aria-label={unit ? 'Edit ad unit' : 'Create new ad unit'}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">{unit ? `Edit ${unit.name}` : 'Create new ad unit'}</h2>
        <button type="button" onClick={onCancel} aria-label="Close" className="flex h-11 w-11 items-center justify-center text-muted hover:text-ink"><X className="h-5 w-5" aria-hidden /></button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Ad unit name"><input className="field" required maxLength={100} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Type">
          <select className="field" disabled={locked} value={type.name} onChange={(e) => set({ format: AD_TYPES.find((t) => t.name === e.target.value)!.formats[0] })}>
            {AD_TYPES.map((t) => <option key={t.name}>{t.name}</option>)}
          </select>
        </Field>
        <Field label={kind === 'BANNER' ? 'Size' : 'Template'}>
          <select className="field" disabled={locked || type.formats.length === 1} value={form.format} onChange={(e) => set({ format: e.target.value })}>
            {type.formats.map((f) => <option key={f} value={f}>{formatName(f)}</option>)}
          </select>
        </Field>
        {locked && <p className="text-xs text-ink-2 md:col-span-3">Type and size are fixed once the unit has ads, because their files were made for it.</p>}
      </div>

      {!unit && kind !== 'LINK' && (
        <div className="space-y-2">
          <Field label={kind === 'VIDEO' ? 'Videos (and an optional poster image)' : 'Banner images (choose up to 50 at once)'}>
            <input
              type="file" multiple className="field py-2"
              accept={kind === 'VIDEO' ? 'video/mp4,video/webm,image/*' : 'image/jpeg,image/png,image/webp,image/gif'}
              onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 50))}
            />
          </Field>
          <p className="text-xs text-ink-2">
            {type.art}. They rotate automatically. {files.length > 0 && <strong className="text-ink">{files.length} selected.</strong>} You can add more later.
          </p>
        </div>
      )}
      {!unit && kind === 'LINK' && (
        <Field label="Landing pages, one per line (they rotate)">
          <textarea className="field min-h-24 py-2.5 font-mono text-sm" value={links} onChange={(e) => setLinks(e.target.value)} placeholder="https://example.com/offer" />
        </Field>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {kind !== 'LINK' && (
          <>
            <Field label="Title"><input className="field" maxLength={90} value={form.title} onChange={(e) => set({ title: e.target.value })} /></Field>
            <Field label="Description"><input className="field" maxLength={200} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            <Field label="Button text"><input className="field" maxLength={24} placeholder="Learn more" value={form.cta} onChange={(e) => set({ cta: e.target.value })} /></Field>
          </>
        )}
        <Field label="Destination URL">
          <input type="url" className="field" placeholder="https://example.com" value={form.clickUrl ?? ''} onChange={(e) => set({ clickUrl: e.target.value || null })} />
        </Field>
        <p className="text-xs text-ink-2 md:col-span-2">
          Used by every ad in the unit without its own link. Empty = the default partner offer. Write {'{click_id}'} in the link to pass the click id to the partner.
        </p>
        {form.format === 'rewarded' && !unit && (
          <Field label="Watch time for the reward (seconds)"><input type="number" min={5} max={120} className="field" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} /></Field>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Status">
          <select className="field" value={form.isActive ? 'on' : 'off'} onChange={(e) => set({ isActive: e.target.value === 'on' })}>
            <option value="on">Active</option><option value="off">Inactive</option>
          </select>
        </Field>
        <Field label="Priority (0 to 100, higher shows first)"><input type="number" min={0} max={100} className="field" value={form.priority} onChange={(e) => set({ priority: Number(e.target.value) })} /></Field>
        <Field label="Max shows of each ad per visitor per day (0 = no limit)"><input type="number" min={0} max={100} className="field" value={form.dailyCap} onChange={(e) => set({ dailyCap: Number(e.target.value) })} /></Field>
        <Field label="Countries (ALL, or codes like IN, BD)"><input className="field" value={form.targetCountry} onChange={(e) => set({ targetCountry: e.target.value })} /></Field>
        <Field label="Device">
          <select className="field" value={form.targetDevice} onChange={(e) => set({ targetDevice: e.target.value })}>
            {[['ALL', 'All devices'], ['MOBILE', 'Mobile'], ['DESKTOP', 'Desktop'], ['ANDROID', 'Android only'], ['IOS', 'iPhone and iPad only']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <span className="hidden md:block" />
        <Field label="Start (optional)"><input type="datetime-local" className="field" value={toLocalInput(form.startAt)} onChange={(e) => set({ startAt: fromLocalInput(e.target.value) })} /></Field>
        <Field label="End (optional)"><input type="datetime-local" className="field" value={toLocalInput(form.endAt)} onChange={(e) => set({ endAt: fromLocalInput(e.target.value) })} /></Field>
      </div>

      {problems.length > 0 && <ul role="alert" className="list-inside list-disc rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {busy}</> : unit ? 'Save changes' : 'Create ad unit'}
        </button>
      </div>
    </form>
  )
}

function UnitAds({ unit, onChanged }: { unit: Unit; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  const [link, setLink] = useState('')
  const kind = kindOf(unit.format)
  const accept = kind === 'VIDEO' ? 'video/mp4,video/webm,image/*' : 'image/jpeg,image/png,image/webp,image/gif'

  const run = async (label: string, job: () => Promise<string[] | void>) => {
    setBusy(label)
    setProblems([])
    try {
      setProblems((await job()) ?? [])
      await onChanged()
    } catch (e) {
      setProblems([message(e)])
    } finally {
      setBusy('')
    }
  }
  const add = (files: File[]) => run('Uploading…', async () => {
    const read = await readAds(files.slice(0, 50), unit.format, (n) => setBusy(`Uploading ${n} of ${files.length}…`))
    for (const ad of read.ads) await call('/api/admin/ads', 'POST', { ...ad, networkUnitId: unit.id })
    return read.problems
  })
  const patch = (c: Creative, change: object) => call(`/api/admin/ads?id=${c.id}`, 'PATCH', { ...c, ...change })
  const replace = (c: Creative, files: File[]) => run('Replacing…', async () => {
    const read = await readAds(files, unit.format, () => {})
    const ad = read.ads[0]
    if (ad) await patch(c, { size: ad.size, image: ad.image, videoUrl: ad.videoUrl ?? null })
    return read.problems
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-sm font-bold text-ink">{unit.creatives.length} ads, {unit.creatives.filter((c) => c.isActive).length} active</h3>
        {kind === 'LINK' ? (
          <form
            className="flex min-w-60 flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void run('Adding…', async () => {
                await call('/api/admin/ads', 'POST', { name: `Link ${unit.creatives.length + 1}`, kind, clickUrl: link, networkUnitId: unit.id })
                setLink('')
              })
            }}
          >
            <input type="url" required aria-label="New landing page" placeholder="https://example.com/offer" className="field text-sm" value={link} onChange={(e) => setLink(e.target.value)} />
            <button className="btn btn-primary btn-sm" disabled={Boolean(busy)}>Add link</button>
          </form>
        ) : (
          <label className="btn btn-primary btn-sm cursor-pointer focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2">
            <Upload className="h-4 w-4" aria-hidden /> Add ads
            <input type="file" multiple accept={accept} className="sr-only" disabled={Boolean(busy)} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void add(f) }} />
          </label>
        )}
        {busy && <span role="status" className="flex items-center gap-1.5 text-sm text-ink-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {busy}</span>}
      </div>
      {problems.length > 0 && <ul role="alert" className="list-inside list-disc text-sm text-error">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      {unit.creatives.length === 0 && (
        <p className="text-sm text-ink-2">This unit has no ads of its own yet. Until you add some, its codes show your other matching ads.</p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {unit.creatives.map((c) => (
          <li key={c.id} className={`space-y-2 rounded-btn border border-rule bg-paper p-3 ${c.isActive ? '' : 'opacity-60'}`}>
            {c.videoUrl
              ? <video src={c.videoUrl} muted playsInline controls preload="metadata" aria-label={c.name} className="h-28 w-full rounded bg-charcoal object-contain" />
              // eslint-disable-next-line @next/next/no-img-element -- an uploaded ad at its own size
              : c.imageUrl && <img src={c.imageUrl} alt="" loading="lazy" className="h-28 w-full rounded bg-paper-2 object-contain" />}
            <p className="truncate text-sm font-semibold text-ink" title={c.name}>{c.name} {c.size && <span className="font-normal text-ink-2">{c.size}</span>}</p>
            <p className="text-xs text-ink-2">{int(c.impressions)} impressions, {int(c.clicks)} clicks{c.isActive ? '' : ', paused'}</p>
            <input
              type="url" defaultValue={c.clickUrl ?? ''} placeholder="Link of the ad unit" aria-label={`Landing page of ${c.name}`} className="field text-xs"
              onBlur={(e) => {
                const v = e.target.value.trim() || null
                if (v !== c.clickUrl) void run('Saving…', () => patch(c, { clickUrl: v }) as Promise<void>)
              }}
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => void run('Saving…', () => patch(c, { isActive: !c.isActive }) as Promise<void>)}>{c.isActive ? 'Pause' : 'Activate'}</button>
              {kind !== 'LINK' && (
                <label className="btn btn-secondary btn-sm cursor-pointer focus-within:ring-2 focus-within:ring-accent">
                  <RefreshCcw className="h-3.5 w-3.5" aria-hidden /> Replace
                  <input type="file" accept={kind === 'VIDEO' ? 'video/mp4,video/webm' : accept} className="sr-only" disabled={Boolean(busy)} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void replace(c, f) }} />
                </label>
              )}
              <button
                type="button" aria-label={`Delete ${c.name}`} className="btn btn-secondary btn-sm" disabled={Boolean(busy)}
                onClick={() => { if (window.confirm(`Delete "${c.name}"? Its numbers stay in the reports.`)) void run('Deleting…', () => call(`/api/admin/ads?id=${c.id}`, 'DELETE') as Promise<void>) }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function AdminAdUnitsPage() {
  const [units, setUnits] = useState<Unit[] | null>(null)
  const [range, setRange] = useState<string>('week')
  const [form, setForm] = useState<{ unit: Unit | null } | null>(null)
  const [open, setOpen] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(
    () => call<{ units: Unit[] }>(`/api/admin/ad-units?range=${range}`).then((d) => { setUnits(d.units); setError('') }, (e) => setError(message(e))),
    [range]
  )
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const act = async (url: string, method: string, body?: unknown) => {
    try {
      await call(url, method, body)
      await load()
    } catch (e) {
      setError(message(e))
    }
  }
  const now = new Date().toISOString()
  const status = (u: Unit) =>
    !u.isActive ? 'Paused' : u.startAt && u.startAt > now ? 'Scheduled' : u.endAt && u.endAt <= now ? 'Ended' : 'Active'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-ink"><LayoutTemplate className="h-6 w-6 text-accent" aria-hidden /> Ad Units</h1>
          <p className="mt-1 max-w-3xl text-sm text-ink-2">
            Create as many ad units as you like and put many ads in each: they rotate, and a page never shows the same ad twice while
            there are others. Publishers get a code per unit, and changes here are live on their websites within a minute.
            Format switches and fine targeting are in <Link href="/admin/ads" className="font-semibold text-accent hover:underline">Website Ads</Link>.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setForm({ unit: null })}><Plus className="h-4 w-4" aria-hidden /> Create new ad unit</button>
      </div>
      {error && <p role="alert" className="rounded-btn border border-error/30 bg-error-subtle p-4 text-sm text-error">{error}</p>}
      {form && (
        <UnitForm
          key={form.unit?.id ?? 'new'} unit={form.unit} onCancel={() => setForm(null)}
          onDone={async () => { setForm(null); await load() }}
        />
      )}

      <div className="flex gap-1" role="group" aria-label="Report period">
        {RANGES.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={range === key} onClick={() => setRange(key)} className={`btn btn-sm ${range === key ? 'btn-primary' : 'btn-secondary'}`}>{label}</button>
        ))}
      </div>

      {units === null && !error && <div className="h-40 animate-pulse rounded-card bg-paper-3" />}
      {units?.length === 0 && (
        <div className="card p-8 text-center text-sm text-ink-2">
          No ad units yet. Create one, upload your banners, and publishers can take its code right away.
        </div>
      )}
      <ul className="space-y-4">
        {units?.map((u) => {
          const s = status(u)
          const r = u.report
          const shown = open === u.id
          const cells: [string, string][] = [
            ['Requests', int(r.requests)], ['Successful', int(r.filled)], ['Impressions', int(r.impressions)], ['Clicks', int(r.clicks)],
            ['CTR', `${r.ctr}%`], ['Fill rate', `${r.fillRate}%`], ['Revenue', `$${r.revenue.toFixed(r.revenue && r.revenue < 1 ? 4 : 2)}`],
          ]
          return (
            <li key={u.id} className="card space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-bold text-ink">{u.name} <span className={`ml-1 ${s === 'Active' ? 'badge badge-success' : 'badge'}`}>{s}</span></h2>
                  <p className="mt-0.5 text-xs text-ink-2">
                    {typeOf(u.format).name}: {formatName(u.format)}. {u.creatives.length} ads, {int(u.placements)} publisher codes. Priority {u.priority}, {u.targetCountry}, {u.targetDevice.toLowerCase()} devices
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void act(`/api/admin/ad-units?id=${u.id}`, 'PATCH', { isActive: !u.isActive })}>
                    {u.isActive ? <><Pause className="h-3.5 w-3.5" aria-hidden /> Pause</> : <><Play className="h-3.5 w-3.5" aria-hidden /> Activate</>}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setForm({ unit: u }); window.scrollTo({ top: 0 }) }}><Pencil className="h-3.5 w-3.5" aria-hidden /> Edit</button>
                  <button
                    type="button" className="btn btn-secondary btn-sm" aria-label={`Delete ${u.name}`}
                    onClick={() => { if (window.confirm(`Delete "${u.name}"? Its ads and its ${u.placements} publisher codes stop showing. Past numbers stay in the reports.`)) void act(`/api/admin/ad-units?id=${u.id}`, 'DELETE') }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" aria-expanded={shown} onClick={() => setOpen(shown ? '' : u.id)}>
                    Ads and preview <ChevronDown className={`h-3.5 w-3.5 transition-transform ${shown ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-btn border border-rule bg-rule sm:grid-cols-4 xl:grid-cols-7">
                {cells.map(([label, value]) => (
                  <div key={label} className="bg-paper-2 p-3"><dt className="text-xs text-ink-2">{label}</dt><dd className="num mt-0.5 font-semibold text-ink">{value}</dd></div>
                ))}
              </dl>
              {shown && (
                <div className="grid gap-6 border-t border-rule pt-4 xl:grid-cols-2">
                  <UnitAds unit={u} onChanged={load} />
                  <div className="min-w-0"><AdPreview format={u.format} unit={u.id} /></div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-ink-2">
        Revenue is what publishers earned from clicks on these ads. A unit&apos;s own ads can also appear in older codes of the same type; those views count here too.
      </p>
    </div>
  )
}
