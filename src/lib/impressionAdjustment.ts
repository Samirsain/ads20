import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

// Adjustment of the website-ad impressions a publisher sees (/admin/impressions), down or up.
// The measured count is never changed: each daily row also stores how much of it was "reduced", and
// the counted number is impressions - reduced. A negative percentage makes "reduced" negative, so the
// counted number goes up. It is added in the same statement that
// counts the impression, so it applies once, only to new impressions, and later changes of the
// percentage leave past days alone. Publishers always see the percentage, the reason and the measured
// number next to the counted one: a changed number must never pass for a measured one.
// It moves no money: advertisers pay and publishers earn per valid visit, not per ad impression.

export const ALL_PUBLISHERS = 'ALL'

/** SQL: share (1 = 100%, negative = added) not counted for a publisher. Their own setting, even switched off, beats the global one. */
export const reducedShare = (publisherId: Prisma.Sql) => Prisma.sql`
  COALESCE((SELECT CASE WHEN adj."isActive" THEN adj."percent" / 100 ELSE 0 END
    FROM "ImpressionAdjustment" adj WHERE adj."publisherId" IN (${publisherId}, ${ALL_PUBLISHERS})
    ORDER BY adj."publisherId" = ${ALL_PUBLISHERS} LIMIT 1), 0)`

/** The adjustment a publisher is under now, or null when every impression counts. */
export async function currentAdjustment(publisherId: string) {
  const rows = await prisma.impressionAdjustment.findMany({ where: { publisherId: { in: [publisherId, ALL_PUBLISHERS] } } })
  const row = rows.find((r) => r.publisherId === publisherId) ?? rows[0]
  return row?.isActive && !row.percent.isZero()
    ? { percent: Number(row.percent), reason: row.reason, since: row.updatedAt }
    : null
}
