import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { adminSettingsSchema } from '@/lib/validators'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/admin/config - fetch all global config settings
export async function GET(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    const configs = await prisma.globalConfig.findMany()
    const settings = Object.fromEntries(configs.map((c) => [c.key, c.value]))

    return NextResponse.json({ success: true, data: settings })
  } catch (error) {
    console.error('[admin/config GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/admin/config - upsert configuration key
export async function POST(request: NextRequest) {
  try {
    const admin = getAdminFromRequest(request)
    if (!admin) return unauthorizedResponse()

    const body = await request.json()
    const result = adminSettingsSchema.safeParse(body)

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      )
    }

    const { key, value } = result.data
    if (key === 'min_withdrawal') {
      const parsedMin = Number(value)
      if (!Number.isFinite(parsedMin) || parsedMin < 15) {
        return NextResponse.json(
          { success: false, error: 'Minimum withdrawal limit cannot be less than $15.00 USD' },
          { status: 400 }
        )
      }
    }
    // INR bank payouts convert USD at this rate; it is snapshotted on every bank withdrawal request.
    if (key === 'usd_inr_rate') {
      const rate = Number(value)
      if (!/^\d+(\.\d{1,4})?$/.test(value) || !Number.isFinite(rate) || rate < 1 || rate > 1000) {
        return NextResponse.json(
          { success: false, error: 'Enter the rate as INR per 1 USD, for example 84.50 (up to 4 decimals).' },
          { status: 400 }
        )
      }
    }
    if (key === 'campaign_publisher_share') {
      const pct = Number(value)
      if (!/^\d{1,3}$/.test(value) || pct < 0 || pct > 100) {
        return NextResponse.json(
          { success: false, error: 'Publisher revenue share must be a whole percent from 0 to 100.' },
          { status: 400 }
        )
      }
    }
    // Second landing page for the visitor-wise split (see src/lib/landingSplit.ts)
    if (key === 'landing_page_url_b') {
      let ok = false
      try {
        ok = new URL(value).protocol === 'https:'
      } catch {}
      if (!ok) {
        return NextResponse.json(
          { success: false, error: 'Enter a full https:// URL, for example https://www.paisax.in/register.' },
          { status: 400 }
        )
      }
    }
    if (key === 'landing_split_b_pct') {
      const pct = Number(value)
      if (!/^\d{1,3}$/.test(value) || pct > 100) {
        return NextResponse.json(
          { success: false, error: 'Traffic share must be a whole percent from 0 (off) to 100.' },
          { status: 400 }
        )
      }
    }
    if (key === 'advertiser_payment_instructions' && value.length > 2000) {
      return NextResponse.json({ success: false, error: 'Payment instructions are limited to 2,000 characters.' }, { status: 400 })
    }
    if (key === 'leaderboard_rewards') {
      return NextResponse.json({ success: false, error: 'Edit rewards at Admin > Leaderboard.' }, { status: 400 })
    }
    if (key === 'leadership_team') {
      return NextResponse.json({ success: false, error: 'Edit leadership profiles at Admin > Leadership Team.' }, { status: 400 })
    }
    const config = await prisma.globalConfig.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    })

    return NextResponse.json({ success: true, data: config })
  } catch (error) {
    console.error('[admin/config POST]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
