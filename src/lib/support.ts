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

