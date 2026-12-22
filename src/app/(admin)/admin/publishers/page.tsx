'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { Users, CheckCircle, XCircle, Search, RefreshCw, AlertCircle, MousePointerClick } from 'lucide-react'

interface Publisher {
  id: string
  email: string
  name: string
  phone: string | null
  walletBalance: string
  isActive: boolean
  createdAt: string
  totalClicks: number
  _count: {
    trackingLinks: number
    conversions: number
    referrals: number
  }
  referredBy: { name: string; email: string } | null
  // Other publisher accounts that signed up from the same IP (possible duplicate or fake account)
  sameIpAccounts: number
}

function ReferralInfo({ pub }: { pub: Publisher }) {
  if (!pub.referredBy && !pub._count.referrals && !pub.sameIpAccounts) return null
  return (
    <div className="text-xs mt-1 space-y-0.5">
      {pub.referredBy && (
        <div className="text-ink-2" title={pub.referredBy.email}>
          Referred by {pub.referredBy.name}
        </div>
      )}
      {pub._count.referrals > 0 && <div className="text-accent">{pub._count.referrals} referred</div>}
      {pub.sameIpAccounts > 0 && (
        <div className="text-warning font-semibold">
          {pub.sameIpAccounts} other account{pub.sameIpAccounts === 1 ? '' : 's'} from the same signup IP
        </div>
      )}
    </div>
  )
}

export default function AdminPublishersPage() {
  const [publishers, setPublishers] = useState<Publisher[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)

  const loadPublishers = useCallback(async () => {
    const res = await fetch('/api/admin/publishers')
    const data = await res.json()
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch publishers')
    }
    return (data.data.publishers || []) as Publisher[]
  }, [])

  const fetchPublishers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await loadPublishers()
      setPublishers(next)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }, [loadPublishers])

  const toggleActiveStatus = async (id: string, currentStatus: boolean) => {
    setActionLoadingId(id)
    try {
      const res = await fetch('/api/admin/publishers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isActive: !currentStatus }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update publisher status')
      }

      setPublishers((prev) =>
        prev.map((pub) => (pub.id === id ? { ...pub, isActive: !currentStatus } : pub))
      )
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error updating publisher')
    } finally {
      setActionLoadingId(null)
    }
  }

  useEffect(() => {
    let active = true
    loadPublishers()
      .then((next) => { if (active) setPublishers(next) })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Something went wrong')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadPublishers])

  const filteredPublishers = publishers.filter(
    (pub) =>
      pub.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pub.email.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Users className="h-8 w-8 text-accent" />
            Publishers
          </h1>
          <p className="text-ink-2 mt-1">Manage publisher portal user accounts and active statuses</p>
        </div>
        <button
          onClick={fetchPublishers}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-btn bg-paper border border-rule text-ink hover:text-ink hover:bg-paper-3 active:translate-y-px transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Search and Filter */}
      <div className="flex bg-paper border border-rule rounded-card p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted pointer-events-none" />
          <input
            type="text"
            placeholder="Search publishers by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-paper border border-rule-strong focus:border-accent rounded-btn pl-11 pr-4 py-2 text-ink placeholder-muted focus:outline-none focus:ring-1 focus:ring-accent transition"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden xl:block bg-paper border border-rule rounded-card overflow-hidden shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule text-ink-2 text-xs font-semibold bg-paper-2">
                <th className="px-6 py-4">Publisher</th>
                <th className="px-6 py-4">Balance</th>
                <th className="px-6 py-4 text-center">Links</th>
                <th className="px-6 py-4 text-center">Total Clicks</th>
                <th className="px-6 py-4 text-center">Conversions</th>
                <th className="px-6 py-4">Joined At</th>
                <th className="px-6 py-4 text-center">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-ink text-sm">
              {loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="px-6 py-6" colSpan={8}>
                      <div className="h-5 bg-paper-3 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredPublishers.length === 0 ? (
                <tr>
                  <td className="px-6 py-12 text-center text-muted" colSpan={8}>
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertCircle className="h-8 w-8 text-muted" />
                      <span>No publishers found</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPublishers.map((pub) => (
                  <tr key={pub.id} className="hover:bg-paper-2 transition-colors">
                    <td className="px-6 py-4">
                      <div>
                        <div className="font-semibold text-ink">{pub.name}</div>
                        <div className="text-muted text-xs mt-0.5">{pub.email}</div>
                        {pub.phone && <div className="text-muted text-xs">{pub.phone}</div>}
                        <ReferralInfo pub={pub} />
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-medium text-ink">
                      ${Number(pub.walletBalance).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-center font-medium">{pub._count.trackingLinks}</td>
                    <td className="px-6 py-4 text-center">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-warning">
                        <MousePointerClick className="h-3.5 w-3.5" />{pub.totalClicks}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center font-medium">
                      <Link
                        href={`/admin/conversions?publisherId=${pub.id}`}
                        className="text-success hover:text-success underline-offset-2 hover:underline"
                        title="View this publisher's conversions"
                      >
                        {pub._count.conversions}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-ink-2 text-xs">
                      {new Date(pub.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          pub.isActive
                            ? 'bg-success-subtle border-success/30 text-success'
                            : 'bg-error-subtle border-error/30 text-error'
                        }`}
                      >
                        {pub.isActive ? (
                          <>
                            <CheckCircle className="h-3 w-3" /> Active
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3" /> Deactivated
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => toggleActiveStatus(pub.id, pub.isActive)}
                        disabled={actionLoadingId === pub.id}
                        className={`px-3.5 py-1.5 rounded-btn text-xs font-semibold border active:translate-y-px transition disabled:opacity-50 ${
                          pub.isActive
                            ? 'bg-error-subtle hover:bg-error hover:text-white border-error/30 text-error hover:border-error'
                            : 'bg-success-subtle hover:bg-success hover:text-white border-success/30 text-success hover:border-success'
                        }`}
                      >
                        {actionLoadingId === pub.id
                          ? 'Updating...'
                          : pub.isActive
                          ? 'Deactivate'
                          : 'Activate'}
                      </button>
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
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-paper border border-rule rounded-card p-4 animate-pulse">
              <div className="h-4 bg-paper-3 rounded w-1/2 mb-3" />
              <div className="h-3 bg-paper-3 rounded w-full mb-2" />
              <div className="h-8 bg-paper-3 rounded w-full" />
            </div>
          ))
        ) : filteredPublishers.length === 0 ? (
          <div className="bg-paper border border-rule rounded-card p-8 text-center text-muted">
            <AlertCircle className="h-8 w-8 text-muted mx-auto mb-2" />
            No publishers found
          </div>
        ) : filteredPublishers.map((pub) => (
          <div key={pub.id} className="bg-paper border border-rule rounded-card p-4 space-y-3">
            {/* Name + Status */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-ink text-sm">{pub.name}</p>
                <p className="text-muted text-xs">{pub.email}</p>
                <ReferralInfo pub={pub} />
              </div>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${
                pub.isActive
                  ? 'bg-success-subtle border-success/30 text-success'
                  : 'bg-error-subtle border-error/30 text-error'
              }`}>
                {pub.isActive ? <><CheckCircle className="h-3 w-3" /> Active</> : <><XCircle className="h-3 w-3" /> Off</>}
              </span>
            </div>
            {/* Stats grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-paper-2 rounded-btn p-2 text-center border border-rule">
                <p className="text-muted text-xs mb-0.5">Balance</p>
                <p className="font-display font-semibold num text-ink text-xs">${Number(pub.walletBalance).toFixed(2)}</p>
              </div>
              <div className="bg-paper-2 rounded-btn p-2 text-center border border-rule">
                <p className="text-muted text-xs mb-0.5">Links</p>
                <p className="font-bold text-ink text-sm">{pub._count.trackingLinks}</p>
              </div>
              <div className="bg-paper-2 rounded-btn p-2 text-center border border-rule">
                <p className="text-muted text-xs mb-0.5">Clicks</p>
                <p className="font-bold text-warning text-sm flex items-center justify-center gap-0.5">
                  <MousePointerClick className="h-3 w-3" />{pub.totalClicks}
                </p>
              </div>
              <div className="bg-paper-2 rounded-btn p-2 text-center border border-rule">
                <p className="text-muted text-xs mb-0.5">Conv.</p>
                <Link href={`/admin/conversions?publisherId=${pub.id}`} className="font-bold text-success text-sm underline-offset-2 hover:underline">
                  {pub._count.conversions}
                </Link>
              </div>
            </div>
            {/* Action */}
            <button
              onClick={() => toggleActiveStatus(pub.id, pub.isActive)}
              disabled={actionLoadingId === pub.id}
              className={`w-full py-2 rounded-btn text-xs font-semibold border active:translate-y-px transition disabled:opacity-50 ${
                pub.isActive
                  ? 'bg-error-subtle hover:bg-error hover:text-white border-error/30 text-error'
                  : 'bg-success-subtle hover:bg-success hover:text-white border-success/30 text-success'
              }`}
            >
              {actionLoadingId === pub.id ? 'Updating...' : pub.isActive ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
