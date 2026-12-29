BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "TrackingLink" ADD COLUMN "offerKey" TEXT;
ALTER TABLE "Click" ADD COLUMN "offerKey" TEXT, ADD COLUMN "subId" TEXT;
ALTER TABLE "Conversion"
  ADD COLUMN "offerKey" TEXT,
  ADD COLUMN "subId" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "rejectionReason" TEXT;
ALTER TABLE "ConversionEvent" ADD COLUMN "offerKey" TEXT, ADD COLUMN "subId" TEXT;

CREATE UNIQUE INDEX "TrackingLink_publisherId_offerKey_key" ON "TrackingLink" ("publisherId", "offerKey");
CREATE UNIQUE INDEX "Conversion_offerKey_clickId_key" ON "Conversion" ("offerKey", "clickId");
CREATE INDEX "Conversion_offerKey_createdAt_idx" ON "Conversion" ("offerKey", "createdAt");
CREATE INDEX "ConversionEvent_offerKey_createdAt_idx" ON "ConversionEvent" ("offerKey", "createdAt");
CREATE INDEX "Click_offerKey_timestamp_idx" ON "Click" ("offerKey", "timestamp");
CREATE INDEX "Click_offerKey_publisherId_timestamp_idx" ON "Click" ("offerKey", "publisherId", "timestamp");

COMMIT;
