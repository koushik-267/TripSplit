'use client'

import { FormEvent, useState } from 'react'
import { Check, Globe, LoaderCircle, LogOut, MapPin, Shield, Sparkles, User, X } from 'lucide-react'
import { makeInitials } from '@/lib/finance'
import type { Trip, UserProfile } from '@/lib/types'

const COLOR_OPTIONS = ['#F26A4F', '#7B61FF', '#13A779', '#E0A12D', '#EC6F9E', '#2D8CE0', '#0EA5E9']
const CURRENCY_OPTIONS = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'SGD', 'AED', 'JPY']

type ProfileModalProps = {
  profile: UserProfile
  trips: Trip[]
  activeTripId: string
  onSelectTrip: (tripId: string) => void
  onSaveProfile: (updated: UserProfile) => Promise<void>
  onSignOut: () => Promise<void>
  onClose: () => void
}

export default function ProfileModal({
  profile,
  trips,
  activeTripId,
  onSelectTrip,
  onSaveProfile,
  onSignOut,
  onClose,
}: ProfileModalProps) {
  const [name, setName] = useState(profile.name)
  const [color, setColor] = useState(profile.color)
  const [currency, setCurrency] = useState(profile.preferredCurrency || 'INR')
  const [travelStyle, setTravelStyle] = useState(profile.travelStyle || 'Culture, local food & scenic viewpoints')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      await onSaveProfile({
        ...profile,
        name: name.trim(),
        initials: makeInitials(name.trim()),
        color,
        preferredCurrency: currency,
        travelStyle: travelStyle.trim(),
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="User Profile">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close profile" />
      <form className="modal profile-modal" onSubmit={handleSubmit}>
        <div className="modal-head">
          <div>
            <span className="kicker">USER PROFILE</span>
            <h2>Your traveler identity</h2>
            <p>Synced across your trips, expenses, and AI route ideas.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="profile-hero">
          {profile.avatarUrl ? (
            <img src={profile.avatarUrl} alt={profile.name} className="profile-hero-img" />
          ) : (
            <div className="avatar large" style={{ background: color }}>
              {makeInitials(name || profile.name)}
            </div>
          )}
          <div className="profile-hero-meta">
            <strong>{name || profile.name}</strong>
            <span>{profile.email || 'Guest / Demo session'}</span>
            <span className="provider-badge">
              <Shield size={12} />
              {profile.provider === 'google'
                ? 'Google OAuth'
                : profile.provider === 'github'
                  ? 'GitHub OAuth'
                  : profile.provider === 'email'
                    ? 'Email Auth'
                    : 'Demo Profile'}
            </span>
          </div>
        </div>

        <label>
          Display name
          <div className="input-with-icon">
            <User size={16} />
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Your display name" />
          </div>
        </label>

        <div className="form-row">
          <label>
            Preferred currency
            <div className="input-with-icon">
              <Globe size={16} />
              <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label>
            Badge color
            <div className="color-swatches">
              {COLOR_OPTIONS.map((c) => (
                <button
                  type="button"
                  key={c}
                  className={`swatch ${color === c ? 'active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                >
                  {color === c && <Check size={12} />}
                </button>
              ))}
            </div>
          </label>
        </div>

        <label>
          Travel interests (used for Gemini stop ideas)
          <div className="input-with-icon">
            <Sparkles size={16} />
            <input
              value={travelStyle}
              onChange={(e) => setTravelStyle(e.target.value)}
              placeholder="e.g. street food, architecture, nature hikes"
            />
          </div>
        </label>

        {trips.length > 0 && (
          <div className="profile-trips">
            <span className="kicker">YOUR WORKSPACE TRIPS ({trips.length})</span>
            <div className="profile-trip-list">
              {trips.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={`profile-trip-item ${t.id === activeTripId ? 'active' : ''}`}
                  onClick={() => {
                    onSelectTrip(t.id)
                    onClose()
                  }}
                >
                  <MapPin size={14} />
                  <div>
                    <strong>{t.name}</strong>
                    <small>
                      {t.code} · {t.members.length} members · {t.status}
                    </small>
                  </div>
                  {t.id === activeTripId && <span className="pill-mini">Active</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="modal-actions split-actions">
          <button
            type="button"
            className="button danger-ghost"
            onClick={async () => {
              await onSignOut()
              onClose()
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
          <div className="action-pair">
            <button type="button" className="button secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={saving || !name.trim()}>
              {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
