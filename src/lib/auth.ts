import { createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import type { NextResponse } from 'next/server'
import { ADMIN_SESSION_VERSION } from './adminSession'

export type Role = 'admin' | 'publisher' | 'traffic' | 'advertiser'

const SECRET_ENV: Record<Role, string> = {
  admin: 'JWT_SECRET_ADMIN',
  publisher: 'JWT_SECRET_PUBLISHER',
  traffic: 'JWT_SECRET_TRAFFIC',
  advertiser: 'JWT_SECRET_ADVERTISER',
}

// Development-only fallbacks. They are public in this repo, so anyone could
// forge a token with them — production refuses to run on them.
const DEV_SECRETS: Record<Role, string> = {
  admin: 'default_admin_secret_key_32_chars_min',
  publisher: 'default_publisher_secret_key_32_chars_min',
  traffic: 'default_traffic_secret_key_32_chars_min',
  advertiser: 'default_advertiser_secret_key_32_chars_min',
}

export interface TokenPayload {
  id: string
  email: string
  role: Role
}

export const SESSION_COOKIE: Record<Role, string> = {
  admin: 'admin_token',
  publisher: 'pub_token',
  traffic: 'traffic_token',
  advertiser: 'adv_token',
}

// How long a login lasts without a visit; every visit starts it again (api/auth/renew). Admins
// approve payouts, so an unused admin login ends sooner.
const SESSION_DAYS: Record<Role, number> = { admin: 7, publisher: 30, traffic: 30, advertiser: 30 }

/** Changes with the password, so a session from before a password reset cannot be renewed. */
export const passwordMark = (passwordHash: string) =>
  createHash('sha256').update(passwordHash).digest('base64url').slice(0, 12)

// Read per call, not at import, so `next build` never needs the secrets.
function getSecret(role: Role): string {
  const secret = process.env[SECRET_ENV[role]]
  if (secret) return role === 'admin' ? `${secret}:${ADMIN_SESSION_VERSION}` : secret
  if (role === 'advertiser') {
    const base = process.env.JWT_SECRET_PUBLISHER || process.env.JWT_SECRET_ADMIN
    if (base) return `${base}:advertiser`
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`${SECRET_ENV[role]} must be set in production`)
  }
  return DEV_SECRETS[role]
}

export function signToken(payload: { id: string; email: string; passwordHash?: string }, role: Role): string {
  return jwt.sign(
    { id: payload.id, email: payload.email, role, pw: payload.passwordHash && passwordMark(payload.passwordHash) },
    getSecret(role),
    { expiresIn: `${SESSION_DAYS[role]}d` }
  )
}

export function setSession(response: NextResponse, role: Role, token: string) {
  response.cookies.set(SESSION_COOKIE[role], token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 86_400 * SESSION_DAYS[role],
  })
}

/** A verified token with its issue time and password mark, for renewing. */
export const readSession = (token: string, role: Role) =>
  verifyToken(token, role) as (TokenPayload & { iat: number; pw?: string }) | null

export function verifyToken(token: string, role: Role): TokenPayload | null {
  try {
    const payload = jwt.verify(token, getSecret(role)) as TokenPayload
    // Secrets differ per role already; the claim check is defence in depth.
    return payload.role === role ? payload : null
  } catch {
    return null
  }
}

// ─── Legacy compatibility functions to prevent breaking other files ──────────
export function signPublisherToken(payload: { publisherId: string; email: string }): string {
  return signToken({ id: payload.publisherId, email: payload.email }, 'publisher')
}

export function verifyPublisherToken(token: string): { publisherId: string; email: string; role: 'publisher' } {
  const decoded = verifyToken(token, 'publisher')
  if (!decoded) throw new Error('Invalid token')
  return { publisherId: decoded.id, email: decoded.email, role: 'publisher' }
}

export function signAdminToken(payload: { adminId: string; email: string }): string {
  return signToken({ id: payload.adminId, email: payload.email }, 'admin')
}

export function verifyAdminToken(token: string): { adminId: string; email: string; role: 'admin' } {
  const decoded = verifyToken(token, 'admin')
  if (!decoded) throw new Error('Invalid token')
  return { adminId: decoded.id, email: decoded.email, role: 'admin' }
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null
  return authHeader.slice(7)
}
