'use client'

import { useEffect, useState } from 'react'
import { UsersRound, Save, Loader2, AlertCircle, Upload, Trash2, Crown, ExternalLink } from 'lucide-react'
import type { TeamMember } from '@/lib/team'

const MAX_PHOTO_PX = 640

// Downscales the upload in the browser so the stored image stays small (~50-100 KB).
function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, MAX_PHOTO_PX / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ffffff' // JPEG has no alpha; transparent PNGs would turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image. Use a JPEG, PNG or WebP file.'))
    }
    img.src = url
  })
}

const inputCls =
  'w-full bg-paper border border-rule-strong focus:border-accent rounded-btn px-4 py-3 text-sm text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition disabled:opacity-50'

export default function AdminTeamPage() {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/admin/team')
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load leadership team')
        if (active) setMembers(data.data)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load leadership team')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const update = (index: number, patch: Partial<TeamMember>) => {
    setSuccess('')
    setMembers((list) => list.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  }

  const onPhoto = async (index: number, file: File | undefined) => {
    if (!file) return
    setError('')
    try {
      update(index, { photo: await readPhoto(file) })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not read that image')
    }
  }

  const save = async () => {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const res = await fetch('/api/admin/team', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(members),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save')
      setMembers(data.data)
      setSuccess('Leadership team saved. The homepage now shows these profiles.')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const busy = loading || saving

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <UsersRound className="h-8 w-8 text-accent" />
            Leadership Team
          </h1>
          <p className="text-ink-2 mt-1">
            Profiles shown in the &ldquo;Meet Our Leadership Team&rdquo; section of the homepage. Empty experience and bio fields stay hidden on the site.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/#leadership"
            target="_blank"
            rel="noopener"
            className="flex items-center gap-2 px-4 py-3 rounded-btn bg-paper border border-rule text-ink text-sm hover:bg-paper-3 transition"
          >
            <ExternalLink className="h-4 w-4" />
            View on site
          </a>
          <button
            onClick={save}
            disabled={busy}
            className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold rounded-btn px-5 py-3 shadow-xs active:translate-y-px transition disabled:opacity-50 text-sm"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-4 rounded-btn bg-success-subtle border border-success/30 text-success text-sm">{success}</div>
      )}

      {loading ? (
        <p className="text-muted text-sm flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading profiles...
        </p>
      ) : (
        <div className="space-y-6">
          {members.map((m, i) => (
            <div key={m.id} className="bg-paper border border-rule rounded-card p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-5">
                <h3 className="text-base font-bold text-ink">{m.name || `Profile ${i + 1}`}</h3>
                {i === 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-warning bg-warning-subtle border border-warning/30 px-2 py-0.5 rounded-full">
                    <Crown className="h-3 w-3" /> Featured as Founder
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-6">
                {/* Photo */}
                <div className="flex sm:flex-col items-center gap-3 shrink-0">
                  {m.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview of a data URL
                    <img src={m.photo} alt={m.name} className="h-28 w-28 rounded-card object-cover object-[50%_25%] border border-rule" />
                  ) : (
                    <div className="h-28 w-28 rounded-card border border-dashed border-rule-strong bg-paper-2 flex items-center justify-center text-xs text-muted text-center px-2">
                      No photo
                    </div>
                  )}
                  <div className="flex sm:flex-col gap-2">
                    <label className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-btn bg-accent-subtle border border-accent-soft text-accent text-xs font-semibold hover:bg-accent-subtle transition cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
                      <Upload className="h-3.5 w-3.5" />
                      {m.photo ? 'Replace' : 'Upload'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={busy}
                        onChange={(e) => {
                          void onPhoto(i, e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {m.photo && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => update(i, { photo: '' })}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-btn bg-paper border border-rule text-ink-2 text-xs font-semibold hover:bg-error-subtle hover:text-error transition disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {/* Fields */}
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Full name">
                    <input className={inputCls} value={m.name} maxLength={80} disabled={busy} onChange={(e) => update(i, { name: e.target.value })} />
                  </Field>
                  <Field label="Designation">
                    <input className={inputCls} value={m.designation} maxLength={80} disabled={busy} onChange={(e) => update(i, { designation: e.target.value })} />
                  </Field>
                  <Field label="Age (years)">
                    <input
                      type="number"
                      min={1}
                      max={120}
                      className={inputCls}
                      value={m.age ?? ''}
                      disabled={busy}
                      onChange={(e) => update(i, { age: e.target.value === '' ? null : Number(e.target.value) })}
                    />
                  </Field>
                  <Field label="Experience">
                    <input
                      className={inputCls}
                      value={m.experience}
                      maxLength={120}
                      placeholder="e.g. 3+ Years"
                      disabled={busy}
                      onChange={(e) => update(i, { experience: e.target.value })}
                    />
                  </Field>
                  <Field label="Professional bio" className="sm:col-span-2">
                    <textarea
                      rows={4}
                      className={inputCls}
                      value={m.bio}
                      maxLength={1200}
                      placeholder="Short professional biography shown in the profile popup"
                      disabled={busy}
                      onChange={(e) => update(i, { bio: e.target.value })}
                    />
                  </Field>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Field({ label, className = '', children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-xs font-semibold text-ink-2">{label}</span>
      {children}
    </label>
  )
}
