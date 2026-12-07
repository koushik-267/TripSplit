import { NextResponse } from 'next/server'
import { makeInitials, pickMemberColor } from '@/lib/finance'
import { geocodePlace } from '@/lib/server/geocode'
import { listTripsForUser, saveTripVersioned } from '@/lib/server/store'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import type { Stop, TravelMode, Trip } from '@/lib/types'

function generateJoinCode(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'TRP'
  const num = Math.floor(100 + Math.random() * 900)
  return `${letters.padEnd(3, 'X')}-${num}`
}

export async function GET() {
  const supabase = await getSupabaseServerClient()
  const authUser = supabase ? (await supabase.auth.getUser()).data.user : null
  const { trips, storage } = await listTripsForUser(authUser?.id)
  return NextResponse.json({ trips, storage })
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string
      origin?: string
      destination?: string
      startDate?: string
      endDate?: string
      currency?: string
      creatorName?: string
      mode?: TravelMode
    }

    const name = body.name?.trim()
    const origin = body.origin?.trim()
    const destination = body.destination?.trim()
    if (!name || !origin || !destination) {
      return NextResponse.json({ error: 'Trip name, origin, and destination are required.' }, { status: 400 })
    }

    const supabase = await getSupabaseServerClient()
    const authUser = supabase ? (await supabase.auth.getUser()).data.user : null

    const [originMatches, destMatches] = await Promise.all([geocodePlace(origin), geocodePlace(destination)])
    const originPlace = originMatches[0] ?? { name: origin, state: 'Origin', coordinates: [77.209, 28.6139] as [number, number] }
    const destPlace = destMatches[0] ?? { name: destination, state: 'Destination', coordinates: [75.7873, 26.9124] as [number, number] }

    const startIso = body.startDate || new Date().toISOString().slice(0, 10)
    const endIso = body.endDate || startIso
    const startLabel = new Date(`${startIso}T09:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    const endLabel = new Date(`${endIso}T14:00:00Z`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })

    const creatorDisplayName =
      body.creatorName?.trim() ||
      authUser?.user_metadata?.full_name ||
      authUser?.user_metadata?.name ||
      authUser?.email?.split('@')[0] ||
      'Trip Organizer'

    const mode: TravelMode = body.mode || 'train'

    const route: Stop[] = [
      {
        id: `stop-${crypto.randomUUID().slice(0, 8)}`,
        name: originPlace.name,
        state: originPlace.state,
        coordinates: originPlace.coordinates,
        date: `${startLabel} · 08:00`,
        arrivalAt: `${startIso}T08:00`,
        departureAt: `${startIso}T08:30`,
        mode,
        duration: 'Departure',
        notes: `Trip starting point in ${originPlace.name}`,
      },
      {
        id: `stop-${crypto.randomUUID().slice(0, 8)}`,
        name: destPlace.name,
        state: destPlace.state,
        coordinates: destPlace.coordinates,
        date: `${endLabel} · 16:00`,
        arrivalAt: `${endIso}T16:00`,
        departureAt: `${endIso}T18:00`,
        mode: 'cab',
        duration: 'Destination',
        notes: `Final destination in ${destPlace.name}`,
      },
    ]

    const newTrip: Trip = {
      id: `trip-${crypto.randomUUID().slice(0, 10)}`,
      code: generateJoinCode(name),
      version: 0,
      name,
      origin: originPlace.name,
      destination: destPlace.name,
      startDate: startIso,
      endDate: endIso,
      dates: startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`,
      currency: body.currency || 'INR',
      status: 'active',
      route,
      members: [
        {
          id: authUser ? `usr-${authUser.id.slice(0, 8)}` : `mem-${crypto.randomUUID().slice(0, 8)}`,
          authUserId: authUser?.id,
          email: authUser?.email,
          avatarUrl: authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture,
          name: creatorDisplayName,
          initials: makeInitials(creatorDisplayName),
          role: 'admin',
          color: pickMemberColor(0),
          joinedAt: new Date(`${startIso}T00:00:00Z`).toISOString(),
        },
      ],
      expenses: [],
      updatedAt: new Date().toISOString(),
    }

    const result = await saveTripVersioned(newTrip, { ownerId: authUser?.id, skipVersionCheck: true })
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({ trip: result.trip, storage: result.storage }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Unable to create trip.' }, { status: 400 })
  }
}
