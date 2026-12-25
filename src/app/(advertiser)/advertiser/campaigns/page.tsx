'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import AdvertiserCampaignList, {
  type AdvertiserCampaign,
  DEVICE_LABEL,
  TYPE_LABEL,
} from '@/components/AdvertiserCampaignList'
import { fromLocalInput, toLocalInput } from '@/lib/utils'

type Form = {
  name: string
  destinationUrl: string
  description: string
  campaignType: string
  trafficRequirements: string
  targetCountry: string
  targetDevice: string
  cpmRate: string
  dailyBudget: string
  totalBudget: string
  startAt: string
  endAt: string
}

const EMPTY: Form = {
  name: '',
  destinationUrl: '',
  description: '',
  campaignType: 'WEBSITE_TRAFFIC',
  trafficRequirements: '',
  targetCountry: 'IN',
  targetDevice: 'ALL',
  cpmRate: '1.00',
  dailyBudget: '10',
  totalBudget: '100',
  startAt: '',
  endAt: '',
}
const NUMERIC = ['cpmRate', 'dailyBudget', 'totalBudget'] as const

function toForm(c: AdvertiserCampaign): Form {
  return {
    name: c.name,
    destinationUrl: c.destinationUrl,
    description: c.description,
    campaignType: c.campaignType,
    trafficRequirements: c.trafficRequirements,
    targetCountry: c.targetCountry,
    targetDevice: c.targetDevice,
    cpmRate: c.cpmRate.toFixed(2),
    dailyBudget: String(c.dailyBudget),
    totalBudget: String(c.totalBudget),
    startAt: toLocalInput(c.startAt),
    endAt: toLocalInput(c.endAt),
  }
}

export default function AdvertiserCampaignsPage() {
  const [campaigns, setCampaigns] = useState<AdvertiserCampaign[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<AdvertiserCampaign | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    const res = await fetch('/api/advertiser/campaigns', { cache: 'no-store' })
    if (res.status === 401) {
      window.location.href = '/advertiser/login'
      return
    }
    const json = await res.json()
    if (json.success) setCampaigns(json.data.campaigns)
    setLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => {
      if (new URLSearchParams(window.location.search).get('new') === '1') setOpen(true)
      return load()
    })
  }, [load])

  const startCreate = () => {
    setEditing(null)
    setForm(EMPTY)
    setError('')
    setOpen(true)
  }
  const startEdit = (c: AdvertiserCampaign) => {
    setEditing(c)
    setForm(toForm(c))
    setError('')
    setOpen(true)
  }

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload: Record<string, string | number | null> = {}
      const base = editing ? toForm(editing) : null
      for (const k of Object.keys(form) as (keyof Form)[]) {
        if (base && base[k] === form[k]) continue
        if (k === 'startAt' || k === 'endAt') payload[k] = fromLocalInput(form[k])
        else payload[k] = (NUMERIC as readonly string[]).includes(k) ? Number(form[k]) : form[k].trim()
      }
      const res = await fetch(editing ? `/api/advertiser/campaigns/${editing.id}` : '/api/advertiser/campaigns', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not save the campaign')
      setNotice(
        !editing
          ? 'Campaign submitted. It is pending approval and starts once Ads2Pub approves it.'
          : json.data.resubmitted
            ? 'Changes saved. The campaign is back in review and will run again once approved.'
            : 'Changes saved.'
      )
      setOpen(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the campaign')
    } finally {
      setSaving(false)
    }
  }

  const cpm = Number(form.cpmRate) || 0
  const daily = Number(form.dailyBudget) || 0
  const estClicks = cpm > 0 ? Math.floor((daily / cpm) * 1000) : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Campaigns</h1>
          <p className="mt-1 text-sm text-ink-2">
            Every new campaign is reviewed by Ads2Pub before it runs. You pay your CPM rate per 1,000 valid, unique, targeted
            visits.
          </p>
        </div>
        <button className="btn btn-primary" onClick={startCreate}>
          <Plus className="h-4 w-4" aria-hidden /> New campaign
        </button>
      </div>

      {notice && (
        <div role="status" className="rounded-btn border border-success/30 bg-success-subtle p-3 text-sm text-success">
          {notice}
        </div>
      )}

      <section className="card">
        {loading ? (
          <div className="m-4 h-32 animate-pulse rounded-btn bg-paper-3" />
        ) : (
          <AdvertiserCampaignList campaigns={campaigns} onChanged={() => void load()} onEdit={startEdit} />
        )}
      </section>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4">
          <div className="fixed inset-0 bg-charcoal/60" onClick={() => setOpen(false)} />
          <form
            onSubmit={submit}
            className="relative z-10 my-auto w-full max-w-2xl space-y-4 rounded-card border border-rule bg-paper p-5 sm:p-6"
            aria-labelledby="cf-title"
          >
            <div className="flex items-center justify-between">
              <h2 id="cf-title" className="text-lg font-bold text-ink">
                {editing ? `Edit ${editing.name}` : 'Create campaign'}
              </h2>
              <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary btn-sm" aria-label="Close">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {editing && (
              <p className="text-xs text-ink-2">
                Budget changes apply at once. Changing the name, URL, description, type, targeting, CPM or requirements sends the
                campaign back for approval.
              </p>
            )}
            {error && <p className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</p>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="c-name" className="label">Campaign name</label>
                <input id="c-name" className="field" required maxLength={120} value={form.name} onChange={set('name')} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="c-url" className="label">Destination URL</label>
                <input
                  id="c-url"
                  className="field font-mono"
                  type="url"
                  required
                  placeholder="https://your-site.com/landing"
                  value={form.destinationUrl}
                  onChange={set('destinationUrl')}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="c-desc" className="label">Campaign description</label>
                <textarea id="c-desc" className="field min-h-20 py-2" maxLength={1000} value={form.description} onChange={set('description')} />
              </div>
              <div>
                <label htmlFor="c-type" className="label">Campaign type</label>
                <select id="c-type" className="field" value={form.campaignType} onChange={set('campaignType')}>
                  {Object.entries(TYPE_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="c-device" className="label">Target device</label>
                <select id="c-device" className="field" value={form.targetDevice} onChange={set('targetDevice')}>
                  {Object.entries(DEVICE_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="c-country" className="label">Target country</label>
                <input
                  id="c-country"
                  className="field uppercase"
                  required
                  maxLength={3}
                  list="countries"
                  value={form.targetCountry}
                  onChange={set('targetCountry')}
                  aria-describedby="c-country-hint"
                />
                <datalist id="countries">
                  {['ALL', 'IN', 'US', 'GB', 'AE', 'BD', 'PK', 'NP', 'ID', 'BR'].map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <p id="c-country-hint" className="mt-1 text-xs text-ink-2">2-letter code such as IN, or ALL.</p>
              </div>
              <div>
                <label htmlFor="c-cpm" className="label">CPM rate (USD)</label>
                <input id="c-cpm" className="field num" type="number" required min={0.5} max={100} step={0.1} value={form.cpmRate} onChange={set('cpmRate')} aria-describedby="c-cpm-hint" />
                <p id="c-cpm-hint" className="mt-1 text-xs text-ink-2">Per 1,000 valid visits, steps of $0.10, minimum $0.50.</p>
              </div>
              <div>
                <label htmlFor="c-daily" className="label">Daily budget (USD)</label>
                <input id="c-daily" className="field num" type="number" required min={1} step={0.01} value={form.dailyBudget} onChange={set('dailyBudget')} />
              </div>
              <div>
                <label htmlFor="c-total" className="label">Total budget (USD)</label>
                <input id="c-total" className="field num" type="number" required min={1} step={0.01} value={form.totalBudget} onChange={set('totalBudget')} />
              </div>
              <div>
                <label htmlFor="c-start" className="label">Start (optional)</label>
                <input id="c-start" className="field" type="datetime-local" value={form.startAt} onChange={set('startAt')} aria-describedby="c-window-hint" />
              </div>
              <div>
                <label htmlFor="c-end" className="label">End (optional)</label>
                <input id="c-end" className="field" type="datetime-local" value={form.endAt} onChange={set('endAt')} aria-describedby="c-window-hint" />
              </div>
              <p id="c-window-hint" className="-mt-2 text-xs text-ink-2 sm:col-span-2">Your local time. An approved campaign only runs between these times.</p>
              <div className="sm:col-span-2">
                <label htmlFor="c-req" className="label">Traffic requirements</label>
                <textarea
                  id="c-req"
                  className="field min-h-20 py-2"
                  maxLength={1000}
                  placeholder="e.g. Telegram and WhatsApp only, no adult or incentivised traffic"
                  value={form.trafficRequirements}
                  onChange={set('trafficRequirements')}
                />
              </div>
            </div>

            <p className="num text-xs text-ink-2">
              At this CPM your daily budget buys up to {estClicks.toLocaleString()} valid visits a day. Campaigns pause automatically
              when the total budget or your wallet balance runs out.
            </p>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {editing ? 'Save changes' : 'Submit for approval'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
