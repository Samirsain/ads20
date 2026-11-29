import { prisma } from '@/lib/prisma'
import { getAdminFromRequest, unauthorizedResponse } from '@/lib/apiAuth'
import { readLeadershipTeam, teamSchema, TEAM_CONFIG_KEY } from '@/lib/team'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/admin/team - leadership profiles shown on the homepage
export async function GET(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()
    const { members } = await readLeadershipTeam()
    return NextResponse.json({ success: true, data: members })
  } catch (error) {
    console.error('[admin/team GET]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

// PUT /api/admin/team - replace the leadership profiles
export async function PUT(request: NextRequest) {
  try {
    if (!getAdminFromRequest(request)) return unauthorizedResponse()

    const result = teamSchema.safeParse(await request.json().catch(() => null))
    if (!result.success) {
      const issue = result.error.issues[0]
      const index = issue.path[0]
      const prefix = typeof index === 'number' ? `Profile ${index + 1}: ` : ''
      return NextResponse.json({ success: false, error: prefix + issue.message }, { status: 400 })
    }

    const value = JSON.stringify(result.data)
    await prisma.globalConfig.upsert({
      where: { key: TEAM_CONFIG_KEY },
      update: { value },
      create: { key: TEAM_CONFIG_KEY, value },
    })
    revalidatePath('/')

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[admin/team PUT]', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
