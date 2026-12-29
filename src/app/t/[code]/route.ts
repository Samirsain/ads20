import { prisma } from '@/lib/prisma'
import { checkRateLimit } from '@/lib/rateLimit'
import {
  autoPause,
  billCampaignVisit,
  recordCampaignImpression,
  routeCampaignVisit,
  servableCampaignSelect,
  visitorDevice,
} from '@/lib/campaigns'
import { bumpAdStat } from '@/lib/adServe'
import { logEvent } from '@/lib/adLog'
import { AD_FORMAT_KEYS } from '@/lib/bannerAds'
import { todayIST } from '@/lib/appTime'
import { PAISAX_OFFER, isPaisaXLanding, paisaxLandingUrl, readPaisaXSubId } from '@/lib/paisaxOffer'
import { DEFAULT_LANDING, LANDING_COOKIE, pickLanding } from '@/lib/landingSplit'
import { after } from 'next/server'
import { nanoid } from 'nanoid'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
      request.headers.get('x-real-ip') ??
      '127.0.0.1'

    // Per link, because Indian mobile carriers put many visitors behind one IP (CGNAT); the wider
    // cap stops one IP from cycling through links. Per link goes first so that hammering one
    // link does not use up the shared cap for everyone else on that IP.
    const hour = 60 * 60 * 1000
    if (!checkRateLimit(`t:${ip}:${code}`, 10, hour).allowed || !checkRateLimit(`t:${ip}`, 100, hour).allowed) {
      return new Response('Too Many Requests', { status: 429 })
    }

    // a2p.js website ads add ?cr=<creative id>&f=<format>&rq=<request id>&u=<ad unit>; a creative
    // tied to a campaign sends the visit to that campaign instead of the link's own.
    const creativeId = request.nextUrl.searchParams.get('cr') ?? ''
    const adFormat = request.nextUrl.searchParams.get('f') ?? ''
    const isAdClick = /^\w{1,40}$/.test(creativeId) && AD_FORMAT_KEYS.has(adFormat)
    const requestId = request.nextUrl.searchParams.get('rq') ?? ''
    const hasRequest = isAdClick && /^[\w-]{16}$/.test(requestId)
    const adUnitId = request.nextUrl.searchParams.get('u') ?? ''
    const [link, creative] = await Promise.all([
      prisma.trackingLink.findUnique({
        where: { uniqueCode: code },
        select: {
          id: true,
          publisherId: true,
          targetUrl: true,
          offerKey: true,
          publisher: { select: { isActive: true } },
          isActive: true,
          isDeleted: true,
          campaign: { select: servableCampaignSelect },
        },
      }),
      isAdClick
        ? prisma.adCreative.findUnique({
            where: { id: creativeId },
            select: {
              id: true,
              clickUrl: true,
              networkUnit: { select: { clickUrl: true } },
              campaign: { select: servableCampaignSelect },
            },
          })
        : null,
    ])

    if (!link || !link.isActive || link.isDeleted) {
      return new Response('Link not found or inactive', { status: 404 })
    }

    const dedicatedPaisaX = link.offerKey === PAISAX_OFFER
    if (dedicatedPaisaX && !link.publisher.isActive) return new Response('Link not found or inactive', { status: 404 })
    const adClick = isAdClick && !dedicatedPaisaX

    const userAgent = request.headers.get('user-agent') ?? ''
    const referrer = request.headers.get('referer') ?? ''
    const country =
      (
        request.headers.get('x-vercel-ip-country') ||
        request.headers.get('cf-ipcountry') ||
        request.headers.get('x-country-code') ||
        'Unknown'
      )
        .trim()
        .slice(0, 64) || 'Unknown'

    // Server-side duplicate click protection (cookie + 24h IP lookup on this link)
    const hasClickCookie = request.cookies.get(`v_clk_${code}`)?.value === '1'
    let isDuplicate = hasClickCookie
    if (!isDuplicate) {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000)
      const recent = await prisma.click.findFirst({
        where: { trackingLinkId: link.id, ip, timestamp: { gte: since24h } },
        select: { id: true },
      })
      isDuplicate = Boolean(recent)
    }
    const isValid = !isDuplicate

    // Generated up front so it can travel to PaisaWin and back on the postback.
    const clickId = nanoid(16)

    // Campaign links: serve the advertiser only when the campaign can pay for this visitor;
    // otherwise fall back to the default offer so the publisher's traffic still earns there.
    // An ad with its own landing page goes there and never bills the link's campaign.
    const landing = adClick && creative && !creative.campaign ? (creative.clickUrl ?? creative.networkUnit?.clickUrl) : null
    const campaign = dedicatedPaisaX ? null : (creative?.campaign ?? (landing ? null : link.campaign))
    const route = campaign
      ? routeCampaignVisit(campaign, { country, device: visitorDevice(userAgent) })
      : null
    const campaignCookie = campaign ? `v_cmp_${campaign.id}` : null
    // Billed once per visitor per campaign per 24h (cookie) and per link per IP (isValid).
    const billable = Boolean(route?.serve && isValid && request.cookies.get(campaignCookie!)?.value !== '1')

    // PaisaWin must store `ref` and `click_id` through registration and send
    // both back on the postback (an HttpOnly cookie here is not readable cross-domain)
    let targetUrl: URL
    let landingVariant: 'a' | 'b' | null = null
    if (dedicatedPaisaX) {
      targetUrl = paisaxLandingUrl()
    } else if (route?.serve) {
      targetUrl = new URL(campaign!.destinationUrl)
    } else if (landing) {
      targetUrl = new URL(landing.replaceAll('{click_id}', clickId).replaceAll('{ref}', code))
    } else {
      const cfg: Record<string, string> = Object.fromEntries(
        (
          await prisma.globalConfig.findMany({
            where: { key: { in: ['landing_page_url', 'landing_page_url_b', 'landing_split_b_pct'] } },
            select: { key: true, value: true },
          })
        ).map((c) => [c.key, c.value])
      )
      const landingA = cfg.landing_page_url ?? DEFAULT_LANDING
      // Default-landing traffic is split per visitor between PaisaWin (A) and the second landing (B)
      const picked = pickLanding({
        target: link.campaign ? landingA : link.targetUrl,
        landingA,
        landingB: cfg.landing_page_url_b,
        pctB: Number(cfg.landing_split_b_pct ?? 50),
        cookie: request.cookies.get(LANDING_COOKIE)?.value,
        rand: Math.random(),
      })
      landingVariant = picked.variant
      targetUrl = new URL(picked.url)
      targetUrl.searchParams.set('ref', code)
      targetUrl.searchParams.set('click_id', clickId)
    }

    // Store the PaisaX click before the visitor can reach signup. The callback
    // resolves attribution from this record, never from the submitted publisher alone.
    const paisax = !route?.serve && isPaisaXLanding(targetUrl)
    const subId = paisax ? readPaisaXSubId(request.nextUrl.searchParams) : null
    const trackedClick = {
      id: clickId,
      trackingLinkId: link.id,
      publisherId: link.publisherId,
      ip,
      userAgent,
      referrer,
      country,
      isValid,
      ...(adClick && { adFormat, adCreativeId: creativeId, adUnitId: /^[\w-]{1,40}$/.test(adUnitId) ? adUnitId : null }),
      ...(paisax && { offerKey: PAISAX_OFFER, subId }),
    }
    if (paisax) {
      await prisma.click.create({ data: trackedClick })
      targetUrl.searchParams.set('ref', code)
      targetUrl.searchParams.set('click_id', clickId)
      targetUrl.searchParams.set('publisher_id', link.publisherId)
      if (subId) targetUrl.searchParams.set('sub_id', subId)
      else targetUrl.searchParams.delete('sub_id')
    }

    // Counted once per request and ad, against the placement it was shown in.
    if (isValid && adClick && hasRequest) after(() => logEvent({ requestId, creativeId, type: 'CLICK' }))

    // Runs after the redirect is sent — tracking never delays or blocks it
    after(() =>
      Promise.all([
        ...(paisax ? [] : [prisma.click.create({ data: trackedClick })]),
        ...(isValid
          ? [
              prisma.trackingLink.update({
                where: { id: link.id },
                data: { clicks: { increment: 1 } },
              }),
            ]
          : []),
        // No request id: the ad came from a cached older a2p.js.
        ...(isValid && adClick && creative && !hasRequest ? [bumpAdStat(creative.id, adFormat, todayIST(), 'clicks')] : []),
      ])
        .then(async () => {
          if (!campaign || !route) return
          if (billable) {
            await billCampaignVisit({
              campaignId: campaign.id,
              advertiserId: campaign.advertiserId,
              cpmRate: campaign.cpmRate,
              clickId,
              publisherId: link.publisherId,
              trackingLinkId: link.id,
            })
          } else if (route.serve) {
            await recordCampaignImpression(campaign.id)
          } else if (route.exhausted) {
            await autoPause(route.exhausted, campaign.id, campaign.advertiserId)
          }
        })
        .catch((err) => console.error('[tracking click error]', err))
    )

    const headers = new Headers()
    headers.set('Location', targetUrl.toString())
    headers.set('Cache-Control', 'private, no-store')
    headers.append(
      'Set-Cookie',
      `ref_code=${code}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`
    )
    headers.append(
      'Set-Cookie',
      `v_clk_${code}=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24}`
    )
    if (route?.serve) {
      headers.append('Set-Cookie', `${campaignCookie}=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24}`)
    }
    if (landingVariant) {
      headers.append('Set-Cookie', `${LANDING_COOKIE}=${landingVariant}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`)
    }

    return new Response(null, {
      status: 302,
      headers,
    })
  } catch (err) {
    console.error('[t/[code] route error]', err)
    return new Response('Internal Server Error', { status: 500 })
  }
}
