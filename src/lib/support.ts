import { prisma } from '@/lib/prisma'

export async function appendSupportMessage(opts: {
  conversationId: string
  senderType: 'PUBLISHER' | 'ADMIN'
  senderId: string
  senderName: string
  body: string
}) {
  const trimmed = opts.body.trim()
  const preview = trimmed.length > 110 ? `${trimmed.slice(0, 107)}...` : trimmed
  const now = new Date()

  return prisma.$transaction(async (tx) => {
    const message = await tx.supportMessage.create({
      data: {
        conversationId: opts.conversationId,
        senderType: opts.senderType,
        senderId: opts.senderId,
        senderName: opts.senderName,
        body: trimmed,
        createdAt: now,
      },
      select: {
        id: true,
        senderType: true,
        senderName: true,
        body: true,
        createdAt: true,
      },
    })

    const conversation = await tx.supportConversation.update({
      where: { id: opts.conversationId },
      data: {
        lastMessageAt: now,
        lastMessagePreview: preview,
        ...(opts.senderType === 'PUBLISHER'
          ? {
              unreadByAdmin: { increment: 1 },
              unreadByPublisher: 0,
              status: 'OPEN',
            }
          : {
              unreadByPublisher: { increment: 1 },
              unreadByAdmin: 0,
            }),
      },
      select: {
        id: true,
        subject: true,
        status: true,
        lastMessageAt: true,
        lastMessagePreview: true,
        unreadByAdmin: true,
        unreadByPublisher: true,
        createdAt: true,
      },
    })

    return { message, conversation }
  })
}


// ─── Live chat: who is online, who is typing, what has been read ─────────────

type Side = 'PUBLISHER' | 'ADMIN'
export type Presence = { online: boolean; lastSeen: Date | null }

const AGENT_KEY = 'support_agent_seen'
const AGENT_ONLINE_MS = 50_000 // the admin panel reports in every 20 seconds
const PUBLISHER_ONLINE_MS = 30_000
// ponytail: typing and the agent's last seen live in this one app process; move them to a shared
// store if the app ever runs on more than one.
const live = { typing: new Map<string, number>(), agentSeen: 0, agentSaved: 0, agentLoaded: false }

/** Called by every admin panel page that is open and visible. */
export async function touchAgent() {
  live.agentSeen = Date.now()
  if (live.agentSeen - live.agentSaved < 30_000) return
  live.agentSaved = live.agentSeen
  const value = new Date(live.agentSeen).toISOString()
  await prisma.globalConfig.upsert({ where: { key: AGENT_KEY }, update: { value }, create: { key: AGENT_KEY, value } })
}

export async function agentPresence(): Promise<Presence> {
  if (!live.agentSeen && !live.agentLoaded) {
    const row = await prisma.globalConfig.findUnique({ where: { key: AGENT_KEY } })
    live.agentSeen ||= Date.parse(row?.value ?? '') || 0
    live.agentLoaded = true
  }
  return seen(live.agentSeen, AGENT_ONLINE_MS)
}
const seen = (at: number, within: number): Presence => ({
  online: at > 0 && Date.now() - at < within,
  lastSeen: at ? new Date(at) : null,
})
export const publisherPresence = (at: Date | null) => seen(at?.getTime() ?? 0, PUBLISHER_ONLINE_MS)

/**
 * One open chat as `viewer` sees it, and marks it read. publisherId limits a publisher to their own.
 * Only the newest 200 messages: this runs every few seconds while the chat is on screen.
 */
export async function readThread(id: string, viewer: Side, typing: boolean, publisherId?: string) {
  const now = new Date() // before the query: a message arriving during it must stay unread
  const conv = await prisma.supportConversation.findUnique({
    where: { id },
    include: {
      publisher: { select: { id: true, name: true, email: true, walletBalance: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: { id: true, senderType: true, senderName: true, body: true, createdAt: true },
      },
    },
  })
  if (!conv || (publisherId && conv.publisherId !== publisherId)) return null

  const isAdmin = viewer === 'ADMIN'
  const mine = isAdmin ? conv.adminSeenAt : conv.publisherSeenAt
  const unread = isAdmin ? conv.unreadByAdmin : conv.unreadByPublisher
  if (unread > 0 || !mine || now.getTime() - mine.getTime() > 10_000) {
    // updatedAt stays as it is: opening a chat is not a change to it
    await prisma.supportConversation.update({
      where: { id },
      data: {
        updatedAt: conv.updatedAt,
        ...(isAdmin ? { unreadByAdmin: 0, adminSeenAt: now } : { unreadByPublisher: 0, publisherSeenAt: now }),
      },
    })
  }
  if (typing) live.typing.set(`${id}:${viewer}`, now.getTime() + 6000)
  else live.typing.delete(`${id}:${viewer}`)

  return {
    id: conv.id,
    subject: conv.subject,
    status: conv.status,
    lastMessageAt: conv.lastMessageAt,
    createdAt: conv.createdAt,
    publisher: conv.publisher,
    messages: conv.messages.reverse(),
    otherSeenAt: isAdmin ? conv.publisherSeenAt : conv.adminSeenAt,
    otherTyping: (live.typing.get(`${id}:${isAdmin ? 'PUBLISHER' : 'ADMIN'}`) ?? 0) > now.getTime(),
    presence: isAdmin ? publisherPresence(conv.publisherSeenAt) : await agentPresence(),
  }
}
