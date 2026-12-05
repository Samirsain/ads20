'use client'

import { useCallback, useEffect, useState } from 'react'
import { MessageSquare, Plus, RefreshCw, X, Loader2 } from 'lucide-react'
import SupportThreadView, { type ChatMessageItem } from '@/components/SupportThreadView'

interface ConversationSummary {
  id: string
  subject: string
  status: string
  lastMessageAt: string
  lastMessagePreview: string
  unreadByPublisher: number
  createdAt: string
}

interface ConversationDetail {
  id: string
  subject: string
  status: string
  lastMessageAt: string
  unreadByPublisher: number
  createdAt: string
  messages: ChatMessageItem[]
}

export default function PublisherSupportPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [thread, setThread] = useState<ConversationDetail | null>(null)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingThread, setLoadingThread] = useState(false)
  const [sending, setSending] = useState(false)
  const [mobileShowThread, setMobileShowThread] = useState(false)
  const [error, setError] = useState('')

  // New conversation modal / form
  const [newOpen, setNewOpen] = useState(false)
  const [subject, setSubject] = useState('')
  const [firstMessage, setFirstMessage] = useState('')
  const [creating, setCreating] = useState(false)

  const fetchList = useCallback(async (silent = false) => {
    if (!silent) setLoadingList((prev) => prev)
    try {
      const res = await fetch('/api/publisher/support', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load support inbox')
      const list = (json.data.conversations || []) as ConversationSummary[]
      setConversations(list)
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
  }, [])

  const fetchThread = useCallback(async (convId: string, silent = false) => {
    if (!silent) setLoadingThread(true)
    try {
      const res = await fetch(`/api/publisher/support/${convId}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to load conversation')
      setThread(json.data as ConversationDetail)
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadByPublisher: 0 } : c))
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

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firstMessage.trim() || creating) return
    setCreating(true)
    setError('')
    try {
      const res = await fetch('/api/publisher/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subject.trim() || 'General Support',
          message: firstMessage.trim(),
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to create conversation')
      const created = json.data as ConversationDetail
      setSubject('')
      setFirstMessage('')
      setNewOpen(false)
      await fetchList(true)
      setSelectedId(created.id)
      setThread(created)
      setMobileShowThread(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start chat')
    } finally {
      setCreating(false)
    }
  }

  const handleSendMessage = async (text: string): Promise<boolean> => {
    if (!selectedId) return false
    setSending(true)
    setError('')
    try {
      const res = await fetch(`/api/publisher/support/${selectedId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to send message')
      await Promise.all([fetchThread(selectedId, true), fetchList(true)])
      return true
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send message')
      return false
    } finally {
      setSending(false)
    }
  }

  const unreadTotal = conversations.reduce((s, c) => s + c.unreadByPublisher, 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <MessageSquare className="h-7 w-7 text-accent" />
            Support Chat
            {unreadTotal > 0 && (
              <span className="badge badge-brand">{unreadTotal} new</span>
            )}
          </h1>
          <p className="text-sm text-ink-2 mt-1">
            Message Ads2Pub support directly — admin replies update live here
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              void fetchList(false)
              if (selectedId) void fetchThread(selectedId, false)
            }}
            className="btn btn-secondary btn-sm"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="btn btn-primary btn-sm"
          >
            <Plus className="h-4 w-4" />
            New Conversation
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-btn bg-error-subtle border border-error/30 text-error text-sm">
          {error}
        </div>
      )}

      {/* Split Chat Layout */}
      {!loadingList && conversations.length === 0 ? (
        <div className="bg-paper border border-rule rounded-card p-6 sm:p-8 max-w-2xl shadow-xs space-y-5">
          <div>
            <h2 className="text-lg font-bold text-ink">Start a Support Conversation</h2>
            <p className="text-sm text-ink-2 mt-1">
              Have a question about links, settlements, or payouts? Send your first message and our admin team will reply right inside this thread.
            </p>
          </div>
          <form onSubmit={handleCreateConversation} className="space-y-4">
            <div>
              <label className="label">Subject</label>
              <input
                type="text"
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Payout Request, Tracking Link Issue"
                className="field"
              />
            </div>
            <div>
              <label className="label">Message</label>
              <textarea
                rows={4}
                required
                maxLength={2000}
                value={firstMessage}
                onChange={(e) => setFirstMessage(e.target.value)}
                placeholder="Explain how we can help..."
                className="field min-h-[100px] py-2.5"
              />
            </div>
            <button type="submit" disabled={creating} className="btn btn-primary">
              {creating ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending...</> : 'Send Support Message'}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Conversations List */}
          <div
            className={`lg:col-span-4 bg-paper border border-rule rounded-card overflow-hidden flex flex-col h-[560px] lg:h-[660px] ${
              mobileShowThread ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="px-4 py-3 border-b border-rule bg-paper-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-2">Your Conversations</span>
              <span className="text-xs text-muted font-mono num">{conversations.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-rule">
              {loadingList ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="p-4 space-y-2 animate-pulse">
                    <div className="h-4 bg-paper-3 rounded w-2/3" />
                    <div className="h-3 bg-paper-3 rounded w-full" />
                  </div>
                ))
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
                        <span className="font-bold text-sm text-ink truncate">{c.subject}</span>
                        {c.unreadByPublisher > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-accent text-white text-xs font-bold num shrink-0">
                            {c.unreadByPublisher}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-2 truncate mt-1">
                        {c.lastMessagePreview || 'No messages yet'}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-2 text-xs text-muted">
                        <span className={`badge ${c.status === 'RESOLVED' ? 'badge-success' : 'badge-brand'}`}>
                          {c.status}
                        </span>
                        <span>
                          {new Date(c.lastMessageAt).toLocaleDateString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Active Conversation Thread */}
          <div className={`lg:col-span-8 ${mobileShowThread ? 'block' : 'hidden lg:block'}`}>
            {selectedId && thread && thread.id === selectedId ? (
              <SupportThreadView
                viewerRole="PUBLISHER"
                subject={thread.subject}
                status={thread.status}
                subtitle="Direct conversation with Ads2Pub Admin Support"
                messages={thread.messages}
                loading={loadingThread}
                sending={sending}
                onSend={handleSendMessage}
                onBackMobile={() => setMobileShowThread(false)}
              />
            ) : (
              <div className="bg-paper border border-rule rounded-card h-[600px] lg:h-[660px] flex flex-col items-center justify-center text-muted p-6 text-center">
                <MessageSquare className="h-8 w-8 mb-2" />
                <p className="text-sm">Select a conversation to continue chatting.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Conversation Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs" onClick={() => setNewOpen(false)} />
          <div className="w-full max-w-md bg-paper border border-rule rounded-card p-6 shadow-card relative z-10 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink">New Support Conversation</h3>
              <button type="button" onClick={() => setNewOpen(false)} className="text-muted hover:text-ink p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateConversation} className="space-y-4">
              <div>
                <label className="label">Subject</label>
                <input
                  type="text"
                  maxLength={120}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Link Tracking / Settlement / Withdrawal"
                  className="field"
                />
              </div>
              <div>
                <label className="label">Message</label>
                <textarea
                  rows={4}
                  required
                  maxLength={2000}
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  placeholder="Describe your question..."
                  className="field min-h-[100px] py-2.5"
                />
              </div>
              <div className="flex gap-2.5">
                <button type="button" onClick={() => setNewOpen(false)} className="btn btn-secondary flex-1">
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn btn-primary flex-1">
                  {creating ? 'Starting...' : 'Send Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
