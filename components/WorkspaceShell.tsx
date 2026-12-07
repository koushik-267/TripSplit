'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Home,
  LogIn,
  Menu,
  Moon,
  Plus,
  ReceiptText,
  Route,
  Sun,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react'
import AuthModal from './AuthModal'
import ProfileModal from './ProfileModal'
import { CreateTripModal, ExpenseModal, JoinTripModal, MembersModal, StopModal } from './TripModals'
import { useWorkspace } from './WorkspaceProvider'

const NAV_ROUTES = [
  { href: '/overview', label: 'Overview', icon: Home },
  { href: '/route', label: 'Route', icon: Route },
  { href: '/expenses', label: 'Expenses', icon: ReceiptText },
  { href: '/insights', label: 'Insights', icon: TrendingUp },
]

export default function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [menuOpen, setMenuOpen] = useState(false)
  const [tripSwitcherOpen, setTripSwitcherOpen] = useState(false)

  const {
    profile,
    dark,
    toggleDark,
    trips,
    trip,
    activeMember,
    isAdmin,
    isDemoTrip,
    syncState,
    toast,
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
    handleSaveStop,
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
    openExpenseModal,
    closeExpenseModal,
    stopModalOpen,
    editingStop,
    closeStopModal,
  } = useWorkspace()

  const querySuffix = searchParams.get('demo') === '1' ? '?demo=1' : ''
  const greetingName = profile?.name?.split(' ')[0] || activeMember?.name?.split(' ')[0] || 'Traveler'

  const headingMeta = pathname.startsWith('/route')
    ? { title: 'Route', subtitle: 'Edit stops, reorder legs, and adjust travel modes.' }
    : pathname.startsWith('/expenses')
      ? { title: 'Expenses', subtitle: 'Shared expenses with date-aware participation.' }
      : pathname.startsWith('/insights')
        ? {
            title: trip?.status === 'closed' ? 'Final settlement' : 'Insights & settlement',
            subtitle: 'Spending breakdown, paid vs. consumed, and minimal transfers.',
          }
        : {
            title: `Hey ${greetingName}`,
            subtitle: trip
              ? `${trip.route[0]?.name || 'Origin'} → ${trip.route.at(-1)?.name || 'Destination'} · ${trip.dates}`
              : 'Your collaborative trip workspace.',
          }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <Link href="/" className="brand">
          <div className="brand-mark">
            <Route size={20} />
          </div>
          <span>TripSplit</span>
        </Link>

        <nav className="nav-list" aria-label="Primary">
          {NAV_ROUTES.map((item) => {
            const active = pathname === item.href
            return (
              <Link
                key={item.href}
                href={`${item.href}${querySuffix}`}
                className={active ? 'active' : ''}
                aria-disabled={!trip}
                onClick={() => setMenuOpen(false)}
              >
                <item.icon size={18} />
                <span>{item.label}</span>
                {item.href === '/insights' && trip?.status === 'closed' && <span className="nav-badge">Final</span>}
              </Link>
            )
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="trip-switcher-wrap">
            <button
              type="button"
              className="trip-mini"
              onClick={() => setTripSwitcherOpen((v) => !v)}
              aria-expanded={tripSwitcherOpen}
            >
              <div className="trip-mini-icon">{trip ? trip.code.slice(0, 2) : '+'}</div>
              <div>
                <strong>{trip ? trip.name : 'No active trip'}</strong>
                <span>{trip ? `${trip.dates} · ${trip.currency}` : 'Create or join a trip'}</span>
              </div>
              <ChevronDown size={16} />
            </button>

            {tripSwitcherOpen && (
              <div className="trip-dropdown">
                {trips.length > 0 && (
                  <div className="trip-dropdown-list">
                    {trips.map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        className={t.id === trip?.id ? 'active' : ''}
                        onClick={() => {
                          setTripSwitcherOpen(false)
                          selectTrip(t.id)
                        }}
                      >
                        <span>{t.name}</span>
                        <small>{t.code}</small>
                      </button>
                    ))}
                  </div>
                )}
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
                <small>{profile.provider === 'demo' ? 'Guest profile' : `${profile.provider || 'OAuth'} account`}</small>
              </span>
              <ChevronDown size={15} />
            </button>
          ) : (
            <button type="button" className="profile signin-cta" onClick={() => setAuthOpen(true)}>
              <span className="avatar" style={{ background: 'var(--coral)' }}>
                <LogIn size={15} />
              </span>
              <span>
                <strong>Sign in</strong>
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
              <strong>{trip ? trip.name : 'Workspace'}</strong>
              {trip && (
                <span className={`trip-status-chip ${trip.status}`}>
                  {trip.status === 'closed' ? 'Closed' : 'Active'}
                </span>
              )}
            </div>
          </div>

          <div className="top-actions">
            <span className={`sync ${syncState}`}>
              <span />
              {syncState === 'loading'
                ? 'Loading'
                : syncState === 'saving'
                  ? 'Saving'
                  : syncState === 'synced'
                    ? 'Synced'
                    : 'Local'}
            </span>

            <button
              type="button"
              className="icon-button theme-toggle"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {trip && (
              <>
                <button type="button" className="button ghost invite-button" onClick={copyInvite}>
                  <Users size={16} /> Invite
                </button>
                <button
                  type="button"
                  className="button primary add-top"
                  disabled={trip.status === 'closed'}
                  onClick={() => openExpenseModal(null)}
                >
                  <Plus size={18} />
                  <span>Add expense</span>
                </button>
              </>
            )}
          </div>
        </header>

        <section className="content" key={`${trip?.id || 'empty'}-${pathname}`}>
          {!trip ? (
            <div className="empty-workspace card">
              <div className="next-icon">
                <Compass size={26} />
              </div>
              <h1>Welcome, {greetingName}</h1>
              <p>You have no trips yet. Create a new trip or join one using an invite code.</p>
              <div className="empty-workspace-actions">
                <button type="button" className="button primary" onClick={() => setCreateTripOpen(true)}>
                  <Plus size={16} /> Create a trip
                </button>
                <button type="button" className="button secondary" onClick={() => setJoinTripOpen(true)}>
                  <UserPlus size={16} /> Join with code
                </button>
                <button type="button" className="button ghost" onClick={enterDemoTrip}>
                  <Compass size={16} /> Evaluator Demo Trip
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="page-heading animate-in">
                <div>
                  <div className={`eyebrow ${trip.status === 'closed' ? 'closed' : ''}`}>
                    <span className="status-dot" />
                    {isDemoTrip ? 'DEMO TRIP · ' : ''}
                    {trip.status === 'closed' ? 'CLOSED' : 'LIVE'} · {trip.code} · {trip.currency}
                  </div>
                  <h1>{headingMeta.title}</h1>
                  <p>{headingMeta.subtitle}</p>
                </div>

                <div className="heading-right">
                  {isDemoTrip && (
                    <label className="demo-member-pill" title="Switch perspective for testing roles & late joiner">
                      <span>Viewing as</span>
                      <select value={activeMember?.id || ''} onChange={(e) => setActingMemberId(e.target.value)}>
                        {trip.members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name.split(' ')[0]} ({m.role})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="member-stack">
                    {trip.members.map((member) => (
                      <button
                        type="button"
                        key={member.id}
                        className={`avatar-btn ${member.leftAt ? 'is-left' : ''}`}
                        title={`${member.name} (${member.role})`}
                        onClick={() => setMembersOpen(true)}
                      >
                        <span className="avatar" style={{ background: member.color }}>
                          {member.initials}
                        </span>
                      </button>
                    ))}
                    <button type="button" className="manage-members-pill" onClick={() => setMembersOpen(true)}>
                      <Users size={13} />
                      <span>Group</span>
                    </button>
                  </div>
                </div>
              </div>

              {children}
            </>
          )}
        </section>
      </main>

      {trip && (
        <nav className="mobile-nav" aria-label="Mobile Navigation">
          {NAV_ROUTES.map((item) => (
            <Link
              key={item.href}
              href={`${item.href}${querySuffix}`}
              className={pathname === item.href ? 'active' : ''}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      )}

      {authOpen && (
        <AuthModal
          onClose={() => setAuthOpen(false)}
          onDemoSignIn={handleDemoSignIn}
          redirectNext={pathname || '/overview'}
        />
      )}

      {profileOpen && profile && (
        <ProfileModal
          profile={profile}
          trips={trips}
          activeTripId={trip?.id || ''}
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

      {trip && membersOpen && (
        <MembersModal
          trip={trip}
          isAdmin={isAdmin}
          currentMemberId={activeMember?.id || ''}
          onClose={() => setMembersOpen(false)}
          onUpdateMembers={(members, msg) => persist({ ...trip, members }, msg)}
          onCopyInvite={copyInvite}
        />
      )}

      {trip && expenseModalOpen && (
        <ExpenseModal
          trip={trip}
          currentMemberId={activeMember?.id || trip.members[0]?.id || ''}
          isAdmin={isAdmin}
          editingExpense={editingExpense}
          onClose={closeExpenseModal}
          onSave={handleSaveExpense}
        />
      )}

      {trip && stopModalOpen && (
        <StopModal
          trip={trip}
          editingStop={editingStop}
          onClose={closeStopModal}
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
