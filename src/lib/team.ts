import { z } from 'zod'
import { prisma } from '@/lib/prisma'

// Client components must only `import type` from this file: it pulls in Prisma.

export const TEAM_CONFIG_KEY = 'leadership_team'

export interface TeamMember {
  id: string
  name: string
  designation: string
  age: number | null
  /** Free text such as "3+ Years". Empty = not shown. */
  experience: string
  /** Empty = not shown. */
  bio: string
  /** '' (initials shown), an https:// URL, a /public path, or an admin-uploaded data:image URL. */
  photo: string
}

// From the leadership PRD. Photos are the owners' own (public/user, originals beside 640px WebP copies).
// Experience and bio stay empty until the owners supply real ones; never fill them with placeholder claims.
// The first entry is rendered as the featured Founder.
export const DEFAULT_TEAM: TeamMember[] = [
  { id: 'mayank-vasita', name: 'Mayank Vasita', designation: 'Founder & Main Owner', age: 24, experience: '', bio: '', photo: '/user/mayank.webp' },
  { id: 'koshal-vasita', name: 'Koshal Vasita', designation: 'Co-Founder', age: 22, experience: '', bio: '', photo: '/user/koshal.webp' },
  { id: 'ritik-soni', name: 'Ritik Soni', designation: 'Co-Founder', age: 22, experience: '', bio: '', photo: '/user/ritik.webp' },
]

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/
const HTTPS_URL = /^https:\/\/\S+$/
const PUBLIC_PATH = /^\/[^/\s]\S*$/ // rejects protocol-relative //host

export const teamSchema = z
  .array(
    z.object({
      id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Invalid profile id'),
      name: z.string().trim().min(1, 'Name is required').max(80, 'Name is too long'),
      designation: z.string().trim().min(1, 'Designation is required').max(80, 'Designation is too long'),
      age: z.number().int('Age must be a whole number').min(1, 'Age is invalid').max(120, 'Age is invalid').nullable(),
      experience: z.string().trim().max(120, 'Experience must be 120 characters or fewer'),
      bio: z.string().trim().max(1200, 'Bio must be 1200 characters or fewer'),
      photo: z
        .string()
        .max(1_500_000, 'Photo is too large')
        .refine(
          (v) => v === '' || DATA_URL.test(v) || HTTPS_URL.test(v) || PUBLIC_PATH.test(v),
          'Photo must be an uploaded JPEG/PNG/WebP image or an https:// URL'
        ),
    })
  )
  .min(1)
  .max(12)
  .refine((list) => new Set(list.map((m) => m.id)).size === list.length, 'Duplicate profile id')

/** Throws on DB failure so admin edits never silently start from defaults. */
export async function readLeadershipTeam(): Promise<{ members: TeamMember[]; version: number }> {
  const row = await prisma.globalConfig.findUnique({ where: { key: TEAM_CONFIG_KEY } })
  if (!row) return { members: DEFAULT_TEAM, version: 0 }

  let raw: unknown = null
  try {
    raw = JSON.parse(row.value)
  } catch {
    // fall through to the schema failure below
  }
  const parsed = teamSchema.safeParse(raw)
  if (!parsed.success) {
    console.error('[team] stored leadership_team is invalid, using defaults:', parsed.error.issues[0]?.message)
    return { members: DEFAULT_TEAM, version: 0 }
  }
  return { members: parsed.data, version: row.updatedAt.getTime() }
}

/** Homepage data: uploaded photos become cacheable URLs instead of inline base64. */
export async function getPublicLeadershipTeam(): Promise<TeamMember[]> {
  try {
    const { members, version } = await readLeadershipTeam()
    return members.map((m) =>
      m.photo.startsWith('data:') ? { ...m, photo: `/api/team/photo/${m.id}?v=${version}` } : m
    )
  } catch (error) {
    console.error('[team] DB unavailable, showing default leadership team', error)
    return DEFAULT_TEAM
  }
}
