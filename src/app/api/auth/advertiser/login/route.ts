import { prisma } from '@/lib/prisma'
import { signToken } from '@/lib/auth'
import { advertiserLoginSchema } from '@/lib/validators'
import { checkRateLimit } from '@/lib/rateLimit'
import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
    if (!checkRateLimit(`adv-login:${ip}`, 20, 15 * 60 * 1000).allowed) {
      return NextResponse.json({ success: false, error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 })
    }
    const body = await request.json()
    const result = advertiserLoginSchema.safeParse(body)

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      )
    }

    const email = result.data.email.trim().toLowerCase()
    const { password } = result.data

    const advertiser = await prisma.advertiser.findUnique({ where: { email } })
    // Same error for unknown email and wrong password, so accounts can't be enumerated.
    if (!advertiser || !(await bcrypt.compare(password, advertiser.passwordHash))) {
      return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 401 })
    }

    if (!advertiser.isActive) {
      return NextResponse.json(
        { success: false, error: 'Your advertiser account is blocked. Contact support@ads2pub.com.' },
        { status: 403 }
      )
    }

    const token = signToken({ id: advertiser.id, email: advertiser.email }, 'advertiser')

    const response = NextResponse.json({
      success: true,
      data: {
        token,
        advertiser: {
          id: advertiser.id,
          email: advertiser.email,
          name: advertiser.name,
          companyName: advertiser.companyName,
          walletBalance: Number(advertiser.walletBalance),
        },
      },
    })

    response.cookies.set('adv_token', token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    })

    return response
  } catch (error) {
    console.error('[advertiser/login]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

