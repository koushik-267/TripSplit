import { NextResponse } from 'next/server'
import { makeInitials, pickMemberColor } from '@/lib/finance'
import { getTripByIdOrCode, saveTripVersioned } from '@/lib/server/store'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import type { Member } from '@/lib/types'

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string; name?: string; joinedAt?: string }
    const code = body.code?.trim()
    if (!code) {
      return NextResponse.json({ error: 'Join code or trip ID is required.' }, { status: 400 })
    }

    const { trip } = await getTripByIdOrCode(code)
    if (!trip) {
      return NextResponse.json({ error: `No trip found for code "${code.toUpperCase()}".` }, { status: 404 })
    }

    const supabase = await getSupabaseServerClient()
    const authUser = supabase ? (await supabase.auth.getUser()).data.user : null

    const displayName =
      body.name?.trim() ||
      authUser?.user_metadata?.full_name ||
      authUser?.user_metadata?.name ||
      authUser?.email?.split('@')[0] ||
      'Traveler'

    // If the authenticated user or matching name is already an active member, return trip cleanly
    const existingMember = trip.members.find(
      (m) =>
        (authUser?.id && m.authUserId === authUser.id) ||
        m.name.trim().toLowerCase() === displayName.trim().toLowerCase(),
    )

    if (existingMember) {
      if (existingMember.leftAt) {
        // Re-joining after leaving updates leftAt to undefined and records new join timestamp if needed
        const updatedMembers = trip.members.map((m) =>
          m.id === existingMember.id ? { ...m, leftAt: undefined, authUserId: authUser?.id ?? m.authUserId } : m,
        )
        const saved = await saveTripVersioned({ ...trip, members: updatedMembers }, { skipVersionCheck: true })
        if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: saved.status })
        return NextResponse.json({ trip: saved.trip, memberId: existingMember.id, alreadyMember: true })
      }
      return NextResponse.json({ trip, memberId: existingMember.id, alreadyMember: true })
    }

    const joinedAt =
      body.joinedAt && !Number.isNaN(new Date(body.joinedAt).getTime())
        ? new Date(body.joinedAt).toISOString()
        : new Date().toISOString()

    const newMember: Member = {
      id: authUser ? `usr-${authUser.id.slice(0, 8)}` : `mem-${crypto.randomUUID().slice(0, 8)}`,
      authUserId: authUser?.id,
      email: authUser?.email,
      avatarUrl: authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture,
      name: displayName,
      initials: makeInitials(displayName),
      role: 'member',
      color: pickMemberColor(trip.members.length),
      joinedAt,
    }

    const saved = await saveTripVersioned(
      { ...trip, members: [...trip.members, newMember] },
      { ownerId: authUser?.id, skipVersionCheck: true },
    )
    if (!saved.ok) {
      return NextResponse.json({ error: saved.error }, { status: saved.status })
    }

    return NextResponse.json({ trip: saved.trip, memberId: newMember.id, alreadyMember: false })
  } catch {
    return NextResponse.json({ error: 'Unable to join trip.' }, { status: 400 })
  }
}
