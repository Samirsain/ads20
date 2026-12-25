'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Images, Loader2, AlertCircle, Plus, Trash2, Pencil, X } from 'lucide-react'
import { AD_FORMATS, BANNER_SIZES, type AdKind, type RepeatPolicy } from '@/lib/bannerAds'
import { fromLocalInput, toLocalInput } from '@/lib/utils'

type Stats = { served: number; viewable: number; clicks: number }
type Creative = {
  id: string
  name: string
  kind: AdKind
  size: string | null
  title: string
  body: string
  cta: string
  campaignId: string | null
  networkUnitId?: string | null
  clickUrl?: string | null
  targetCountry: string
  targetDevice: string
  targetBrowser: string
  targetOs: string
  priority: number
  startAt: string | null
  endAt: string | null
  videoUrl: string | null
  rewardSeconds: number
  weight: number
  dailyCap: number
  isActive: boolean
  imageUrl: string
  stats: Stats
  campaign: { name: string; status: string; advertiser: { name: string } } | null
}
type CampaignOption = { id: string; name: string; status: string; advertiser: { name: string } }
type Form = Omit<Creative, 'id' | 'imageUrl' | 'stats' | 'campaign'> & { image?: string; preview?: string }

const EMPTY: Form = {
  name: '', kind: 'BANNER', size: '300x250', title: '', body: '', cta: '', campaignId: null,
  targetCountry: 'ALL', targetDevice: 'ALL', targetBrowser: 'ALL', targetOs: 'ALL',
  priority: 0, startAt: null, endAt: null, videoUrl: null, rewardSeconds: 15, weight: 1, dailyCap: 0, isActive: true,
}
const inputCls =
  'w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-3 py-2 text-sm text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent'
const ctr = (s: Stats) => (s.viewable ? ((s.clicks / s.viewable) * 100).toFixed(2) + '%' : '-')

// Banners keep their exact pixels (GIF animation too); native/interstitial photos are downscaled.
function readImage(file: File, kind: AdKind, size: string | null): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      if (kind === 'BANNER') {
        const [w, h] = (size ?? '').split('x').map(Number)
        if (img.width * h !== img.height * w) {
          return reject(new Error(`This image is ${img.width}x${img.height}; a ${size} banner needs that exact size (or 2x).`))
        }
        const r = new FileReader()
        r.onload = () => resolve(String(r.result))
        r.onerror = () => reject(new Error('Could not read that file'))
        return r.readAsDataURL(file)
      }
      const scale = Math.min(1, 1200 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image. Use JPEG, PNG, WebP or GIF.'))
    }
    img.src = url
  })
}

export default function AdminAdsPage() {
  const [creatives, setCreatives] = useState<Creative[]>([])
  const [byFormat, setByFormat] = useState<Record<string, Stats>>({})
  const [formatsOff, setFormatsOff] = useState<string[]>([])
  const [campaigns, setCampaigns] = useState<CampaignOption[]>([])
  const [policy, setPolicy] = useState<RepeatPolicy>('repeat')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState<Form | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const apply = (data: { creatives: Creative[]; byFormat: Record<string, Stats>; formatsOff: string[]; campaigns: CampaignOption[]; repeatPolicy: RepeatPolicy }) => {
    setCreatives(data.creatives)
    setByFormat(data.byFormat)
    setFormatsOff(data.formatsOff)
    setCampaigns(data.campaigns)
    setPolicy(data.repeatPolicy)
  }
  const fetchAds = useCallback(async () => {
    const res = await fetch('/api/admin/ads')
    const data = await res.json()
    if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load ads')
    return data.data
  }, [])
  const load = async () => apply(await fetchAds())
  useEffect(() => {
    let active = true
    fetchAds()
      .then((d) => { if (active) apply(d) })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Failed to load ads') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchAds])

  const call = async (method: string, url: string, body?: unknown) => {
    setError('')
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.success) throw new Error(data.error || 'Request failed')
  }

  const toggleFormat = async (key: string) => {
    const next = formatsOff.includes(key) ? formatsOff.filter((k) => k !== key) : [...formatsOff, key]
    try {
      await call('PUT', '/api/admin/ads', { formatsOff: next })
      setFormatsOff(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const changePolicy = async (next: RepeatPolicy) => {
    try {
      await call('PUT', '/api/admin/ads', { repeatPolicy: next })
      setPolicy(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const strip = (c: Creative | Form): Form => {
    const { name, kind, size, title, body, cta, campaignId, targetCountry, targetDevice, targetBrowser, targetOs } = c
    const { networkUnitId, clickUrl, priority, startAt, endAt, videoUrl, rewardSeconds, weight, dailyCap, isActive } = c
    return {
      name, kind, size, title, body, cta, campaignId, networkUnitId, clickUrl, targetCountry, targetDevice, targetBrowser, targetOs,
      priority, startAt, endAt, videoUrl: kind === 'VIDEO' ? videoUrl : null, rewardSeconds, weight, dailyCap, isActive,
    }
  }

  const toggleActive = async (c: Creative) => {
    try {
      await call('PATCH', `/api/admin/ads?id=${c.id}`, { ...strip(c), isActive: !c.isActive })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const remove = async (c: Creative) => {
    if (!window.confirm(`Delete "${c.name}"? Its stats stay in the reports.`)) return
    try {
      await call('DELETE', `/api/admin/ads?id=${c.id}`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  const save = async () => {
    if (!form) return
    setSaving(true)
    try {
      const body = { ...strip(form), ...(form.image ? { image: form.image } : {}) }
      if (editId) await call('PATCH', `/api/admin/ads?id=${editId}`, body)
      else await call('POST', '/api/admin/ads', body)
      setForm(null)
      setEditId(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f))
  const onFile = async (file: File | undefined) => {
    if (!file || !form) return
    try {
      const image = await readImage(file, form.kind, form.size)
      set({ image, preview: image })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that image')
    }
  }

  const live = (kind: AdKind, size?: string) =>
    creatives.filter((c) => c.isActive && c.kind === kind && (!size || c.size === size)).length

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Images className="h-8 w-8 text-accent" />
            Website Ads
          </h1>
          <p className="text-ink-2 mt-1 max-w-3xl">
            Creatives the a2p.js head code rotates on publisher websites. Every slot on a page gets a different ad:
            highest priority first, then by weight, skipping ads the visitor saw recently and any that hit their daily
            cap. <Link href="/admin/ad-monitor" className="font-semibold text-accent hover:underline">Ad Monitor</Link>{' '}
            shows what was served and why. Banner sizes
            with no creative here show the static files from <code>public/creatives</code>; other empty slots collapse.
          </p>
        </div>
        <button
          onClick={() => {
            setEditId(null)
            setForm({ ...EMPTY })
          }}
          className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold rounded-btn px-5 py-3 text-sm shrink-0"
        >
          <Plus className="h-4 w-4" /> Add creative
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {form && (
        <div className="bg-paper border border-rule rounded-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">{editId ? 'Edit creative' : 'New creative'}</h2>
            <button onClick={() => setForm(null)} aria-label="Close form" className="p-2 text-muted hover:text-ink">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm text-ink-2 space-y-1">
              <span>Name (admin only)</span>
              <input className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Type</span>
              <select
                className={inputCls}
                value={form.kind}
                onChange={(e) => set({ kind: e.target.value as AdKind, image: undefined, preview: undefined })}
              >
                <option value="BANNER">Banner</option>
                <option value="NATIVE">Native (in-feed, recommendation, image, article)</option>
                <option value="INTERSTITIAL">Interstitial (full-screen, image, mobile, page transition)</option>
                <option value="VIDEO">Video (in-page and rewarded)</option>
                <option value="LINK">Link (popunder and direct link)</option>
              </select>
            </label>
            {form.kind === 'BANNER' && (
              <label className="text-sm text-ink-2 space-y-1">
                <span>Banner size</span>
                <select
                  className={inputCls}
                  value={form.size ?? ''}
                  onChange={(e) => set({ size: e.target.value, image: undefined, preview: undefined })}
                >
                  {BANNER_SIZES.map((s) => (
                    <option key={s.size} value={s.size}>
                      {s.size} {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {form.kind !== 'LINK' && <div className="flex flex-col md:flex-row gap-4 items-start">
            <label className="text-sm text-ink-2 space-y-1 md:w-1/3">
              <span>
                Image{' '}
                {form.kind === 'BANNER'
                  ? `(exactly ${form.size}, or 2x)`
                  : form.kind === 'VIDEO'
                    ? '(poster shown before the video plays, 1280x720)'
                    : form.kind === 'NATIVE'
                    ? '(landscape 1200x628 works best)'
                    : '(square 1080x1080 works best)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className={inputCls}
                onChange={(e) => onFile(e.target.files?.[0])}
              />
              {editId && !form.image && <span className="text-xs text-muted">Leave empty to keep the current image.</span>}
            </label>
            {form.preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.preview} alt="Preview of the uploaded creative" className="max-h-40 max-w-full border border-rule rounded" />
            )}
          </div>}

          {form.kind !== 'BANNER' && form.kind !== 'LINK' && (
            <div className="grid gap-4 md:grid-cols-3">
              <label className="text-sm text-ink-2 space-y-1">
                <span>Headline (max 90)</span>
                <input className={inputCls} maxLength={90} value={form.title} onChange={(e) => set({ title: e.target.value })} />
              </label>
              <label className="text-sm text-ink-2 space-y-1">
                <span>Description (max 200)</span>
                <input className={inputCls} maxLength={200} value={form.body} onChange={(e) => set({ body: e.target.value })} />
              </label>
              <label className="text-sm text-ink-2 space-y-1">
                <span>Button text (max 24)</span>
                <input className={inputCls} maxLength={24} value={form.cta} placeholder="Learn more" onChange={(e) => set({ cta: e.target.value })} />
              </label>
            </div>
          )}

          {form.kind === 'VIDEO' && (
            <div className="grid gap-4 md:grid-cols-3">
              <label className="text-sm text-ink-2 space-y-1 md:col-span-2">
                <span>Video link (https, MP4 with H.264 video)</span>
                <input
                  type="url"
                  className={inputCls}
                  placeholder="https://cdn.example.com/ad.mp4"
                  value={form.videoUrl ?? ''}
                  onChange={(e) => set({ videoUrl: e.target.value || null })}
                />
              </label>
              <label className="text-sm text-ink-2 space-y-1">
                <span>Watch time for a reward (5 to 120 seconds)</span>
                <input type="number" min={5} max={120} className={inputCls} value={form.rewardSeconds} onChange={(e) => set({ rewardSeconds: Number(e.target.value) })} />
              </label>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm text-ink-2 space-y-1">
              <span>Landing page (used when no campaign is chosen)</span>
              <input type="url" className={inputCls} placeholder="https://example.com" value={form.clickUrl ?? ''} onChange={(e) => set({ clickUrl: e.target.value || null })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Advertiser campaign (clicks go there and are billed)</span>
              <select
                className={inputCls}
                value={form.campaignId ?? ''}
                onChange={(e) => set({ campaignId: e.target.value || null })}
              >
                <option value="">None: the landing page, or the default partner offer</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.advertiser.name}: {c.name} ({c.status.toLowerCase()})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Rotation weight (0 to 100; 2 shows twice as often as 1)</span>
              <input type="number" min={0} max={100} className={inputCls} value={form.weight} onChange={(e) => set({ weight: Number(e.target.value) })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Max shows per visitor per day (0 = no limit)</span>
              <input type="number" min={0} max={100} className={inputCls} value={form.dailyCap} onChange={(e) => set({ dailyCap: Number(e.target.value) })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Country (ALL or 2-letter code, e.g. IN)</span>
              <input className={inputCls} value={form.targetCountry} onChange={(e) => set({ targetCountry: e.target.value })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Device</span>
              <select className={inputCls} value={form.targetDevice} onChange={(e) => set({ targetDevice: e.target.value })}>
                {['ALL', 'MOBILE', 'ANDROID', 'IOS', 'DESKTOP'].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Browser</span>
              <select className={inputCls} value={form.targetBrowser} onChange={(e) => set({ targetBrowser: e.target.value })}>
                {['ALL', 'CHROME', 'SAFARI', 'FIREFOX', 'EDGE', 'SAMSUNG', 'OPERA'].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Operating system</span>
              <select className={inputCls} value={form.targetOs} onChange={(e) => set({ targetOs: e.target.value })}>
                {['ALL', 'ANDROID', 'IOS', 'WINDOWS', 'MACOS', 'LINUX'].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Priority (0 to 100; higher is always shown first)</span>
              <input type="number" min={0} max={100} className={inputCls} value={form.priority} onChange={(e) => set({ priority: Number(e.target.value) })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>Start (your local time; empty = now)</span>
              <input type="datetime-local" className={inputCls} value={toLocalInput(form.startAt)} onChange={(e) => set({ startAt: fromLocalInput(e.target.value) })} />
            </label>
            <label className="text-sm text-ink-2 space-y-1">
              <span>End (empty = no end)</span>
              <input type="datetime-local" className={inputCls} value={toLocalInput(form.endAt)} onChange={(e) => set({ endAt: fromLocalInput(e.target.value) })} />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="px-4 py-2 rounded-btn border border-rule text-sm text-ink">
              Cancel
            </button>
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold rounded-btn px-5 py-2 text-sm disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editId ? 'Save changes' : 'Add creative'}
            </button>
          </div>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">Creatives</h2>
        {loading ? (
          <p className="text-muted text-sm flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </p>
        ) : creatives.length === 0 ? (
          <p className="text-muted text-sm">No creatives yet. Banners still show the static files until you add some.</p>
        ) : (
          <div className="overflow-x-auto bg-paper border border-rule rounded-card">
            <table className="w-full text-sm">
              <thead className="text-left text-muted border-b border-rule">
                <tr>
                  <th className="p-3">Creative</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Advertiser</th>
                  <th className="p-3">Targeting</th>
                  <th className="p-3 text-right">Priority / weight / cap</th>
                  <th className="p-3 text-right">7 days: served / viewable / clicks (CTR)</th>
                  <th className="p-3">Status</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {creatives.map((c) => (
                  <tr key={c.id} className="border-b border-rule last:border-0 align-middle">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {c.imageUrl && <img src={c.imageUrl} alt="" className="h-10 w-16 object-contain bg-paper-2 rounded" />}
                        <div>
                          <div className="font-medium text-ink">{c.name}</div>
                          {c.title && <div className="text-xs text-muted">{c.title}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-ink-2">{c.kind === 'BANNER' ? c.size : c.kind.toLowerCase()}</td>
                    <td className="p-3 text-ink-2">{c.campaign ? `${c.campaign.advertiser.name}: ${c.campaign.name}` : c.clickUrl ? 'Own landing page' : 'Default offer'}</td>
                    <td className="p-3 text-ink-2">
                      {c.targetCountry} / {c.targetDevice} / {c.targetOs} / {c.targetBrowser}
                      {(c.startAt || c.endAt) && (
                        <div className="text-xs text-muted">
                          {c.startAt ? new Date(c.startAt).toLocaleString('en-IN') : 'now'} to{' '}
                          {c.endAt ? new Date(c.endAt).toLocaleString('en-IN') : 'no end'}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {c.priority} / {c.weight} / {c.dailyCap || '∞'}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {c.stats.served} / {c.stats.viewable} / {c.stats.clicks} ({ctr(c.stats)})
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => toggleActive(c)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${c.isActive ? 'bg-success-subtle text-success' : 'bg-paper-3 text-muted'}`}
                      >
                        {c.isActive ? 'Live' : 'Off'}
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-1 justify-end">
                        <button
                          aria-label={`Edit ${c.name}`}
                          className="p-2 text-muted hover:text-ink"
                          onClick={() => {
                            setEditId(c.id)
                            setForm({ ...strip(c), preview: c.imageUrl })
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {!c.id.startsWith('static_') && <button aria-label={`Delete ${c.name}`} className="p-2 text-muted hover:text-error" onClick={() => remove(c)}>
                          <Trash2 className="h-4 w-4" />
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-ink">When a page has more slots than ads</h2>
        <label className="block text-sm text-ink-2 space-y-1 max-w-xl">
          <span>Every fitting ad is already on the page. The extra slot should</span>
          <select className={inputCls} value={policy} onChange={(e) => changePolicy(e.target.value as RepeatPolicy)}>
            <option value="repeat">Repeat the ad shown least on that page (the slot keeps earning)</option>
            <option value="empty">Stay empty and collapse (never the same ad twice on a page)</option>
          </select>
        </label>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-ink">Ad formats ({AD_FORMATS.length})</h2>
        <p className="text-sm text-ink-2">Turning a format off stops it on every publisher site within a minute.</p>
        <div className="overflow-x-auto bg-paper border border-rule rounded-card">
          <table className="w-full text-sm">
            <thead className="text-left text-muted border-b border-rule">
              <tr>
                <th className="p-3">Format</th>
                <th className="p-3">How publishers add it</th>
                <th className="p-3 text-right">Live creatives</th>
                <th className="p-3 text-right">7 days: served / viewable / clicks (CTR)</th>
                <th className="p-3">On</th>
              </tr>
            </thead>
            <tbody>
              {AD_FORMATS.map((f) => {
                const s = byFormat[f.key] ?? { served: 0, viewable: 0, clicks: 0 }
                const on = !formatsOff.includes(f.key)
                return (
                  <tr key={f.key} className="border-b border-rule last:border-0">
                    <td className="p-3 font-medium text-ink">{f.name}</td>
                    <td className="p-3 text-xs text-muted font-mono">{f.how}</td>
                    <td className="p-3 text-right tabular-nums">
                      {f.kind === 'BANNER' && !f.size && f.key !== 'sticky' ? live('BANNER') : f.key === 'sticky' ? live('BANNER', '320x50') + live('BANNER', '728x90') : live(f.kind, f.size)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {s.served} / {s.viewable} / {s.clicks} ({ctr(s)})
                    </td>
                    <td className="p-3">
                      <button
                        role="switch"
                        aria-checked={on}
                        aria-label={f.name}
                        onClick={() => toggleFormat(f.key)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${on ? 'bg-success-subtle text-success' : 'bg-paper-3 text-muted'}`}
                      >
                        {on ? 'On' : 'Off'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
