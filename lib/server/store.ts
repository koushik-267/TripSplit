import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { demoTrip } from '@/lib/demo'
import { validateExactSplit } from '@/lib/finance'
import { getSupabaseWriteClient } from '@/lib/supabase/server'
import type { Trip, UserProfile } from '@/lib/types'

const VALID_MODES = new Set(['train', 'cab', 'bus', 'flight', 'bike', 'walk'])
const VALID_CATEGORIES = new Set(['Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other'])

type DiskStore = {
  trips: Record<string, Trip>
  profiles: Record<string, UserProfile>
}

const globalForTrips = globalThis as unknown as {
  __tripsplitMemory?: Map<string, Trip>
  __tripsplitProfiles?: Map<string, UserProfile>
}

function getStoreFilePath(): string {
  const cwdFile = path.join(process.cwd(), '.tripsplit-data.json')
  try {
    fs.accessSync(process.cwd(), fs.constants.W_OK)
    return cwdFile
  } catch {
    return path.join(os.tmpdir(), 'tripsplit-data.json')
  }
}

function readDiskStore(): DiskStore {
  try {
    const file = getStoreFilePath()
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<DiskStore>
      return {
        trips: parsed.trips ?? {},
        profiles: parsed.profiles ?? {},
      }
    }
  } catch {
    // ignore read errors
  }
  return { trips: {}, profiles: {} }
}

function writeDiskStore(tripsMap: Map<string, Trip>, profilesMap: Map<string, UserProfile>) {
  try {
    const file = getStoreFilePath()
    const data: DiskStore = {
      trips: Object.fromEntries(tripsMap.entries()),
      profiles: Object.fromEntries(profilesMap.entries()),
    }
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8')
  } catch {
    // ignore write errors in read-only environments
  }
}

function getMemoryTrips(): Map<string, Trip> {
  if (!globalForTrips.__tripsplitMemory) {
    const map = new Map<string, Trip>()
    const disk = readDiskStore()
    for (const [id, trip] of Object.entries(disk.trips)) {
      map.set(id, trip)
    }
    if (!map.has(demoTrip.id)) {
      map.set(demoTrip.id, structuredClone(demoTrip))
    }
    globalForTrips.__tripsplitMemory = map
  }
  return globalForTrips.__tripsplitMemory
}

function getMemoryProfiles(): Map<string, UserProfile> {
  if (!globalForTrips.__tripsplitProfiles) {
    const map = new Map<string, UserProfile>()
    const disk = readDiskStore()
    for (const [id, prof] of Object.entries(disk.profiles)) {
      map.set(id, prof)
    }
    globalForTrips.__tripsplitProfiles = map
  }
  return globalForTrips.__tripsplitProfiles
}

function saveLocalTrip(trip: Trip) {
  const trips = getMemoryTrips()
  trips.set(trip.id, trip)
  writeDiskStore(trips, getMemoryProfiles())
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
  const { client: supabase } = await getSupabaseWriteClient()
  if (!supabase) return null
  const clean = idOrCode.trim()
  const normalizedCode = clean.toUpperCase()
  try {
    const { data, error } = await supabase
      .from('trips')
      .select('data')
      .or(`id.eq.${clean},code.eq.${normalizedCode}`)
      .maybeSingle()
    if (error) return null
    return (data?.data as Trip) ?? null
  } catch {
    return null
  }
}

async function writeToSupabaseTripsTable(
  trip: Trip,
  ownerId?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const { client: supabase } = await getSupabaseWriteClient()
  if (!supabase) return { ok: false, error: 'Supabase not configured' }
  const payload: Record<string, unknown> = {
    id: trip.id,
    code: trip.code.toUpperCase(),
    version: trip.version,
    data: trip,
    member_auth_ids: extractMemberAuthIds(trip),
    updated_at: trip.updatedAt,
  }
  if (ownerId) payload.owner_id = ownerId
  try {
    const { error } = await supabase.from('trips').upsert(payload, { onConflict: 'id' })
    if (error) {
      console.error('[TripSplit] Supabase upsert error:', error.message)
      return { ok: false, error: error.message }
    }
    return { ok: true }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error'
    console.error('[TripSplit] Supabase write exception:', msg)
    return { ok: false, error: msg }
  }
}

async function readFromKvTable(idOrCode: string): Promise<Trip | null> {
  const { client: supabase } = await getSupabaseWriteClient()
  if (!supabase) return null
  try {
    const { data, error } = await supabase
      .from('kv_store_b37ca1b4')
      .select('value')
      .eq('key', `trip:${idOrCode}`)
      .maybeSingle()
    if (error) return null
    return (data?.value as Trip) ?? null
  } catch {
    return null
  }
}

async function writeToKvTable(trip: Trip): Promise<boolean> {
  const { client: supabase } = await getSupabaseWriteClient()
  if (!supabase) return false
  try {
    const { error } = await supabase
      .from('kv_store_b37ca1b4')
      .upsert({ key: `trip:${trip.id}`, value: trip })
    return !error
  } catch {
    return false
  }
}

export async function getTripByIdOrCode(idOrCode: string): Promise<{ trip: Trip | null; storage: string }> {
  const clean = idOrCode.trim()
  const upper = clean.toUpperCase()

  // Check local disk/memory store as well so local edits are never masked by stale DB if DB write previously failed
  const mem = getMemoryTrips()
  let localMatch: Trip | null = mem.get(clean) ?? null
  if (!localMatch) {
    for (const candidate of mem.values()) {
      if (candidate.code.toUpperCase() === upper) {
        localMatch = candidate
        break
      }
    }
  }

  // 1. Try normalized Supabase `trips` table
  const fromTrips = await readFromSupabaseTripsTable(clean)
  if (fromTrips) {
    if (localMatch && localMatch.version > fromTrips.version) {
      return { trip: localMatch, storage: 'local-file' }
    }
    saveLocalTrip(fromTrips)
    return { trip: fromTrips, storage: 'supabase' }
  }

  // 2. Return local persistent match if available before hitting legacy KV
  if (localMatch) {
    return { trip: localMatch, storage: 'local-file' }
  }

  // 3. Try legacy `kv_store_b37ca1b4` table
  const fromKv = await readFromKvTable(clean)
  if (fromKv) {
    saveLocalTrip(fromKv)
    return { trip: fromKv, storage: 'supabase-kv' }
  }

  // 4. Seed demo trip on first request
  if (clean === demoTrip.id || upper === demoTrip.code) {
    const seeded = structuredClone(demoTrip)
    saveLocalTrip(seeded)
    const savedPrimary = await writeToSupabaseTripsTable(seeded)
    if (!savedPrimary.ok) await writeToKvTable(seeded)
    return { trip: seeded, storage: savedPrimary.ok ? 'supabase' : 'local-file' }
  }

  return { trip: null, storage: 'none' }
}

export async function listTripsForUser(authUserId?: string | null): Promise<{ trips: Trip[]; storage: string }> {
  const { client: supabase } = await getSupabaseWriteClient()
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('data')
        .order('updated_at', { ascending: false })
        .limit(30)
      if (!error && data) {
        const all = data.map((row) => row.data as Trip)
        const filtered = authUserId
          ? all.filter((t) => t.members.some((m) => m.authUserId === authUserId))
          : all.filter((t) => t.id === demoTrip.id)
        for (const t of filtered) saveLocalTrip(t)
        return { trips: filtered, storage: 'supabase' }
      }
    } catch {
      // fallback below
    }
  }

  const mem = Array.from(getMemoryTrips().values())
  const filtered = authUserId
    ? mem.filter((t) => t.members.some((m) => m.authUserId === authUserId || m.id === 'aman'))
    : mem
  return { trips: filtered, storage: 'local-file' }
}

export async function saveTripVersioned(
  incoming: Trip,
  options?: { ownerId?: string | null; skipVersionCheck?: boolean },
): Promise<
  | { ok: true; trip: Trip; storage: string; warning?: string }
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
    version: Math.max(existing?.version ?? 0, incoming.version ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  }

  saveLocalTrip(nextTrip)

  const savedPrimary = await writeToSupabaseTripsTable(nextTrip, options?.ownerId)
  if (savedPrimary.ok) {
    return { ok: true, trip: nextTrip, storage: 'supabase' }
  }

  const isNetworkFailure = savedPrimary.error?.toLowerCase().includes('fetch failed')
  if (!isNetworkFailure) {
    const savedKv = await writeToKvTable(nextTrip)
    if (savedKv) {
      return { ok: true, trip: nextTrip, storage: 'supabase-kv' }
    }
  }

  return {
    ok: true,
    trip: nextTrip,
    storage: 'local-file',
    warning: savedPrimary.error,
  }
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const { client: supabase } = await getSupabaseWriteClient()
  if (supabase) {
    try {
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
    } catch {
      // fallback
    }
  }
  return getMemoryProfiles().get(userId) ?? null
}

export async function upsertUserProfile(profile: UserProfile): Promise<UserProfile> {
  const profiles = getMemoryProfiles()
  profiles.set(profile.id, profile)
  writeDiskStore(getMemoryTrips(), profiles)

  const { client: supabase } = await getSupabaseWriteClient()
  if (supabase) {
    try {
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
    } catch {
      // ignore if profiles table missing
    }
  }
  return profile
}
