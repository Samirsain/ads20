import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { adminUpdateSupportSchema, supportMessageSchema } from '@/lib/validators'
import { appendSupportMessage } from '@/lib/support'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/admin/support/[id] — read conversation & mark unreadByAdmin = 0
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    const { id } = await params
    const conv = await prisma.supportConversation.findUnique({
      where: { id },
      include: {
        publisher: {
          select: { id: true, name: true, email: true, walletBalance: true },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            conversationId: true,
            senderType: true,
            senderName: true,
            body: true,
            createdAt: true,
          },
        },
      },
    })

    if (!conv) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    if (conv.unreadByAdmin > 0) {
      await prisma.supportConversation.update({
        where: { id: conv.id },
        data: { unreadByAdmin: 0 },
      })
    }

    return NextResponse.json({
      success: true,
      data: {
        id: conv.id,
        subject: conv.subject,
        status: conv.status,
        lastMessageAt: conv.lastMessageAt,
        unreadByAdmin: 0,
        createdAt: conv.createdAt,
        publisher: {
          id: conv.publisher.id,
          name: conv.publisher.name,
          email: conv.publisher.email,
          walletBalance: Number(conv.publisher.walletBalance),
        },
        messages: conv.messages,
      },
    })
  } catch (error) {
    console.error('[admin/support/[id] GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/admin/support/[id] — admin sends reply to publisher
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    const { id } = await params
    const body = await request.json()
    const parsed = supportMessageSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0].message },
        { status: 400 }
      )
    }

    const existing = await prisma.supportConversation.findUnique({
      where: { id },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    const result = await appendSupportMessage({
      conversationId: existing.id,
      senderType: 'ADMIN',
      senderId: admin.adminId,
      senderName: 'Ads2Pub Support',
      body: parsed.data.message,
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (error) {
    console.error('[admin/support/[id] POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/admin/support/[id] — admin updates conversation status (OPEN | RESOLVED)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    const { id } = await params
    const body = await request.json()
    const parsed = adminUpdateSupportSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0].message },
        { status: 400 }
      )
    }

    const updated = await prisma.supportConversation.update({
      where: { id },
      data: { status: parsed.data.status },
      select: { id: true, subject: true, status: true },
    })

    return NextResponse.json({ success: true, data: updated })
  } catch (error) {
    console.error('[admin/support/[id] PATCH]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

