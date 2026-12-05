import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { supportMessageSchema } from '@/lib/validators'
import { appendSupportMessage } from '@/lib/support'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/publisher/support/[id] — fetch thread & mark admin replies read by publisher
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const { id } = await params
    const conv = await prisma.supportConversation.findUnique({
      where: { id },
      select: {
        id: true,
        publisherId: true,
        subject: true,
        status: true,
        lastMessageAt: true,
        unreadByPublisher: true,
        createdAt: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            senderType: true,
            senderName: true,
            body: true,
            createdAt: true,
          },
        },
      },
    })

    if (!conv || conv.publisherId !== auth.publisherId) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    if (conv.unreadByPublisher > 0) {
      await prisma.supportConversation.update({
        where: { id: conv.id },
        data: { unreadByPublisher: 0 },
      })
    }

    return NextResponse.json({
      success: true,
      data: {
        id: conv.id,
        subject: conv.subject,
        status: conv.status,
        lastMessageAt: conv.lastMessageAt,
        unreadByPublisher: 0,
        createdAt: conv.createdAt,
        messages: conv.messages,
      },
    })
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

