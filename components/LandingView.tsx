'use client'

import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Chrome,
  Compass,
  Github,
  LoaderCircle,
  Moon,
  Route,
  Sparkles,
  Sun,
  UserPlus,
} from 'lucide-react'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
import type { UserProfile } from '@/lib/types'

type LandingViewProps = {
  profile?: UserProfile | null
  dark: boolean
  onToggleTheme: () => void
  onEnterDemo: () => void
  onOpenEmailAuth: () => void
  onOpenJoin: () => void
}

export default function LandingView({
  profile,
  dark,
  onToggleTheme,
  onEnterDemo,
  onOpenEmailAuth,
  onOpenJoin,
}: LandingViewProps) {
  const supabase = getSupabaseBrowserClient()
  const [loading, setLoading] = useState<'google' | 'github' | null>(null)
  const [error, setError] = useState('')

  const startOAuth = async (provider: 'google' | 'github') => {
    setError('')
    if (!supabase) {
      setError('Add NEXT_PUBLIC_SUPABASE_URL & ANON_KEY to .env.local to activate OAuth, or try the evaluator demo below.')
      return
    }
    setLoading(provider)
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${siteUrl}/auth/callback?next=/overview` },
    })
    if (authError) {
      setError(authError.message)
      setLoading(null)
    }
  }

  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <div className="brand-inline">
          <div className="brand-mark">
            <Route size={19} />
          </div>
          <span>TripSplit</span>
        </div>

        <div className="landing-nav-actions">
          <button
            type="button"
            className="icon-button"
            onClick={onToggleTheme}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button type="button" className="button ghost" onClick={onOpenJoin}>
            <UserPlus size={15} /> Join trip
          </button>
          {profile ? (
            <Link href="/overview" className="button primary">
              Open workspace <ArrowRight size={15} />
            </Link>
          ) : (
            <button type="button" className="button primary" onClick={onOpenEmailAuth}>
              Sign in
            </button>
          )}
        </div>
      </header>

      <main className="landing-main">
        <div className="landing-hero">
          <span className="landing-pill">
            <Sparkles size={13} /> Collaborative Group Trip Planner
          </span>
          <h1>Plan multi-stop trips together. Settle in one tap.</h1>
          <p>
            Build shared routes with live maps, split costs fairly when friends join late or leave early,
            and simplify final settlements automatically.
          </p>

          <div className="landing-cta-card">
            {profile ? (
              <div className="landing-signed-in">
                <p>
                  Signed in as <strong>{profile.name}</strong>
                </p>
                <Link href="/overview" className="button primary full">
                  Continue to your trips <ArrowRight size={16} />
                </Link>
              </div>
            ) : (
              <>
                <div className="landing-oauth-row">
                  <button
                    type="button"
                    className="oauth-btn"
                    onClick={() => startOAuth('google')}
                    disabled={loading !== null}
                  >
                    {loading === 'google' ? <LoaderCircle size={18} className="spin" /> : <Chrome size={18} />}
                    <span>Continue with Google</span>
                  </button>
                  <button
                    type="button"
                    className="oauth-btn"
                    onClick={() => startOAuth('github')}
                    disabled={loading !== null}
                  >
                    {loading === 'github' ? <LoaderCircle size={18} className="spin" /> : <Github size={18} />}
                    <span>Continue with GitHub</span>
                  </button>
                </div>

                {error && <div className="form-alert error">{error}</div>}
              </>
            )}

            <div className="landing-secondary-links">
              {!profile && (
                <>
                  <button type="button" className="text-button" onClick={onOpenEmailAuth}>
                    Use email or guest profile
                  </button>
                  <span>·</span>
                </>
              )}
              <button type="button" className="text-button" onClick={onEnterDemo}>
                <Compass size={14} /> Evaluator Demo: Sample Rajasthan Trip <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="landing-highlights">
            <div>
              <CheckCircle2 size={16} />
              <span>Multi-stop routes & mode transit estimates</span>
            </div>
            <div>
              <CheckCircle2 size={16} />
              <span>Late-joiner & exact split protection</span>
            </div>
            <div>
              <CheckCircle2 size={16} />
              <span>Deterministic debt simplification</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
