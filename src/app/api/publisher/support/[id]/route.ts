import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { supportMessageSchema } from '@/lib/validators'
import { appendSupportMessage, readThread } from '@/lib/support'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/publisher/support/[id]?typing=1 — the open chat, polled while it is on screen: messages
// (marked read), whether support is online or typing, and up to when support has read
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const { id } = await params
    const thread = await readThread(id, 'PUBLISHER', request.nextUrl.searchParams.get('typing') === '1', auth.publisherId)
    if (!thread) return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    const { publisher: _publisher, ...data } = thread
    void _publisher
    return NextResponse.json({ success: true, data: { ...data, unreadByPublisher: 0 } })
  } catch (error) {
    console.error('[publisher/support/[id] GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/publisher/support/[id] — publisher sends reply message
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const { id } = await params
    const body = await request.json()
    const parsed = supportMessageSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0].message },
        { status: 400 }
      )
    }

    const [conv, publisher] = await Promise.all([
      prisma.supportConversation.findUnique({
        where: { id },
        select: { id: true, publisherId: true },
      }),
      prisma.publisher.findUnique({
        where: { id: auth.publisherId },
        select: { id: true, name: true, isActive: true },
      }),
    ])

    if (!publisher || !publisher.isActive) return unauthorizedResponse()
    if (!conv) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }
    if (conv.publisherId !== auth.publisherId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const result = await appendSupportMessage({
      conversationId: conv.id,
      senderType: 'PUBLISHER',
      senderId: publisher.id,
      senderName: publisher.name,
      body: parsed.data.message,
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (error) {
    console.error('[publisher/support/[id] POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

