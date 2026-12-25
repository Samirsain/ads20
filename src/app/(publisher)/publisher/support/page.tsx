'use client'

import { useCallback, useRef, useState } from 'react'
import SupportThreadView, { usePolling, type ChatPresence, type ChatThread } from '@/components/SupportThreadView'

type Conversation = { id: string; subject: string; lastMessageAt: string }

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || 'Could not reach support chat. Trying again…')
  return json.data as T
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

// Support is one live chat: it opens on the latest conversation, and the first message starts one.
export default function PublisherSupportPage() {
  const [older, setOlder] = useState<Conversation[]>([])
  const [id, setId] = useState<string | null | undefined>(undefined) // undefined = not known yet, null = no chat yet
  const [thread, setThread] = useState<ChatThread | null>(null)
  const [presence, setPresence] = useState<ChatPresence | null>(null)
  const [error, setError] = useState('')
  const typing = useRef(false)

  const refresh = useCallback(async () => {
    try {
      if (id) {
        const t = await call<ChatThread>(`/api/publisher/support/${id}${typing.current ? '?typing=1' : ''}`)
        setThread(t)
        setPresence(t.presence)
      } else {
        const d = await call<{ conversations: Conversation[]; presence: ChatPresence }>('/api/publisher/support')
        setOlder(d.conversations)
        setPresence(d.presence)
        setId(d.conversations[0]?.id ?? null)
      }
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }, [id])
  usePolling(refresh, id === null ? 15_000 : 2500)

  const send = async (text: string) => {
    try {
      if (id) await call(`/api/publisher/support/${id}`, { message: text })
      else {
        const made = await call<Conversation>('/api/publisher/support', { message: text })
        setOlder([made])
        setId(made.id)
      }
      if (id) await refresh()
      setError('')
      return true
    } catch (e) {
      setError(message(e))
      return false
    }
  }

  const current = thread?.id === id ? thread : null
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="sr-only">Support chat</h1>
      {error && <p role="alert" className="rounded-btn border border-error/30 bg-error-subtle p-3 text-sm text-error">{error}</p>}
      <SupportThreadView
        key={id ?? 'new'}
        viewerRole="PUBLISHER"
        title="Ads2Pub Support"
        presence={presence}
        typing={current?.otherTyping}
        otherSeenAt={current?.otherSeenAt}
        messages={current?.messages ?? []}
        loading={id === undefined || Boolean(id && !current)}
        greeting="Hi! How can we help you today? Send a message and we will reply here."
        onSend={send}
        onTyping={(t) => { typing.current = t }}
        headerAction={older.length > 1 && (
          <select
            aria-label="Choose a chat"
            className="field max-w-40 text-sm"
            value={id ?? ''}
            onChange={(e) => setId(e.target.value)}
          >
            {older.map((c) => (
              <option key={c.id} value={c.id}>
                {new Date(c.lastMessageAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: {c.subject}
              </option>
            ))}
          </select>
        )}
      />
    </div>
  )
}
