-- Undo of 2026-12-24b-impression-adjustment.up.sql. Roll the app back first, and run this before
-- the smart-ads down file. Measured impressions are kept; settings and recorded reductions are lost.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TABLE "ImpressionAdjustment";
ALTER TABLE "AdSlotDailyStat" DROP COLUMN "reduced";
ALTER TABLE "BannerDailyStat" DROP COLUMN "reduced";
COMMIT;
