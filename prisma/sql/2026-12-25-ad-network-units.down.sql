-- Removes admin ad units and chat presence. Only when that data is really not needed.
BEGIN;
DELETE FROM "ImpressionAdjustment" WHERE "percent" < 0;
ALTER TABLE "ImpressionAdjustment" DROP CONSTRAINT "ImpressionAdjustment_percent_check";
ALTER TABLE "ImpressionAdjustment" ADD CONSTRAINT "ImpressionAdjustment_percent_check" CHECK ("percent" BETWEEN 0 AND 100);
ALTER TABLE "SupportConversation" DROP COLUMN "publisherSeenAt", DROP COLUMN "adminSeenAt";
ALTER TABLE "Click" DROP COLUMN "adCreativeId";
ALTER TABLE "AdUnit" DROP COLUMN "networkUnitId";
ALTER TABLE "AdCreative" DROP COLUMN "networkUnitId", DROP COLUMN "clickUrl";
DROP TABLE "NetworkAdUnit";
COMMIT;
