import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { adminUpdateSupportSchema, supportMessageSchema } from '@/lib/validators'
import { appendSupportMessage, readThread, touchAgent } from '@/lib/support'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/admin/support/[id]?typing=1 — the open chat, polled while it is on screen; marks it read
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    const { id } = await params
    const [thread] = await Promise.all([
      readThread(id, 'ADMIN', request.nextUrl.searchParams.get('typing') === '1'),
      touchAgent(),
    ])
    if (!thread) return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    return NextResponse.json({
      success: true,
      data: {
        ...thread,
        unreadByAdmin: 0,
        publisher: { ...thread.publisher, walletBalance: Number(thread.publisher.walletBalance) },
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

