-- Undo of 2026-12-24-smart-ads.up.sql. Roll the app back first (ads2pub rollback). Removes only
-- what the upgrade added: ad units, ad logs and the per-slot report.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- DropForeignKey
ALTER TABLE "AdUnit" DROP CONSTRAINT "AdUnit_trackingLinkId_fkey";

-- AlterTable
ALTER TABLE "Click" DROP COLUMN "adFormat",
DROP COLUMN "adUnitId";

-- AlterTable
ALTER TABLE "Campaign" DROP COLUMN "endAt",
DROP COLUMN "startAt";

-- AlterTable
ALTER TABLE "AdCreative" DROP COLUMN "endAt",
DROP COLUMN "priority",
DROP COLUMN "rewardSeconds",
DROP COLUMN "startAt",
DROP COLUMN "targetOs",
DROP COLUMN "videoUrl";

-- DropTable
DROP TABLE "AdUnit";

-- DropTable
DROP TABLE "AdRequest";

-- DropTable
DROP TABLE "AdEvent";

-- DropTable
DROP TABLE "AdSlotDailyStat";

COMMIT;

