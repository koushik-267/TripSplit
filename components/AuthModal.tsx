'use client'

import { FormEvent, useState } from 'react'
import { ArrowRight, Check, Chrome, Github, LoaderCircle, Mail, ShieldCheck, Sparkles, X } from 'lucide-react'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

type AuthModalProps = {
  onClose: () => void
  onDemoSignIn: (name: string) => void
  redirectNext?: string
}

export default function AuthModal({ onClose, onDemoSignIn, redirectNext = '/' }: AuthModalProps) {
  const supabase = getSupabaseBrowserClient()
  const [email, setEmail] = useState('')
  const [demoName, setDemoName] = useState('')
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'github' | 'email' | null>(null)
  const [sentMagicLink, setSentMagicLink] = useState(false)
  const [error, setError] = useState('')

  const startOAuth = async (provider: 'google' | 'github') => {
    setError('')
    if (!supabase) {
      setError('Supabase keys are not configured in .env.local yet. Use Demo Profile below or add your Supabase URL & Anon Key.')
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
    if (!email.trim()) return
    if (!supabase) {
      setError('Supabase Auth is not configured yet. Use Quick Demo Profile below.')
      return
    }
    setLoadingProvider('email')
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(redirectNext)}` },
    })
    setLoadingProvider(null)
    if (otpError) {
      setError(otpError.message)
    } else {
      setSentMagicLink(true)
    }
  }

  const handleDemoSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!demoName.trim()) return
    onDemoSignIn(demoName.trim())
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Sign in to TripSplit">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close sign in" />
      <div className="modal auth-modal">
        <div className="modal-head">
          <div>
            <span className="kicker">ACCOUNT & SYNC</span>
            <h2>Sign in to TripSplit</h2>
            <p>Collaborate across devices, create trips, and save your travel profile.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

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

        <div className="divider-label">
          <span>or sign in via email magic link</span>
        </div>

        {sentMagicLink ? (
          <div className="auth-success">
            <Check size={18} />
            <div>
              <strong>Check your inbox</strong>
              <p>We sent a one-click sign-in link to {email}.</p>
            </div>
          </div>
        ) : (
          <form className="inline-auth-form" onSubmit={sendMagicLink}>
            <div className="input-with-icon">
              <Mail size={16} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <button type="submit" className="button secondary" disabled={loadingProvider !== null || !email.trim()}>
              {loadingProvider === 'email' ? <LoaderCircle size={16} className="spin" /> : 'Send link'}
            </button>
          </form>
        )}

        {error && <div className="form-alert error">{error}</div>}

        <div className="demo-signin-box">
          <div className="demo-signin-head">
            <Sparkles size={15} />
            <strong>Instant Evaluator / Guest Profile</strong>
          </div>
          <p>Testing locally or evaluating without OAuth? Enter a name to collaborate immediately.</p>
          <form className="inline-auth-form" onSubmit={handleDemoSubmit}>
            <input
              type="text"
              value={demoName}
              onChange={(e) => setDemoName(e.target.value)}
              placeholder="Your name (e.g. Priya Verma)"
            />
            <button type="submit" className="button primary" disabled={!demoName.trim()}>
              Continue
            </button>
          </form>
        </div>

        <div className="auth-footnote">
          <ShieldCheck size={15} />
          <span>OAuth powered by Supabase Auth. Money calculations remain 100% deterministic.</span>
        </div>
      </div>
    </div>
  )
}
