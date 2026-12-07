'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  ConflictError,
  createTrip,
  fetchMyProfile,
  joinTripByCode,
  listTrips,
  loadTrip,
  saveTrip,
  updateMyProfile,
} from '@/lib/api'
import { demoTrip } from '@/lib/demo'
import { makeInitials, pickMemberColor } from '@/lib/finance'
import { mergeConcurrentTrip } from '@/lib/merge'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import type { Expense, Member, Stop, TravelMode, Trip, UserProfile } from '@/lib/types'

type SyncState = 'loading' | 'synced' | 'offline' | 'saving'

type WorkspaceContextValue = {
  profile: UserProfile | null
  authChecked: boolean
  dark: boolean
  toggleDark: () => void
  trips: Trip[]
  trip: Trip | null
  activeMember: Member | undefined
  isAdmin: boolean
  isDemoTrip: boolean
  syncState: SyncState
  toast: string
  showToast: (msg: string) => void
  setActingMemberId: (id: string) => void
  persist: (next: Trip, message?: string) => Promise<void>
  selectTrip: (tripId: string) => Promise<void>
  enterDemoTrip: () => Promise<void>
  handleCreateTrip: (payload: {
    name: string
    origin: string
    destination: string
    startDate: string
    endDate: string
    currency: string
    creatorName: string
    mode: TravelMode
  }) => Promise<void>
  handleJoinTrip: (payload: { code: string; name: string; joinedAt: string }) => Promise<void>
  copyInvite: () => Promise<void>
  handleDemoSignIn: (name: string) => void
  handleSaveProfile: (updated: UserProfile) => Promise<void>
  handleSignOut: () => Promise<void>
  handleSaveExpense: (expense: Expense) => Promise<void>
  handleDeleteExpense: (expenseId: string) => Promise<void>
  handleSaveStop: (stop: Stop, insertIndex?: number) => Promise<void>
  handleDeleteStop: (stopId: string) => Promise<void>
  toggleTripStatus: () => Promise<void>
  // Modal controls
  authOpen: boolean
  setAuthOpen: (open: boolean) => void
  profileOpen: boolean
  setProfileOpen: (open: boolean) => void
  createTripOpen: boolean
  setCreateTripOpen: (open: boolean) => void
  joinTripOpen: boolean
  setJoinTripOpen: (open: boolean) => void
  joinCodePrefill: string
  setJoinCodePrefill: (code: string) => void
  membersOpen: boolean
  setMembersOpen: (open: boolean) => void
  expenseModalOpen: boolean
  editingExpense: Expense | null
  openExpenseModal: (expense?: Expense | null) => void
  closeExpenseModal: () => void
  stopModalOpen: boolean
  editingStop: Stop | null
  openStopModal: (stop?: Stop | null) => void
  closeStopModal: () => void
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}

function getCacheKey(userId?: string | null) {
  return `tripsplit-cache-${userId || 'anon'}`
}

function getActiveTripKey(userId?: string | null) {
  return `tripsplit-active-trip-${userId || 'anon'}`
}

function readTripCache(userId?: string | null): Record<string, Trip> {
  try {
    const raw = localStorage.getItem(getCacheKey(userId))
    return raw ? (JSON.parse(raw) as Record<string, Trip>) : {}
  } catch {
    return {}
  }
}

function writeTripCache(trip: Trip, userId?: string | null) {
  try {
    const cache = readTripCache(userId)
    cache[trip.id] = trip
    localStorage.setItem(getCacheKey(userId), JSON.stringify(cache))
  } catch {
    // ignore storage quota errors
  }
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [dark, setDark] = useState(false)

  const [trips, setTrips] = useState<Trip[]>([])
  const [trip, setTrip] = useState<Trip | null>(null)
  const baseTripRef = useRef<Trip | null>(null)
  const isSavingRef = useRef(false)
  const lastMutationAtRef = useRef(0)

  const [actingMemberId, setActingMemberId] = useState('')
  const [syncState, setSyncState] = useState<SyncState>('loading')
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | null>(null)

  // Modal state
  const [authOpen, setAuthOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [createTripOpen, setCreateTripOpen] = useState(false)
  const [joinTripOpen, setJoinTripOpen] = useState(false)
  const [joinCodePrefill, setJoinCodePrefill] = useState('')
  const [membersOpen, setMembersOpen] = useState(false)
  const [expenseModalOpen, setExpenseModalOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [stopModalOpen, setStopModalOpen] = useState(false)
  const [editingStop, setEditingStop] = useState<Stop | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3200)
  }, [])

  // Theme initialization
  useEffect(() => {
    const saved = localStorage.getItem('tripsplit-theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = saved ? saved === 'dark' : prefersDark
    setDark(isDark)
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }, [])

  const toggleDark = useCallback(() => {
    setDark((prev) => {
      const next = !prev
      document.documentElement.dataset.theme = next ? 'dark' : 'light'
      localStorage.setItem('tripsplit-theme', next ? 'dark' : 'light')
      return next
    })
  }, [])

  // Load auth profile cleanly
  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const { profile: remote } = await fetchMyProfile()
      if (remote) {
        setProfile(remote)
        setAuthChecked(true)
        return remote
      }
    } catch {
      // ignore
    }
    const savedDemo = localStorage.getItem('tripsplit-demo-profile')
    if (savedDemo) {
      try {
        const parsed = JSON.parse(savedDemo) as UserProfile
        setProfile(parsed)
        setAuthChecked(true)
        return parsed
      } catch {
        setProfile(null)
      }
    }
    setProfile(null)
    setAuthChecked(true)
    return null
  }, [])

  useEffect(() => {
    refreshProfile()
    const supabase = getSupabaseBrowserClient()
    if (!supabase) return
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      refreshProfile()
    })
    return () => sub.subscription.unsubscribe()
  }, [refreshProfile])

  // Load trips strictly isolated per user (demo-rajasthan only when explicitly requested via ?demo=1)
  useEffect(() => {
    if (!authChecked) return
    const params = new URLSearchParams(window.location.search)
    const demoRequested = params.get('demo') === '1'
    const joinParam = params.get('join')
    const tripParam = params.get('trip')
    const userIdKey = profile?.id || 'anon'
    const storedTripId = localStorage.getItem(getActiveTripKey(userIdKey))
    const cache = readTripCache(userIdKey)

    if (joinParam) {
      setJoinCodePrefill(joinParam)
      setJoinTripOpen(true)
    }

    const loadInitial = async () => {
      setSyncState('loading')
      if (demoRequested) {
        try {
          const { trip: remote, storage } = await loadTrip(demoTrip.id)
          const demoCache = readTripCache('demo')
          const chosen =
            demoCache[demoTrip.id] && demoCache[demoTrip.id].version > remote.version && storage !== 'supabase'
              ? demoCache[demoTrip.id]
              : remote
          setTrip(chosen)
          baseTripRef.current = chosen
          setTrips([chosen])
          writeTripCache(chosen, 'demo')
          setSyncState(storage === 'supabase' ? 'synced' : 'offline')
        } catch {
          const fallback = readTripCache('demo')[demoTrip.id] || demoTrip
          setTrip(fallback)
          baseTripRef.current = fallback
          setTrips([fallback])
          setSyncState('offline')
        }
        return
      }

      const [listRes, specificRes] = await Promise.all([
        listTrips().catch(() => ({ trips: [], storage: 'offline' })),
        tripParam
          ? loadTrip(tripParam).catch(() => null)
          : storedTripId && storedTripId !== demoTrip.id
            ? loadTrip(storedTripId).catch(() => null)
            : Promise.resolve(null),
      ])

      const mergedList = [...(listRes.trips || [])]
      for (const cachedTrip of Object.values(cache)) {
        if (cachedTrip.id === demoTrip.id) continue
        const idx = mergedList.findIndex((t) => t.id === cachedTrip.id)
        if (idx === -1) {
          mergedList.push(cachedTrip)
        } else if (cachedTrip.version > mergedList[idx].version && listRes.storage !== 'supabase') {
          mergedList[idx] = cachedTrip
        }
      }

      setTrips(mergedList)

      let chosen: Trip | null = specificRes?.trip ?? null
      if (chosen && cache[chosen.id] && cache[chosen.id].version > chosen.version && specificRes?.storage !== 'supabase') {
        chosen = cache[chosen.id]
      }
      if (!chosen && storedTripId && cache[storedTripId] && storedTripId !== demoTrip.id) {
        chosen = cache[storedTripId]
      }
      if (!chosen && mergedList.length > 0) {
        chosen = mergedList[0]
      }

      if (chosen) {
        setTrip(chosen)
        baseTripRef.current = chosen
        writeTripCache(chosen, userIdKey)
        localStorage.setItem(getActiveTripKey(userIdKey), chosen.id)
        setSyncState(specificRes?.storage === 'supabase' || listRes.storage === 'supabase' ? 'synced' : 'offline')
      } else {
        setTrip(null)
        baseTripRef.current = null
        setSyncState('synced')
      }
    }

    loadInitial()
  }, [authChecked, profile?.id])

  // Keep acting member synced
  useEffect(() => {
    if (!trip) return
    if (profile) {
      const match = trip.members.find(
        (m) => m.authUserId === profile.id || m.name.toLowerCase() === profile.name.toLowerCase(),
      )
      if (match) {
        setActingMemberId(match.id)
        return
      }
    }
    if (!trip.members.some((m) => m.id === actingMemberId)) {
      setActingMemberId(trip.members[0]?.id || '')
    }
  }, [profile, trip, actingMemberId])

  // Realtime & polling sync
  useEffect(() => {
    if (!trip || pathname === '/') return
    const currentTripId = trip.id
    const cacheScope = currentTripId === demoTrip.id ? 'demo' : profile?.id || 'anon'
    const supabase = getSupabaseBrowserClient()
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null

    if (supabase) {
      channel = supabase
        .channel(`trip-${currentTripId}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${currentTripId}` },
          (payload) => {
            if (isSavingRef.current || Date.now() - lastMutationAtRef.current < 3000) return
            const next = (payload.new as { data?: Trip })?.data
            if (next && baseTripRef.current && next.version > baseTripRef.current.version) {
              setTrip(next)
              baseTripRef.current = next
              writeTripCache(next, cacheScope)
              setSyncState('synced')
            }
          },
        )
        .subscribe()
    }

    const interval = window.setInterval(() => {
      if (document.hidden || isSavingRef.current || Date.now() - lastMutationAtRef.current < 4000) return
      loadTrip(currentTripId)
        .then(({ trip: remote, storage }) => {
          if (isSavingRef.current || Date.now() - lastMutationAtRef.current < 4000) return
          if (baseTripRef.current && remote.version > baseTripRef.current.version) {
            setTrip(remote)
            baseTripRef.current = remote
            writeTripCache(remote, cacheScope)
          }
          setSyncState(storage === 'supabase' ? 'synced' : 'offline')
        })
        .catch(() => {})
    }, 20000)

    return () => {
      window.clearInterval(interval)
      if (channel && supabase) supabase.removeChannel(channel)
    }
  }, [trip?.id, pathname, profile?.id])

  const activeMember = useMemo(
    () => trip?.members.find((m) => m.id === actingMemberId) || trip?.members[0],
    [trip, actingMemberId],
  )
  const isAdmin = activeMember?.role === 'admin'
  const isDemoTrip = trip?.id === demoTrip.id

  const persist = async (next: Trip, message?: string) => {
    const previousBase = baseTripRef.current
    const cacheScope = next.id === demoTrip.id ? 'demo' : profile?.id || 'anon'
    isSavingRef.current = true
    lastMutationAtRef.current = Date.now()

    setTrip(next)
    baseTripRef.current = next
    writeTripCache(next, cacheScope)
    setTrips((prev) => prev.map((t) => (t.id === next.id ? next : t)))
    setSyncState('saving')

    try {
      const { trip: saved, storage } = await saveTrip(next)
      setTrip(saved)
      baseTripRef.current = saved
      writeTripCache(saved, cacheScope)
      setTrips((prev) => prev.map((t) => (t.id === saved.id ? saved : t)))
      setSyncState(storage === 'supabase' ? 'synced' : 'offline')
      if (message) showToast(message)
    } catch (err) {
      if (err instanceof ConflictError) {
        const merged = mergeConcurrentTrip(previousBase, next, err.latestTrip)
        try {
          const { trip: savedMerged, storage } = await saveTrip(merged)
          setTrip(savedMerged)
          baseTripRef.current = savedMerged
          writeTripCache(savedMerged, cacheScope)
          setTrips((prev) => prev.map((t) => (t.id === savedMerged.id ? savedMerged : t)))
          setSyncState(storage === 'supabase' ? 'synced' : 'offline')
          showToast('Synced concurrent changes')
          return
        } catch {
          // keep local edit cached
        }
      }
      setSyncState('offline')
      showToast('Saved locally on this device')
    } finally {
      lastMutationAtRef.current = Date.now()
      isSavingRef.current = false
    }
  }

  const selectTrip = async (tripId: string) => {
    const cacheScope = tripId === demoTrip.id ? 'demo' : profile?.id || 'anon'
    if (tripId !== demoTrip.id) {
      localStorage.setItem(getActiveTripKey(profile?.id), tripId)
    }
    setSyncState('loading')
    const cache = readTripCache(cacheScope)
    try {
      const { trip: loaded, storage } = await loadTrip(tripId)
      const chosen =
        cache[tripId] && cache[tripId].version > loaded.version && storage !== 'supabase' ? cache[tripId] : loaded
      setTrip(chosen)
      baseTripRef.current = chosen
      writeTripCache(chosen, cacheScope)
      setSyncState(storage === 'supabase' ? 'synced' : 'offline')
      showToast(`Switched to ${chosen.name}`)
    } catch {
      const fallback = cache[tripId] || trips.find((t) => t.id === tripId)
      if (fallback) {
        setTrip(fallback)
        baseTripRef.current = fallback
      }
      setSyncState('offline')
    }
  }

  const enterDemoTrip = async () => {
    const cache = readTripCache('demo')
    try {
      const { trip: remote, storage } = await loadTrip(demoTrip.id)
      const chosen =
        cache[demoTrip.id] && cache[demoTrip.id].version > remote.version && storage !== 'supabase'
          ? cache[demoTrip.id]
          : remote
      setTrip(chosen)
      baseTripRef.current = chosen
      setTrips((prev) => (prev.some((t) => t.id === chosen.id) ? prev : [chosen, ...prev]))
      writeTripCache(chosen, 'demo')
      setSyncState(storage === 'supabase' ? 'synced' : 'offline')
    } catch {
      const fallback = cache[demoTrip.id] || demoTrip
      setTrip(fallback)
      baseTripRef.current = fallback
      setTrips((prev) => (prev.some((t) => t.id === fallback.id) ? prev : [fallback, ...prev]))
      setSyncState('offline')
    }
    router.push('/overview?demo=1')
  }

  const handleCreateTrip = async (payload: {
    name: string
    origin: string
    destination: string
    startDate: string
    endDate: string
    currency: string
    creatorName: string
    mode: TravelMode
  }) => {
    const { trip: created, storage } = await createTrip(payload)
    const userIdKey = profile?.id || 'anon'
    setTrips((prev) => [created, ...prev.filter((t) => t.id !== demoTrip.id)])
    setTrip(created)
    baseTripRef.current = created
    writeTripCache(created, userIdKey)
    localStorage.setItem(getActiveTripKey(userIdKey), created.id)
    setActingMemberId(created.members[0]?.id || '')
    setSyncState(storage === 'supabase' ? 'synced' : 'offline')
    showToast(`Trip "${created.name}" created · Code: ${created.code}`)
    router.push('/overview')
  }

  const handleJoinTrip = async (payload: { code: string; name: string; joinedAt: string }) => {
    const { trip: joined, memberId, alreadyMember } = await joinTripByCode(payload)
    const userIdKey = joined.id === demoTrip.id ? 'demo' : profile?.id || 'anon'
    setTrips((prev) => {
      const exists = prev.some((t) => t.id === joined.id)
      return exists ? prev.map((t) => (t.id === joined.id ? joined : t)) : [joined, ...prev]
    })
    setTrip(joined)
    baseTripRef.current = joined
    writeTripCache(joined, userIdKey)
    if (joined.id !== demoTrip.id) localStorage.setItem(getActiveTripKey(profile?.id), joined.id)
    setActingMemberId(memberId)
    setSyncState('synced')
    showToast(alreadyMember ? `Welcome back to ${joined.name}` : `Joined ${joined.name}`)
    router.push(joined.id === demoTrip.id ? '/overview?demo=1' : `/overview?trip=${encodeURIComponent(joined.id)}`)
  }

  const copyInvite = async () => {
    if (!trip) return
    const url = `${window.location.origin}/?join=${encodeURIComponent(trip.code)}`
    await navigator.clipboard?.writeText(url)
    showToast(`Invite link copied (${trip.code})`)
  }

  const handleDemoSignIn = (name: string) => {
    const demoProfile: UserProfile = {
      id: `guest-${crypto.randomUUID().slice(0, 8)}`,
      name,
      initials: makeInitials(name),
      color: pickMemberColor(name.length),
      preferredCurrency: trip?.currency || 'INR',
      travelStyle: 'Culture, local food & scenic viewpoints',
      provider: 'demo',
    }
    localStorage.setItem('tripsplit-demo-profile', JSON.stringify(demoProfile))
    setProfile(demoProfile)
    setAuthOpen(false)
    showToast(`Signed in as ${name}`)
    if (pathname === '/') router.push('/overview')
  }

  const handleSaveProfile = async (updated: UserProfile) => {
    if (updated.provider === 'demo') {
      localStorage.setItem('tripsplit-demo-profile', JSON.stringify(updated))
      setProfile(updated)
      showToast('Profile updated')
      return
    }
    const saved = await updateMyProfile(updated)
    setProfile(saved)
    showToast('Profile saved')
  }

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient()
    if (supabase) await supabase.auth.signOut()
    localStorage.removeItem('tripsplit-demo-profile')
    setProfile(null)
    setTrip(null)
    setTrips([])
    showToast('Signed out')
    router.push('/')
  }

  const handleSaveExpense = async (expense: Expense) => {
    if (!trip) return
    const exists = trip.expenses.some((e) => e.id === expense.id)
    const nextExpenses = exists
      ? trip.expenses.map((e) => (e.id === expense.id ? expense : e))
      : [expense, ...trip.expenses]
    await persist({ ...trip, expenses: nextExpenses }, exists ? 'Expense updated' : 'Expense added')
  }

  const handleDeleteExpense = async (expenseId: string) => {
    if (!trip) return
    await persist({ ...trip, expenses: trip.expenses.filter((e) => e.id !== expenseId) }, 'Expense removed')
  }

  const handleSaveStop = async (stop: Stop, insertIndex?: number) => {
    if (!trip) return
    const exists = trip.route.some((s) => s.id === stop.id)
    let nextRoute: Stop[]
    if (exists) {
      nextRoute = trip.route.map((s) => (s.id === stop.id ? stop : s))
    } else {
      const idx = Math.max(0, Math.min(insertIndex ?? trip.route.length, trip.route.length))
      nextRoute = [...trip.route.slice(0, idx), stop, ...trip.route.slice(idx)]
    }
    await persist({ ...trip, route: nextRoute }, exists ? `Updated ${stop.name}` : `${stop.name} added to route`)
  }

  const handleDeleteStop = async (stopId: string) => {
    if (!trip) return
    if (trip.route.length <= 2) {
      showToast('Route needs at least an origin and destination')
      return
    }
    await persist({ ...trip, route: trip.route.filter((s) => s.id !== stopId) }, 'Stop removed')
  }

  const toggleTripStatus = async () => {
    if (!trip) return
    if (!isAdmin) {
      showToast('Only a Trip Admin can close or reopen the trip')
      return
    }
    const closing = trip.status === 'active'
    await persist(
      {
        ...trip,
        status: closing ? 'closed' : 'active',
        closedAt: closing ? new Date().toISOString() : undefined,
      },
      closing ? 'Trip closed — settlement ready!' : 'Trip reopened',
    )
    if (closing) router.push('/insights')
  }

  return (
    <WorkspaceContext.Provider
      value={{
        profile,
        authChecked,
        dark,
        toggleDark,
        trips,
        trip,
        activeMember,
        isAdmin,
        isDemoTrip,
        syncState,
        toast,
        showToast,
        setActingMemberId,
        persist,
        selectTrip,
        enterDemoTrip,
        handleCreateTrip,
        handleJoinTrip,
        copyInvite,
        handleDemoSignIn,
        handleSaveProfile,
        handleSignOut,
        handleSaveExpense,
        handleDeleteExpense,
        handleSaveStop,
        handleDeleteStop,
        toggleTripStatus,
        authOpen,
        setAuthOpen,
        profileOpen,
        setProfileOpen,
        createTripOpen,
        setCreateTripOpen,
        joinTripOpen,
        setJoinTripOpen,
        joinCodePrefill,
        setJoinCodePrefill,
        membersOpen,
        setMembersOpen,
        expenseModalOpen,
        editingExpense,
        openExpenseModal: (expense = null) => {
          setEditingExpense(expense)
          setExpenseModalOpen(true)
        },
        closeExpenseModal: () => {
          setExpenseModalOpen(false)
          setEditingExpense(null)
        },
        stopModalOpen,
        editingStop,
        openStopModal: (stop = null) => {
          setEditingStop(stop)
          setStopModalOpen(true)
        },
        closeStopModal: () => {
          setStopModalOpen(false)
          setEditingStop(null)
        },
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  )
}
