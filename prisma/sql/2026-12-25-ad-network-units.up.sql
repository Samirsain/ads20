-- Admin ad units, landing links per ad, support chat presence. Run after 2026-12-24b.
-- Additive only: the previous release keeps working on the new schema.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE "NetworkAdUnit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "cta" TEXT NOT NULL DEFAULT '',
    "clickUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "dailyCap" INTEGER NOT NULL DEFAULT 0,
    "targetCountry" TEXT NOT NULL DEFAULT 'ALL',
    "targetDevice" TEXT NOT NULL DEFAULT 'ALL',
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NetworkAdUnit_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "AdCreative" ADD COLUMN "networkUnitId" TEXT, ADD COLUMN "clickUrl" TEXT;
ALTER TABLE "AdUnit" ADD COLUMN "networkUnitId" TEXT;
ALTER TABLE "Click" ADD COLUMN "adCreativeId" TEXT;
ALTER TABLE "SupportConversation" ADD COLUMN "publisherSeenAt" TIMESTAMP(3), ADD COLUMN "adminSeenAt" TIMESTAMP(3);

CREATE INDEX "AdCreative_networkUnitId_idx" ON "AdCreative"("networkUnitId");
CREATE INDEX "AdUnit_networkUnitId_idx" ON "AdUnit"("networkUnitId");
ALTER TABLE "AdCreative" ADD CONSTRAINT "AdCreative_networkUnitId_fkey" FOREIGN KEY ("networkUnitId") REFERENCES "NetworkAdUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AdUnit" ADD CONSTRAINT "AdUnit_networkUnitId_fkey" FOREIGN KEY ("networkUnitId") REFERENCES "NetworkAdUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Impression adjustments can now also add (negative percent)
ALTER TABLE "ImpressionAdjustment" DROP CONSTRAINT "ImpressionAdjustment_percent_check";
ALTER TABLE "ImpressionAdjustment" ADD CONSTRAINT "ImpressionAdjustment_percent_check" CHECK ("percent" BETWEEN -500 AND 100);

-- The app connects as the table owner and is unaffected; this closes the Supabase public API.
ALTER TABLE "NetworkAdUnit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdUnit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdSlotDailyStat" ENABLE ROW LEVEL SECURITY;

COMMIT;
