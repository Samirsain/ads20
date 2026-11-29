import { getPublisherFromRequest } from '@/lib/apiAuth'
import { payoutMethodRoutes } from '@/lib/payoutMethods'

export const dynamic = 'force-dynamic'

// GET: saved USDT wallet + bank account (masked) + USD->INR rate. PUT: save bank details (IFSC verified).
const routes = payoutMethodRoutes((request) => {
  const p = getPublisherFromRequest(request)
  return p ? { accountType: 'PUBLISHER', accountId: p.publisherId } : null
})

export const GET = routes.GET
export const PUT = routes.PUT
