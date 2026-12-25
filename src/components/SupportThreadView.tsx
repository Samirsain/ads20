'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, CheckCheck, Clock, Send } from 'lucide-react'

export interface ChatMessageItem {
  id: string
  senderType: 'PUBLISHER' | 'ADMIN' | string
  senderName: string
  body: string
  createdAt: string
}
export type ChatPresence = { online: boolean; lastSeen: string | null }
/** What the open chat's API answers with; polled every few seconds. */
export interface ChatThread {
  id: string
  subject: string
  status: string
  messages: ChatMessageItem[]
  otherSeenAt: string | null
  otherTyping: boolean
  presence: ChatPresence
}

const IST = 'Asia/Kolkata'
const dayKey = (d: string | number) => new Date(d).toLocaleDateString('en-CA', { timeZone: IST })
const clock = (d: string) => new Date(d).toLocaleTimeString('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit' })
function dayName(d: string) {
  if (dayKey(d) === dayKey(Date.now())) return 'Today'
  if (dayKey(d) === dayKey(Date.now() - 86_400_000)) return 'Yesterday'
  return new Date(d).toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric' })
}
export function lastSeenText(p: ChatPresence | null) {
  if (!p) return ''
  if (p.online) return 'online'
  if (!p.lastSeen) return 'offline'
  const day = dayName(p.lastSeen)
  return `last seen ${/^\d/.test(day) ? day : day.toLowerCase()} at ${clock(p.lastSeen)}`
}

/** Runs fn now and again `ms` after each run ends, only while the page is on screen. fn must be stable. */
export function usePolling(fn: () => Promise<void>, ms: number) {
  useEffect(() => {
    let timer = 0
    let stopped = false
    const run = async () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') await fn()
      if (!stopped) {
        clearTimeout(timer)
        timer = window.setTimeout(run, ms)
      }
    }
    const back = () => { if (document.visibilityState === 'visible') void run() }
    void run()
    document.addEventListener('visibilitychange', back)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
    }
  }, [fn, ms])
}

interface Props {
  viewerRole: 'PUBLISHER' | 'ADMIN'
  title: string
  subtitle?: string
  presence: ChatPresence | null
  typing?: boolean
  otherSeenAt?: string | null
  messages: ChatMessageItem[]
  loading: boolean
  /** Shown as a first message from support while the chat is empty. */
  greeting?: string
  onSend: (text: string) => Promise<boolean>
  onTyping?: (typing: boolean) => void
  onBackMobile?: () => void
  headerAction?: React.ReactNode
}

export default function SupportThreadView({
  viewerRole, title, subtitle, presence, typing, otherSeenAt, messages, loading, greeting, onSend, onTyping, onBackMobile, headerAction,
}: Props) {
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState('') // shown at once, before the server has it
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const typingTimer = useRef(0)
  const lastId = messages[messages.length - 1]?.id

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lastId, pending, typing, loading])
  useEffect(() => () => clearTimeout(typingTimer.current), [])

  const change = (el: HTMLTextAreaElement) => {
    setDraft(el.value)
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
    onTyping?.(el.value !== '')
    clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => onTyping?.(false), 4000)
  }
  const send = async () => {
    const text = draft.trim()
    if (!text || pending) return
    setPending(text)
    setDraft('')
    if (inputRef.current) inputRef.current.style.height = 'auto'
    clearTimeout(typingTimer.current)
    onTyping?.(false)
    const ok = await onSend(text)
    setPending('')
    if (!ok) setDraft((now) => now || text) // nothing the person wrote is lost
    inputRef.current?.focus()
  }

  const bubble = (own: boolean) =>
    `max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug shadow-xs whitespace-pre-wrap break-words ${
      own ? 'ml-auto rounded-br-md bg-accent text-white' : 'mr-auto rounded-bl-md border border-rule bg-paper text-ink'
    }`
  const stamp = 'mt-1 flex items-center justify-end gap-1 text-[11px] leading-none'

  return (
    <section data-chat
      aria-label={`Chat with ${title}`}
      className="flex h-[calc(100dvh-11rem)] min-h-[420px] flex-col overflow-hidden rounded-card border border-rule bg-paper shadow-xs lg:h-[calc(100dvh-9rem)]"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-rule px-3 py-2.5 sm:px-4">
        {onBackMobile && (
          <button type="button" onClick={onBackMobile} aria-label="Back to conversations" className="flex h-11 w-9 items-center justify-center text-ink lg:hidden">
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
        )}
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-base font-bold text-accent" aria-hidden>
          {title.trim().charAt(0).toUpperCase() || 'P'}
          {presence?.online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-paper bg-success" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-bold leading-tight text-ink">{title}</h2>
          <p role="status" className={`mt-0.5 truncate text-xs ${typing || presence?.online ? 'font-semibold text-success' : 'text-ink-2'}`}>
            {typing ? 'typing…' : lastSeenText(presence)}
          </p>
          {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        </div>
        {headerAction}
      </header>

      <div ref={scrollRef} role="log" aria-label="Messages" tabIndex={0} className="flex-1 space-y-1.5 overflow-y-auto overscroll-contain bg-paper-2 px-3 py-4 sm:px-5">
        {loading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-12 w-2/3 rounded-2xl bg-paper-3" />
            <div className="ml-auto h-12 w-1/2 rounded-2xl bg-paper-3" />
          </div>
        ) : (
          <>
            {messages.length === 0 && !pending && greeting && <div className={bubble(false)}>{greeting}</div>}
            {messages.map((m, i) => {
              const own = m.senderType === viewerRole
              const read = Boolean(otherSeenAt && otherSeenAt >= m.createdAt)
              return (
                <Fragment key={m.id}>
                  {(i === 0 || dayKey(messages[i - 1].createdAt) !== dayKey(m.createdAt)) && (
                    <p className="py-2 text-center">
                      <span className="rounded-full bg-paper-3 px-3 py-1 text-xs font-medium text-ink-2">{dayName(m.createdAt)}</span>
                    </p>
                  )}
                  <div className={bubble(own)}>
                    <span className="sr-only">{own ? 'You' : m.senderName}: </span>
                    {m.body}
                    <span className={`${stamp} ${own ? 'text-white/80' : 'text-muted'}`}>
                      <time dateTime={m.createdAt}>{clock(m.createdAt)}</time>
                      {own && (read
                        ? <><CheckCheck className="h-4 w-4 text-white" aria-hidden /><span className="sr-only">Read</span></>
                        : <><Check className="h-4 w-4" aria-hidden /><span className="sr-only">Sent</span></>)}
                    </span>
                  </div>
                </Fragment>
              )
            })}
            {pending && (
              <div className={bubble(true)}>
                {pending}
                <span className={`${stamp} text-white/80`}><Clock className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">Sending</span></span>
              </div>
            )}
          </>
        )}
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void send() }}
        className="flex shrink-0 items-end gap-2 border-t border-rule bg-paper p-2.5 sm:p-3"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          maxLength={2000}
          aria-label="Message"
          placeholder="Type a message"
          onChange={(e) => change(e.target)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void send()
            }
          }}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl border border-rule-strong bg-paper-2 px-4 py-2.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!draft.trim() || Boolean(pending)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition active:translate-y-px disabled:opacity-50"
        >
          <Send className="h-5 w-5" aria-hidden />
        </button>
      </form>
    </section>
  )
}
