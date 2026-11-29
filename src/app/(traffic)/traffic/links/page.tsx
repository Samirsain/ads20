'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import {
  Plus,
  Copy,
  Check,
  RefreshCw,
  X,
  Link2,
  MousePointerClick,
  TrendingUp,
  DollarSign,
  BarChart3,
  Pencil,
  Trash2,
  Clock,
} from 'lucide-react'

interface TrafficLink {
  id: string
  name: string
  uniqueCode: string
  targetUrl: string
  totalClicks: number
  todayClicks: number
  uniqueClicks: number
  conversions: number
  earned: number
  isActive: boolean
  createdAt: string
  trackingUrl: string
}

export default function TrafficLinksPage() {
  const [links, setLinks] = useState<TrafficLink[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [targetUrl, setTargetUrl] = useState('')
  const [creating, setCreating] = useState(false)
  const [createdLink, setCreatedLink] = useState<string | null>(null)

  const [editing, setEditing] = useState<TrafficLink | null>(null)
  const [editName, setEditName] = useState('')
  const [editUrl, setEditUrl] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [deleting, setDeleting] = useState<TrafficLink | null>(null)
  const [savingDelete, setSavingDelete] = useState(false)

  const loadLinks = useCallback(async () => {
    const res = await fetch('/api/traffic/links')
    const json = await res.json()
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Failed to load traffic links')
    }
    return (json.data || []) as TrafficLink[]
  }, [])

  const fetchLinks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setLinks(await loadLinks())
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [loadLinks])

  useEffect(() => {
    let active = true
    loadLinks()
      .then((next) => { if (active) setLinks(next) })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadLinks])

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    setError('')
    setCreatedLink(null)

    try {
      const res = await fetch('/api/traffic/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), targetUrl: targetUrl.trim() }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to create link')
      }
      setCreatedLink(json.data.trackingUrl || json.data.link)
      void fetchLinks()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error creating link')
    } finally {
      setCreating(false)
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setSavingEdit(true)
    setError('')
    try {
      const res = await fetch(`/api/traffic/links/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), targetUrl: editUrl.trim() }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update link')
      setEditing(null)
      void fetchLinks()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error updating link')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleting) return
    setSavingDelete(true)
    setError('')
    try {
      const res = await fetch(`/api/traffic/links/${deleting.id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to delete link')
      setDeleting(null)
      void fetchLinks()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error deleting link')
    } finally {
      setSavingDelete(false)
    }
  }

  const copyToClipboard = (url: string, id: string) => {
    void navigator.clipboard.writeText(url)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Link2 className="h-7 w-7 text-accent" />
            Traffic Links
          </h1>
          <p className="text-ink-2 mt-1 text-sm">Create named traffic links and monitor clicks, country stats &amp; earnings</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => void fetchLinks()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-btn bg-paper border border-rule text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50 text-sm font-semibold"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => {
              setNewName('')
              setTargetUrl('')
              setCreatedLink(null)
              setModalOpen(true)
            }}
            className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold rounded-btn px-5 py-2.5 shadow-card active:translate-y-px transition text-sm"
          >
            <Plus className="h-5 w-5" />
            Create Link
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden xl:block bg-paper border border-rule rounded-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule text-ink-2 text-xs font-semibold bg-paper-2">
                <th className="px-6 py-4">Link Name / Target</th>
                <th className="px-6 py-4 text-center">Total Clicks</th>
                <th className="px-6 py-4 text-center">Today</th>
                <th className="px-6 py-4 text-center">Conversions</th>
                <th className="px-6 py-4">Earnings</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink text-sm">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-6" colSpan={6}><div className="h-5 bg-paper-3 rounded w-full" /></td>
                  </tr>
                ))
              ) : links.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-muted" colSpan={6}>
                    <Link2 className="h-8 w-8 text-muted mx-auto mb-2" />
                    No links created yet. Click &apos;Create Link&apos; to get started.
                  </td>
                </tr>
              ) : (
                links.map((link) => (
                  <tr key={link.id} className="hover:bg-paper-2 transition-colors">
                    <td className="px-6 py-4">
                      <Link href={`/traffic/links/${link.id}`} className="font-bold text-ink hover:text-accent block">
                        {link.name}
                      </Link>
                      <span className="font-mono bg-accent-subtle border border-accent-soft px-2 py-0.5 rounded text-accent text-xs inline-block mt-1">
                        {link.uniqueCode}
                      </span>
                      <div className="text-muted text-xs mt-1 truncate max-w-[220px]" title={link.targetUrl}>{link.targetUrl}</div>
                    </td>
                    <td className="px-6 py-4 text-center font-semibold font-mono text-ink">{link.totalClicks}</td>
                    <td className="px-6 py-4 text-center font-semibold font-mono text-accent">{link.todayClicks}</td>
                    <td className="px-6 py-4 text-center font-semibold font-mono text-success">{link.conversions}</td>
                    <td className="px-6 py-4 font-display font-semibold num text-accent">${Number(link.earned).toFixed(2)}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => copyToClipboard(link.trackingUrl, link.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-btn bg-paper-2 border border-rule hover:border-accent text-ink-2 transition"
                        >
                          {copiedId === link.id ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                        <Link
                          href={`/traffic/links/${link.id}`}
                          className="flex h-8 w-8 items-center justify-center rounded-btn bg-paper-2 border border-rule hover:border-accent text-ink-2 transition"
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          onClick={() => {
                            setEditing(link)
                            setEditName(link.name)
                            setEditUrl(link.targetUrl)
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-btn bg-paper-2 border border-rule hover:border-accent text-ink-2 transition"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleting(link)}
                          className="flex h-8 w-8 items-center justify-center rounded-btn bg-paper-2 border border-rule hover:border-error/30 text-ink-2 hover:text-error transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tablet & Mobile Cards */}
      <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {!loading &&
          links.map((link) => (
            <div key={link.id} className="bg-paper border border-rule rounded-card p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/traffic/links/${link.id}`} className="font-bold text-ink hover:text-accent truncate">
                  {link.name}
                </Link>
                <span className="font-mono bg-accent-subtle border border-accent-soft px-2 py-0.5 rounded text-accent text-xs">
                  {link.uniqueCode}
                </span>
              </div>
              <p className="text-muted text-xs truncate">{link.targetUrl}</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-paper-2 rounded-btn p-2.5 border border-rule">
                  <div className="flex items-center gap-1 mb-0.5 text-ink-2">
                    <MousePointerClick className="h-3 w-3 text-accent" /> Total Clicks
                  </div>
                  <p className="font-display font-semibold num text-ink">{link.totalClicks}</p>
                </div>
                <div className="bg-paper-2 rounded-btn p-2.5 border border-rule">
                  <div className="flex items-center gap-1 mb-0.5 text-ink-2">
                    <Clock className="h-3 w-3 text-accent" /> Today
                  </div>
                  <p className="font-display font-semibold num text-accent">{link.todayClicks}</p>
                </div>
                <div className="bg-paper-2 rounded-btn p-2.5 border border-rule">
                  <div className="flex items-center gap-1 mb-0.5 text-ink-2">
                    <TrendingUp className="h-3 w-3 text-success" /> Conversions
                  </div>
                  <p className="font-display font-semibold num text-success">{link.conversions}</p>
                </div>
                <div className="bg-paper-2 rounded-btn p-2.5 border border-rule">
                  <div className="flex items-center gap-1 mb-0.5 text-ink-2">
                    <DollarSign className="h-3 w-3 text-accent" /> Earned
                  </div>
                  <p className="font-display font-semibold num text-accent">${Number(link.earned).toFixed(2)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <button
                  onClick={() => copyToClipboard(link.trackingUrl, link.id)}
                  className="py-2 rounded-btn bg-accent text-white font-semibold"
                >
                  {copiedId === link.id ? 'Copied' : 'Copy'}
                </button>
                <Link
                  href={`/traffic/links/${link.id}`}
                  className="py-2 rounded-btn bg-paper-2 border border-rule text-ink font-semibold text-center"
                >
                  Analytics
                </Link>
                <button
                  onClick={() => {
                    setEditing(link)
                    setEditName(link.name)
                    setEditUrl(link.targetUrl)
                  }}
                  className="py-2 rounded-btn bg-paper-2 border border-rule text-ink font-semibold"
                >
                  Edit
                </button>
                <button
                  onClick={() => setDeleting(link)}
                  className="py-2 rounded-btn bg-paper-2 border border-rule text-error font-semibold"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
      </div>

      {/* Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-charcoal/60" onClick={() => setModalOpen(false)} />
          <div className="w-full max-w-md bg-paper border border-rule rounded-card p-6 shadow-card relative z-10 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink">Create New Traffic Link</h3>
              <button onClick={() => setModalOpen(false)} className="text-ink-2 hover:text-ink p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            {createdLink ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 bg-paper-2 border border-rule rounded-btn p-2.5">
                  <span className="font-mono text-xs text-accent truncate flex-1">{createdLink}</span>
                  <button
                    onClick={() => copyToClipboard(createdLink, 'modal-copy')}
                    className="px-3 py-1.5 bg-accent text-white rounded-btn text-xs font-semibold"
                  >
                    {copiedId === 'modal-copy' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="w-full py-2.5 bg-paper-3 rounded-btn text-ink font-semibold text-sm"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateLink} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Link Name</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Instagram Bio, Campaign 1"
                    className="w-full border border-rule-strong focus:border-accent rounded-btn px-4 py-2.5 text-sm text-ink focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Destination URL</label>
                  <input
                    type="url"
                    required
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://paisawin.online/register"
                    className="w-full border border-rule-strong focus:border-accent rounded-btn px-4 py-2.5 text-sm text-ink font-mono focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full py-3 rounded-btn bg-accent text-white font-semibold text-sm disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Link'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-charcoal/60" onClick={() => setEditing(null)} />
          <div className="w-full max-w-md bg-paper border border-rule rounded-card p-6 shadow-card relative z-10 space-y-4">
            <h3 className="text-lg font-bold text-ink">Edit Link</h3>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full border border-rule-strong rounded-btn px-4 py-2.5 text-sm"
              />
              <input
                type="url"
                required
                value={editUrl}
                onChange={(e) => setEditUrl(e.target.value)}
                className="w-full border border-rule-strong rounded-btn px-4 py-2.5 text-sm font-mono"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="flex-1 py-2.5 border rounded-btn text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={savingEdit} className="flex-1 py-2.5 bg-accent text-white rounded-btn text-sm font-semibold">
                  {savingEdit ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-charcoal/60" onClick={() => setDeleting(null)} />
          <div className="w-full max-w-md bg-paper border border-rule rounded-card p-6 shadow-card relative z-10 space-y-4">
            <h3 className="text-lg font-bold text-ink">Delete Link?</h3>
            <p className="text-sm text-ink-2">
              Delete <strong>{deleting.name}</strong> ({deleting.uniqueCode})? Historical earnings stay preserved.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="flex-1 py-2.5 border rounded-btn text-sm font-semibold">Cancel</button>
              <button type="button" onClick={handleConfirmDelete} disabled={savingDelete} className="flex-1 py-2.5 bg-error text-white rounded-btn text-sm font-semibold">
                {savingDelete ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
