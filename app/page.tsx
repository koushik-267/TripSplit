'use client'

import { Suspense, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check } from 'lucide-react'
import AuthModal from '@/components/AuthModal'
import LandingView from '@/components/LandingView'
import { JoinTripModal } from '@/components/TripModals'
import { useWorkspace } from '@/components/WorkspaceProvider'

function HomeContent() {
  const searchParams = useSearchParams()
  const {
    profile,
    dark,
    toggleDark,
    enterDemoTrip,
    handleDemoSignIn,
    handleJoinTrip,
    authOpen,
    setAuthOpen,
    joinTripOpen,
    setJoinTripOpen,
    joinCodePrefill,
    setJoinCodePrefill,
    toast,
  } = useWorkspace()

  useEffect(() => {
    const join = searchParams.get('join')
    if (join) {
      setJoinCodePrefill(join)
      setJoinTripOpen(true)
    }
  }, [searchParams, setJoinCodePrefill, setJoinTripOpen])

  return (
    <>
      <LandingView
        profile={profile}
        dark={dark}
        onToggleTheme={toggleDark}
        onEnterDemo={enterDemoTrip}
        onOpenEmailAuth={() => setAuthOpen(true)}
        onOpenJoin={() => {
          setJoinCodePrefill('')
          setJoinTripOpen(true)
        }}
      />

      {authOpen && (
        <AuthModal onClose={() => setAuthOpen(false)} onDemoSignIn={handleDemoSignIn} redirectNext="/overview" />
      )}

      {joinTripOpen && (
        <JoinTripModal
          initialCode={joinCodePrefill}
          defaultName={profile?.name || ''}
          onClose={() => setJoinTripOpen(false)}
          onJoin={handleJoinTrip}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
    </>
  )
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  )
}
