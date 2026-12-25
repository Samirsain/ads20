import { prisma } from '@/lib/prisma'
import { getPublisherFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { createSupportConversationSchema } from '@/lib/validators'
import { agentPresence } from '@/lib/support'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/publisher/support — list publisher's own support conversations + unread count
export async function GET(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const [conversations, presence] = await Promise.all([
      prisma.supportConversation.findMany({
        where: { publisherId: auth.publisherId },
        orderBy: { lastMessageAt: 'desc' },
        select: {
          id: true,
          subject: true,
          status: true,
          lastMessageAt: true,
          lastMessagePreview: true,
          unreadByPublisher: true,
          createdAt: true,
        },
      }),
      agentPresence(),
    ])

    const unreadTotal = conversations.reduce((sum, c) => sum + c.unreadByPublisher, 0)

    return NextResponse.json({
      success: true,
      data: {
        conversations,
        unreadTotal,
        presence,
      },
    })
  } catch (error) {
    console.error('[publisher/support GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/publisher/support — create a new support conversation with initial message
export async function POST(request: NextRequest) {
  try {
    const auth = getPublisherFromRequest(request)
    if (!auth) return unauthorizedResponse()

    const body = await request.json()
    const parsed = createSupportConversationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0].message },
        { status: 400 }
      )
    }

    const publisher = await prisma.publisher.findUnique({
      where: { id: auth.publisherId },
      select: { id: true, name: true, isActive: true },
    })
    if (!publisher || !publisher.isActive) return unauthorizedResponse()

    const subject = parsed.data.subject?.trim() || 'General Support'
    const text = parsed.data.message.trim()
    const preview = text.length > 110 ? `${text.slice(0, 107)}...` : text
    const now = new Date()

    const created = await prisma.supportConversation.create({
      data: {
        publisherId: publisher.id,
        subject,
        status: 'OPEN',
        lastMessageAt: now,
        lastMessagePreview: preview,
        unreadByAdmin: 1,
        unreadByPublisher: 0,
        messages: {
          create: {
            senderType: 'PUBLISHER',
            senderId: publisher.id,
            senderName: publisher.name,
            body: text,
            createdAt: now,
          },
        },
      },
      select: {
        id: true,
        subject: true,
        status: true,
        lastMessageAt: true,
        lastMessagePreview: true,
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

    return NextResponse.json({ success: true, data: created }, { status: 201 })
  } catch (error) {
    console.error('[publisher/support POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

