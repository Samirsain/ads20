import { passwordMark, readSession, SESSION_COOKIE, setSession, signToken, type Role } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const DAY = 86_400

type Account = { email: string; passwordHash: string; isActive?: boolean } | null
const select = { email: true, passwordHash: true, isActive: true }
const find: Record<Role, (id: string) => Promise<Account>> = {
  admin: (id) => prisma.admin.findUnique({ where: { id }, select: { email: true, passwordHash: true } }),
  publisher: (id) => prisma.publisher.findUnique({ where: { id }, select }),
  traffic: (id) => prisma.trafficUser.findUnique({ where: { id }, select }),
  advertiser: (id) => prisma.advertiser.findUnique({ where: { id }, select }),
}

// POST /api/auth/renew {role} - called by every portal page: extends the login of an active visitor,
// so nobody who keeps coming back has to log in again. A blocked or deleted account, or one whose
// password changed, is logged out instead.
export async function POST(request: NextRequest) {
  const role = (await request.json().catch(() => null))?.role as Role
  if (typeof role !== 'string' || !Object.hasOwn(SESSION_COOKIE, role)) {
    return NextResponse.json({ success: false, error: 'Unknown role' }, { status: 400 })
  }
  const session = readSession(request.cookies.get(SESSION_COOKIE[role])?.value ?? '', role)
  if (!session) return NextResponse.json({ success: true, data: { signedIn: false } })
  try {
    const account = await find[role](session.id)
    // Sessions from before the password mark existed have none and are upgraded once.
    const valid =
      account && account.isActive !== false && (!session.pw || session.pw === passwordMark(account.passwordHash))
    const response = NextResponse.json({ success: true, data: { signedIn: !!valid } })
    if (!valid) response.cookies.set(SESSION_COOKIE[role], '', { path: '/', maxAge: 0 })
    else if (!session.pw || Date.now() / 1000 - session.iat > DAY) {
      setSession(response, role, signToken({ id: session.id, ...account }, role))
    }
    return response
  } catch (error) {
    // A database hiccup must not log anyone out.
    console.error('[auth/renew]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
