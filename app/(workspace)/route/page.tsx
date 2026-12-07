'use client'

import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  CalendarDays,
  Car,
  Clock3,
  Edit3,
  Footprints,
  Lightbulb,
  LoaderCircle,
  MapPin,
  Plane,
  Plus,
  Sparkles,
  TrainFront,
  Trash2,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react'
import TripMap from '@/components/TripMap'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { getSuggestions } from '@/lib/api'
import { estimateLegTransit, totalRouteDistanceKm } from '@/lib/finance'
import type { StopSuggestionResult, TravelMode } from '@/lib/types'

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
  { value: 'cab', label: 'Cab' },
  { value: 'bus', label: 'Bus' },
  { value: 'flight', label: 'Flight' },
  { value: 'bike', label: 'Bike' },
  { value: 'walk', label: 'Walk' },
]

export default function RoutePage() {
  const { trip, dark, profile, persist, openStopModal, handleDeleteStop } = useWorkspace()
  const [selectedStopName, setSelectedStopName] = useState('')
  const [guide, setGuide] = useState<StopSuggestionResult | null>(null)
  const [suggesting, setSuggesting] = useState(false)

  useEffect(() => {
    if (!trip) return
    if (!trip.route.some((s) => s.name === selectedStopName)) {
      setSelectedStopName(trip.route.at(-1)?.name || trip.route[0]?.name || '')
    }
  }, [trip, selectedStopName])

  if (!trip) return null

  const move = (index: number, direction: -1 | 1) => {
    const route = [...trip.route]
    const next = index + direction
    if (next < 0 || next >= route.length) return
    ;[route[index], route[next]] = [route[next], route[index]]
    persist({ ...trip, route }, 'Route reordered')
  }

  const changeMode = (index: number, mode: TravelMode) => {
    const nextStop = trip.route[index + 1]
    const current = trip.route[index]
    const transit = nextStop ? estimateLegTransit(current, nextStop, mode) : null
    const route = trip.route.map((s, i) => (i === index ? { ...s, mode } : s))
    persist(
      { ...trip, route },
      transit ? `${mode} to ${nextStop.name} (${transit.label})` : `Mode updated to ${mode}`,
    )
  }

  const suggest = async () => {
    const idx = trip.route.findIndex((s) => s.name === selectedStopName)
    const nextStop = idx >= 0 ? trip.route[idx + 1]?.name : undefined
    setSuggesting(true)
    try {
      setGuide(await getSuggestions(selectedStopName || 'Udaipur', nextStop, profile?.travelStyle))
    } catch {
      setGuide({
        places: [`Explore ${selectedStopName}'s center early`, 'Catch sunset at a viewpoint'],
        food: [`Try a local specialty in ${selectedStopName}`],
        travelTip: 'Confirm group transit 30 minutes ahead.',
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
            <span className="kicker">ITINERARY</span>
            <h2>
              {trip.route.length} stops · {totalRouteDistanceKm(trip.route)} km
            </h2>
          </div>
          <button type="button" className="button primary" onClick={() => openStopModal(null)}>
            <Plus size={16} /> Add stop
          </button>
        </div>

        <div className="stop-list">
          {trip.route.map((stop, index) => {
            const ModeIcon = MODE_ICONS[stop.mode]
            const nextStop = trip.route[index + 1]
            const transit = nextStop ? estimateLegTransit(stop, nextStop, stop.mode) : null

            return (
              <article className="stop-row" key={stop.id}>
                <div className="stop-index">{index + 1}</div>
                <div className="stop-main">
                  <div className="stop-title-row">
                    <strong>{stop.name}</strong>
                    <span>{stop.state}</span>
                  </div>
                  {stop.notes && <p>{stop.notes}</p>}
                  <div className="stop-meta">
                    <span>
                      <CalendarDays size={13} /> {stop.date}
                    </span>
                    <span>
                      <Clock3 size={13} /> {stop.duration}
                    </span>
                    {nextStop && transit && (
                      <label className="leg-mode-select">
                        <ModeIcon size={13} />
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
                        <span className="transit-estimate">
                          → {nextStop.name} · {transit.label} ({transit.km} km)
                        </span>
                      </label>
                    )}
                  </div>
                </div>
                <div className="reorder">
                  <button
                    type="button"
                    onClick={() => openStopModal(stop)}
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
                    onClick={() => handleDeleteStop(stop.id)}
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
              <strong>AI Stop Guide</strong>
              <small>Gemini suggestions · never touches money</small>
            </div>
          </div>

          <div className="smart-controls">
            <select value={selectedStopName} onChange={(e) => setSelectedStopName(e.target.value)}>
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
                  <MapPin size={12} /> Places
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
                <strong>Tip:</strong> {guide.travelTip}
                <em>{guide.source === 'gemini' ? 'Gemini' : 'Fallback'}</em>
              </div>
            </div>
          ) : (
            <p>Pick a stop for sightseeing, food, and transit tips.</p>
          )}
        </section>
      </div>
    </div>
  )
}
