import { getTrafficUserFromRequest } from '@/lib/apiAuth'
import { payoutMethodRoutes } from '@/lib/payoutMethods'

export const dynamic = 'force-dynamic'

// GET: saved USDT wallet + bank account (masked) + USD->INR rate. PUT: save bank details (IFSC verified).
const routes = payoutMethodRoutes((request) => {
  const u = getTrafficUserFromRequest(request)
  return u ? { accountType: 'TRAFFIC', accountId: u.userId } : null
})

export const GET = routes.GET
export const PUT = routes.PUT
