import { demoTrip } from '@/lib/demo'
import { validateExactSplit } from '@/lib/finance'
import { getSupabaseAdminClient } from '@/lib/supabase/server'
import type { Trip, UserProfile } from '@/lib/types'

const VALID_MODES = new Set(['train', 'cab', 'bus', 'flight', 'bike', 'walk'])
const VALID_CATEGORIES = new Set(['Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other'])

// Global in-memory store for instant fallback when Supabase keys or tables are not configured yet
const globalForTrips = globalThis as unknown as {
  __tripsplitMemory?: Map<string, Trip>
  __tripsplitProfiles?: Map<string, UserProfile>
}

function getMemoryTrips(): Map<string, Trip> {
  if (!globalForTrips.__tripsplitMemory) {
    const map = new Map<string, Trip>()
    map.set(demoTrip.id, structuredClone(demoTrip))
    globalForTrips.__tripsplitMemory = map
  }
  return globalForTrips.__tripsplitMemory
}

function getMemoryProfiles(): Map<string, UserProfile> {
  if (!globalForTrips.__tripsplitProfiles) {
    globalForTrips.__tripsplitProfiles = new Map<string, UserProfile>()
  }
  return globalForTrips.__tripsplitProfiles
}

export function validateTripPayload(trip: Trip): string | null {
  if (!trip || typeof trip !== 'object') return 'Trip payload is required.'
  if (!trip.name || !trip.name.trim()) return 'Trip name cannot be empty.'
  if (!trip.currency || !trip.currency.trim()) return 'Base currency is required.'
  if (!Array.isArray(trip.route) || trip.route.length < 2) {
    return 'Route must include at least an origin and a destination.'
  }
  for (const stop of trip.route) {
    if (!stop.id || !stop.name?.trim()) return 'Every route stop must have a name.'
    if (!VALID_MODES.has(stop.mode)) return `Invalid travel mode "${stop.mode}" on stop ${stop.name}.`
    if (!Array.isArray(stop.coordinates) || stop.coordinates.length !== 2) {
      return `Invalid coordinates on stop ${stop.name}.`
    }
  }
  if (!Array.isArray(trip.members) || trip.members.length === 0) {
    return 'Trip must have at least one member.'
  }
  const memberIds = new Set<string>()
  let hasAdmin = false
  for (const member of trip.members) {
    if (!member.id || !member.name?.trim()) return 'Every member must have a valid ID and name.'
    if (memberIds.has(member.id)) return `Duplicate member ID: ${member.id}.`
    memberIds.add(member.id)
    if (member.role === 'admin') hasAdmin = true
  }
  if (!hasAdmin) return 'Trip must retain at least one Trip Admin.'

  if (!Array.isArray(trip.expenses)) return 'Expenses must be an array.'
  for (const expense of trip.expenses) {
    if (!expense.id || !expense.title?.trim()) return 'Every expense needs a title.'
    if (!Number.isInteger(expense.amount) || expense.amount <= 0) {
      return `Expense "${expense.title}" amount must be a positive integer in minor units.`
    }
    if (!VALID_CATEGORIES.has(expense.category)) {
      return `Invalid category "${expense.category}" on expense "${expense.title}".`
    }
    if (!memberIds.has(expense.paidBy)) {
      return `Expense "${expense.title}" references an unknown payer.`
    }
    if (!Array.isArray(expense.splitAmong) || expense.splitAmong.length === 0) {
      return `Expense "${expense.title}" must be split among at least one member.`
    }
    for (const id of expense.splitAmong) {
      if (!memberIds.has(id)) return `Expense "${expense.title}" includes an unknown member.`
    }
    if (expense.splitType === 'exact') {
      const check = validateExactSplit(expense.amount, expense.exactAmounts ?? {}, expense.splitAmong)
      if (!check.valid) {
        return `Exact split amounts for "${expense.title}" must equal the expense total.`
      }
    }
  }
  return null
}

function extractMemberAuthIds(trip: Trip): string[] {
  return Array.from(new Set(trip.members.map((m) => m.authUserId).filter((v): v is string => Boolean(v))))
}

async function readFromSupabaseTripsTable(idOrCode: string): Promise<Trip | null> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) return null
  const normalizedCode = idOrCode.trim().toUpperCase()
  const { data, error } = await supabase
    .from('trips')
    .select('data')
    .or(`id.eq.${idOrCode},code.eq.${normalizedCode}`)
    .maybeSingle()
  if (error) return null
  return (data?.data as Trip) ?? null
}

async function writeToSupabaseTripsTable(trip: Trip, ownerId?: string | null): Promise<boolean> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) return false
  const payload: Record<string, unknown> = {
    id: trip.id,
    code: trip.code.toUpperCase(),
    version: trip.version,
    data: trip,
    member_auth_ids: extractMemberAuthIds(trip),
    updated_at: trip.updatedAt,
  }
  if (ownerId) payload.owner_id = ownerId
  const { error } = await supabase.from('trips').upsert(payload, { onConflict: 'id' })
  return !error
}

async function readFromKvTable(idOrCode: string): Promise<Trip | null> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) return null
  const { data, error } = await supabase
    .from('kv_store_b37ca1b4')
    .select('value')
    .eq('key', `trip:${idOrCode}`)
    .maybeSingle()
  if (error) return null
  return (data?.value as Trip) ?? null
}

async function writeToKvTable(trip: Trip): Promise<boolean> {
  const supabase = getSupabaseAdminClient()
  if (!supabase) return false
  const { error } = await supabase
    .from('kv_store_b37ca1b4')
    .upsert({ key: `trip:${trip.id}`, value: trip })
  return !error
}

export async function getTripByIdOrCode(idOrCode: string): Promise<{ trip: Trip | null; storage: string }> {
  const clean = idOrCode.trim()
  const upper = clean.toUpperCase()

  // 1. Try normalized Supabase `trips` table
  const fromTrips = await readFromSupabaseTripsTable(clean)
  if (fromTrips) return { trip: fromTrips, storage: 'supabase' }

  // 2. Try legacy `kv_store_b37ca1b4` table
  const fromKv = await readFromKvTable(clean)
  if (fromKv) return { trip: fromKv, storage: 'supabase-kv' }

  // 3. Seed demo trip on first request
  if (clean === demoTrip.id || upper === demoTrip.code) {
    const seeded = structuredClone(demoTrip)
    const savedPrimary = await writeToSupabaseTripsTable(seeded)
    if (!savedPrimary) await writeToKvTable(seeded)
    getMemoryTrips().set(seeded.id, seeded)
    return { trip: seeded, storage: savedPrimary ? 'supabase' : 'memory' }
  }

  // 4. Fallback to in-memory store
  const mem = getMemoryTrips()
  const direct = mem.get(clean)
  if (direct) return { trip: direct, storage: 'memory' }
  for (const candidate of mem.values()) {
    if (candidate.code.toUpperCase() === upper) return { trip: candidate, storage: 'memory' }
  }

  return { trip: null, storage: 'none' }
}

export async function listTripsForUser(authUserId?: string | null): Promise<{ trips: Trip[]; storage: string }> {
  const supabase = getSupabaseAdminClient()
  if (supabase) {
    const query = supabase.from('trips').select('data').order('updated_at', { ascending: false }).limit(25)
    const { data, error } = await query
    if (!error && data) {
      const all = data.map((row) => row.data as Trip)
      const filtered = authUserId
        ? all.filter(
            (t) =>
              t.id === demoTrip.id ||
              t.members.some((m) => m.authUserId === authUserId),
          )
        : all.filter((t) => t.id === demoTrip.id)
      if (!filtered.some((t) => t.id === demoTrip.id)) {
        const { trip } = await getTripByIdOrCode(demoTrip.id)
        if (trip) filtered.push(trip)
      }
      return { trips: filtered, storage: 'supabase' }
    }
  }

  // Ensure demo exists in memory
  await getTripByIdOrCode(demoTrip.id)
  const mem = Array.from(getMemoryTrips().values())
  const filtered = authUserId
    ? mem.filter((t) => t.id === demoTrip.id || t.members.some((m) => m.authUserId === authUserId))
    : mem
  return { trips: filtered, storage: 'memory' }
}

export async function saveTripVersioned(
  incoming: Trip,
  options?: { ownerId?: string | null; skipVersionCheck?: boolean },
): Promise<
  | { ok: true; trip: Trip; storage: string }
  | { ok: false; status: 400 | 409; error: string; latestTrip?: Trip }
> {
  const validationError = validateTripPayload(incoming)
  if (validationError) {
    return { ok: false, status: 400, error: validationError }
  }

  const { trip: existing } = await getTripByIdOrCode(incoming.id)
  if (existing && !options?.skipVersionCheck && incoming.version < existing.version) {
    return {
      ok: false,
      status: 409,
      error: 'Another member updated this trip. Merging latest changes.',
      latestTrip: existing,
    }
  }

  const nextTrip: Trip = {
    ...incoming,
    code: incoming.code.toUpperCase(),
    version: (existing?.version ?? incoming.version ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  }

  getMemoryTrips().set(nextTrip.id, nextTrip)
  const savedPrimary = await writeToSupabaseTripsTable(nextTrip, options?.ownerId)
  if (savedPrimary) return { ok: true, trip: nextTrip, storage: 'supabase' }

  const savedKv = await writeToKvTable(nextTrip)
  if (savedKv) return { ok: true, trip: nextTrip, storage: 'supabase-kv' }

  return { ok: true, trip: nextTrip, storage: 'memory' }
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const supabase = getSupabaseAdminClient()
  if (supabase) {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (!error && data) {
      return {
        id: data.id,
        email: data.email ?? undefined,
        name: data.name,
        initials: data.initials,
        avatarUrl: data.avatar_url ?? undefined,
        color: data.color,
        preferredCurrency: data.preferred_currency || 'INR',
        travelStyle: data.travel_style ?? undefined,
      }
    }
  }
  return getMemoryProfiles().get(userId) ?? null
}

export async function upsertUserProfile(profile: UserProfile): Promise<UserProfile> {
  getMemoryProfiles().set(profile.id, profile)
  const supabase = getSupabaseAdminClient()
  if (supabase) {
    await supabase.from('profiles').upsert({
      id: profile.id,
      email: profile.email ?? null,
      name: profile.name,
      initials: profile.initials,
      avatar_url: profile.avatarUrl ?? null,
      color: profile.color,
      preferred_currency: profile.preferredCurrency || 'INR',
      travel_style: profile.travelStyle ?? null,
      updated_at: new Date().toISOString(),
    })
  }
  return profile
}
