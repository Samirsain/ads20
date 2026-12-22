import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

type Range = { gte?: Date; lt?: Date }

// Signup audit rows have a stable ID per external user. A completed conversion
// removes the signup from the pending total without changing historical earnings.
export async function pendingRegistrations(publisherId?: string, range?: Range) {
  const rows = await prisma.$queryRaw<{ publisherId: string; pending: bigint }[]>`
    SELECT e."publisherId", COUNT(*)::bigint AS pending
    FROM "ConversionEvent" e
    WHERE e."outcome" = 'PENDING'
      AND e."publisherId" IS NOT NULL
      AND e."id" LIKE 'signup_%'
      AND NOT EXISTS (
        SELECT 1 FROM "Conversion" c WHERE c."externalUserId" = e."externalUserId"
      )
      ${publisherId ? Prisma.sql`AND e."publisherId" = ${publisherId}` : Prisma.empty}
      ${range?.gte ? Prisma.sql`AND e."createdAt" >= ${range.gte}` : Prisma.empty}
      ${range?.lt ? Prisma.sql`AND e."createdAt" < ${range.lt}` : Prisma.empty}
    GROUP BY e."publisherId"
  `
  return new Map(rows.map((row) => [row.publisherId, Number(row.pending)]))
}
