'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, MessageSquare, RefreshCw, RotateCcw, Search } from 'lucide-react'
import SupportThreadView, { type ChatMessageItem } from '@/components/SupportThreadView'

interface AdminConversationSummary {
  id: string
  subject: string
  status: string
  lastMessageAt: string
  lastMessagePreview: string
  unreadByAdmin: number
  unreadByPublisher: number
  createdAt: string
  publisher: {
    id: string
    name: string
    email: string
    walletBalance: number
  }
}

interface AdminConversationDetail {
  id: string
  subject: string
  status: string
  lastMessageAt: string
  unreadByAdmin: number
  createdAt: string
  publisher: {
    id: string
    name: string
    email: string
    walletBalance: number
  }
  messages: ChatMessageItem[]
}

export default function AdminSupportPage() {
  const [conversations, setConversations] = useState<AdminConversationSummary[]>([])
  const [unreadTotal, setUnreadTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [thread, setThread] = useState<AdminConversationDetail | null>(null)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingThread, setLoadingThread] = useState(false)
  const [sending, setSending] = useState(false)
  const [togglingStatus, setTogglingStatus] = useState(false)
  const [mobileShowThread, setMobileShowThread] = useState(false)
  const [error, setError] = useState('')

  const fetchList = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingList((prev) => prev)
      try {
        const params = new URLSearchParams()
        if (statusFilter !== 'ALL') params.set('status', statusFilter)
        if (search.trim()) params.set('q', search.trim())
        const res = await fetch(`/api/admin/support?${params}`, { cache: 'no-store' })
        const json = await res.json()
        if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load support inbox')
        const list = (json.data.conversations || []) as AdminConversationSummary[]
        setConversations(list)
        setUnreadTotal(Number(json.data.unreadTotal ?? 0))
        setSelectedId((cur) => {
          if (cur && list.some((c) => c.id === cur)) return cur
          return list[0]?.id ?? null
        })
        setError('')
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        setLoadingList(false)
      }
    },
    [statusFilter, search]
  )

  const fetchThread = useCallback(async (convId: string, silent = false) => {
    if (!silent) setLoadingThread(true)
    try {
      const res = await fetch(`/api/admin/support/${convId}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load conversation')
      setThread(json.data as AdminConversationDetail)
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadByAdmin: 0 } : c))
      )
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      if (!silent) setLoadingThread(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) return fetchList(false)
    })
    return () => { active = false }
  }, [fetchList])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    Promise.resolve().then(() => {
      if (active) return fetchThread(selectedId, false)
    })
    return () => { active = false }
  }, [selectedId, fetchThread])

  // Real-time background polling (5s while visible)
  useEffect(() => {
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
      void fetchList(true)
      if (selectedId) void fetchThread(selectedId, true)
    }
    const timer = setInterval(tick, 5000)
    const onVis = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [selectedId, fetchList, fetchThread])

  const handleAdminReply = async (text: string): Promise<boolean> => {
    if (!selectedId) return false
    setSending(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/support/${selectedId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to send reply')
      await Promise.all([fetchThread(selectedId, true), fetchList(true)])
      return true
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send reply')
      return false
    } finally {
      setSending(false)
    }
  }

  const handleToggleStatus = async () => {
    if (!thread || togglingStatus) return
    const nextStatus = thread.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED'
    setTogglingStatus(true)
    try {
      const res = await fetch(`/api/admin/support/${thread.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to update status')
      setThread((cur) => (cur ? { ...cur, status: nextStatus } : cur))
      await fetchList(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update status')
    } finally {
      setTogglingStatus(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <MessageSquare className="h-7 w-7 text-accent" />
            Support Inbox
            {unreadTotal > 0 && (
              <span className="badge badge-brand">{unreadTotal} unread</span>
            )}
          </h1>
          <p className="text-sm text-ink-2 mt-1">
            Reply to publisher support messages in real time
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void fetchList(false)
            if (selectedId) void fetchThread(selectedId, false)
          }}
          className="btn btn-secondary btn-sm self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-paper border border-rule rounded-card p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="inline-flex rounded-btn border border-rule bg-paper-2 p-0.5 self-start sm:self-auto">
          {(['ALL', 'OPEN', 'RESOLVED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-[4px] text-xs font-semibold transition ${
                statusFilter === tab ? 'bg-accent text-white' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {tab === 'ALL' ? 'All' : tab === 'OPEN' ? 'Open' : 'Resolved'}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by publisher name, email, or subject..."
            className="field pl-9 min-h-[38px] text-sm"
          />
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Split Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div
          className={`lg:col-span-4 bg-paper border border-rule rounded-card overflow-hidden flex flex-col h-[560px] lg:h-[660px] ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-4 py-3 border-b border-rule bg-paper-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-2">Publisher Threads</span>
            <span className="text-xs text-muted font-mono num">{conversations.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-rule">
            {loadingList ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-4 space-y-2 animate-pulse">
                  <div className="h-4 bg-paper-3 rounded w-2/3" />
                  <div className="h-3 bg-paper-3 rounded w-full" />
                </div>
              ))
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No publisher support messages found.
              </div>
            ) : (
              conversations.map((c) => {
                const active = c.id === selectedId
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id)
                      setMobileShowThread(true)
                    }}
                    className={`w-full text-left p-4 transition-colors hover:bg-paper-2 ${
                      active ? 'bg-accent-subtle/60 border-l-4 border-l-accent' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-ink truncate">{c.publisher.name}</p>
                        <p className="text-xs text-muted truncate">{c.publisher.email}</p>
                      </div>
                      {c.unreadByAdmin > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-accent text-white text-xs font-bold num shrink-0">
                          {c.unreadByAdmin}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-xs text-ink mt-2 truncate">{c.subject}</p>
                    <p className="text-xs text-ink-2 truncate mt-0.5">{c.lastMessagePreview}</p>
                    <div className="flex items-center justify-between gap-2 mt-2 text-xs text-muted">
                      <span className={`badge ${c.status === 'RESOLVED' ? 'badge-success' : 'badge-brand'}`}>
                        {c.status}
                      </span>
                      <span className="font-mono num">${c.publisher.walletBalance.toFixed(2)}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>

        <div className={`lg:col-span-8 ${mobileShowThread ? 'block' : 'hidden lg:block'}`}>
          {selectedId && thread && thread.id === selectedId ? (
            <SupportThreadView
              viewerRole="ADMIN"
              subject={thread.subject}
              status={thread.status}
              subtitle={`${thread.publisher.name} (${thread.publisher.email}) · Wallet: $${thread.publisher.walletBalance.toFixed(2)}`}
              messages={thread.messages}
              loading={loadingThread}
              sending={sending}
              onSend={handleAdminReply}
              onBackMobile={() => setMobileShowThread(false)}
              headerAction={
                <button
                  type="button"
                  disabled={togglingStatus}
                  onClick={() => void handleToggleStatus()}
                  className="btn btn-secondary btn-sm"
                >
                  {thread.status === 'RESOLVED' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" /> Reopen
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Mark Resolved
                    </>
                  )}
                </button>
              }
            />
          ) : (
            <div className="bg-paper border border-rule rounded-card h-[600px] lg:h-[660px] flex flex-col items-center justify-center text-muted p-6 text-center">
              <MessageSquare className="h-8 w-8 mb-2" />
              <p className="text-sm">Select a publisher conversation to view messages and reply.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
