import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { publisherPresence, touchAgent } from '@/lib/support'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/admin/support — list all publisher support conversations for Admin inbox
// GET /api/admin/support?summary=1 — only the unread count. Every open admin page asks for it, which
// is also what makes support show as online to publishers.
export async function GET(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    await touchAgent()
    if (request.nextUrl.searchParams.get('summary')) {
      const { _sum } = await prisma.supportConversation.aggregate({ _sum: { unreadByAdmin: true } })
      return NextResponse.json({ success: true, data: { unreadTotal: _sum.unreadByAdmin ?? 0 } })
    }

    const statusParam = request.nextUrl.searchParams.get('status')
    const statusFilter =
      statusParam === 'OPEN' || statusParam === 'RESOLVED' ? statusParam : undefined
    const q = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() || ''

    const conversations = await prisma.supportConversation.findMany({
      where: statusFilter ? { status: statusFilter } : undefined,
      orderBy: [{ unreadByAdmin: 'desc' }, { lastMessageAt: 'desc' }],
      include: {
        publisher: {
          select: {
            id: true,
            name: true,
            email: true,
            walletBalance: true,
          },
        },
      },
    })

    const filtered = conversations
      .filter((c) => {
        if (!q) return true
        return (
          c.subject.toLowerCase().includes(q) ||
          c.lastMessagePreview.toLowerCase().includes(q) ||
          c.publisher.name.toLowerCase().includes(q) ||
          c.publisher.email.toLowerCase().includes(q)
        )
      })
      .map((c) => ({
        id: c.id,
        subject: c.subject,
        status: c.status,
        lastMessageAt: c.lastMessageAt,
        lastMessagePreview: c.lastMessagePreview,
        unreadByAdmin: c.unreadByAdmin,
        unreadByPublisher: c.unreadByPublisher,
        createdAt: c.createdAt,
        online: publisherPresence(c.publisherSeenAt).online,
        publisher: {
          id: c.publisher.id,
          name: c.publisher.name,
          email: c.publisher.email,
          walletBalance: Number(c.publisher.walletBalance),
        },
      }))

    const unreadTotal = conversations.reduce((sum, c) => sum + c.unreadByAdmin, 0)
    const openCount = conversations.filter((c) => c.status === 'OPEN').length

    return NextResponse.json({
      success: true,
      data: {
        conversations: filtered,
        unreadTotal,
        openCount,
      },
    })
  } catch (error) {
    console.error('[admin/support GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

