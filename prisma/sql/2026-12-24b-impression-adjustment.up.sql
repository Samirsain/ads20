-- Impression adjustment. Run after 2026-12-24-smart-ads.up.sql. Additive only: past rows get
-- reduced = 0, so every historical impression stays fully counted.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "BannerDailyStat" ADD COLUMN "reduced" DECIMAL(16,4) NOT NULL DEFAULT 0;
ALTER TABLE "AdSlotDailyStat" ADD COLUMN "reduced" DECIMAL(16,4) NOT NULL DEFAULT 0;

CREATE TABLE "ImpressionAdjustment" (
    "publisherId" TEXT NOT NULL,
    "percent" DECIMAL(5,2) NOT NULL CHECK ("percent" BETWEEN 0 AND 100),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImpressionAdjustment_pkey" PRIMARY KEY ("publisherId")
);
-- The app connects as the table owner and is unaffected; this closes the Supabase public API.
ALTER TABLE "ImpressionAdjustment" ENABLE ROW LEVEL SECURITY;

COMMIT;
