-- Smart ad engine. Additive only: no existing row, column or table is changed or removed, so the
-- previous release keeps working on the new schema. All or nothing, and it gives up after 5
-- seconds instead of queueing live traffic behind a lock.
BEGIN;
SET LOCAL lock_timeout = '5s';

-- AlterTable
ALTER TABLE "Click" ADD COLUMN     "adFormat" TEXT,
ADD COLUMN     "adUnitId" TEXT;

-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "endAt" TIMESTAMP(3),
ADD COLUMN     "startAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AdCreative" ADD COLUMN     "endAt" TIMESTAMP(3),
ADD COLUMN     "priority" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rewardSeconds" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "startAt" TIMESTAMP(3),
ADD COLUMN     "targetOs" TEXT NOT NULL DEFAULT 'ALL',
ADD COLUMN     "videoUrl" TEXT;

-- CreateTable
CREATE TABLE "AdUnit" (
    "id" TEXT NOT NULL,
    "publisherId" TEXT NOT NULL,
    "trackingLinkId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdRequest" (
    "id" TEXT NOT NULL,
    "pageViewId" TEXT NOT NULL,
    "placement" INTEGER NOT NULL DEFAULT 0,
    "trackingLinkId" TEXT NOT NULL,
    "publisherId" TEXT NOT NULL,
    "adUnitId" TEXT NOT NULL DEFAULT '',
    "format" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "creativeIds" TEXT[],
    "country" TEXT NOT NULL DEFAULT '',
    "device" TEXT NOT NULL DEFAULT '',
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "creativeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "trackingLinkId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdSlotDailyStat" (
    "date" TEXT NOT NULL,
    "trackingLinkId" TEXT NOT NULL,
    "publisherId" TEXT NOT NULL,
    "adUnitId" TEXT NOT NULL DEFAULT '',
    "format" TEXT NOT NULL,
    "creativeId" TEXT NOT NULL DEFAULT '',
    "requests" INTEGER NOT NULL DEFAULT 0,
    "filled" INTEGER NOT NULL DEFAULT 0,
    "blocked" INTEGER NOT NULL DEFAULT 0,
    "selected" INTEGER NOT NULL DEFAULT 0,
    "repeats" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "videoStarts" INTEGER NOT NULL DEFAULT 0,
    "videoCompletes" INTEGER NOT NULL DEFAULT 0,
    "rewards" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AdSlotDailyStat_pkey" PRIMARY KEY ("date","trackingLinkId","adUnitId","format","creativeId")
);

-- CreateIndex
CREATE INDEX "AdUnit_publisherId_isDeleted_idx" ON "AdUnit"("publisherId", "isDeleted");

-- CreateIndex
CREATE INDEX "AdUnit_trackingLinkId_idx" ON "AdUnit"("trackingLinkId");

-- CreateIndex
CREATE INDEX "AdRequest_createdAt_idx" ON "AdRequest"("createdAt");

-- CreateIndex
CREATE INDEX "AdRequest_pageViewId_idx" ON "AdRequest"("pageViewId");

-- CreateIndex
CREATE INDEX "AdEvent_requestId_idx" ON "AdEvent"("requestId");

-- CreateIndex
CREATE INDEX "AdEvent_createdAt_idx" ON "AdEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AdSlotDailyStat_publisherId_date_idx" ON "AdSlotDailyStat"("publisherId", "date");

-- AddForeignKey
ALTER TABLE "AdUnit" ADD CONSTRAINT "AdUnit_trackingLinkId_fkey" FOREIGN KEY ("trackingLinkId") REFERENCES "TrackingLink"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;

