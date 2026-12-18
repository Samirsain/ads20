// Mixed into the admin JWT key by both lib/auth.ts and middleware.ts.
// Bump it (v3, v4, ...) and deploy to log every admin device out at once.
export const ADMIN_SESSION_VERSION = 'v2'
