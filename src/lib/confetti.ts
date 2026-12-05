import confetti from 'canvas-confetti'

// Brand-matched celebration palette (Corporate Emerald, Success Emerald, Pale Emerald, Championship Gold, Charcoal)
const CELEBRATION_COLORS = ['#006B4F', '#16803D', '#CDE9D8', '#D97706', '#F59E0B', '#101C19']

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Fires dual side-cannons plus a centered realistic burst for #1 Champion moments.
 */
export function fireChampionCannons(): void {
  if (typeof window === 'undefined' || prefersReducedMotion()) return

  const shared = {
    colors: CELEBRATION_COLORS,
    disableForReducedMotion: true,
    zIndex: 60,
  }

  confetti({
    ...shared,
    particleCount: 48,
    angle: 60,
    spread: 58,
    startVelocity: 52,
    origin: { x: 0.08, y: 0.72 },
  })

  confetti({
    ...shared,
    particleCount: 48,
    angle: 120,
    spread: 58,
    startVelocity: 52,
    origin: { x: 0.92, y: 0.72 },
  })

  window.setTimeout(() => {
    confetti({
      ...shared,
      particleCount: 60,
      spread: 85,
      startVelocity: 42,
      decay: 0.92,
      scalar: 1.05,
      origin: { x: 0.5, y: 0.44 },
    })
  }, 180)
}

/**
 * Fires a crisp double burst when the signed-in publisher climbs ranks or reaches the Top 3 podium.
 */
export function fireRankUpBurst(): void {
  if (typeof window === 'undefined' || prefersReducedMotion()) return

  const shared = {
    colors: CELEBRATION_COLORS,
    disableForReducedMotion: true,
    zIndex: 60,
  }

  confetti({
    ...shared,
    particleCount: 50,
    spread: 70,
    startVelocity: 38,
    origin: { x: 0.5, y: 0.52 },
  })

  window.setTimeout(() => {
    confetti({
      ...shared,
      particleCount: 32,
      spread: 95,
      startVelocity: 28,
      decay: 0.92,
      scalar: 0.85,
      origin: { x: 0.5, y: 0.48 },
    })
  }, 140)
}

/**
 * Fires a targeted burst from a specific element or viewport point (e.g., "Cheer #1" / "Celebrate").
 */
export function fireCheerPulse(element?: HTMLElement | null): void {
  if (typeof window === 'undefined' || prefersReducedMotion()) return

  let origin = { x: 0.5, y: 0.45 }
  if (element && window.innerWidth > 0 && window.innerHeight > 0) {
    const rect = element.getBoundingClientRect()
    origin = {
      x: Math.min(0.95, Math.max(0.05, (rect.left + rect.width / 2) / window.innerWidth)),
      y: Math.min(0.9, Math.max(0.1, (rect.top + rect.height / 2) / window.innerHeight)),
    }
  }

  confetti({
    colors: CELEBRATION_COLORS,
    disableForReducedMotion: true,
    zIndex: 60,
    particleCount: 44,
    spread: 72,
    startVelocity: 36,
    ticks: 180,
    origin,
  })
}

