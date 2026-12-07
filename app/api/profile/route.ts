import { NextResponse } from 'next/server'
import { makeInitials, pickMemberColor } from '@/lib/finance'
import { getUserProfile, upsertUserProfile } from '@/lib/server/store'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import type { UserProfile } from '@/lib/types'

export async function GET() {
  const supabase = await getSupabaseServerClient()
  if (!supabase) {
    return NextResponse.json({ profile: null, authConfigured: false })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ profile: null, authConfigured: true })
  }

  const existing = await getUserProfile(user.id)
  if (existing) {
    const provider = (user.app_metadata?.provider as UserProfile['provider']) || 'email'
    return NextResponse.json({ profile: { ...existing, provider }, authConfigured: true })
  }

  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'TripSplit Traveler'

  const seeded: UserProfile = {
    id: user.id,
    email: user.email,
    name,
    initials: makeInitials(name),
    avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture,
    color: pickMemberColor(name.length),
    preferredCurrency: 'INR',
    travelStyle: 'Culture, local food & scenic viewpoints',
    provider: (user.app_metadata?.provider as UserProfile['provider']) || 'email',
  }

  await upsertUserProfile(seeded)
  return NextResponse.json({ profile: seeded, authConfigured: true })
}

export async function PUT(request: Request) {
  const supabase = await getSupabaseServerClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase Auth is not configured.' }, { status: 400 })
  }
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 })
  }

  const body = (await request.json()) as Partial<UserProfile>
  const name = body.name?.trim() || user.email?.split('@')[0] || 'Traveler'

  const updated = await upsertUserProfile({
    id: user.id,
    email: user.email,
    name,
    initials: makeInitials(name),
    avatarUrl: body.avatarUrl ?? user.user_metadata?.avatar_url ?? user.user_metadata?.picture,
    color: body.color || '#F26A4F',
    preferredCurrency: body.preferredCurrency || 'INR',
    travelStyle: body.travelStyle || 'Culture, local food & scenic viewpoints',
    provider: (user.app_metadata?.provider as UserProfile['provider']) || 'email',
  })

  return NextResponse.json({ profile: updated })
}
