'use client'

import { FormEvent, useState } from 'react'
import { ArrowRight, Check, Chrome, Github, LoaderCircle, Mail, X } from 'lucide-react'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

type AuthModalProps = {
  onClose: () => void
  onDemoSignIn: (name: string) => void
  redirectNext?: string
}

export default function AuthModal({ onClose, onDemoSignIn, redirectNext = '/' }: AuthModalProps) {
  const supabase = getSupabaseBrowserClient()
  const [mode, setMode] = useState<'oauth' | 'email' | 'guest'>('oauth')
  const [email, setEmail] = useState('')
  const [guestName, setGuestName] = useState('')
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'github' | 'email' | null>(null)
  const [sentMagicLink, setSentMagicLink] = useState(false)
  const [error, setError] = useState('')

  const startOAuth = async (provider: 'google' | 'github') => {
    setError('')
    if (!supabase) {
      setError('Supabase keys are not configured in .env.local yet.')
      return
    }
    setLoadingProvider(provider)
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin
    const redirectTo = `${siteUrl}/auth/callback?next=${encodeURIComponent(redirectNext)}`
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    })
    if (authError) {
      setError(authError.message)
      setLoadingProvider(null)
    }
  }

  const sendMagicLink = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!email.trim() || !supabase) {
      setError('Configure Supabase keys in .env.local or use Guest mode.')
      return
    }
    setLoadingProvider('email')
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(redirectNext)}` },
    })
    setLoadingProvider(null)
    if (otpError) setError(otpError.message)
    else setSentMagicLink(true)
  }

  const submitGuest = (e: FormEvent) => {
    e.preventDefault()
    if (!guestName.trim()) return
    onDemoSignIn(guestName.trim())
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Sign in">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close sign in" />
      <div className="modal auth-modal compact-modal">
        <div className="modal-head">
          <div>
            <span className="kicker">SIGN IN</span>
            <h2>Welcome to TripSplit</h2>
            <p>Sync trips across devices and save your traveler profile.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="segmented-tabs">
          <button type="button" className={mode === 'oauth' ? 'active' : ''} onClick={() => setMode('oauth')}>
            OAuth
          </button>
          <button type="button" className={mode === 'email' ? 'active' : ''} onClick={() => setMode('email')}>
            Email
          </button>
          <button type="button" className={mode === 'guest' ? 'active' : ''} onClick={() => setMode('guest')}>
            Guest
          </button>
        </div>

        {mode === 'oauth' && (
          <div className="oauth-stack">
            <button
              type="button"
              className="oauth-btn"
              onClick={() => startOAuth('google')}
              disabled={loadingProvider !== null}
            >
              {loadingProvider === 'google' ? <LoaderCircle size={18} className="spin" /> : <Chrome size={18} />}
              <span>Continue with Google</span>
              <ArrowRight size={15} className="oauth-arrow" />
            </button>
            <button
              type="button"
              className="oauth-btn"
              onClick={() => startOAuth('github')}
              disabled={loadingProvider !== null}
            >
              {loadingProvider === 'github' ? <LoaderCircle size={18} className="spin" /> : <Github size={18} />}
              <span>Continue with GitHub</span>
              <ArrowRight size={15} className="oauth-arrow" />
            </button>
          </div>
        )}

        {mode === 'email' && (
          sentMagicLink ? (
            <div className="auth-success">
              <Check size={18} />
              <div>
                <strong>Check your inbox</strong>
                <p>One-click sign-in link sent to {email}.</p>
              </div>
            </div>
          ) : (
            <form className="modal-stack-form" onSubmit={sendMagicLink}>
              <label>
                Email address
                <div className="input-with-icon">
                  <Mail size={16} />
                  <input
                    type="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
              </label>
              <button type="submit" className="button primary full" disabled={loadingProvider !== null}>
                {loadingProvider === 'email' ? <LoaderCircle size={16} className="spin" /> : 'Send magic link'}
              </button>
            </form>
          )
        )}

        {mode === 'guest' && (
          <form className="modal-stack-form" onSubmit={submitGuest}>
            <label>
              Your name
              <input
                autoFocus
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="e.g. Priya Verma"
                required
              />
            </label>
            <button type="submit" className="button primary full" disabled={!guestName.trim()}>
              Continue as guest <ArrowRight size={15} />
            </button>
          </form>
        )}

        {error && <div className="form-alert error">{error}</div>}
      </div>
    </div>
  )
}
