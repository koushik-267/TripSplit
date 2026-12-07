import { NextResponse } from 'next/server'
import { getTripByIdOrCode, saveTripVersioned } from '@/lib/server/store'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import type { Trip } from '@/lib/types'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const { trip, storage } = await getTripByIdOrCode(id)
  if (!trip) {
    return NextResponse.json({ error: 'Trip not found' }, { status: 404 })
  }
  return NextResponse.json({ trip, storage })
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const incoming = (await request.json()) as Trip
    const supabase = await getSupabaseServerClient()
    const authUser = supabase ? (await supabase.auth.getUser()).data.user : null

    const result = await saveTripVersioned({ ...incoming, id }, { ownerId: authUser?.id })
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, latestTrip: result.latestTrip },
        { status: result.status },
      )
    }
    return NextResponse.json({ trip: result.trip, storage: result.storage })
  } catch {
    return NextResponse.json({ error: 'Invalid trip update request' }, { status: 400 })
  }
}
