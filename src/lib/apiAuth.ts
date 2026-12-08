import { verifyToken, extractBearerToken } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import type { NextRequest } from 'next/server'

export function getPublisherFromRequest(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const token =
    extractBearerToken(authHeader) ?? request.cookies.get('pub_token')?.value ?? null

  if (!token) return null
  try {
    const payload = verifyToken(token, 'publisher')
    if (!payload) return null
    return { publisherId: payload.id, email: payload.email }
  } catch {
    return null
  }
}

export function getAdminFromRequest(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const token =
    extractBearerToken(authHeader) ?? request.cookies.get('admin_token')?.value ?? null

  if (!token) return null
  try {
    const payload = verifyToken(token, 'admin')
    if (!payload) return null
    return { adminId: payload.id, email: payload.email }
  } catch {
    return null
  }
}

export function getTrafficUserFromRequest(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const token =
    extractBearerToken(authHeader) ?? request.cookies.get('traffic_token')?.value ?? null

  if (!token) return null
  try {
    const payload = verifyToken(token, 'traffic')
    if (!payload) return null
    return { userId: payload.id, email: payload.email }
  } catch {
    return null
  }
}

export function getAdvertiserFromRequest(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const token =
    extractBearerToken(authHeader) ?? request.cookies.get('adv_token')?.value ?? null

  if (!token) return null
  try {
    const payload = verifyToken(token, 'advertiser')
    if (!payload) return null
    return { advertiserId: payload.id, email: payload.email }
  } catch {
    return null
  }
}

/** Advertiser session plus a live account check, so a blocked advertiser is refused at once. */
export async function getActiveAdvertiser(request: NextRequest) {
  const auth = getAdvertiserFromRequest(request)
  if (!auth) return null
  const advertiser = await prisma.advertiser.findUnique({ where: { id: auth.advertiserId } })
  return advertiser?.isActive ? advertiser : null
}

export function unauthorizedResponse() {
  return Response.json({ success: false, error: 'Unauthorized' }, { status: 401 })
}

export function forbiddenResponse() {
  return Response.json({ success: false, error: 'Forbidden' }, { status: 403 })
}
