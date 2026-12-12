// Visitor-wise A/B split of default-landing traffic (PaisaWin = A, second landing e.g. PaisaX = B).
// Only links whose destination is the default landing page are split; custom destinations are left alone.

export const LANDING_COOKIE = 'v_lp'
export const DEFAULT_LANDING = 'https://paisawin.online/register'

type Variant = 'a' | 'b'

const norm = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase()

export function pickLanding(opts: {
  target: string
  landingA: string
  landingB: string | null | undefined
  pctB: number
  cookie: string | undefined
  rand: number // 0 <= rand < 1
}): { url: string; variant: Variant | null } {
  const { target, landingA, landingB, pctB, cookie, rand } = opts
  const isDefault = norm(target) === norm(landingA) || norm(target) === norm(DEFAULT_LANDING)
  if (!landingB || !(pctB > 0) || !isDefault) return { url: target, variant: null }
  // The same visitor keeps landing on the same site so a later registration is still credited.
  const variant: Variant = cookie === 'a' || cookie === 'b' ? cookie : rand * 100 < pctB ? 'b' : 'a'
  return { url: variant === 'b' ? landingB : target, variant }
}
