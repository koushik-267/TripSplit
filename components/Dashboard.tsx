'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Bike,
  Bus,
  CalendarDays,
  Car,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Flag,
  Footprints,
  Home,
  Lightbulb,
  LoaderCircle,
  Lock,
  LogIn,
  MapPin,
  Menu,
  Moon,
  Pin,
  Plane,
  Plus,
  ReceiptText,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  TrainFront,
  Trash2,
  TrendingUp,
  Unlock,
  UserPlus,
  Users,
  Utensils,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import AuthModal from './AuthModal'
import ProfileModal from './ProfileModal'
import TripMap from './TripMap'
import { CreateTripModal, ExpenseModal, JoinTripModal, MembersModal, StopModal } from './TripModals'
import {
  ConflictError,
  createTrip,
  fetchMyProfile,
  getSuggestions,
  joinTripByCode,
  listTrips,
  loadTrip,
  saveTrip,
  updateMyProfile,
} from '@/lib/api'
import { demoTrip } from '@/lib/demo'
import {
  balances,
  categoryBreakdown,
  dailySpending,
  makeInitials,
  money,
  paidAndConsumed,
  pickMemberColor,
  settlements,
  totalRouteDistanceKm,
} from '@/lib/finance'
import { mergeConcurrentTrip } from '@/lib/merge'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import type {
  Category,
  Expense,
  Member,
  Stop,
  StopSuggestionResult,
  TravelMode,
  Trip,
  UserProfile,
} from '@/lib/types'

type Tab = 'Overview' | 'Route' | 'Expenses' | 'Insights'

const NAV_ITEMS: { label: Tab; icon: typeof Home }[] = [
  { label: 'Overview', icon: Home },
  { label: 'Route', icon: Route },
  { label: 'Expenses', icon: ReceiptText },
  { label: 'Insights', icon: TrendingUp },
]

const MODE_ICONS: Record<TravelMode, typeof Car> = {
  train: TrainFront,
  cab: Car,
  bus: Bus,
  flight: Plane,
  bike: Bike,
  walk: Footprints,
}

const MODE_LABELS: { value: TravelMode; label: string }[] = [
  { value: 'train', label: 'Train' },
  { value: 'cab', label: 'Car / Cab' },
  { value: 'bus', label: 'Bus' },
  { value: 'flight', label: 'Flight' },
  { value: 'bike', label: 'Bike' },
  { value: 'walk', label: 'Walk' },
]

const CATEGORY_COLORS: Record<Category, string> = {
  Stay: '#7b61ff',
  Food: '#f26a4f',
  Transport: '#1a9c90',
  Activities: '#e0a12d',
  Shopping: '#ec6f9e',
  Other: '#89939d',
}

const CATEGORIES: Category[] = ['Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other']

export default function Dashboard() {
  const [trips, setTrips] = useState<Trip[]>([demoTrip])
  const [trip, setTrip] = useState<Trip>(demoTrip)
  const baseTripRef = useRef<Trip>(demoTrip)

  const [tab, setTab] = useState<Tab>('Overview')
  const [dark, setDark] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [tripSwitcherOpen, setTripSwitcherOpen] = useState(false)

  // Modals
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

  // Auth / Profile & Acting Member
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [actingMemberId, setActingMemberId] = useState<string>('aman')

  const [syncState, setSyncState] = useState<'loading' | 'synced' | 'offline' | 'saving'>('loading')
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3200)
  }, [])

  // Theme initialization & persistence
  useEffect(() => {
    const savedTheme = localStorage.getItem('tripsplit-theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = savedTheme ? savedTheme === 'dark' : prefersDark
    setDark(isDark)
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('tripsplit-theme', dark ? 'dark' : 'light')
  }, [dark])

  // Load user profile (Supabase OAuth or local demo profile)
  const refreshProfile = useCallback(async () => {
    try {
      const { profile: remoteProfile } = await fetchMyProfile()
      if (remoteProfile) {
        setProfile(remoteProfile)
        return
      }
    } catch {
      // ignore
    }
    const savedDemo = localStorage.getItem('tripsplit-demo-profile')
    if (savedDemo) {
      try {
        setProfile(JSON.parse(savedDemo) as UserProfile)
      } catch {
        setProfile(null)
      }
    }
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

  // Initial trip load + URL ?join= or ?trip= handling
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const joinParam = params.get('join')
    const tripParam = params.get('trip')
    const storedTripId = localStorage.getItem('tripsplit-active-trip') || 'demo-rajasthan'
    const targetId = tripParam || storedTripId

    if (joinParam) {
      setJoinCodePrefill(joinParam)
      setJoinTripOpen(true)
    }

    Promise.all([listTrips().catch(() => ({ trips: [demoTrip] })), loadTrip(targetId).catch(() => null)])
      .then(([listRes, loaded]) => {
        if (listRes.trips?.length) {
          setTrips(listRes.trips)
        }
        if (loaded?.trip) {
          setTrip(loaded.trip)
          baseTripRef.current = loaded.trip
          setSyncState('synced')
        } else if (listRes.trips?.[0]) {
          setTrip(listRes.trips[0])
          baseTripRef.current = listRes.trips[0]
          setSyncState('synced')
        } else {
          setSyncState('offline')
        }
      })
      .catch(() => setSyncState('offline'))
  }, [])

  // Sync active member identity with OAuth profile when present
  useEffect(() => {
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
      setActingMemberId(trip.members[0]?.id || 'aman')
    }
  }, [profile, trip.members, actingMemberId])

  // Real-time subscription + gentle background sync
  useEffect(() => {
    const supabase = getSupabaseBrowserClient()
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null

    if (supabase) {
      channel = supabase
        .channel(`trip-${trip.id}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${trip.id}` },
          (payload) => {
            const next = (payload.new as { data?: Trip })?.data
            if (next && next.version > baseTripRef.current.version) {
              setTrip(next)
              baseTripRef.current = next
              setSyncState('synced')
            }
          },
        )
        .subscribe()
    }

    const interval = window.setInterval(() => {
      if (document.hidden || syncState === 'saving') return
      loadTrip(trip.id)
        .then(({ trip: remote }) => {
          if (remote.version > baseTripRef.current.version) {
            setTrip(remote)
            baseTripRef.current = remote
          }
          setSyncState('synced')
        })
        .catch(() => {})
    }, 18000)

    return () => {
      window.clearInterval(interval)
      if (channel && supabase) supabase.removeChannel(channel)
    }
  }, [trip.id, syncState])

  const activeMember = useMemo(
    () => trip.members.find((m) => m.id === actingMemberId) || trip.members[0],
    [trip.members, actingMemberId],
  )
  const isAdmin = activeMember?.role === 'admin'

  const persist = async (next: Trip, message?: string) => {
    const previousBase = baseTripRef.current
    setTrip(next)
    setTrips((prev) => prev.map((t) => (t.id === next.id ? next : t)))
    setSyncState('saving')

    try {
      const { trip: saved } = await saveTrip(next)
      setTrip(saved)
      baseTripRef.current = saved
      setTrips((prev) => prev.map((t) => (t.id === saved.id ? saved : t)))
      setSyncState('synced')
      if (message) showToast(message)
    } catch (err) {
      if (err instanceof ConflictError) {
        // Automatic concurrent merge so neither user's edits are lost
        const merged = mergeConcurrentTrip(previousBase, next, err.latestTrip)
        try {
          const { trip: savedMerged } = await saveTrip(merged)
          setTrip(savedMerged)
          baseTripRef.current = savedMerged
          setTrips((prev) => prev.map((t) => (t.id === savedMerged.id ? savedMerged : t)))
          setSyncState('synced')
          showToast('Merged concurrent updates from another member')
          return
        } catch {
          setTrip(err.latestTrip)
          baseTripRef.current = err.latestTrip
        }
      }
      setSyncState('offline')
      showToast('Saved locally — cloud sync will retry')
    }
  }

  const selectTrip = async (tripId: string) => {
    setTripSwitcherOpen(false)
    localStorage.setItem('tripsplit-active-trip', tripId)
    setSyncState('loading')
    try {
      const { trip: loaded } = await loadTrip(tripId)
      setTrip(loaded)
      baseTripRef.current = loaded
      setSyncState('synced')
      showToast(`Switched to ${loaded.name}`)
    } catch {
      const fallback = trips.find((t) => t.id === tripId)
      if (fallback) {
        setTrip(fallback)
        baseTripRef.current = fallback
      }
      setSyncState('offline')
    }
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
    const { trip: created } = await createTrip(payload)
    setTrips((prev) => [created, ...prev])
    setTrip(created)
    baseTripRef.current = created
    localStorage.setItem('tripsplit-active-trip', created.id)
    setActingMemberId(created.members[0]?.id || '')
    setSyncState('synced')
    setTab('Overview')
    showToast(`Trip "${created.name}" created · Code: ${created.code}`)
  }

  const handleJoinTrip = async (payload: { code: string; name: string; joinedAt: string }) => {
    const { trip: joined, memberId, alreadyMember } = await joinTripByCode(payload)
    setTrips((prev) => {
      const exists = prev.some((t) => t.id === joined.id)
      return exists ? prev.map((t) => (t.id === joined.id ? joined : t)) : [joined, ...prev]
    })
    setTrip(joined)
    baseTripRef.current = joined
    localStorage.setItem('tripsplit-active-trip', joined.id)
    setActingMemberId(memberId)
    setSyncState('synced')
    window.history.replaceState({}, '', `/?trip=${encodeURIComponent(joined.id)}`)
    showToast(alreadyMember ? `Welcome back to ${joined.name}` : `Joined ${joined.name} — past expenses excluded`)
  }

  const copyInvite = async () => {
    const url = `${window.location.origin}/?join=${encodeURIComponent(trip.code)}`
    await navigator.clipboard?.writeText(url)
    showToast(`Invite link copied (${trip.code})`)
  }

  const handleDemoSignIn = (name: string) => {
    const demoProfile: UserProfile = {
      id: `demo-${crypto.randomUUID().slice(0, 8)}`,
      name,
      initials: makeInitials(name),
      color: pickMemberColor(name.length),
      preferredCurrency: trip.currency || 'INR',
      travelStyle: 'Culture, local food & scenic viewpoints',
      provider: 'demo',
    }
    localStorage.setItem('tripsplit-demo-profile', JSON.stringify(demoProfile))
    setProfile(demoProfile)
    setAuthOpen(false)
    showToast(`Signed in as ${name}`)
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
    showToast('Profile synced to Supabase')
  }

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient()
    if (supabase) await supabase.auth.signOut()
    localStorage.removeItem('tripsplit-demo-profile')
    setProfile(null)
    showToast('Signed out')
  }

  const handleSaveExpense = async (expense: Expense) => {
    const exists = trip.expenses.some((e) => e.id === expense.id)
    const nextExpenses = exists
      ? trip.expenses.map((e) => (e.id === expense.id ? expense : e))
      : [expense, ...trip.expenses]
    await persist(
      { ...trip, expenses: nextExpenses },
      exists ? 'Expense updated' : 'Expense added and split fairly',
    )
  }

  const handleDeleteExpense = async (expenseId: string) => {
    await persist(
      { ...trip, expenses: trip.expenses.filter((e) => e.id !== expenseId) },
      'Expense removed',
    )
  }

  const handleSaveStop = async (stop: Stop, insertIndex?: number) => {
    const exists = trip.route.some((s) => s.id === stop.id)
    let nextRoute: Stop[]
    if (exists) {
      nextRoute = trip.route.map((s) => (s.id === stop.id ? stop : s))
    } else {
      const idx = Math.max(0, Math.min(insertIndex ?? trip.route.length, trip.route.length))
      nextRoute = [...trip.route.slice(0, idx), stop, ...trip.route.slice(idx)]
    }
    await persist(
      { ...trip, route: nextRoute },
      exists ? `Updated ${stop.name}` : `${stop.name} added to shared route`,
    )
  }

  const handleDeleteStop = async (stopId: string) => {
    if (trip.route.length <= 2) {
      showToast('A route needs at least an origin and destination')
      return
    }
    await persist(
      { ...trip, route: trip.route.filter((s) => s.id !== stopId) },
      'Stop removed from route',
    )
  }

  const toggleTripStatus = async () => {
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
      closing ? 'Trip closed — final settlement generated!' : 'Trip reopened for new expenses',
    )
    if (closing) setTab('Insights')
  }

  const activeContent = {
    Overview: (
      <Overview
        trip={trip}
        dark={dark}
        activeMember={activeMember}
        onAddExpense={() => {
          setEditingExpense(null)
          setExpenseModalOpen(true)
        }}
        onOpenMembers={() => setMembersOpen(true)}
        setTab={setTab}
      />
    ),
    Route: (
      <RouteView
        trip={trip}
        dark={dark}
        interests={profile?.travelStyle}
        persist={persist}
        onAddStop={() => {
          setEditingStop(null)
          setStopModalOpen(true)
        }}
        onEditStop={(stop) => {
          setEditingStop(stop)
          setStopModalOpen(true)
        }}
        onDeleteStop={handleDeleteStop}
      />
    ),
    Expenses: (
      <ExpensesView
        trip={trip}
        isAdmin={isAdmin}
        onAddExpense={() => {
          setEditingExpense(null)
          setExpenseModalOpen(true)
        }}
        onEditExpense={(expense) => {
          setEditingExpense(expense)
          setExpenseModalOpen(true)
        }}
        onDeleteExpense={handleDeleteExpense}
      />
    ),
    Insights: (
      <InsightsView
        trip={trip}
        isAdmin={isAdmin}
        onToggleClose={toggleTripStatus}
        onNotify={showToast}
      />
    ),
  }[tab]

  const greetingName = profile?.name?.split(' ')[0] || activeMember?.name?.split(' ')[0] || 'Traveler'

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <Route size={20} />
          </div>
          <span>TripSplit</span>
        </div>

        <nav className="nav-list" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.label}
              className={tab === item.label ? 'active' : ''}
              onClick={() => {
                setTab(item.label)
                setMenuOpen(false)
              }}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              {item.label === 'Insights' && trip.status === 'closed' && <span className="nav-badge">Final</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-section">
          <span className="sidebar-kicker">VIEWING AS MEMBER</span>
          <div className="acting-select-wrap">
            <span className="avatar tiny" style={{ background: activeMember?.color || '#f26a4f' }}>
              {activeMember?.initials || 'TR'}
            </span>
            <select
              value={activeMember?.id || ''}
              onChange={(e) => setActingMemberId(e.target.value)}
              aria-label="Switch active member perspective"
            >
              {trip.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.role === 'admin' ? 'Admin' : 'Member'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="trip-switcher-wrap">
            <button
              type="button"
              className="trip-mini"
              onClick={() => setTripSwitcherOpen((v) => !v)}
              aria-expanded={tripSwitcherOpen}
            >
              <div className="trip-mini-icon">{trip.code.slice(0, 2)}</div>
              <div>
                <strong>{trip.name}</strong>
                <span>
                  {trip.dates} · {trip.currency}
                </span>
              </div>
              <ChevronDown size={16} />
            </button>

            {tripSwitcherOpen && (
              <div className="trip-dropdown">
                <div className="trip-dropdown-list">
                  {trips.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      className={t.id === trip.id ? 'active' : ''}
                      onClick={() => selectTrip(t.id)}
                    >
                      <span>{t.name}</span>
                      <small>{t.code}</small>
                    </button>
                  ))}
                </div>
                <div className="trip-dropdown-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setTripSwitcherOpen(false)
                      setCreateTripOpen(true)
                    }}
                  >
                    <Plus size={14} /> New trip
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTripSwitcherOpen(false)
                      setJoinCodePrefill('')
                      setJoinTripOpen(true)
                    }}
                  >
                    <UserPlus size={14} /> Join code
                  </button>
                </div>
              </div>
            )}
          </div>

          {profile ? (
            <button type="button" className="profile" onClick={() => setProfileOpen(true)}>
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt={profile.name} className="avatar avatar-img" />
              ) : (
                <span className="avatar" style={{ background: profile.color }}>
                  {profile.initials}
                </span>
              )}
              <span>
                <strong>{profile.name}</strong>
                <small>{profile.provider === 'demo' ? 'Demo profile' : `${profile.provider || 'OAuth'} signed in`}</small>
              </span>
              <ChevronDown size={15} />
            </button>
          ) : (
            <button type="button" className="profile signin-cta" onClick={() => setAuthOpen(true)}>
              <span className="avatar" style={{ background: '#f26a4f' }}>
                <LogIn size={15} />
              </span>
              <span>
                <strong>Sign in (OAuth)</strong>
                <small>Google · GitHub · Email</small>
              </span>
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="top-title">
              <span>Trips</span>
              <ArrowRight size={14} />
              <strong>{trip.name}</strong>
              <span className={`trip-status-chip ${trip.status}`}>
                {trip.status === 'closed' ? 'Closed' : 'Active'}
              </span>
            </div>
          </div>

          <div className="top-actions">
            <span className={`sync ${syncState}`} title="Multi-user collaboration sync state">
              <span />
              {syncState === 'loading'
                ? 'Connecting'
                : syncState === 'saving'
                  ? 'Saving'
                  : syncState === 'synced'
                    ? 'Live sync'
                    : 'Local mode'}
            </span>

            <button
              type="button"
              className="icon-button theme-toggle"
              onClick={() => setDark((v) => !v)}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <button type="button" className="button ghost hide-xs" onClick={() => setJoinTripOpen(true)}>
              <UserPlus size={16} /> Join
            </button>

            <button type="button" className="button ghost invite-button" onClick={copyInvite}>
              <Users size={16} /> Invite
            </button>

            <button
              type="button"
              className="button primary add-top"
              disabled={trip.status === 'closed'}
              title={trip.status === 'closed' ? 'Trip is closed — reopen in Insights to add expenses' : 'Add a shared expense'}
              onClick={() => {
                setEditingExpense(null)
                setExpenseModalOpen(true)
              }}
            >
              <Plus size={18} />
              <span>Add expense</span>
            </button>
          </div>
        </header>

        <section className="content" key={`${trip.id}-${tab}`}>
          <div className="page-heading animate-in">
            <div>
              <div className={`eyebrow ${trip.status === 'closed' ? 'closed' : ''}`}>
                <span className="status-dot" />
                {trip.status === 'closed' ? 'TRIP CLOSED · SETTLEMENT READY' : 'LIVE TRIP'}
                <span>·</span>
                {trip.code}
                <span>·</span>
                {trip.currency}
              </div>
              <h1>
                {tab === 'Overview'
                  ? `Hey ${greetingName}, ready to explore?`
                  : tab === 'Insights'
                    ? trip.status === 'closed'
                      ? 'End-of-trip settlement'
                      : 'Insights & settlement'
                    : tab}
              </h1>
              <p>
                {tab === 'Overview'
                  ? `${trip.route[0]?.name || 'Origin'} → ${trip.route.at(-1)?.name || 'Destination'} · ${trip.dates}`
                  : tab === 'Route'
                    ? 'Shape the multi-stop journey together — add stops anywhere and pick each leg’s travel mode.'
                    : tab === 'Expenses'
                      ? 'Every cost tracked with late-joiner protection, exact splits, and admin overrides.'
                      : 'Category breakdown, daily trend, paid vs. consumed, and minimized transfers.'}
              </p>
            </div>

            <div className="heading-right">
              <div className="member-stack" aria-label={`${trip.members.length} trip members`}>
                {trip.members.map((member) => (
                  <button
                    type="button"
                    key={member.id}
                    className={`avatar-btn ${member.leftAt ? 'is-left' : ''}`}
                    title={`${member.name} (${member.role})${member.leftAt ? ' · Left trip' : ''}`}
                    onClick={() => setMembersOpen(true)}
                  >
                    <span className="avatar" style={{ background: member.color }}>
                      {member.initials}
                    </span>
                  </button>
                ))}
                <button type="button" className="manage-members-pill" onClick={() => setMembersOpen(true)}>
                  <Users size={13} />
                  <span>Manage</span>
                </button>
              </div>
            </div>
          </div>

          {activeContent}
        </section>
      </main>

      <nav className="mobile-nav" aria-label="Mobile Navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.label}
            className={tab === item.label ? 'active' : ''}
            onClick={() => setTab(item.label)}
          >
            <item.icon size={20} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onDemoSignIn={handleDemoSignIn}
          redirectNext={`/?trip=${encodeURIComponent(trip.id)}`}
        />
      )}

      {profileOpen && profile && (
        <ProfileModal
          profile={profile}
          trips={trips}
          activeTripId={trip.id}
          onSelectTrip={selectTrip}
          onSaveProfile={handleSaveProfile}
          onSignOut={handleSignOut}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {createTripOpen && (
        <CreateTripModal
          defaultName={profile?.name || activeMember?.name || 'Trip Organizer'}
          defaultCurrency={profile?.preferredCurrency || 'INR'}
          onClose={() => setCreateTripOpen(false)}
          onCreate={handleCreateTrip}
        />
      )}

      {joinTripOpen && (
        <JoinTripModal
          initialCode={joinCodePrefill}
          defaultName={profile?.name || ''}
          onClose={() => setJoinTripOpen(false)}
          onJoin={handleJoinTrip}
        />
      )}

      {membersOpen && (
        <MembersModal
          trip={trip}
          isAdmin={isAdmin}
          currentMemberId={activeMember?.id || ''}
          onClose={() => setMembersOpen(false)}
          onUpdateMembers={(members, msg) => persist({ ...trip, members }, msg)}
          onCopyInvite={copyInvite}
        />
      )}

      {expenseModalOpen && (
        <ExpenseModal
          trip={trip}
          currentMemberId={activeMember?.id || trip.members[0]?.id || ''}
          isAdmin={isAdmin}
          editingExpense={editingExpense}
          onClose={() => {
            setExpenseModalOpen(false)
            setEditingExpense(null)
          }}
          onSave={handleSaveExpense}
        />
      )}

      {stopModalOpen && (
        <StopModal
          trip={trip}
          editingStop={editingStop}
          onClose={() => {
            setStopModalOpen(false)
            setEditingStop(null)
          }}
          onSave={handleSaveStop}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}

      {menuOpen && <button className="menu-scrim" onClick={() => setMenuOpen(false)} aria-label="Close menu" />}
    </div>
  )
}

/* ---------------- OVERVIEW TAB ---------------- */
function Overview({
  trip,
  dark,
  activeMember,
  onAddExpense,
  onOpenMembers,
  setTab,
}: {
  trip: Trip
  dark: boolean
  activeMember?: Member
  onAddExpense: () => void
  onOpenMembers: () => void
  setTab: (tab: Tab) => void
}) {
  const total = trip.expenses.reduce((sum, e) => sum + e.amount, 0)
  const net = balances(trip.expenses, trip.members)
  const myId = activeMember?.id || trip.members[0]?.id
  const myNet = net[myId] || 0
  const myPaidExpenses = trip.expenses.filter((e) => e.paidBy === myId)
  const myPaidTotal = myPaidExpenses.reduce((s, e) => s + e.amount, 0)
  const distanceKm = totalRouteDistanceKm(trip.route)

  const upcomingStop = trip.route[Math.min(1, trip.route.length - 1)] || trip.route[0]
  const prevStop = trip.route[0]
  const UpcomingIcon = MODE_ICONS[prevStop?.mode || 'cab']
  const activeCount = trip.members.filter((m) => !m.leftAt).length

  return (
    <div className="tab-stage">
      <div className="metric-grid">
        <Metric
          icon={Wallet}
          label="Total trip spend"
          value={money(total, trip.currency)}
          meta={`${trip.expenses.length} expenses · ${activeCount} active`}
          accent="coral"
        />
        <Metric
          icon={CreditCard}
          label={`${activeMember?.name.split(' ')[0] || 'You'} paid`}
          value={money(myPaidTotal, trip.currency)}
          meta={`${myPaidExpenses.length} expense${myPaidExpenses.length === 1 ? '' : 's'}`}
          accent="violet"
        />
        <Metric
          icon={CircleDollarSign}
          label={myNet >= 0 ? 'You are owed' : 'You owe'}
          value={money(Math.abs(myNet), trip.currency)}
          meta={myNet === 0 ? 'All settled up' : myNet > 0 ? 'Net positive balance' : 'Net balance due'}
          accent="green"
        />
        <Metric
          icon={MapPin}
          label="Final destination"
          value={trip.route.at(-1)?.name || 'TBD'}
          meta={`${trip.route.length} stops · ${distanceKm} km`}
          accent="amber"
          compact
        />
      </div>

      <div className="overview-grid">
        <section className="card journey-card">
          <div className="card-head">
            <div>
              <span className="kicker">SHARED JOURNEY</span>
              <h2>
                {trip.route.length} stops · {trip.route[0]?.name} to {trip.route.at(-1)?.name}
              </h2>
            </div>
            <button type="button" className="text-button" onClick={() => setTab('Route')}>
              Edit route <ArrowRight size={15} />
            </button>
          </div>
          <div className="map-wrap">
            <TripMap stops={trip.route} dark={dark} />
            <div className="map-badge">
              <Route size={14} /> {distanceKm > 0 ? `${distanceKm} km planned` : `${trip.route.length} stops`}
            </div>
          </div>
          <RouteStrip stops={trip.route} />
        </section>

        <div className="side-stack">
          <section className="card next-card">
            <span className="kicker">{trip.status === 'closed' ? 'TRIP SUMMARY' : 'NEXT LEG'}</span>
            <div className="next-icon">
              <UpcomingIcon size={24} />
            </div>
            <h3>{trip.status === 'closed' ? 'Ready to settle' : `${upcomingStop?.name || 'Destination'} next`}</h3>
            <p>
              {trip.status === 'closed'
                ? `${settlements(trip.expenses, trip.members).length} transfers needed`
                : `${prevStop?.mode?.toUpperCase() || 'TRIP'} from ${prevStop?.name || 'Origin'} · ${upcomingStop?.date || ''}`}
            </p>
            <div className="next-stats">
              <div>
                <strong>{trip.route.length}</strong>
                <span>Stops</span>
              </div>
              <div>
                <strong>{trip.members.length}</strong>
                <span>Members</span>
              </div>
              <div>
                <strong>{trip.expenses.length}</strong>
                <span>Costs</span>
              </div>
            </div>
            <button type="button" className="button secondary full" onClick={onOpenMembers}>
              <Users size={15} /> Manage group & invites
            </button>
          </section>

          <button
            type="button"
            className="quick-expense"
            disabled={trip.status === 'closed'}
            onClick={onAddExpense}
          >
            <span>
              <Plus size={20} />
            </span>
            <div>
              <strong>{trip.status === 'closed' ? 'Trip is closed' : 'Quick add expense'}</strong>
              <small>
                {trip.status === 'closed' ? 'View final settlement in Insights' : 'Split equally or by exact amounts'}
              </small>
            </div>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>

      <div className="bottom-grid">
        <RecentExpenses trip={trip} onAll={() => setTab('Expenses')} />
        <LiveBalances trip={trip} activeMemberId={myId} onOpenInsights={() => setTab('Insights')} />
      </div>
    </div>
  )
}

function Metric({
  icon: Icon,
  label,
  value,
  meta,
  accent,
  compact,
}: {
  icon: typeof Wallet
  label: string
  value: string
  meta: string
  accent: string
  compact?: boolean
}) {
  return (
    <article className="metric card">
      <div className={`metric-icon ${accent}`}>
        <Icon size={20} />
      </div>
      <div className="metric-copy">
        <span>{label}</span>
        <strong className={compact ? 'compact' : ''}>{value}</strong>
        <small>{meta}</small>
      </div>
    </article>
  )
}

function RouteStrip({ stops }: { stops: Stop[] }) {
  return (
    <div className="route-strip">
      {stops.map((stop, index) => {
        const Icon = MODE_ICONS[stop.mode]
        return (
          <div className="route-node" key={stop.id}>
            <div className={`node-dot ${index === stops.length - 1 ? 'current' : ''}`}>{index + 1}</div>
            <div>
              <strong>{stop.name}</strong>
              <span>{stop.date.split(' · ')[0]}</span>
            </div>
            {index < stops.length - 1 && (
              <div className="route-connector" title={`Leg mode: ${stop.mode}`}>
                <span />
                <Icon size={14} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function RecentExpenses({ trip, onAll }: { trip: Trip; onAll: () => void }) {
  return (
    <section className="card expenses-card">
      <div className="card-head">
        <div>
          <span className="kicker">RECENT ACTIVITY</span>
          <h2>Latest expenses</h2>
        </div>
        <button type="button" className="text-button" onClick={onAll}>
          View all <ArrowRight size={15} />
        </button>
      </div>
      {trip.expenses.length === 0 ? (
        <div className="empty-box">
          <ReceiptText size={26} />
          <strong>No expenses yet</strong>
          <p>Add your hotel, train tickets, or first meal to start tracking balances.</p>
        </div>
      ) : (
        <div className="expense-list">
          {trip.expenses.slice(0, 5).map((e) => {
            const payer = trip.members.find((m) => m.id === e.paidBy)
            return (
              <div className="expense-row" key={e.id}>
                <span
                  className="category-icon"
                  style={{ background: `${CATEGORY_COLORS[e.category]}18`, color: CATEGORY_COLORS[e.category] }}
                >
                  {e.category === 'Food' ? (
                    <Utensils size={17} />
                  ) : e.category === 'Transport' ? (
                    <Car size={17} />
                  ) : e.category === 'Stay' ? (
                    <Home size={17} />
                  ) : (
                    <Activity size={17} />
                  )}
                </span>
                <div>
                  <strong>
                    {e.title} {e.isFixed && <em className="badge-fixed">Fixed</em>}
                  </strong>
                  <span>
                    {payer?.name || 'Member'} paid · {e.splitAmong.length} people ·{' '}
                    {e.splitType === 'exact' ? 'Exact' : 'Equal'}
                  </span>
                </div>
                <div>
                  <strong>{money(e.amount, trip.currency)}</strong>
                  <span>{new Date(e.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function LiveBalances({
  trip,
  activeMemberId,
  onOpenInsights,
}: {
  trip: Trip
  activeMemberId: string
  onOpenInsights: () => void
}) {
  const net = balances(trip.expenses, trip.members)
  const transferCount = settlements(trip.expenses, trip.members).length

  return (
    <section className="card balance-card">
      <div className="card-head">
        <div>
          <span className="kicker">LIVE BALANCES</span>
          <h2>Who stands where</h2>
        </div>
        <button type="button" className="balanced-pill" onClick={onOpenInsights}>
          {transferCount === 0 ? 'All squared' : `${transferCount} transfer${transferCount === 1 ? '' : 's'}`}
        </button>
      </div>
      <div className="balance-list">
        {trip.members.map((m) => {
          const val = net[m.id] || 0
          return (
            <div key={m.id}>
              <span className="avatar" style={{ background: m.color }}>
                {m.initials}
              </span>
              <div>
                <strong>
                  {m.name}
                  {m.id === activeMemberId && ' (you)'}
                </strong>
                <span>
                  {val === 0 ? 'settled' : val > 0 ? 'gets back' : 'owes'}
                  {m.leftAt ? ' · left early' : ''}
                </span>
              </div>
              <strong className={val >= 0 ? 'positive' : 'negative'}>
                {val > 0 ? '+' : val < 0 ? '−' : ''}
                {money(Math.abs(val), trip.currency)}
              </strong>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------------- ROUTE TAB ---------------- */
function RouteView({
  trip,
  dark,
  interests,
  persist,
  onAddStop,
  onEditStop,
  onDeleteStop,
}: {
  trip: Trip
  dark: boolean
  interests?: string
  persist: (next: Trip, message?: string) => Promise<void>
  onAddStop: () => void
  onEditStop: (stop: Stop) => void
  onDeleteStop: (stopId: string) => void
}) {
  const [selectedStopName, setSelectedStopName] = useState(trip.route.at(-1)?.name || trip.route[0]?.name || '')
  const [guide, setGuide] = useState<StopSuggestionResult | null>(null)
  const [suggesting, setSuggesting] = useState(false)

  useEffect(() => {
    if (!trip.route.some((s) => s.name === selectedStopName)) {
      setSelectedStopName(trip.route.at(-1)?.name || '')
    }
  }, [trip.route, selectedStopName])

  const move = (index: number, direction: -1 | 1) => {
    const route = [...trip.route]
    const next = index + direction
    if (next < 0 || next >= route.length) return
    ;[route[index], route[next]] = [route[next], route[index]]
    persist({ ...trip, route }, 'Route order updated for everyone')
  }

  const changeMode = (index: number, mode: TravelMode) => {
    const route = trip.route.map((s, i) => (i === index ? { ...s, mode } : s))
    persist({ ...trip, route }, `Travel mode updated to ${mode}`)
  }

  const suggest = async () => {
    const idx = trip.route.findIndex((s) => s.name === selectedStopName)
    const nextStop = idx >= 0 ? trip.route[idx + 1]?.name : undefined
    setSuggesting(true)
    try {
      const res = await getSuggestions(selectedStopName || 'Udaipur', nextStop, interests)
      setGuide(res)
    } catch {
      setGuide({
        places: [`Walk ${selectedStopName}'s historic center early`, 'Catch sunset from a scenic ridge'],
        food: [`Try a regional thali in ${selectedStopName}`],
        travelTip: 'Confirm group departure buffer 30 minutes ahead.',
        suggestions: [],
        source: 'fallback',
      })
    } finally {
      setSuggesting(false)
    }
  }

  return (
    <div className="tab-stage route-page-grid">
      <section className="card route-editor">
        <div className="card-head">
          <div>
            <span className="kicker">SHARED MULTI-STOP ITINERARY</span>
            <h2>
              {trip.route.length} stops · {totalRouteDistanceKm(trip.route)} km
            </h2>
          </div>
          <button type="button" className="button primary" onClick={onAddStop}>
            <Plus size={16} /> Add stop
          </button>
        </div>

        <div className="stop-list">
          {trip.route.map((stop, index) => {
            const ModeIcon = MODE_ICONS[stop.mode]
            const nextStop = trip.route[index + 1]
            return (
              <article className="stop-row" key={stop.id}>
                <div className="stop-index">{index + 1}</div>
                <div className="stop-main">
                  <div className="stop-title-row">
                    <strong>{stop.name}</strong>
                    <span>{stop.state}</span>
                    {index === 0 && <em className="stop-role-pill">Origin</em>}
                    {index === trip.route.length - 1 && <em className="stop-role-pill end">Destination</em>}
                  </div>
                  {stop.notes && <p>{stop.notes}</p>}
                  <div className="stop-meta">
                    <span>
                      <CalendarDays size={13} /> {stop.date}
                    </span>
                    <span>
                      <Clock3 size={13} /> {stop.duration}
                    </span>
                    {nextStop && (
                      <label className="leg-mode-select">
                        <ModeIcon size={13} />
                        <span>to {nextStop.name}:</span>
                        <select
                          value={stop.mode}
                          onChange={(e) => changeMode(index, e.target.value as TravelMode)}
                          aria-label={`Travel mode from ${stop.name} to ${nextStop.name}`}
                        >
                          {MODE_LABELS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </div>
                <div className="reorder">
                  <button
                    type="button"
                    onClick={() => onEditStop(stop)}
                    title="Edit stop"
                    aria-label={`Edit ${stop.name}`}
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    title="Move up"
                    aria-label="Move stop up"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === trip.route.length - 1}
                    title="Move down"
                    aria-label="Move stop down"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteStop(stop.id)}
                    disabled={trip.route.length <= 2}
                    title="Remove stop"
                    aria-label={`Remove ${stop.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <div className="route-side">
        <section className="card map-large">
          <TripMap stops={trip.route} dark={dark} />
        </section>

        <section className="card smart-card">
          <div className="smart-title">
            <span>
              <Sparkles size={18} />
            </span>
            <div>
              <strong>Smart stop guide (Gemini AI)</strong>
              <small>Places, local food & tips — never calculates money</small>
            </div>
          </div>

          <div className="smart-controls">
            <select
              value={selectedStopName}
              onChange={(e) => setSelectedStopName(e.target.value)}
              aria-label="Choose a stop for AI suggestions"
            >
              {trip.route.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
            <button type="button" className="button primary" onClick={suggest} disabled={suggesting}>
              {suggesting ? <LoaderCircle className="spin" size={16} /> : <Sparkles size={16} />}
              {suggesting ? 'Thinking…' : 'Suggest'}
            </button>
          </div>

          {guide ? (
            <div className="guide-output">
              <div className="guide-block">
                <span className="guide-label">
                  <MapPin size={12} /> Places to visit
                </span>
                <ul>
                  {guide.places.map((p, i) => (
                    <li key={i}>
                      <Lightbulb size={13} />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="guide-block">
                <span className="guide-label">
                  <UtensilsCrossed size={12} /> Local food
                </span>
                <ul>
                  {guide.food.map((f, i) => (
                    <li key={i}>
                      <Utensils size={13} />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="guide-tip">
                <strong>Travel tip:</strong> {guide.travelTip}
                <em>{guide.source === 'gemini' ? 'Gemini Free Tier' : 'Offline Fallback'}</em>
              </div>
            </div>
          ) : (
            <p>
              Select any stop above to get curated sightseeing ideas, local dishes, and group transit tips.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}

/* ---------------- EXPENSES TAB ---------------- */
function ExpensesView({
  trip,
  isAdmin,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
}: {
  trip: Trip
  isAdmin: boolean
  onAddExpense: () => void
  onEditExpense: (expense: Expense) => void
  onDeleteExpense: (expenseId: string) => void
}) {
  const [filterCat, setFilterCat] = useState<'All' | 'Fixed' | Category>('All')
  const [search, setSearch] = useState('')
  const [memberFilter, setMemberFilter] = useState<string>('all')

  const filtered = useMemo(() => {
    return trip.expenses.filter((e) => {
      if (filterCat === 'Fixed' && !e.isFixed) return false
      if (filterCat !== 'All' && filterCat !== 'Fixed' && e.category !== filterCat) return false
      if (memberFilter !== 'all' && e.paidBy !== memberFilter && !e.splitAmong.includes(memberFilter)) return false
      if (search.trim() && !e.title.toLowerCase().includes(search.trim().toLowerCase())) return false
      return true
    })
  }, [trip.expenses, filterCat, memberFilter, search])

  const total = filtered.reduce((sum, e) => sum + e.amount, 0)

  return (
    <section className="tab-stage card full-card">
      <div className="card-head">
        <div>
          <span className="kicker">SHARED LEDGER</span>
          <h2>
            {money(total, trip.currency)} across {filtered.length} expense{filtered.length === 1 ? '' : 's'}
          </h2>
        </div>
        <button
          type="button"
          className="button primary"
          disabled={trip.status === 'closed'}
          onClick={onAddExpense}
        >
          <Plus size={16} /> Add expense
        </button>
      </div>

      <div className="ledger-toolbar">
        <div className="filter-bar">
          <button
            type="button"
            className={`filter ${filterCat === 'All' ? 'active' : ''}`}
            onClick={() => setFilterCat('All')}
          >
            All <span>{trip.expenses.length}</span>
          </button>
          <button
            type="button"
            className={`filter ${filterCat === 'Fixed' ? 'active' : ''}`}
            onClick={() => setFilterCat('Fixed')}
          >
            Fixed costs <span>{trip.expenses.filter((e) => e.isFixed).length}</span>
          </button>
          {CATEGORIES.map((c) => {
            const count = trip.expenses.filter((e) => e.category === c).length
            return (
              <button
                type="button"
                className={`filter ${filterCat === c ? 'active' : ''}`}
                key={c}
                onClick={() => setFilterCat(c)}
              >
                {c} {count > 0 && <span>{count}</span>}
              </button>
            )
          })}
        </div>

        <div className="ledger-search-row">
          <div className="input-with-icon compact">
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses…"
            />
          </div>
          <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} aria-label="Filter by member">
            <option value="all">All members</option>
            {trip.members.map((m) => (
              <option key={m.id} value={m.id}>
                Involving {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-box padded">
          <ReceiptText size={28} />
          <strong>No matching expenses</strong>
          <p>Try clearing filters or add a new shared cost.</p>
        </div>
      ) : (
        <div className="ledger">
          <div className="ledger-head">
            <span>Expense</span>
            <span>Paid by</span>
            <span>Split among</span>
            <span>Amount</span>
            <span>Actions</span>
          </div>
          {filtered.map((e) => {
            const payer = trip.members.find((m) => m.id === e.paidBy)
            return (
              <div className="ledger-row" key={e.id}>
                <div>
                  <span
                    className="category-icon"
                    style={{ background: `${CATEGORY_COLORS[e.category]}18`, color: CATEGORY_COLORS[e.category] }}
                  >
                    <ReceiptText size={16} />
                  </span>
                  <span>
                    <strong>
                      {e.title}
                      {e.isFixed && <em className="badge-fixed">Fixed</em>}
                      {e.splitType === 'exact' && <em className="badge-exact">Exact</em>}
                      {Boolean(e.adminOverrideIds?.length) && (
                        <em className="badge-override">Admin override</em>
                      )}
                    </strong>
                    <small>
                      {e.category} ·{' '}
                      {new Date(e.date).toLocaleDateString('en-US', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </small>
                  </span>
                </div>
                <div>
                  <span className="avatar tiny" style={{ background: payer?.color || '#888' }}>
                    {payer?.initials || '?'}
                  </span>
                  {payer?.name || 'Unknown'}
                </div>
                <div className="mini-stack">
                  {e.splitAmong.map((id) => {
                    const m = trip.members.find((member) => member.id === id)
                    if (!m) return null
                    return (
                      <span className="avatar tiny" key={id} title={m.name} style={{ background: m.color }}>
                        {m.initials}
                      </span>
                    )
                  })}
                </div>
                <strong>{money(e.amount, trip.currency)}</strong>
                <div className="ledger-actions">
                  <button
                    type="button"
                    className="icon-button tiny-btn"
                    disabled={trip.status === 'closed'}
                    onClick={() => onEditExpense(e)}
                    title="Edit expense"
                    aria-label={`Edit ${e.title}`}
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny-btn"
                    disabled={trip.status === 'closed' || !isAdmin}
                    onClick={() => onDeleteExpense(e.id)}
                    title={isAdmin ? 'Delete expense' : 'Only Admin can delete'}
                    aria-label={`Delete ${e.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

/* ---------------- INSIGHTS & END-OF-TRIP SETTLEMENT TAB ---------------- */
function InsightsView({
  trip,
  isAdmin,
  onToggleClose,
  onNotify,
}: {
  trip: Trip
  isAdmin: boolean
  onToggleClose: () => void
  onNotify: (msg: string) => void
}) {
  const total = trip.expenses.reduce((s, e) => s + e.amount, 0)
  const perPersonAvg = trip.members.length ? Math.round(total / trip.members.length) : 0
  const fixedTotal = trip.expenses.filter((e) => e.isFixed).reduce((s, e) => s + e.amount, 0)
  const categories = categoryBreakdown(trip.expenses, CATEGORIES)
  const days = dailySpending(trip.expenses)
  const maxDaily = Math.max(1, ...days.map((d) => d.amount))
  const memberStats = paidAndConsumed(trip.expenses, trip.members)
  const maxMemberVal = Math.max(1, ...memberStats.flatMap((m) => [m.paid, m.consumed]))
  const payments = settlements(trip.expenses, trip.members)

  const copySettlementPlan = async () => {
    const lines = [
      `${trip.name} (${trip.code}) — Final Settlement`,
      `Total spend: ${money(total, trip.currency)} | Per person avg: ${money(perPersonAvg, trip.currency)}`,
      '',
      ...payments.map((p) => {
        const from = trip.members.find((m) => m.id === p.from)?.name || p.from
        const to = trip.members.find((m) => m.id === p.to)?.name || p.to
        return `• ${from} pays ${to}: ${money(p.amount, trip.currency)}`
      }),
    ]
    await navigator.clipboard?.writeText(lines.join('\n'))
    onNotify('Settlement summary copied to clipboard')
  }

  const downloadCsv = () => {
    const header = ['Title', 'Category', 'Date', 'Paid By', 'Split Type', 'Fixed Cost', 'Amount']
    const rows = trip.expenses.map((e) => {
      const payer = trip.members.find((m) => m.id === e.paidBy)?.name || e.paidBy
      return [
        `"${e.title.replaceAll('"', '""')}"`,
        e.category,
        e.date,
        `"${payer}"`,
        e.splitType,
        e.isFixed ? 'Yes' : 'No',
        (e.amount / 100).toFixed(2),
      ].join(',')
    })
    const csv = [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${trip.code.toLowerCase()}-expenses.csv`
    a.click()
    URL.revokeObjectURL(url)
    onNotify('CSV report downloaded')
  }

  const donutGradient =
    total > 0 && categories.length > 0
      ? `conic-gradient(${categories
          .map((item, index) => {
            const start = (categories.slice(0, index).reduce((s, i) => s + i.value, 0) / total) * 100
            const end = (categories.slice(0, index + 1).reduce((s, i) => s + i.value, 0) / total) * 100
            return `${CATEGORY_COLORS[item.category]} ${start}% ${end}%`
          })
          .join(',')})`
      : 'conic-gradient(var(--surface-3) 0% 100%)'

  return (
    <div className="tab-stage insights-stack">
      <section className={`card closure-banner ${trip.status}`}>
        <div>
          <span className="kicker">
            {trip.status === 'closed' ? 'END-OF-TRIP REPORT FINALIZED' : 'LIVE ANALYTICS'}
          </span>
          <h2>
            {trip.status === 'closed'
              ? `${trip.name} is closed & ready to settle`
              : 'Preview live analytics or close trip to finalize'}
          </h2>
          <p>
            Total cost <strong>{money(total, trip.currency)}</strong> · Per-person average{' '}
            <strong>{money(perPersonAvg, trip.currency)}</strong> · Fixed advance costs{' '}
            <strong>{money(fixedTotal, trip.currency)}</strong>
          </p>
        </div>
        <div className="closure-actions">
          <button type="button" className="button secondary" onClick={downloadCsv} disabled={!trip.expenses.length}>
            <Download size={15} /> CSV
          </button>
          <button type="button" className="button secondary" onClick={copySettlementPlan}>
            <Copy size={15} /> Copy plan
          </button>
          <button
            type="button"
            className={`button ${trip.status === 'closed' ? 'secondary' : 'primary'}`}
            onClick={onToggleClose}
            disabled={!isAdmin}
            title={isAdmin ? undefined : 'Only Trip Admin can close or reopen'}
          >
            {trip.status === 'closed' ? <Unlock size={15} /> : <Lock size={15} />}
            {trip.status === 'closed' ? 'Reopen trip' : 'Close trip & settle'}
          </button>
        </div>
      </section>

      <div className="insights-grid">
        <section className="card chart-card">
          <div className="card-head">
            <div>
              <span className="kicker">CATEGORY BREAKDOWN</span>
              <h2>Where the money went</h2>
            </div>
            <strong>{money(total, trip.currency)}</strong>
          </div>
          {categories.length === 0 ? (
            <div className="empty-box">
              <p>Add expenses to see category distribution.</p>
            </div>
          ) : (
            <div className="donut-area">
              <div className="donut" style={{ background: donutGradient }}>
                <div>
                  <span>Total</span>
                  <strong>{money(total, trip.currency)}</strong>
                </div>
              </div>
              <div className="legend">
                {categories.map((item) => (
                  <div key={item.category}>
                    <i style={{ background: CATEGORY_COLORS[item.category] }} />
                    <span>{item.category}</span>
                    <strong>{money(item.value, trip.currency)}</strong>
                    <small>{Math.round((item.value / total) * 100)}%</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="card chart-card">
          <div className="card-head">
            <div>
              <span className="kicker">DAY-WISE TREND</span>
              <h2>Spending by day</h2>
            </div>
            <Activity size={19} />
          </div>
          {days.length === 0 ? (
            <div className="empty-box">
              <p>Add expenses to see day-wise spending trends.</p>
            </div>
          ) : (
            <div className="bar-chart">
              {days.map((d) => (
                <div key={d.isoDate} title={`${d.label}: ${money(d.amount, trip.currency)}`}>
                  <div className="bar" style={{ height: `${Math.max(16, (d.amount / maxDaily) * 155)}px` }}>
                    <span>{money(d.amount, trip.currency)}</span>
                  </div>
                  <small>{d.label}</small>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card paid-consumed-card">
          <div className="card-head">
            <div>
              <span className="kicker">PAID VS. CONSUMED</span>
              <h2>Who paid vs. actual share</h2>
            </div>
            <BarChart3 size={19} />
          </div>
          <div className="paid-consumed-list">
            {memberStats.map((stat) => {
              const member = trip.members.find((m) => m.id === stat.memberId)!
              const paidPct = Math.round((stat.paid / maxMemberVal) * 100)
              const consumedPct = Math.round((stat.consumed / maxMemberVal) * 100)
              return (
                <div className="pc-row" key={member.id}>
                  <div className="pc-person">
                    <span className="avatar tiny" style={{ background: member.color }}>
                      {member.initials}
                    </span>
                    <div>
                      <strong>{member.name}</strong>
                      <small className={stat.net >= 0 ? 'positive' : 'negative'}>
                        Net {stat.net >= 0 ? '+' : '−'}
                        {money(Math.abs(stat.net), trip.currency)}
                      </small>
                    </div>
                  </div>
                  <div className="pc-bars">
                    <div className="pc-bar-line">
                      <span>Paid</span>
                      <div>
                        <i className="paid" style={{ width: `${paidPct}%` }} />
                      </div>
                      <strong>{money(stat.paid, trip.currency)}</strong>
                    </div>
                    <div className="pc-bar-line">
                      <span>Share</span>
                      <div>
                        <i className="consumed" style={{ width: `${consumedPct}%` }} />
                      </div>
                      <strong>{money(stat.consumed, trip.currency)}</strong>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="card settlement-card">
          <div className="card-head">
            <div>
              <span className="kicker">SIMPLIFIED SETTLEMENT PLAN</span>
              <h2>
                {payments.length === 0
                  ? 'Everyone is completely settled!'
                  : `${payments.length} payment${payments.length === 1 ? '' : 's'} to square everything`}
              </h2>
            </div>
            <span className="balanced-pill">
              <Flag size={13} /> Minimized
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="empty-box">
              <Check size={28} />
              <strong>Zero pending transfers</strong>
              <p>Every member’s paid amount equals their consumed share.</p>
            </div>
          ) : (
            <div className="settlements">
              {payments.map((p, index) => {
                const from = trip.members.find((m) => m.id === p.from)
                const to = trip.members.find((m) => m.id === p.to)
                return (
                  <div key={index}>
                    <span className="avatar" style={{ background: from?.color || '#888' }}>
                      {from?.initials || '?'}
                    </span>
                    <strong>{from?.name || p.from}</strong>
                    <span className="pays-arrow">
                      pays <ArrowRight size={13} />
                    </span>
                    <span className="avatar" style={{ background: to?.color || '#888' }}>
                      {to?.initials || '?'}
                    </span>
                    <strong>{to?.name || p.to}</strong>
                    <b>{money(p.amount, trip.currency)}</b>
                  </div>
                )
              })}
            </div>
          )}

          <div className="settlement-note">
            <ShieldCheck size={20} />
            <p>
              <strong>Deterministic and exact.</strong> Settlements use integer minor-unit arithmetic,
              largest-remainder rounding, and greedy creditor/debtor matching (eliminating circular debt).
              AI never calculates money.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
