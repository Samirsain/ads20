'use client'

import { useEffect, useRef, useState } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Clock, Loader2, MessageSquare, Send } from 'lucide-react'

export interface ChatMessageItem {
  id: string
  conversationId?: string
  senderType: 'PUBLISHER' | 'ADMIN' | string
  senderName: string
  body: string
  createdAt: string
}

interface SupportThreadViewProps {
  viewerRole: 'PUBLISHER' | 'ADMIN'
  subject: string
  status: string
  subtitle?: string
  messages: ChatMessageItem[]
  loading: boolean
  sending: boolean
  onSend: (text: string) => Promise<boolean>
  onBackMobile?: () => void
  headerAction?: React.ReactNode
}

function formatIstTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function SupportThreadView({
  viewerRole,
  subject,
  status,
  subtitle,
  messages,
  loading,
  sending,
  onSend,
  onBackMobile,
  headerAction,
}: SupportThreadViewProps) {
  const [draft, setDraft] = useState('')
  const [localError, setLocalError] = useState('')
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const prevCountRef = useRef(0)

  useEffect(() => {
    if (messages.length > prevCountRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
    prevCountRef.current = messages.length
  }, [messages.length])

  const submitMessage = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || sending) return
    if (trimmed.length > 2000) {
      setLocalError('Message must be 2000 characters or fewer')
      return
    }
    setLocalError('')
    const ok = await onSend(trimmed)
    if (ok) {
      setDraft('')
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-paper border border-rule rounded-card flex flex-col h-[600px] lg:h-[660px] overflow-hidden shadow-xs">
        {/* Conversation Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-rule bg-paper flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackMobile && (
              <button
                type="button"
                onClick={onBackMobile}
                aria-label="Back to conversations"
                className="lg:hidden flex h-9 w-9 items-center justify-center rounded-btn border border-rule bg-paper-2 text-ink hover:bg-paper-3 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-ink text-sm sm:text-base truncate">{subject}</h2>
                <span
                  className={`badge ${
                    status === 'RESOLVED' ? 'badge-success' : 'badge-brand'
                  }`}
                >
                  {status === 'RESOLVED' ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Resolved
                    </>
                  ) : (
                    <>
                      <Clock className="h-3 w-3" /> Open
                    </>
                  )}
                </span>
              </div>
              {subtitle && (
                <p className="text-xs text-ink-2 truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>

        {/* Messages Stream */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-paper-2/60"
        >
          {loading ? (
            <div className="space-y-3 animate-pulse py-4">
              <div className="h-14 w-2/3 bg-paper-3 rounded-card" />
              <div className="h-14 w-1/2 bg-paper-3 rounded-card ml-auto" />
              <div className="h-14 w-3/5 bg-paper-3 rounded-card" />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted py-10">
              <MessageSquare className="h-8 w-8 text-muted mb-2" />
              <p className="text-sm">No messages yet. Start the conversation below.</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.senderType === viewerRole
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 mb-1 px-1 text-xs text-muted">
                    <span className="font-semibold text-ink-2">
                      {isOwn ? 'You' : msg.senderName}
                    </span>
                    <span>{formatIstTime(msg.createdAt)}</span>
                  </div>
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-card px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isOwn
                        ? 'bg-accent text-white shadow-xs'
                        : 'bg-paper border border-rule text-ink'
                    }`}
                  >
                    {msg.body}
                  </div>
                </motion.div>
              )
            })
          )}
        </div>

        {/* Message Composer */}
        <form
          onSubmit={submitMessage}
          className="p-3 sm:p-4 border-t border-rule bg-paper shrink-0 space-y-2"
        >
          {localError && <p className="text-xs text-error">{localError}</p>}
          <div className="flex items-end gap-2.5">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void submitMessage()
                }
              }}
              placeholder={
                viewerRole === 'PUBLISHER'
                  ? 'Write your message to Ads2Pub support...'
                  : 'Write your reply to this publisher...'
              }
              maxLength={2000}
              className="field min-h-[46px] max-h-32 resize-y py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="btn btn-primary shrink-0 px-4 sm:px-5"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </>
              )}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Enter to send · Shift+Enter for new line</span>
            <span className="font-mono num">{draft.length}/2000</span>
          </div>
        </form>
      </div>
    </MotionConfig>
  )
}

