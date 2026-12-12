'use client'

import { useCallback, useEffect, useState } from 'react'
import { Settings, Save, Loader2, AlertCircle, RefreshCw, Radio } from 'lucide-react'

interface PostbackLogEntry {
  at: string
  source: 'GET' | 'POST'
  code: string | null
  uid: string | null
  type: string | null
  secretMatched: boolean
  secretHint?: string
  result: string
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState({
    landing_page_url: 'https://paisawin.online/register',
    landing_page_url_b: '',
    landing_split_b_pct: '0',
    postback_secret: 'pw_secret_changeme',
    pub_earn_amount: '0.05',
    traffic_earn_amount: '3.00',
    min_withdrawal: '15.00',
    usd_inr_rate: '',
  })
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [postbackLog, setPostbackLog] = useState<PostbackLogEntry[]>([])
  const [logLoading, setLogLoading] = useState(true)

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/config')
    const data = await res.json()
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch settings')
    }
    return data.data as Record<string, string>
  }, [])

  const fetchSettings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await loadSettings()
      setSettings((prev) => ({ ...prev, ...next }))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error loading configurations')
    } finally {
      setLoading(false)
    }
  }, [loadSettings])

  const loadPostbackLog = useCallback(async () => {
    const res = await fetch('/api/admin/postback-log')
    const data = await res.json()
    if (res.ok && data.success) return (data.data || []) as PostbackLogEntry[]
    return []
  }, [])

  const fetchPostbackLog = useCallback(async () => {
    setLogLoading(true)
    try {
      setPostbackLog(await loadPostbackLog())
    } catch {
      // Diagnostics only — a failure here should not block the settings page
    } finally {
      setLogLoading(false)
    }
  }, [loadPostbackLog])

  const saveSetting = async (key: string, value: string) => {
    setSavingKey(key)
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/admin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save configuration')
      }

      setSuccess(`Setting '${key}' saved successfully!`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Error saving ${key}`)
    } finally {
      setSavingKey(null)
    }
  }

  useEffect(() => {
    let active = true
    loadSettings()
      .then((next) => { if (active) setSettings((prev) => ({ ...prev, ...next })) })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Error loading configurations')
      })
      .finally(() => { if (active) setLoading(false) })
    loadPostbackLog()
      .then((entries) => { if (active) setPostbackLog(entries) })
      .catch(() => {})
      .finally(() => { if (active) setLogLoading(false) })
    return () => { active = false }
  }, [loadSettings, loadPostbackLog])

  return (
    <div className="space-y-8 max-w-3xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Settings className="h-8 w-8 text-accent" />
            Global Settings
          </h1>
          <p className="text-ink-2 mt-1">Configure conversion values, routing URLs, and payout rules</p>
        </div>
        <button
          onClick={() => {
            fetchSettings()
            fetchPostbackLog()
          }}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-btn bg-paper border border-rule text-ink hover:text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-btn bg-success-subtle border border-success/30 text-success text-sm">
          {success}
        </div>
      )}

      {/* Settings Cards */}
      <div className="space-y-6">
        <SettingInputCard
          title="Landing Page Redirect URL"
          description="The direct destination URL where all referral links point to."
          value={settings.landing_page_url}
          onChange={(val) => setSettings((s) => ({ ...s, landing_page_url: val }))}
          onSave={() => saveSetting('landing_page_url', settings.landing_page_url)}
          saving={savingKey === 'landing_page_url'}
          loading={loading}
          placeholder="https://paisawin.online/register"
        />

        <SettingInputCard
          title="Second Landing Page URL (split)"
          description="Optional. Default-landing traffic is split per visitor between the URL above and this one (e.g. PaisaX). Each visitor keeps the same site for 7 days. Links with a custom destination are never split. That site must send postbacks with the same secret."
          value={settings.landing_page_url_b}
          onChange={(val) => setSettings((s) => ({ ...s, landing_page_url_b: val }))}
          onSave={() => saveSetting('landing_page_url_b', settings.landing_page_url_b)}
          saving={savingKey === 'landing_page_url_b'}
          loading={loading}
          placeholder="https://www.paisax.in/register"
        />

        <SettingInputCard
          title="Traffic Share to Second Landing (%)"
          description="Whole percent of new visitors sent to the second landing page. 50 = half and half, 0 = split off."
          value={settings.landing_split_b_pct}
          onChange={(val) => setSettings((s) => ({ ...s, landing_split_b_pct: val }))}
          onSave={() => saveSetting('landing_split_b_pct', settings.landing_split_b_pct)}
          saving={savingKey === 'landing_split_b_pct'}
          loading={loading}
          placeholder="50"
        />

        <SettingInputCard
          title="Postback API Secret Token"
          description="Secret token verifying postbacks from paisawin.online."
          value={settings.postback_secret}
          onChange={(val) => setSettings((s) => ({ ...s, postback_secret: val }))}
          onSave={() => saveSetting('postback_secret', settings.postback_secret)}
          saving={savingKey === 'postback_secret'}
          loading={loading}
          placeholder="pw_secret_changeme"
        />

        <SettingInputCard
          title="Publisher Conversion Reward"
          description="The amount in USD ($) credited per validated publisher signup conversion."
          value={settings.pub_earn_amount}
          onChange={(val) => setSettings((s) => ({ ...s, pub_earn_amount: val }))}
          onSave={() => saveSetting('pub_earn_amount', settings.pub_earn_amount)}
          saving={savingKey === 'pub_earn_amount'}
          loading={loading}
          placeholder="0.05"
        />

        <SettingInputCard
          title="Traffic Conversion Reward"
          description="The amount in USD ($) credited per validated traffic signup conversion."
          value={settings.traffic_earn_amount}
          onChange={(val) => setSettings((s) => ({ ...s, traffic_earn_amount: val }))}
          onSave={() => saveSetting('traffic_earn_amount', settings.traffic_earn_amount)}
          saving={savingKey === 'traffic_earn_amount'}
          loading={loading}
          placeholder="3.00"
        />

        <SettingInputCard
          title="Minimum Withdrawal Limit (USD)"
          description="Minimum settled available balance required to request a daily withdrawal (enforced floor: $15.00)."
          value={settings.min_withdrawal}
          onChange={(val) => setSettings((s) => ({ ...s, min_withdrawal: val }))}
          onSave={() => saveSetting('min_withdrawal', settings.min_withdrawal)}
          saving={savingKey === 'min_withdrawal'}
          loading={loading}
          placeholder="15.00"
          quickAction={{
            label: 'Set $15.00',
            onClick: () => {
              setSettings((s) => ({ ...s, min_withdrawal: '15.00' }))
              void saveSetting('min_withdrawal', '15.00')
            },
          }}
        />

        <SettingInputCard
          title="USD to INR rate (bank payouts)"
          description="INR paid per 1 USD on bank (INR) withdrawals. Each request stores the rate it used. While this is empty, INR withdrawals stay switched off."
          value={settings.usd_inr_rate}
          onChange={(val) => setSettings((s) => ({ ...s, usd_inr_rate: val }))}
          onSave={() => saveSetting('usd_inr_rate', settings.usd_inr_rate)}
          saving={savingKey === 'usd_inr_rate'}
          loading={loading}
          placeholder="84.50"
        />

        <PostbackLogCard
          entries={postbackLog}
          loading={logLoading}
          onRefresh={fetchPostbackLog}
        />
      </div>
    </div>
  )
}

function PostbackLogCard({
  entries,
  loading,
  onRefresh,
}: {
  entries: PostbackLogEntry[]
  loading: boolean
  onRefresh: () => void
}) {
  return (
    <div className="bg-paper border border-rule rounded-card p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-ink flex items-center gap-2">
            <Radio className="h-4 w-4 text-accent" />
            Recent Postback Activity
          </h3>
          <p className="text-ink-2 text-xs mt-1">
            The last 25 postbacks received from external platforms. An empty list means nothing is
            calling <span className="font-mono">/api/postback</span> at all.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex h-9 w-9 items-center justify-center rounded-btn bg-paper-2 border border-rule text-ink-2 hover:text-ink hover:bg-paper-3 transition active:translate-y-px disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-muted text-sm">Loading...</p>
      ) : entries.length === 0 ? (
        <p className="text-muted text-sm">
          No postback has reached the server yet. Verify that the external platform sends the
          conversion callback with the tracking code it received in the <span className="font-mono">ref</span> parameter.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-ink-2 border-b border-rule">
                <th className="py-2 pr-3">Time</th>
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">UID</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Secret sent</th>
                <th className="py-2">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink">
              {entries.map((entry, i) => (
                <tr key={`${entry.at}-${i}`}>
                  <td className="py-2 pr-3 whitespace-nowrap text-ink-2">
                    {new Date(entry.at).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3 font-mono">{entry.code ?? '—'}</td>
                  <td className="py-2 pr-3 font-mono">{entry.uid ?? '—'}</td>
                  <td className="py-2 pr-3">{entry.type ?? '—'}</td>
                  <td className={`py-2 pr-3 font-mono ${entry.secretMatched ? 'text-ink-2' : 'text-error'}`}>
                    {entry.secretHint ?? '—'}
                  </td>
                  <td
                    className={`py-2 font-semibold ${
                      entry.result.startsWith('credited') ? 'text-success' : 'text-error'
                    }`}
                  >
                    {entry.result}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

interface SettingCardProps {
  title: string
  description: string
  value: string
  onChange: (val: string) => void
  onSave: () => void
  saving: boolean
  loading: boolean
  placeholder: string
  quickAction?: { label: string; onClick: () => void }
}

function SettingInputCard({
  title,
  description,
  value,
  onChange,
  onSave,
  saving,
  loading,
  placeholder,
  quickAction,
}: SettingCardProps) {
  return (
    <div className="bg-paper border border-rule rounded-card p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-ink">{title}</h3>
          <p className="text-ink-2 text-xs mt-1">{description}</p>
        </div>
        {quickAction && (
          <button
            type="button"
            disabled={loading || saving}
            onClick={quickAction.onClick}
            className="px-3 py-1.5 rounded-btn bg-accent-subtle border border-accent-soft text-accent text-xs font-semibold hover:bg-accent-subtle transition disabled:opacity-50"
          >
            {quickAction.label}
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <input
          type="text"
          value={loading ? 'Loading...' : value}
          disabled={loading || saving}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition disabled:opacity-50 text-sm font-mono"
        />
        <button
          onClick={onSave}
          disabled={loading || saving}
          className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold rounded-btn px-5 py-3 shadow-xs active:translate-y-px transition disabled:opacity-50 select-none text-sm shrink-0"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save
            </>
          )}
        </button>
      </div>
    </div>
  )
}
