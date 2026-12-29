BEGIN;
SET LOCAL lock_timeout = '5s';

-- Keep credited conversions connected to their offer and click after going live.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "TrackingLink" WHERE "offerKey" = 'paisax')
    OR EXISTS (SELECT 1 FROM "Click" WHERE "offerKey" = 'paisax')
    OR EXISTS (SELECT 1 FROM "ConversionEvent" WHERE "offerKey" = 'paisax')
    OR EXISTS (SELECT 1 FROM "Conversion" WHERE "offerKey" = 'paisax') THEN
    RAISE EXCEPTION 'PaisaX offer data exists; roll back the app and retain the additive columns';
  END IF;
END;
$$;

ALTER TABLE "ConversionEvent" DROP COLUMN "offerKey", DROP COLUMN "subId";
ALTER TABLE "Conversion" DROP COLUMN "offerKey", DROP COLUMN "subId",
  DROP COLUMN "reviewedAt", DROP COLUMN "rejectionReason";
ALTER TABLE "Click" DROP COLUMN "offerKey", DROP COLUMN "subId";
ALTER TABLE "TrackingLink" DROP COLUMN "offerKey";

COMMIT;
