import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { PAISAX_CLICK_MAX_AGE, PAISAX_OFFER } from '@/lib/paisaxOffer'
import { prisma } from '@/lib/prisma'
import { getRegistrationRate } from '@/lib/registrationCredit'

export const dynamic = 'force-dynamic'

const registration = z.object({
  uid: z.string().regex(/^px_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i),
  code: z.string().regex(/^[A-Za-z0-9_-]{7,64}$/),
  click_id: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
  publisher_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  sub_id: z.string().regex(/^[A-Za-z0-9._:-]{1,80}$/).nullable(),
  status: z.literal('registered'),
})

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

export async function POST(request: Request) {
  const secret = process.env.PAISAX_POSTBACK_SECRET?.trim()
  if (!secret || secret.length < 32) {
    return Response.json({ error: 'PaisaX postback is unavailable' }, { status: 503 })
  }
  const authorization = request.headers.get('authorization') ?? ''
  if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = registration.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    await prisma.conversionEvent.create({
      data: {
        offerKey: PAISAX_OFFER, source: 'POST', outcome: 'INVALID',
        reason: 'Invalid registration postback fields', secretMatched: true,
      },
    })
    return Response.json({ outcome: 'rejected', reason: 'Invalid registration postback fields' }, { status: 400 })
  }

  const payload = parsed.data
  const report = {
    offerKey: PAISAX_OFFER,
    source: 'POST',
    secretMatched: true,
    externalUserId: payload.uid,
    code: payload.code,
    clickId: payload.click_id,
    subId: payload.sub_id,
  }
  try {
    const result = await prisma.$transaction(async tx => {
      const click = await tx.click.findUnique({
        where: { id: payload.click_id },
        select: {
          id: true, offerKey: true, subId: true, timestamp: true, publisherId: true,
          trackingLinkId: true, trackingLink: { select: { uniqueCode: true } },
          publisher: { select: { isActive: true } },
        },
      })
      const attributed = { ...report, publisherId: click?.publisherId, trackingLinkId: click?.trackingLinkId }
      if (!click || click.offerKey !== PAISAX_OFFER || !click.publisher.isActive) {
        const reason = 'PaisaX click or active publisher not found'
        await tx.conversionEvent.create({ data: { ...attributed, outcome: 'INVALID', reason } })
        return { outcome: 'rejected', reason }
      }
      if (click.publisherId !== payload.publisher_id || click.trackingLink.uniqueCode !== payload.code || click.subId !== payload.sub_id) {
        const reason = 'Attribution does not match the recorded click'
        await tx.conversionEvent.create({ data: { ...attributed, outcome: 'FRAUD', reason } })
        return { outcome: 'rejected', reason }
      }

      // Check the lifetime of the click only for the first callback. A replay
      // after the expiry of its attribution window still acknowledges the original row.
      const existing = await tx.conversion.findFirst({
        where: { offerKey: PAISAX_OFFER, OR: [{ clickId: click.id }, { externalUserId: payload.uid }] },
        select: { id: true, clickId: true, externalUserId: true },
      })
      if (!existing && Date.now() - click.timestamp.getTime() > PAISAX_CLICK_MAX_AGE) {
        const reason = 'Click attribution expired'
        await tx.conversionEvent.create({ data: { ...attributed, outcome: 'INVALID', reason } })
        return { outcome: 'rejected', reason }
      }

      const inserted = !existing && await tx.conversion.createMany({
        data: [{
          publisherId: click.publisherId,
          trackingLinkId: click.trackingLinkId,
          clickId: click.id,
          externalUserId: payload.uid,
          offerKey: PAISAX_OFFER,
          subId: click.subId,
          status: 'PENDING',
          isValid: false,
          amount: await getRegistrationRate(tx, click.publisherId),
        }],
        skipDuplicates: true,
      })
      if (inserted && inserted.count) {
        const row = await tx.conversion.findUniqueOrThrow({ where: { externalUserId: payload.uid }, select: { id: true } })
        await tx.conversionEvent.create({
          data: { ...attributed, outcome: 'PENDING', reason: 'Verified signup awaiting review', conversionId: row.id },
        })
        return { outcome: 'pending' }
      }

      const first = existing ?? await tx.conversion.findFirst({
        where: { OR: [{ offerKey: PAISAX_OFFER, clickId: click.id }, { externalUserId: payload.uid }] },
        select: { id: true, clickId: true, externalUserId: true },
      })
      const replay = first?.clickId === click.id && first?.externalUserId === payload.uid
      const reason = replay ? 'Repeated delivery of the same registration' : 'Click ID or registration already used'
      await tx.conversionEvent.create({
        data: { ...attributed, outcome: replay ? 'REPLAY' : 'DUPLICATE', reason, conversionId: first?.id },
      })
      return { outcome: 'duplicate', reason }
    })
    return Response.json(result)
  } catch (error) {
    console.error('[PaisaX signup postback]', error)
    return Response.json({ error: 'Could not record the lead' }, { status: 500 })
  }
}
