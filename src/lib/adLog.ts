import { prisma } from '@/lib/prisma'
import { todayIST } from '@/lib/appTime'
import { Prisma } from '@prisma/client'
import { reducedShare } from '@/lib/impressionAdjustment'

// Ad requests and events are queued in memory and written in batches about once a second, so no
// visitor waits for analytics. Every row has a unique id and is counted only when its insert
// succeeds, in the same transaction, so retries and repeated beacons can never count twice.
// Stats only: nothing here credits a publisher or charges an advertiser.

export const RAW_LOG_DAYS = 2 // the live database is small; daily totals are kept forever
export type AdEventType = 'IMPRESSION' | 'CLICK' | 'VIDEO_START' | 'VIDEO_COMPLETE' | 'REWARD' | 'FAILED'

export interface AdRequestLog {
  id: string
  pageViewId: string
  placement: number
  trackingLinkId: string
  publisherId: string
  adUnitId: string
  format: string
  outcome: 'FILLED' | 'REPEAT' | 'NO_FILL' | 'BLOCKED'
  reason: string
  creativeIds: string[]
  country: string
  device: string
  latencyMs: number
}
export interface AdEventLog {
  requestId: string
  creativeId: string
  type: AdEventType
  firstToday?: boolean // first view in this browser today on this link
}

const BATCH = 500
const MAX_QUEUE = 50_000
const FLUSH_MS = 1000

type Stamp = { date: string; createdAt: string }
type Queued = { request?: AdRequestLog & Stamp; event?: AdEventLog & Stamp & { id: string } }

const log = ((globalThis as { __a2pLog?: unknown }).__a2pLog ??= {
  queue: [], waiters: [], added: 0, written: 0, timer: null, running: false, lastPurge: 0,
  startedAt: Date.now(), inFlight: 0, peakInFlight: 0, latencies: [], errors: 0, unknownLinks: 0,
  rateLimited: 0, flushMs: 0, flushErrors: 0, dropped: 0,
}) as {
  queue: Queued[]
  waiters: { upTo: number; resolve: () => void }[]
  added: number
  written: number
  timer: ReturnType<typeof setTimeout> | null
  running: boolean
  lastPurge: number
  startedAt: number
  inFlight: number
  peakInFlight: number
  latencies: number[]
  errors: number
  unknownLinks: number
  rateLimited: number
  flushMs: number
  flushErrors: number
  dropped: number
}

/** Counters since this process started, shown on the admin monitor. */
export const adMetrics = log

export function recordLatency(ms: number) {
  log.latencies.push(ms)
  if (log.latencies.length > 2000) log.latencies.splice(0, 1000)
}

export function metricsSnapshot() {
  const sorted = [...log.latencies].sort((a, b) => a - b)
  const at = (q: number) => Math.round((sorted[Math.floor(q * (sorted.length - 1))] ?? 0) * 10) / 10
  const { startedAt, inFlight, peakInFlight, errors, unknownLinks, rateLimited, flushMs, flushErrors, dropped } = log
  return {
    startedAt, inFlight, peakInFlight, errors, unknownLinks, rateLimited, flushMs, flushErrors, dropped,
    p50: at(0.5), p95: at(0.95), p99: at(0.99), queued: log.queue.length,
  }
}

/** Resolves once the item is written (or given up on); pass it to after() so shutdown waits. */
function enqueue(item: Queued): Promise<void> {
  if (log.queue.length >= MAX_QUEUE) {
    log.dropped++
    return Promise.resolve()
  }
  log.queue.push(item)
  const upTo = ++log.added
  if (!log.running && !log.timer) log.timer = setTimeout(() => void drain(), FLUSH_MS)
  return new Promise((resolve) => log.waiters.push({ upTo, resolve }))
}

const stamp = (): Stamp => ({ date: todayIST(), createdAt: new Date().toISOString() })
export const logRequest = (request: AdRequestLog) => enqueue({ request: { ...request, ...stamp() } })
export const eventId = (e: Pick<AdEventLog, 'requestId' | 'creativeId' | 'type'>) => `${e.requestId}:${e.creativeId}:${e.type}`
export const logEvent = (event: AdEventLog) => enqueue({ event: { ...event, id: eventId(event), ...stamp() } })

async function drain() {
  log.timer = null
  log.running = true
  try {
    while (log.queue.length) {
      const batch = log.queue.splice(0, BATCH)
      const started = Date.now()
      for (let attempt = 1; ; attempt++) {
        try {
          await write(batch)
          break
        } catch (err) {
          log.flushErrors++
          console.error(`[ad log] write failed (attempt ${attempt})`, err)
          if (attempt === 4) {
            log.dropped += batch.length
            break
          }
          await new Promise((r) => setTimeout(r, 500 * 2 ** attempt))
        }
      }
      log.flushMs = Date.now() - started
      log.written += batch.length
      const pending = log.waiters.findIndex((w) => w.upTo > log.written)
      for (const w of log.waiters.splice(0, pending < 0 ? log.waiters.length : pending)) w.resolve()
    }
    if (Date.now() - log.lastPurge > 60 * 60_000) {
      log.lastPurge = Date.now()
      await purge()
    }
  } catch (err) {
    console.error('[ad log]', err)
  } finally {
    log.running = false
    if (log.queue.length) log.timer = setTimeout(() => void drain(), FLUSH_MS)
  }
}

async function purge() {
  const before = new Date(Date.now() - RAW_LOG_DAYS * 86_400_000).toISOString()
  await prisma.$executeRaw`DELETE FROM "AdEvent" WHERE "createdAt" < ${before}::timestamp`
  await prisma.$executeRaw`DELETE FROM "AdRequest" WHERE "createdAt" < ${before}::timestamp`
}

async function write(batch: Queued[]) {
  const requests = JSON.stringify(batch.flatMap((q) => q.request ?? []))
  const events = JSON.stringify(batch.flatMap((q) => q.event ?? []))
  const share = reducedShare(Prisma.sql`n."publisherId"`)
  // Rows are upserted in key order so two writers can never deadlock.
  await prisma.$transaction([
    prisma.$executeRaw`
      WITH x AS (
        SELECT * FROM jsonb_to_recordset(${requests}::jsonb) AS t(
          "id" text, "pageViewId" text, "placement" int, "trackingLinkId" text, "publisherId" text, "adUnitId" text,
          "format" text, "outcome" text, "reason" text, "creativeIds" text[], "country" text, "device" text,
          "latencyMs" int, "createdAt" timestamp(3), "date" text)
      ), ins AS (
        INSERT INTO "AdRequest" ("id", "pageViewId", "placement", "trackingLinkId", "publisherId", "adUnitId", "format",
          "outcome", "reason", "creativeIds", "country", "device", "latencyMs", "createdAt")
        SELECT "id", "pageViewId", "placement", "trackingLinkId", "publisherId", "adUnitId", "format",
          "outcome", "reason", "creativeIds", "country", "device", "latencyMs", "createdAt" FROM x
        ON CONFLICT DO NOTHING RETURNING "id"
      ), n AS (
        SELECT x.* FROM x JOIN ins ON ins."id" = x."id"
      ), ads AS (
        INSERT INTO "AdDailyStat" ("id", "creativeId", "format", "date", "served")
        SELECT 'ads_' || c || '_' || "format" || '_' || "date", c, "format", "date", count(*)
        FROM n, unnest("creativeIds") c GROUP BY c, "format", "date" ORDER BY c, "format", "date"
        ON CONFLICT ("creativeId", "format", "date") DO UPDATE SET "served" = "AdDailyStat"."served" + EXCLUDED."served"
      )
      INSERT INTO "AdSlotDailyStat" ("date", "trackingLinkId", "publisherId", "adUnitId", "format", "creativeId",
        "requests", "filled", "blocked", "selected", "repeats")
      SELECT "date", "trackingLinkId", "publisherId", "adUnitId", "format", ''::text AS c,
        count(*) FILTER (WHERE "outcome" <> 'BLOCKED'), count(*) FILTER (WHERE "outcome" IN ('FILLED', 'REPEAT')),
        count(*) FILTER (WHERE "outcome" = 'BLOCKED'), 0, 0
      FROM n GROUP BY 1, 2, 3, 4, 5
      UNION ALL
      SELECT "date", "trackingLinkId", "publisherId", "adUnitId", "format", c, 0, 0, 0,
        count(*), count(*) FILTER (WHERE "outcome" = 'REPEAT')
      FROM n, unnest("creativeIds") c GROUP BY 1, 2, 3, 4, 5, 6
      ORDER BY 1, 2, 4, 5, 6
      ON CONFLICT ("date", "trackingLinkId", "adUnitId", "format", "creativeId") DO UPDATE SET
        "requests" = "AdSlotDailyStat"."requests" + EXCLUDED."requests",
        "filled" = "AdSlotDailyStat"."filled" + EXCLUDED."filled",
        "blocked" = "AdSlotDailyStat"."blocked" + EXCLUDED."blocked",
        "selected" = "AdSlotDailyStat"."selected" + EXCLUDED."selected",
        "repeats" = "AdSlotDailyStat"."repeats" + EXCLUDED."repeats"`,
    // An event counts only if its request exists and really handed out that ad.
    prisma.$executeRaw`
      WITH x AS (
        SELECT DISTINCT ON (t."id") * FROM jsonb_to_recordset(${events}::jsonb) AS t(
          "id" text, "requestId" text, "creativeId" text, "type" text, "firstToday" boolean,
          "createdAt" timestamp(3), "date" text)
      ), ins AS (
        INSERT INTO "AdEvent" ("id", "requestId", "creativeId", "type", "trackingLinkId", "createdAt")
        SELECT x."id", x."requestId", x."creativeId", x."type", r."trackingLinkId", x."createdAt"
        FROM x JOIN "AdRequest" r ON r."id" = x."requestId" AND x."creativeId" = ANY (r."creativeIds")
        ON CONFLICT DO NOTHING RETURNING "id"
      ), n AS (
        SELECT x."type", x."date", x."creativeId", x."firstToday", r."trackingLinkId", r."publisherId", r."adUnitId", r."format"
        FROM x JOIN ins ON ins."id" = x."id" JOIN "AdRequest" r ON r."id" = x."requestId"
      ), ads AS (
        INSERT INTO "AdDailyStat" ("id", "creativeId", "format", "date", "viewable", "clicks")
        SELECT 'ads_' || "creativeId" || '_' || "format" || '_' || "date", "creativeId", "format", "date",
          count(*) FILTER (WHERE "type" = 'IMPRESSION'), count(*) FILTER (WHERE "type" = 'CLICK')
        FROM n WHERE "type" IN ('IMPRESSION', 'CLICK')
        GROUP BY "creativeId", "format", "date" ORDER BY "creativeId", "format", "date"
        ON CONFLICT ("creativeId", "format", "date") DO UPDATE SET
          "viewable" = "AdDailyStat"."viewable" + EXCLUDED."viewable", "clicks" = "AdDailyStat"."clicks" + EXCLUDED."clicks"
      ), banner AS (
        INSERT INTO "BannerDailyStat" ("id", "trackingLinkId", "publisherId", "date", "impressions", "uniqueVisitors", "reduced")
        SELECT 'bds_' || "trackingLinkId" || '_' || "date", "trackingLinkId", "publisherId", "date",
          count(*), count(*) FILTER (WHERE "firstToday"), count(*) * ${share}
        FROM n WHERE "type" = 'IMPRESSION'
        GROUP BY "trackingLinkId", "publisherId", "date" ORDER BY "trackingLinkId", "date"
        ON CONFLICT ("trackingLinkId", "date") DO UPDATE SET
          "impressions" = "BannerDailyStat"."impressions" + EXCLUDED."impressions",
          "uniqueVisitors" = "BannerDailyStat"."uniqueVisitors" + EXCLUDED."uniqueVisitors",
          "reduced" = "BannerDailyStat"."reduced" + EXCLUDED."reduced"
      )
      INSERT INTO "AdSlotDailyStat" ("date", "trackingLinkId", "publisherId", "adUnitId", "format", "creativeId",
        "impressions", "clicks", "failed", "videoStarts", "videoCompletes", "rewards", "reduced")
      SELECT "date", "trackingLinkId", "publisherId", "adUnitId", "format", "creativeId",
        count(*) FILTER (WHERE "type" = 'IMPRESSION'), count(*) FILTER (WHERE "type" = 'CLICK'),
        count(*) FILTER (WHERE "type" = 'FAILED'), count(*) FILTER (WHERE "type" = 'VIDEO_START'),
        count(*) FILTER (WHERE "type" = 'VIDEO_COMPLETE'), count(*) FILTER (WHERE "type" = 'REWARD'),
        count(*) FILTER (WHERE "type" = 'IMPRESSION') * ${share}
      FROM n GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 2, 4, 5, 6
      ON CONFLICT ("date", "trackingLinkId", "adUnitId", "format", "creativeId") DO UPDATE SET
        "impressions" = "AdSlotDailyStat"."impressions" + EXCLUDED."impressions",
        "clicks" = "AdSlotDailyStat"."clicks" + EXCLUDED."clicks",
        "failed" = "AdSlotDailyStat"."failed" + EXCLUDED."failed",
        "videoStarts" = "AdSlotDailyStat"."videoStarts" + EXCLUDED."videoStarts",
        "videoCompletes" = "AdSlotDailyStat"."videoCompletes" + EXCLUDED."videoCompletes",
        "rewards" = "AdSlotDailyStat"."rewards" + EXCLUDED."rewards",
        "reduced" = "AdSlotDailyStat"."reduced" + EXCLUDED."reduced"`,
  ])
}
