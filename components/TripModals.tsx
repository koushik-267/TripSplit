'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Bike,
  Bus,
  Calendar,
  Car,
  Check,
  Clock,
  Copy,
  Crown,
  Footprints,
  LoaderCircle,
  MapPin,
  Pin,
  Plane,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  TrainFront,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { geocodeStopQuery } from '@/lib/api'
import {
  currencySymbols,
  eligibleMembers,
  isMemberEligibleOnDate,
  makeInitials,
  money,
  pickMemberColor,
  validateExactSplit,
} from '@/lib/finance'
import type { Category, Expense, Member, Stop, TravelMode, Trip } from '@/lib/types'

const CATEGORIES: Category[] = ['Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other']
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'SGD', 'AED', 'JPY']
const TRAVEL_MODES: { value: TravelMode; label: string; icon: typeof Car }[] = [
  { value: 'train', label: 'Train', icon: TrainFront },
  { value: 'cab', label: 'Car / Cab', icon: Car },
  { value: 'bus', label: 'Bus', icon: Bus },
  { value: 'flight', label: 'Flight', icon: Plane },
  { value: 'bike', label: 'Bike', icon: Bike },
  { value: 'walk', label: 'Walking', icon: Footprints },
]

function toLocalDateTimeInput(iso?: string): string {
  const date = iso ? new Date(iso) : new Date()
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 16)
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60000)
  return local.toISOString().slice(0, 16)
}

function formatStopDisplayDate(localDateTime: string): string {
  const d = new Date(localDateTime)
  if (Number.isNaN(d.getTime())) return localDateTime
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const timePart = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${datePart} · ${timePart}`
}

/* ---------------- CREATE TRIP MODAL ---------------- */
export function CreateTripModal({
  defaultName,
  defaultCurrency,
  onClose,
  onCreate,
}: {
  defaultName: string
  defaultCurrency: string
  onClose: () => void
  onCreate: (payload: {
    name: string
    origin: string
    destination: string
    startDate: string
    endDate: string
    currency: string
    creatorName: string
    mode: TravelMode
  }) => Promise<void>
}) {
  const today = new Date().toISOString().slice(0, 10)
  const fiveDaysLater = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10)
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(fiveDaysLater)
  const [currency, setCurrency] = useState(defaultCurrency || 'INR')
  const [creatorName, setCreatorName] = useState(defaultName || 'Trip Admin')
  const [mode, setMode] = useState<TravelMode>('train')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !origin.trim() || !destination.trim()) return
    setError('')
    setSaving(true)
    try {
      await onCreate({
        name: name.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        startDate,
        endDate: endDate >= startDate ? endDate : startDate,
        currency,
        creatorName: creatorName.trim() || 'Trip Admin',
        mode,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create trip')
      setSaving(false)
    }
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Create new trip">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">NEW COLLABORATIVE TRIP</span>
            <h2>Plan a new trip</h2>
            <p>Set your origin, destination, dates, and base currency.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <label>
          Trip name
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Himachal Backpackers or Goa Weekend"
            required
          />
        </label>

        <div className="form-row">
          <label>
            Origin city
            <input
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="e.g. Bengaluru"
              required
            />
          </label>
          <label>
            Destination city
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Coorg"
              required
            />
          </label>
        </div>

        <div className="form-row">
          <label>
            Start date
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </label>
          <label>
            End date
            <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
          </label>
        </div>

        <div className="form-row">
          <label>
            Base currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} ({currencySymbols[c] || c})
                </option>
              ))}
            </select>
          </label>
          <label>
            Your name (Trip Admin)
            <input
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="Your name"
              required
            />
          </label>
        </div>

        <label>
          Initial travel mode
          <div className="mode-picker">
            {TRAVEL_MODES.map((m) => (
              <button
                type="button"
                key={m.value}
                className={mode === m.value ? 'selected' : ''}
                onClick={() => setMode(m.value)}
              >
                <m.icon size={14} />
                {m.label}
              </button>
            ))}
          </div>
        </label>

        {error && <div className="form-alert error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
            {saving ? 'Creating…' : 'Create trip'}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------- JOIN TRIP MODAL ---------------- */
export function JoinTripModal({
  initialCode = '',
  defaultName = '',
  onClose,
  onJoin,
}: {
  initialCode?: string
  defaultName?: string
  onClose: () => void
  onJoin: (payload: { code: string; name: string; joinedAt: string }) => Promise<void>
}) {
  const [code, setCode] = useState(initialCode)
  const [name, setName] = useState(defaultName)
  const [joinedAt, setJoinedAt] = useState(toLocalDateTimeInput())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const parseCode = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed.includes('join=')) {
      try {
        const u = new URL(trimmed)
        return u.searchParams.get('join') || trimmed
      } catch {
        const match = trimmed.match(/join=([^&]+)/)
        return match?.[1] || trimmed
      }
    }
    return trimmed
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const cleanCode = parseCode(code)
    if (!cleanCode || !name.trim()) return
    setError('')
    setSaving(true)
    try {
      await onJoin({
        code: cleanCode,
        name: name.trim(),
        joinedAt: new Date(joinedAt).toISOString(),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join trip')
      setSaving(false)
    }
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Join a trip">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">COLLABORATE</span>
            <h2>Join an ongoing trip</h2>
            <p>Your join timestamp is recorded so earlier expenses aren’t charged to you.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <label>
          Invite code or shareable link
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. RAJ-724 or paste invite URL"
            required
          />
        </label>

        <label>
          Your display name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Neha Joshi"
            required
          />
        </label>

        <label>
          Join date & time
          <input
            type="datetime-local"
            value={joinedAt}
            onChange={(e) => setJoinedAt(e.target.value)}
            required
          />
          <small className="field-hint">
            Expenses dated before this time are excluded from your split unless a Trip Admin includes you.
          </small>
        </label>

        {error && <div className="form-alert error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <UserPlus size={16} />}
            {saving ? 'Joining…' : 'Join trip'}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------- STOP ADD / EDIT MODAL ---------------- */
export function StopModal({
  trip,
  editingStop,
  onClose,
  onSave,
}: {
  trip: Trip
  editingStop?: Stop | null
  onClose: () => void
  onSave: (stop: Stop, insertIndex?: number) => Promise<void>
}) {
  const [name, setName] = useState(editingStop?.name || '')
  const [state, setState] = useState(editingStop?.state || '')
  const [coordinates, setCoordinates] = useState<[number, number]>(
    editingStop?.coordinates || [75.7873, 26.9124],
  )
  const [arrivalAt, setArrivalAt] = useState(
    editingStop?.arrivalAt || toLocalDateTimeInput(),
  )
  const [duration, setDuration] = useState(editingStop?.duration || '1 night')
  const [mode, setMode] = useState<TravelMode>(editingStop?.mode || 'cab')
  const [notes, setNotes] = useState(editingStop?.notes || '')
  const [insertIndex, setInsertIndex] = useState<number>(Math.max(1, trip.route.length - 1))
  const [searching, setSearching] = useState(false)
  const [geoResults, setGeoResults] = useState<Array<{ name: string; state: string; coordinates: [number, number] }>>([])
  const [saving, setSaving] = useState(false)

  const handleGeocode = async () => {
    if (!name.trim()) return
    setSearching(true)
    try {
      const results = await geocodeStopQuery(name.trim())
      setGeoResults(results)
      if (results[0]) {
        setName(results[0].name)
        setState(results[0].state)
        setCoordinates(results[0].coordinates)
      }
    } finally {
      setSearching(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    let finalCoords = coordinates
    let finalState = state.trim() || 'India'
    if (!editingStop && geoResults.length === 0) {
      const quick = await geocodeStopQuery(name.trim())
      if (quick[0]) {
        finalCoords = quick[0].coordinates
        if (!state.trim()) finalState = quick[0].state
      }
    }

    const stop: Stop = {
      id: editingStop?.id || `stop-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      state: finalState,
      coordinates: finalCoords,
      arrivalAt,
      date: formatStopDisplayDate(arrivalAt),
      duration: duration.trim() || 'Stopover',
      mode,
      notes: notes.trim(),
    }
    await onSave(stop, editingStop ? undefined : insertIndex)
    onClose()
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={editingStop ? 'Edit stop' : 'Add stop'}>
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">MULTI-STOP ROUTE</span>
            <h2>{editingStop ? `Edit ${editingStop.name}` : 'Add a stop to route'}</h2>
            <p>Stops plot automatically on the shared map using free OpenStreetMap geocoding.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <label>
          Place / City name
          <div className="inline-auth-form">
            <div className="input-with-icon">
              <MapPin size={16} />
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Jodhpur, Manali, or Rishikesh"
                required
              />
            </div>
            <button type="button" className="button secondary" onClick={handleGeocode} disabled={searching || !name.trim()}>
              {searching ? <LoaderCircle size={15} className="spin" /> : <Search size={15} />}
              Locate
            </button>
          </div>
        </label>

        {geoResults.length > 0 && (
          <div className="geo-chips">
            {geoResults.slice(0, 3).map((g, i) => (
              <button
                type="button"
                key={`${g.name}-${i}`}
                className="geo-chip"
                onClick={() => {
                  setName(g.name)
                  setState(g.state)
                  setCoordinates(g.coordinates)
                }}
              >
                <MapPin size={12} /> {g.name}, {g.state}
              </button>
            ))}
          </div>
        )}

        <div className="form-row">
          <label>
            State / Region
            <input value={state} onChange={(e) => setState(e.target.value)} placeholder="e.g. Rajasthan" />
          </label>
          <label>
            Duration of stay
            <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="e.g. 2 nights or 3 hours" />
          </label>
        </div>

        <div className="form-row">
          <label>
            Planned arrival date & time
            <input type="datetime-local" value={arrivalAt} onChange={(e) => setArrivalAt(e.target.value)} required />
          </label>
          {!editingStop ? (
            <label>
              Insert position in route
              <select value={insertIndex} onChange={(e) => setInsertIndex(Number(e.target.value))}>
                <option value={0}>At start (new origin)</option>
                {trip.route.map((s, idx) => (
                  <option key={s.id} value={idx + 1}>
                    After #{idx + 1} {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Coordinates (Lng, Lat)
              <input
                value={`${coordinates[0].toFixed(3)}, ${coordinates[1].toFixed(3)}`}
                readOnly
                title="Click Locate above to refresh coordinates"
              />
            </label>
          )}
        </div>

        <label>
          Travel mode to next stop
          <div className="mode-picker">
            {TRAVEL_MODES.map((m) => (
              <button
                type="button"
                key={m.value}
                className={mode === m.value ? 'selected' : ''}
                onClick={() => setMode(m.value)}
              >
                <m.icon size={14} />
                {m.label}
              </button>
            ))}
          </div>
        </label>

        <label>
          Notes (train/flight info, meeting point, hotel)
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Check in near lakeside & rent scooters"
          />
        </label>

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
            {saving ? 'Saving…' : editingStop ? 'Update stop' : 'Add stop'}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------- EXPENSE ADD / EDIT MODAL ---------------- */
export function ExpenseModal({
  trip,
  currentMemberId,
  isAdmin,
  editingExpense,
  onClose,
  onSave,
}: {
  trip: Trip
  currentMemberId: string
  isAdmin: boolean
  editingExpense?: Expense | null
  onClose: () => void
  onSave: (expense: Expense) => Promise<void>
}) {
  const symbol = currencySymbols[trip.currency] || trip.currency
  const [title, setTitle] = useState(editingExpense?.title || '')
  const [amount, setAmount] = useState(editingExpense ? String(editingExpense.amount / 100) : '')
  const [category, setCategory] = useState<Category>(editingExpense?.category || 'Food')
  const [paidBy, setPaidBy] = useState(editingExpense?.paidBy || currentMemberId || trip.members[0]?.id || '')
  const [dateTime, setDateTime] = useState(
    editingExpense ? toLocalDateTimeInput(editingExpense.date) : toLocalDateTimeInput(),
  )
  const [splitType, setSplitType] = useState<'equal' | 'exact'>(editingExpense?.splitType || 'equal')
  const [isFixed, setIsFixed] = useState(Boolean(editingExpense?.isFixed))
  const [adminOverrides, setAdminOverrides] = useState<string[]>(editingExpense?.adminOverrideIds || [])

  const isoDate = useMemo(() => {
    const d = new Date(dateTime)
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
  }, [dateTime])

  const eligible = useMemo(() => eligibleMembers(trip.members, isoDate), [isoDate, trip.members])

  const [selected, setSelected] = useState<string[]>(() => {
    if (editingExpense) return editingExpense.splitAmong
    return eligible.map((m) => m.id)
  })

  const [exactInputs, setExactInputs] = useState<Record<string, string>>(() => {
    if (editingExpense?.exactAmounts) {
      return Object.fromEntries(
        Object.entries(editingExpense.exactAmounts).map(([k, v]) => [k, String(v / 100)]),
      )
    }
    return {}
  })

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Re-sync default selected members when date changes (only for new expenses, keeping admin overrides)
  useEffect(() => {
    if (editingExpense) return
    const eligibleIds = eligible.map((m) => m.id)
    setSelected(Array.from(new Set([...eligibleIds, ...adminOverrides])))
  }, [eligible, adminOverrides, editingExpense])

  const totalMinor = Math.max(0, Math.round((Number(amount) || 0) * 100))

  const exactAmountsMinor = useMemo(() => {
    const out: Record<string, number> = {}
    for (const id of selected) {
      out[id] = Math.max(0, Math.round((Number(exactInputs[id]) || 0) * 100))
    }
    return out
  }, [exactInputs, selected])

  const exactValidation = useMemo(
    () => validateExactSplit(totalMinor, exactAmountsMinor, selected),
    [totalMinor, exactAmountsMinor, selected],
  )

  const toggleParticipant = (member: Member) => {
    const isEligible = isMemberEligibleOnDate(member, isoDate)
    if (!isEligible && !isAdmin) return

    if (!isEligible && isAdmin) {
      if (selected.includes(member.id)) {
        setSelected((prev) => prev.filter((id) => id !== member.id))
        setAdminOverrides((prev) => prev.filter((id) => id !== member.id))
      } else {
        setSelected((prev) => [...prev, member.id])
        setAdminOverrides((prev) => Array.from(new Set([...prev, member.id])))
      }
      return
    }

    setSelected((prev) =>
      prev.includes(member.id) ? prev.filter((id) => id !== member.id) : [...prev, member.id],
    )
  }

  const fillEqualIntoExact = () => {
    if (!selected.length || totalMinor <= 0) return
    const base = Math.floor(totalMinor / selected.length)
    let rem = totalMinor - base * selected.length
    const next: Record<string, string> = {}
    for (const id of selected) {
      const share = base + (rem-- > 0 ? 1 : 0)
      next[id] = (share / 100).toFixed(share % 100 === 0 ? 0 : 2)
    }
    setExactInputs(next)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim() || totalMinor <= 0) {
      setError('Enter a title and a positive amount.')
      return
    }
    if (!selected.length) {
      setError('Select at least one person to split this expense.')
      return
    }
    if (splitType === 'exact' && !exactValidation.valid) {
      setError(
        `Exact amounts must equal ${money(totalMinor, trip.currency)} (difference: ${money(Math.abs(exactValidation.difference), trip.currency)}).`,
      )
      return
    }

    setSaving(true)
    try {
      await onSave({
        id: editingExpense?.id || `exp-${crypto.randomUUID().slice(0, 8)}`,
        title: title.trim(),
        amount: totalMinor,
        category,
        date: isoDate,
        paidBy,
        splitAmong: selected,
        splitType,
        exactAmounts: splitType === 'exact' ? exactAmountsMinor : undefined,
        isFixed,
        adminOverrideIds: adminOverrides.filter((id) => selected.includes(id)),
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save expense')
      setSaving(false)
    }
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={editingExpense ? 'Edit expense' : 'Add an expense'}>
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <form className="modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">{editingExpense ? 'UPDATE EXPENSE' : 'QUICK ENTRY'}</span>
            <h2>{editingExpense ? 'Edit expense' : 'Add an expense'}</h2>
            <p>Deterministic integer splitting — every cent/paise reconciles exactly.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <label>
          What was it for?
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Jaipur hotel booking or Dinner at Spice Court"
            required
          />
        </label>

        <div className="form-row">
          <label>
            Amount ({symbol})
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </label>
          <label>
            Date & time
            <input type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} required />
          </label>
        </div>

        <label>
          Category
          <div className="category-picker">
            {CATEGORIES.map((item) => (
              <button
                type="button"
                key={item}
                className={category === item ? 'selected' : ''}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </label>

        <div className="form-row">
          <label>
            Paid by
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {trip.members.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Split method
            <select
              value={splitType}
              onChange={(e) => {
                const next = e.target.value as 'equal' | 'exact'
                setSplitType(next)
                if (next === 'exact' && Object.keys(exactInputs).length === 0) {
                  fillEqualIntoExact()
                }
              }}
            >
              <option value="equal">Equal split (exact remainder)</option>
              <option value="exact">Exact amounts per person</option>
            </select>
          </label>
        </div>

        <label className="checkbox-row">
          <input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} />
          <Pin size={14} />
          <span>Mark as inherent / fixed advance cost (e.g. hotel, cab, tickets)</span>
        </label>

        <div className="split-header-row">
          <span>
            Split among <small className="eligibility-note">({eligible.length} eligible on this date)</small>
          </span>
          {splitType === 'exact' && (
            <button type="button" className="text-button" onClick={fillEqualIntoExact}>
              Auto-fill equal
            </button>
          )}
        </div>

        <div className="people-picker">
          {trip.members.map((m) => {
            const canJoin = isMemberEligibleOnDate(m, isoDate)
            const checked = selected.includes(m.id)
            const isOverride = !canJoin && checked
            const statusReason = !canJoin
              ? new Date(isoDate).getTime() < new Date(m.joinedAt).getTime()
                ? 'Joined later'
                : 'Left earlier'
              : null

            return (
              <div key={m.id} className={`person-split-item ${checked ? 'selected' : ''}`}>
                <button
                  type="button"
                  disabled={!canJoin && !isAdmin}
                  className={checked ? 'selected' : ''}
                  onClick={() => toggleParticipant(m)}
                  title={!canJoin && !isAdmin ? `${statusReason} — only Trip Admin can override` : undefined}
                >
                  <span className="avatar tiny" style={{ background: m.color }}>
                    {m.initials}
                  </span>
                  <span className="person-split-name">
                    <strong>{m.name}</strong>
                    {statusReason && (
                      <small className={isOverride ? 'override-tag' : ''}>
                        {isOverride ? `Admin override (${statusReason})` : `${statusReason}${isAdmin ? ' · tap to override' : ''}`}
                      </small>
                    )}
                  </span>
                  {checked && <Check size={14} />}
                </button>
                {splitType === 'exact' && checked && (
                  <div className="exact-input-wrap">
                    <span>{symbol}</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={exactInputs[m.id] ?? ''}
                      onChange={(e) => setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      placeholder="0"
                      aria-label={`Exact amount for ${m.name}`}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div className={`split-preview ${splitType === 'exact' && !exactValidation.valid ? 'warn' : ''}`}>
          {splitType === 'exact' ? (
            <>
              {exactValidation.valid ? <Check size={16} /> : <AlertCircle size={16} />}
              <span>
                {exactValidation.valid
                  ? `Exact split matches ${money(totalMinor, trip.currency)} total.`
                  : `Allocated ${money(exactValidation.sum, trip.currency)} of ${money(totalMinor, trip.currency)} (${exactValidation.difference > 0 ? `${money(exactValidation.difference, trip.currency)} left` : `${money(-exactValidation.difference, trip.currency)} over`}).`}
              </span>
            </>
          ) : (
            <>
              <Sparkles size={16} />
              <span>
                {selected.length && totalMinor > 0
                  ? `${money(Math.floor(totalMinor / selected.length), trip.currency)} each · totals exactly ${money(totalMinor, trip.currency)}`
                  : 'Select people and enter amount to preview the split'}
              </span>
            </>
          )}
        </div>

        {error && <div className="form-alert error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
            {saving ? 'Saving…' : editingExpense ? 'Update expense' : 'Add expense'}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------- MEMBERS & GROUP MANAGEMENT MODAL ---------------- */
export function MembersModal({
  trip,
  isAdmin,
  currentMemberId,
  onClose,
  onUpdateMembers,
  onCopyInvite,
}: {
  trip: Trip
  isAdmin: boolean
  currentMemberId: string
  onClose: () => void
  onUpdateMembers: (members: Member[], message: string) => Promise<void>
  onCopyInvite: () => void
}) {
  const [newName, setNewName] = useState('')
  const [newJoinedAt, setNewJoinedAt] = useState(toLocalDateTimeInput())
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null)
  const [leaveDate, setLeaveDate] = useState(toLocalDateTimeInput())
  const [busy, setBusy] = useState(false)

  const addMember = async (e: FormEvent) => {
    e.preventDefault()
    if (!newName.trim() || !isAdmin) return
    setBusy(true)
    const member: Member = {
      id: `mem-${crypto.randomUUID().slice(0, 8)}`,
      name: newName.trim(),
      initials: makeInitials(newName.trim()),
      role: 'member',
      color: pickMemberColor(trip.members.length),
      joinedAt: new Date(newJoinedAt).toISOString(),
    }
    await onUpdateMembers([...trip.members, member], `${member.name} added to trip`)
    setNewName('')
    setBusy(false)
  }

  const markLeft = async (memberId: string) => {
    if (!isAdmin) return
    setBusy(true)
    const iso = new Date(leaveDate).toISOString()
    const next = trip.members.map((m) => (m.id === memberId ? { ...m, leftAt: iso } : m))
    await onUpdateMembers(next, 'Member marked as left — future expenses won’t charge them')
    setLeaveTarget(null)
    setBusy(false)
  }

  const reactivateMember = async (memberId: string) => {
    if (!isAdmin) return
    setBusy(true)
    const next = trip.members.map((m) => (m.id === memberId ? { ...m, leftAt: undefined } : m))
    await onUpdateMembers(next, 'Member reactivated on trip')
    setBusy(false)
  }

  const toggleRole = async (member: Member) => {
    if (!isAdmin) return
    const adminCount = trip.members.filter((m) => m.role === 'admin').length
    if (member.role === 'admin' && adminCount <= 1) return
    setBusy(true)
    const next = trip.members.map((m) =>
      m.id === member.id ? { ...m, role: (m.role === 'admin' ? 'member' : 'admin') as 'admin' | 'member' } : m,
    )
    await onUpdateMembers(next, `${member.name} is now ${member.role === 'admin' ? 'a Member' : 'a Trip Admin'}`)
    setBusy(false)
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Manage trip members">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <div className="modal members-modal">
        <div className="modal-head">
          <div>
            <span className="kicker">GROUP & ROLES</span>
            <h2>Trip members ({trip.members.length})</h2>
            <p>Share code <strong>{trip.code}</strong> or manage join/leave dates & roles.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="invite-banner">
          <div>
            <span>Shareable Join Code</span>
            <strong>{trip.code}</strong>
          </div>
          <button type="button" className="button primary" onClick={onCopyInvite}>
            <Copy size={15} /> Copy invite link
          </button>
        </div>

        <div className="member-mgmt-list">
          {trip.members.map((m) => (
            <div className={`member-mgmt-row ${m.leftAt ? 'is-left' : ''}`} key={m.id}>
              <span className="avatar" style={{ background: m.color }}>
                {m.initials}
              </span>
              <div className="member-mgmt-info">
                <strong>
                  {m.name} {m.id === currentMemberId && <span className="you-tag">You</span>}
                </strong>
                <small>
                  <Clock size={11} /> Joined {new Date(m.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  {m.leftAt && ` · Left ${new Date(m.leftAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
                </small>
              </div>
              <div className="member-mgmt-actions">
                <button
                  type="button"
                  className={`role-badge ${m.role}`}
                  disabled={!isAdmin || busy}
                  onClick={() => toggleRole(m)}
                  title={isAdmin ? 'Click to toggle Admin / Member role' : 'Trip role'}
                >
                  <Crown size={12} />
                  {m.role === 'admin' ? 'Admin' : 'Member'}
                </button>
                {isAdmin && (
                  m.leftAt ? (
                    <button
                      type="button"
                      className="button mini secondary"
                      onClick={() => reactivateMember(m.id)}
                      disabled={busy}
                    >
                      Rejoin
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="icon-button tiny-btn"
                      onClick={() => {
                        setLeaveTarget(leaveTarget === m.id ? null : m.id)
                        setLeaveDate(toLocalDateTimeInput())
                      }}
                      title="Mark member as left early"
                      disabled={busy}
                    >
                      <UserMinus size={14} />
                    </button>
                  )
                )}
              </div>

              {leaveTarget === m.id && (
                <div className="leave-inline-box">
                  <label>
                    Left trip at:
                    <input type="datetime-local" value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} />
                  </label>
                  <button type="button" className="button primary mini" onClick={() => markLeft(m.id)} disabled={busy}>
                    Confirm exit
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {isAdmin ? (
          <form className="add-member-box" onSubmit={addMember}>
            <span className="kicker">ADD MEMBER DIRECTLY</span>
            <div className="form-row">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Member name (e.g. Kabir)"
              />
              <input
                type="datetime-local"
                value={newJoinedAt}
                onChange={(e) => setNewJoinedAt(e.target.value)}
                title="Join date & time"
              />
            </div>
            <button type="submit" className="button secondary full" disabled={busy || !newName.trim()}>
              <UserPlus size={15} /> Add member with join time
            </button>
          </form>
        ) : (
          <div className="auth-footnote">
            <ShieldAlert size={15} />
            <span>Only Trip Admins can change roles or mark members as left.</span>
          </div>
        )}
      </div>
    </div>
  )
}
