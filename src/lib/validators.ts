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
  // Absent = success. Anything not in the success list is logged, not counted.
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
