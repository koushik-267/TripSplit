'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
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
  UserMinus,
  UserPlus,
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
  { value: 'cab', label: 'Cab', icon: Car },
  { value: 'bus', label: 'Bus', icon: Bus },
  { value: 'flight', label: 'Flight', icon: Plane },
  { value: 'bike', label: 'Bike', icon: Bike },
  { value: 'walk', label: 'Walk', icon: Footprints },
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
      <form className="modal compact-modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">NEW TRIP</span>
            <h2>Create a trip</h2>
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
            placeholder="e.g. Araku Valley Weekend"
            required
          />
        </label>

        <div className="form-row">
          <label>
            Origin
            <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="e.g. Hyderabad" required />
          </label>
          <label>
            Destination
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Visakhapatnam"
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
            Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} ({currencySymbols[c] || c})
                </option>
              ))}
            </select>
          </label>
          <label>
            Your name
            <input value={creatorName} onChange={(e) => setCreatorName(e.target.value)} required />
          </label>
        </div>

        <label>
          Travel mode
          <div className="mode-picker">
            {TRAVEL_MODES.map((m) => (
              <button type="button" key={m.value} className={mode === m.value ? 'selected' : ''} onClick={() => setMode(m.value)}>
                <m.icon size={14} /> {m.label}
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
  const [showCustomTime, setShowCustomTime] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const parseCode = (raw: string) => {
    const trimmed = raw.trim()
    if (trimmed.includes('join=')) {
      try {
        return new URL(trimmed).searchParams.get('join') || trimmed
      } catch {
        return trimmed.match(/join=([^&]+)/)?.[1] || trimmed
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
      await onJoin({ code: cleanCode, name: name.trim(), joinedAt: new Date(joinedAt).toISOString() })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join trip')
      setSaving(false)
    }
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Join a trip">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <form className="modal compact-modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">JOIN TRIP</span>
            <h2>Enter invite code</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <label>
          Invite code or link
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. RAJ-724"
            required
          />
        </label>

        <label>
          Your display name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Neha Joshi" required />
        </label>

        <button
          type="button"
          className="text-button subtle-toggle"
          onClick={() => setShowCustomTime((v) => !v)}
        >
          <Clock size={13} /> {showCustomTime ? 'Hide join date/time' : 'Joining mid-trip? Set custom join time'}
        </button>

        {showCustomTime && (
          <label style={{ marginTop: 10 }}>
            Join date & time
            <input type="datetime-local" value={joinedAt} onChange={(e) => setJoinedAt(e.target.value)} required />
          </label>
        )}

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
  const [coordinates, setCoordinates] = useState<[number, number]>(editingStop?.coordinates || [75.7873, 26.9124])
  const [locatedForName, setLocatedForName] = useState(editingStop?.name || '')
  const [arrivalAt, setArrivalAt] = useState(editingStop?.arrivalAt || toLocalDateTimeInput())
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
        setLocatedForName(results[0].name)
      }
    } finally {
      setSearching(false)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)

    let finalName = name.trim()
    let finalCoords = coordinates
    let finalState = state.trim() || 'India'

    // Always re-geocode if the user changed the city name without clicking Locate
    if (finalName.toLowerCase() !== locatedForName.toLowerCase()) {
      const quick = await geocodeStopQuery(finalName)
      if (quick[0]) {
        finalName = quick[0].name
        finalCoords = quick[0].coordinates
        finalState = quick[0].state
      }
    }

    const stop: Stop = {
      id: editingStop?.id || `stop-${crypto.randomUUID().slice(0, 8)}`,
      name: finalName,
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
      <form className="modal compact-modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">ROUTE STOP</span>
            <h2>{editingStop ? `Edit ${editingStop.name}` : 'Add a stop'}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <label>
          City or place
          <div className="inline-auth-form">
            <div className="input-with-icon">
              <MapPin size={16} />
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Visakhapatnam, Manali, Jodhpur"
                required
              />
            </div>
            <button type="button" className="button secondary" onClick={handleGeocode} disabled={searching || !name.trim()}>
              {searching ? <LoaderCircle size={15} className="spin" /> : <Search size={15} />} Locate
            </button>
          </div>
        </label>

        {geoResults.length > 0 && (
          <div className="geo-chips">
            {geoResults.slice(0, 3).map((g, i) => (
              <button
                type="button"
                key={`${g.name}-${i}`}
                className={`geo-chip ${coordinates[0] === g.coordinates[0] && coordinates[1] === g.coordinates[1] ? 'selected' : ''}`}
                onClick={() => {
                  setName(g.name)
                  setState(g.state)
                  setCoordinates(g.coordinates)
                  setLocatedForName(g.name)
                }}
              >
                <MapPin size={12} /> {g.name} · {g.state}
              </button>
            ))}
          </div>
        )}

        <div className="form-row">
          <label>
            Arrival date & time
            <input type="datetime-local" value={arrivalAt} onChange={(e) => setArrivalAt(e.target.value)} required />
          </label>
          <label>
            Stay duration
            <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="e.g. 2 nights" />
          </label>
        </div>

        {!editingStop && (
          <label>
            Position in route
            <select value={insertIndex} onChange={(e) => setInsertIndex(Number(e.target.value))}>
              <option value={0}>At start (new origin)</option>
              {trip.route.map((s, idx) => (
                <option key={s.id} value={idx + 1}>
                  After #{idx + 1} {s.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label>
          Travel mode to next stop
          <div className="mode-picker">
            {TRAVEL_MODES.map((m) => (
              <button type="button" key={m.value} className={mode === m.value ? 'selected' : ''} onClick={() => setMode(m.value)}>
                <m.icon size={14} /> {m.label}
              </button>
            ))}
          </div>
        </label>

        <label>
          Notes
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional meeting point or hotel note" />
        </label>

        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
            {saving ? 'Saving…' : editingStop ? 'Save stop' : 'Add stop'}
          </button>
        </div>
      </form>
    </div>
  )
}

/* ---------------- STEPPED EXPENSE MODAL (LOW COGNITIVE LOAD) ---------------- */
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
  const [step, setStep] = useState<1 | 2>(editingExpense?.splitType === 'exact' ? 2 : 1)
  const [title, setTitle] = useState(editingExpense?.title || '')
  const [amount, setAmount] = useState(editingExpense ? String(editingExpense.amount / 100) : '')
  const [category, setCategory] = useState<Category>(editingExpense?.category || 'Food')
  const [paidBy, setPaidBy] = useState(editingExpense?.paidBy || currentMemberId || trip.members[0]?.id || '')
  const [dateTime, setDateTime] = useState(
    editingExpense ? toLocalDateTimeInput(editingExpense.date) : toLocalDateTimeInput(),
  )
  const [showDatePicker, setShowDatePicker] = useState(Boolean(editingExpense))
  const [splitType, setSplitType] = useState<'equal' | 'exact'>(editingExpense?.splitType || 'equal')
  const [isFixed, setIsFixed] = useState(Boolean(editingExpense?.isFixed))
  const [adminOverrides, setAdminOverrides] = useState<string[]>(editingExpense?.adminOverrideIds || [])

  const isoDate = useMemo(() => {
    const d = new Date(dateTime)
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
  }, [dateTime])

  const eligible = useMemo(() => eligibleMembers(trip.members, isoDate), [isoDate, trip.members])
  const ineligible = useMemo(
    () => trip.members.filter((m) => !isMemberEligibleOnDate(m, isoDate)),
    [isoDate, trip.members],
  )

  const [selected, setSelected] = useState<string[]>(() => {
    if (editingExpense) return editingExpense.splitAmong
    return eligible.map((m) => m.id)
  })

  const [exactInputs, setExactInputs] = useState<Record<string, string>>(() => {
    if (editingExpense?.exactAmounts) {
      return Object.fromEntries(Object.entries(editingExpense.exactAmounts).map(([k, v]) => [k, String(v / 100)]))
    }
    return {}
  })

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (editingExpense) return
    setSelected(Array.from(new Set([...eligible.map((m) => m.id), ...adminOverrides])))
  }, [eligible, adminOverrides, editingExpense])

  const totalMinor = Math.max(0, Math.round((Number(amount) || 0) * 100))

  const exactAmountsMinor = useMemo(() => {
    const out: Record<string, number> = {}
    for (const id of selected) out[id] = Math.max(0, Math.round((Number(exactInputs[id]) || 0) * 100))
    return out
  }, [exactInputs, selected])

  const exactValidation = useMemo(
    () => validateExactSplit(totalMinor, exactAmountsMinor, selected),
    [totalMinor, exactAmountsMinor, selected],
  )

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

  const toggleMember = (member: Member, override = false) => {
    if (override) {
      if (!isAdmin) return
      if (selected.includes(member.id)) {
        setSelected((prev) => prev.filter((id) => id !== member.id))
        setAdminOverrides((prev) => prev.filter((id) => id !== member.id))
      } else {
        setSelected((prev) => [...prev, member.id])
        setAdminOverrides((prev) => Array.from(new Set([...prev, member.id])))
      }
      return
    }
    setSelected((prev) => (prev.includes(member.id) ? prev.filter((id) => id !== member.id) : [...prev, member.id]))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim() || totalMinor <= 0) {
      setError('Enter a title and a positive amount.')
      setStep(1)
      return
    }
    if (!selected.length) {
      setError('Select at least one person.')
      setStep(2)
      return
    }
    if (splitType === 'exact' && !exactValidation.valid) {
      setError(`Exact amounts must equal ${money(totalMinor, trip.currency)}.`)
      setStep(2)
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
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={editingExpense ? 'Edit expense' : 'Add expense'}>
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <form className="modal compact-modal" onSubmit={submit}>
        <div className="modal-head">
          <div>
            <span className="kicker">STEP {step} OF 2</span>
            <h2>{editingExpense ? 'Edit expense' : step === 1 ? 'What did you spend?' : 'How should it split?'}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="segmented-tabs">
          <button type="button" className={step === 1 ? 'active' : ''} onClick={() => setStep(1)}>
            1. Details
          </button>
          <button type="button" className={step === 2 ? 'active' : ''} onClick={() => setStep(2)}>
            2. Split ({selected.length})
          </button>
        </div>

        {step === 1 ? (
          <>
            <label>
              Title
              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dinner at Spice Court"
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
                Paid by
                <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                  {trip.members.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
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

            <button
              type="button"
              className="text-button subtle-toggle"
              onClick={() => setShowDatePicker((v) => !v)}
            >
              <Calendar size={13} />{' '}
              {showDatePicker ? 'Hide date & fixed toggle' : `Date: ${formatStopDisplayDate(dateTime)} · Edit date or fixed cost`}
            </button>

            {showDatePicker && (
              <div className="sub-disclosure">
                <label>
                  Date & time
                  <input type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} required />
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} />
                  <Pin size={14} />
                  <span>Fixed advance cost (hotel, cab, tickets)</span>
                </label>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="segmented-tabs small">
              <button type="button" className={splitType === 'equal' ? 'active' : ''} onClick={() => setSplitType('equal')}>
                Equal split
              </button>
              <button
                type="button"
                className={splitType === 'exact' ? 'active' : ''}
                onClick={() => {
                  setSplitType('exact')
                  if (Object.keys(exactInputs).length === 0) fillEqualIntoExact()
                }}
              >
                Exact amounts
              </button>
            </div>

            <div className="split-header-row">
              <span>Participants ({selected.length})</span>
              {splitType === 'exact' && (
                <button type="button" className="text-button" onClick={fillEqualIntoExact}>
                  Auto-fill equal
                </button>
              )}
            </div>

            <div className="people-picker">
              {eligible.map((m) => {
                const checked = selected.includes(m.id)
                return (
                  <div key={m.id} className={`person-split-item ${checked ? 'selected' : ''}`}>
                    <button type="button" className={checked ? 'selected' : ''} onClick={() => toggleMember(m)}>
                      <span className="avatar tiny" style={{ background: m.color }}>
                        {m.initials}
                      </span>
                      <span className="person-split-name">
                        <strong>{m.name}</strong>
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
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {ineligible.length > 0 && (
              <div className="ineligible-box">
                <small>
                  Excluded automatically for this date ({ineligible.map((m) => m.name).join(', ')}).
                  {isAdmin ? ' Tap to override as Admin:' : ''}
                </small>
                {isAdmin && (
                  <div className="override-chips">
                    {ineligible.map((m) => {
                      const active = selected.includes(m.id)
                      return (
                        <button
                          type="button"
                          key={m.id}
                          className={`geo-chip ${active ? 'selected' : ''}`}
                          onClick={() => toggleMember(m, true)}
                        >
                          {active ? <Check size={12} /> : <Plus size={12} />} {m.name}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            <div className={`split-preview ${splitType === 'exact' && !exactValidation.valid ? 'warn' : ''}`}>
              {splitType === 'exact' ? (
                <>
                  {exactValidation.valid ? <Check size={15} /> : <AlertCircle size={15} />}
                  <span>
                    {exactValidation.valid
                      ? `Matches ${money(totalMinor, trip.currency)} exactly.`
                      : `${money(exactValidation.sum, trip.currency)} / ${money(totalMinor, trip.currency)} allocated`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  <span>
                    {selected.length && totalMinor > 0
                      ? `${money(Math.floor(totalMinor / selected.length), trip.currency)} each across ${selected.length} people`
                      : 'Enter an amount in Step 1 to preview'}
                  </span>
                </>
              )}
            </div>
          </>
        )}

        {error && <div className="form-alert error">{error}</div>}

        <div className="modal-actions split-actions">
          {step === 2 ? (
            <button type="button" className="button secondary" onClick={() => setStep(1)}>
              <ArrowLeft size={15} /> Back
            </button>
          ) : (
            <button type="button" className="button secondary" onClick={() => setStep(2)}>
              Customize split <ArrowRight size={15} />
            </button>
          )}
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
            {saving ? 'Saving…' : editingExpense ? 'Update' : 'Save expense'}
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
    await onUpdateMembers(next, 'Member marked as left')
    setLeaveTarget(null)
    setBusy(false)
  }

  const reactivateMember = async (memberId: string) => {
    if (!isAdmin) return
    setBusy(true)
    const next = trip.members.map((m) => (m.id === memberId ? { ...m, leftAt: undefined } : m))
    await onUpdateMembers(next, 'Member reactivated')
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
    await onUpdateMembers(next, `${member.name} role updated`)
    setBusy(false)
  }

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Manage trip members">
      <button type="button" className="modal-scrim" onClick={onClose} aria-label="Close" />
      <div className="modal compact-modal">
        <div className="modal-head">
          <div>
            <span className="kicker">GROUP</span>
            <h2>Members ({trip.members.length})</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="invite-banner">
          <div>
            <span>Invite Code</span>
            <strong>{trip.code}</strong>
          </div>
          <button type="button" className="button primary mini" onClick={onCopyInvite}>
            <Copy size={14} /> Copy link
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
                  Joined {new Date(m.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  {m.leftAt && ` · Left ${new Date(m.leftAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                </small>
              </div>
              <div className="member-mgmt-actions">
                <button
                  type="button"
                  className={`role-badge ${m.role}`}
                  disabled={!isAdmin || busy}
                  onClick={() => toggleRole(m)}
                >
                  <Crown size={11} /> {m.role === 'admin' ? 'Admin' : 'Member'}
                </button>
                {isAdmin &&
                  (m.leftAt ? (
                    <button type="button" className="button mini secondary" onClick={() => reactivateMember(m.id)} disabled={busy}>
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
                      title="Mark member as left"
                      disabled={busy}
                    >
                      <UserMinus size={14} />
                    </button>
                  ))}
              </div>

              {leaveTarget === m.id && (
                <div className="leave-inline-box">
                  <label>
                    Left at:
                    <input type="datetime-local" value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} />
                  </label>
                  <button type="button" className="button primary mini" onClick={() => markLeft(m.id)} disabled={busy}>
                    Confirm
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {isAdmin ? (
          <form className="add-member-box" onSubmit={addMember}>
            <div className="form-row">
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Add member name" />
              <input type="datetime-local" value={newJoinedAt} onChange={(e) => setNewJoinedAt(e.target.value)} />
            </div>
            <button type="submit" className="button secondary full" disabled={busy || !newName.trim()}>
              <UserPlus size={15} /> Add member
            </button>
          </form>
        ) : (
          <div className="auth-footnote">
            <ShieldAlert size={14} />
            <span>Only Trip Admins can manage members.</span>
          </div>
        )}
      </div>
    </div>
  )
}
