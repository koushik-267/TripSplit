import type { StopSuggestionResult, Trip, UserProfile } from './types'

export class ConflictError extends Error {
  latestTrip: Trip
  constructor(message: string, latestTrip: Trip) {
    super(message)
    this.name = 'ConflictError'
    this.latestTrip = latestTrip
  }
}

export async function listTrips(): Promise<{ trips: Trip[]; storage: string }> {
  const response = await fetch('/api/trips', { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load trips')
  return response.json()
}

export async function createTrip(payload: {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  currency: string
  creatorName?: string
  mode?: string
}): Promise<{ trip: Trip; storage: string }> {
  const response = await fetch('/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not create trip')
  return data
}

export async function loadTrip(id: string): Promise<{ trip: Trip; storage: string }> {
  const response = await fetch(`/api/trips/${encodeURIComponent(id)}`, { cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not load the shared trip')
  return data
}

export async function saveTrip(trip: Trip): Promise<{ trip: Trip; storage: string }> {
  const response = await fetch(`/api/trips/${encodeURIComponent(trip.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trip),
  })
  const data = await response.json()
  if (response.status === 409 && data.latestTrip) {
    throw new ConflictError(data.error || 'Trip updated concurrently', data.latestTrip as Trip)
  }
  if (!response.ok) throw new Error(data.error || 'Could not sync changes')
  return data
}

export async function joinTripByCode(payload: {
  code: string
  name?: string
  joinedAt?: string
}): Promise<{ trip: Trip; memberId: string; alreadyMember: boolean }> {
  const response = await fetch('/api/trips/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not join trip')
  return data
}

export async function getSuggestions(
  stop: string,
  nextStop?: string,
  interests?: string,
): Promise<StopSuggestionResult> {
  const response = await fetch('/api/suggest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stop, nextStop, interests }),
  })
  if (!response.ok) throw new Error('Suggestions are taking a break')
  return response.json()
}

export async function geocodeStopQuery(
  query: string,
): Promise<Array<{ name: string; state: string; coordinates: [number, number] }>> {
  const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`)
  if (!response.ok) return []
  const data = await response.json()
  return data.places || []
}

export async function fetchMyProfile(): Promise<{ profile: UserProfile | null; authConfigured: boolean }> {
  const response = await fetch('/api/profile', { cache: 'no-store' })
  if (!response.ok) return { profile: null, authConfigured: false }
  return response.json()
}

export async function updateMyProfile(profile: Partial<UserProfile>): Promise<UserProfile> {
  const response = await fetch('/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not update profile')
  return data.profile
}
