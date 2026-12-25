import { z } from 'zod'

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const adminLoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export const publisherRegisterSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().optional(),
  // Referring publisher's id from /publisher/register?ref=<id>; unknown ids are ignored.
  ref: z.string().max(40).optional(),
})

export const publisherLoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

export const trafficUserRegisterSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().optional(),
})

export const trafficUserLoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

export const advertiserRegisterSchema = z.object({
  email: z.string().trim().email('Invalid email address').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  companyName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
})

export const advertiserLoginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

// ─── Advertiser campaigns & wallet ────────────────────────────────────────────

const hasDecimals = (v: number, dp: number) => Math.abs(v * 10 ** dp - Math.round(v * 10 ** dp)) < 1e-6
const usd = (min: number, max: number, label: string) =>
  z
    .number({ message: `${label} must be a number` })
    .finite()
    .min(min, `${label} must be at least $${min.toFixed(2)}`)
    .max(max, `${label} cannot exceed $${max.toLocaleString('en-US')}`)
    .refine((v) => hasDecimals(v, 2), `${label} can have at most 2 decimals`)

const destinationUrl = z
  .string()
  .trim()
  .max(2000)
  .url('Enter a valid destination URL')
  .refine((u) => /^https?:\/\//i.test(u), 'Destination URL must start with http:// or https://')

const campaignFields = {
  name: z.string().trim().min(2, 'Campaign name must be at least 2 characters').max(120),
  destinationUrl,
  description: z.string().trim().max(1000),
  campaignType: z.enum(['WEBSITE_TRAFFIC', 'APP_INSTALL', 'LEAD_GENERATION', 'BRAND_AWARENESS']),
  trafficRequirements: z.string().trim().max(1000),
  targetCountry: z
    .string()
    .trim()
    .toUpperCase()
    .refine((c) => c === 'ALL' || /^[A-Z]{2}$/.test(c), 'Target country must be ALL or a 2-letter country code (e.g. IN)'),
  targetDevice: z.enum(['ALL', 'ANDROID', 'IOS', 'DESKTOP']),
  cpmRate: z
    .number({ message: 'CPM rate must be a number' })
    .finite()
    .min(0.5, 'Minimum CPM rate is $0.50')
    .max(100, 'Maximum CPM rate is $100.00')
    .refine((v) => hasDecimals(v, 1), 'CPM rate must be in steps of $0.10'),
  dailyBudget: usd(1, 100000, 'Daily budget'),
  totalBudget: usd(1, 1000000, 'Total budget'),
  // Optional delivery window
  startAt: z.iso.datetime('Enter a valid start time').nullable().optional(),
  endAt: z.iso.datetime('Enter a valid end time').nullable().optional(),
}
const windowOk = (d: { startAt?: string | null; endAt?: string | null }) => !d.startAt || !d.endAt || d.startAt < d.endAt
const windowError = { message: 'The end must be after the start', path: ['endAt'] }

export const createCampaignSchema = z
  .object({
    ...campaignFields,
    // Defaults only on create: inside .partial() they would overwrite fields an edit left out.
    description: campaignFields.description.default(''),
    trafficRequirements: campaignFields.trafficRequirements.default(''),
  })
  .refine((d) => d.totalBudget >= d.dailyBudget, {
    message: 'Total budget cannot be less than the daily budget',
    path: ['totalBudget'],
  })
  .refine(windowOk, windowError)

export const updateCampaignSchema = z
  .object(campaignFields)
  .partial()
  .refine((d) => Object.values(d).some((v) => v !== undefined), { message: 'Nothing to update' })
  .refine(windowOk, windowError)

export const depositRequestSchema = z.object({
  amount: usd(10, 100000, 'Deposit amount'),
  method: z.enum(['UPI', 'BANK_TRANSFER', 'USDT']),
  reference: z
    .string()
    .trim()
    .min(6, 'Enter the payment reference (UTR / transaction ID)')
    .max(100)
    .regex(/^[A-Za-z0-9_-]+$/, 'Reference can contain only letters, numbers, - and _'),
  note: z.string().trim().max(300).optional(),
})

// ─── Links ────────────────────────────────────────────────────────────────────

const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://')

export const createLinkSchema = z.object({
  name: z.string().trim().min(1, 'Link name is required').max(80, 'Link name must be 80 characters or fewer').optional(),
  targetUrl: httpUrlSchema.optional(),
  linkType: z.enum(['direct', 'smart']).default('direct'),
  // Promote an active advertiser campaign instead of the default offer.
  campaignId: z.string().trim().min(1).max(64).optional(),
})

export const updatePublisherLinkSchema = z
  .object({
    name: z.string().trim().min(1, 'Link name is required').max(80, 'Link name must be 80 characters or fewer').optional(),
    targetUrl: httpUrlSchema.optional(),
    linkType: z.enum(['direct', 'smart']).optional(),
  })
  .refine((d) => d.name !== undefined || d.targetUrl !== undefined || d.linkType !== undefined, {
    message: 'Nothing to update',
  })

export const createTrafficLinkSchema = z.object({
  name: z.string().trim().min(1, 'Link name is required').max(80, 'Link name must be 80 characters or fewer').optional(),
  targetUrl: httpUrlSchema,
})

export const updateTrafficLinkSchema = z
  .object({
    name: z.string().trim().min(1, 'Link name is required').max(80, 'Link name must be 80 characters or fewer').optional(),
    targetUrl: httpUrlSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => d.name !== undefined || d.targetUrl !== undefined || d.isActive !== undefined, {
    message: 'Nothing to update',
  })

export const adminToggleLinkSchema = z.object({
  type: z.enum(['publisher', 'traffic']),
  isActive: z.boolean(),
})

// ─── Withdrawal ───────────────────────────────────────────────────────────────

export const withdrawalSchema = z.object({
  amount: z.number().finite('Invalid amount').positive('Amount must be positive').min(15, 'Minimum withdrawal is $15.00'),
  walletAddress: z.string().trim().min(10, 'Invalid wallet address').max(100, 'Wallet address too long'),
  network: z.enum(['TRC20', 'ERC20', 'BEP20'], { message: 'Invalid network' }),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
})

// ─── Postback ─────────────────────────────────────────────────────────────────

export const postbackBodySchema = z.object({
  // Optional only when click_id is sent: the click pins the exact link.
  code: z.string().trim().min(1, 'code is required').max(64, 'code too long').optional(),
  // PaisaWin registration reference — the deduplication key.
  uid: z.string().trim().min(1, 'uid is required').max(191, 'uid too long'),
  // Optional: when the sender omits it we resolve the type from the code itself,
  // so a postback missing `type` still credits the conversion.
  type: z.enum(['publisher', 'traffic']).optional(),
  secret: z.string().min(1, 'secret is required').max(256, 'secret too long'),
  // Echo of the click_id we appended to the landing URL. Optional for senders
  // that predate it.
  click_id: z.string().trim().min(1).max(64).optional(),
  // Publisher signups use registration_pending, and game_completed is required for credit.
  status: z.string().trim().max(32, 'status too long').optional(),
}).refine((p) => p.code || p.click_id, { message: 'code is required', path: ['code'] })

export type PostbackBody = z.infer<typeof postbackBodySchema>

// ─── Admin ────────────────────────────────────────────────────────────────────

export const updateWithdrawalSchema = z.object({
  status: z.enum(['APPROVED', 'PROCESSING', 'PAID', 'REJECTED', 'UNCERTAIN']),
  note: z.string().trim().max(500).optional(),
  txReference: z.string().trim().max(150).optional(),
  failureReason: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
})

export const adminSettingsSchema = z.object({
  key: z.string().min(1),
  // Trimmed: stray whitespace in a pasted secret or URL silently breaks matching
  value: z.string().trim().min(1),
})

export const reportClearPreviewSchema = z.object({
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must be YYYY-MM-DD')).min(1).max(90),
})

export const reportClearExecuteSchema = z.object({
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must be YYYY-MM-DD')).min(1).max(90),
  reason: z.string().trim().min(3, 'Please provide a reason (at least 3 characters)').max(500),
  confirmed: z.literal(true, { message: 'Explicit confirmation is required' }),
  confirmedLargeRange: z.boolean().optional(),
})

export const reportRestoreSchema = z.object({
  dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must be YYYY-MM-DD')).min(1).max(90),
  reason: z.string().trim().min(3, 'Please provide a restore reason').max(500),
})

// ─── Website ads ─────────────────────────────────────────────────────────────

/** ALL, or up to 60 two-letter country codes: "in, bd" becomes "IN,BD". */
export const countriesSchema = z
  .string()
  .transform((v) => [...new Set(v.toUpperCase().split(/[\s,]+/).filter(Boolean))].join(',') || 'ALL')
  .refine((v) => /^(ALL|[A-Z]{2}(,[A-Z]{2}){0,59})$/.test(v), 'Countries must be ALL or 2-letter codes, e.g. IN,BD')

/** Landing page of an ad. {click_id} and {ref} are filled in when the visitor clicks. */
export const clickUrlSchema = z
  .string()
  .trim()
  .max(2000, 'The landing page link is too long')
  .refine((v) => {
    try {
      return /^https?:$/.test(new URL(v.replace(/\{(click_id|ref)\}/g, 'x')).protocol)
    } catch {
      return false
    }
  }, 'The landing page must be a full link, e.g. https://example.com')

// ─── Support Chat ─────────────────────────────────────────────────────────────

export const createSupportConversationSchema = z.object({
  subject: z.string().trim().min(2, 'Subject must be at least 2 characters').max(120, 'Subject too long').optional(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(2000, 'Message must be 2000 characters or fewer'),
})

export const supportMessageSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(2000, 'Message must be 2000 characters or fewer'),
})

export const adminUpdateSupportSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED']),
})

// ─── Pagination ───────────────────────────────────────────────────────────────

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
})
