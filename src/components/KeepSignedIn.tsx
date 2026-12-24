'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const HOUR = 3_600_000
let renewedAt = 0

/** Extends the login while a portal is in use, and skips the login page for someone still signed in. */
export default function KeepSignedIn({ role }: { role: 'admin' | 'publisher' | 'traffic' | 'advertiser' }) {
  const pathname = usePathname()
  useEffect(() => {
    const onLogin = pathname === `/${role}/login`
    if (pathname === `/${role}/register` || (!onLogin && Date.now() - renewedAt < HOUR)) return
    let active = true
    fetch('/api/auth/renew', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) return
        if (!onLogin) renewedAt = Date.now()
        // A full load, not the router: it may hold redirects cached while signed out.
        else if (active && json.data.signedIn) window.location.replace(`/${role}/dashboard`)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [pathname, role])
  return null
}
