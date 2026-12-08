import { prisma } from '@/lib/prisma'
import { signToken } from '@/lib/auth'
import { advertiserRegisterSchema } from '@/lib/validators'
import bcrypt from 'bcryptjs'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const result = advertiserRegisterSchema.safeParse(body)

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.issues[0].message },
        { status: 400 }
      )
    }

    const email = result.data.email.trim().toLowerCase()
    const { password, name, companyName, phone } = result.data

    const existing = await prisma.advertiser.findUnique({ where: { email }, select: { id: true } })
    if (existing) {
      return NextResponse.json({ success: false, error: 'Email already registered' }, { status: 409 })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const advertiser = await prisma.advertiser.create({
      data: {
        email,
        passwordHash,
        name,
        companyName: companyName || null,
        phone: phone || null,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        name: true,
        companyName: true,
        createdAt: true,
      },
    })

    const token = signToken({ id: advertiser.id, email: advertiser.email }, 'advertiser')

    const response = NextResponse.json(
      { success: true, data: { token, advertiser } },
      { status: 201 }
    )

    response.cookies.set('adv_token', token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    })

    return response
  } catch (error) {
    console.error('[advertiser/register]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

