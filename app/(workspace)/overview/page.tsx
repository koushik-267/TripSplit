'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Activity,
  ArrowRight,
  Bike,
  Bus,
  Car,
  CircleDollarSign,
  CreditCard,
  Footprints,
  Home,
  MapPin,
  Plane,
  Plus,
  ReceiptText,
  Route,
  TrainFront,
  Utensils,
  Wallet,
} from 'lucide-react'
import TripMap from '@/components/TripMap'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { balances, estimateLegTransit, money, settlements, totalRouteDistanceKm } from '@/lib/finance'
import type { Category, Stop, TravelMode } from '@/lib/types'

const MODE_ICONS: Record<TravelMode, typeof Car> = {
  train: TrainFront,
  cab: Car,
  bus: Bus,
  flight: Plane,
  bike: Bike,
  walk: Footprints,
}

const CATEGORY_COLORS: Record<Category, string> = {
  Stay: '#7b61ff',
  Food: '#f26a4f',
  Transport: '#1a9c90',
  Activities: '#e0a12d',
  Shopping: '#ec6f9e',
  Other: '#89939d',
}

export default function OverviewPage() {
  const searchParams = useSearchParams()
  const { trip, dark, activeMember, openExpenseModal } = useWorkspace()
  if (!trip) return null

  const querySuffix = searchParams.get('demo') === '1' ? '?demo=1' : ''
  const total = trip.expenses.reduce((sum, e) => sum + e.amount, 0)
  const net = balances(trip.expenses, trip.members)
  const myId = activeMember?.id || trip.members[0]?.id
  const myNet = net[myId] || 0
  const myPaidTotal = trip.expenses.filter((e) => e.paidBy === myId).reduce((s, e) => s + e.amount, 0)
  const distanceKm = totalRouteDistanceKm(trip.route)

  const firstStop = trip.route[0]
  const secondStop = trip.route[1]
  const firstLeg = firstStop && secondStop ? estimateLegTransit(firstStop, secondStop, firstStop.mode) : null
  const UpcomingIcon = MODE_ICONS[firstStop?.mode || 'cab']
  const transferCount = settlements(trip.expenses, trip.members).length

  return (
    <div className="tab-stage">
      <div className="metric-grid">
        <article className="metric card">
          <div className="metric-icon coral">
            <Wallet size={20} />
          </div>
          <div className="metric-copy">
            <span>Total spend</span>
            <strong>{money(total, trip.currency)}</strong>
            <small>{trip.expenses.length} expenses</small>
          </div>
        </article>

        <article className="metric card">
          <div className="metric-icon violet">
            <CreditCard size={20} />
          </div>
          <div className="metric-copy">
            <span>You paid</span>
            <strong>{money(myPaidTotal, trip.currency)}</strong>
            <small>{activeMember?.name.split(' ')[0] || 'Member'}</small>
          </div>
        </article>

        <article className="metric card">
          <div className="metric-icon green">
            <CircleDollarSign size={20} />
          </div>
          <div className="metric-copy">
            <span>{myNet >= 0 ? 'Owed to you' : 'You owe'}</span>
            <strong>{money(Math.abs(myNet), trip.currency)}</strong>
            <small>{myNet === 0 ? 'Settled' : 'Running balance'}</small>
          </div>
        </article>

        <article className="metric card">
          <div className="metric-icon amber">
            <MapPin size={20} />
          </div>
          <div className="metric-copy">
            <span>Destination</span>
            <strong className="compact">{trip.route.at(-1)?.name || 'TBD'}</strong>
            <small>
              {trip.route.length} stops · {distanceKm} km
            </small>
          </div>
        </article>
      </div>

      <div className="overview-grid">
        <section className="card journey-card">
          <div className="card-head">
            <div>
              <span className="kicker">ROUTE MAP</span>
              <h2>
                {trip.route[0]?.name} to {trip.route.at(-1)?.name}
              </h2>
            </div>
            <Link href={`/route${querySuffix}`} className="text-button">
              Edit route <ArrowRight size={15} />
            </Link>
          </div>
          <div className="map-wrap">
            <TripMap stops={trip.route} dark={dark} />
            <div className="map-badge">
              <Route size={14} /> {distanceKm} km
            </div>
          </div>
          <RouteStrip stops={trip.route} />
        </section>

        <div className="side-stack">
          <section className="card next-card">
            <span className="kicker">{trip.status === 'closed' ? 'FINALIZED' : 'FIRST LEG'}</span>
            <div className="next-icon">
              <UpcomingIcon size={24} />
            </div>
            <h3>{trip.status === 'closed' ? 'Ready to settle' : secondStop?.name || 'Route'}</h3>
            <p>
              {trip.status === 'closed'
                ? `${transferCount} payments needed`
                : firstLeg
                  ? `${firstStop.mode} from ${firstStop.name} · ${firstLeg.label}`
                  : trip.dates}
            </p>
          </section>

          <button
            type="button"
            className="quick-expense"
            disabled={trip.status === 'closed'}
            onClick={() => openExpenseModal(null)}
          >
            <span>
              <Plus size={20} />
            </span>
            <div>
              <strong>{trip.status === 'closed' ? 'Trip closed' : 'Add expense'}</strong>
              <small>Split in seconds</small>
            </div>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>

      <div className="bottom-grid">
        <section className="card expenses-card">
          <div className="card-head">
            <div>
              <span className="kicker">RECENT</span>
              <h2>Latest expenses</h2>
            </div>
            <Link href={`/expenses${querySuffix}`} className="text-button">
              View all <ArrowRight size={15} />
            </Link>
          </div>
          {trip.expenses.length === 0 ? (
            <div className="empty-box">
              <ReceiptText size={26} />
              <strong>No expenses yet</strong>
              <p>Add your hotel, travel tickets, or first meal.</p>
            </div>
          ) : (
            <div className="expense-list">
              {trip.expenses.slice(0, 4).map((e) => {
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
                      <strong>{e.title}</strong>
                      <span>
                        {payer?.name.split(' ')[0] || 'Member'} paid · {e.splitAmong.length} people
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

        <section className="card balance-card">
          <div className="card-head">
            <div>
              <span className="kicker">BALANCES</span>
              <h2>Who stands where</h2>
            </div>
            <Link href={`/insights${querySuffix}`} className="balanced-pill">
              {transferCount === 0 ? 'Settled' : `${transferCount} transfer${transferCount === 1 ? '' : 's'}`}
            </Link>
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
                      {m.id === myId && ' (you)'}
                    </strong>
                    <span>{val === 0 ? 'settled' : val > 0 ? 'gets back' : 'owes'}</span>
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
      </div>
    </div>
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
              <div className="route-connector" title={`Mode: ${stop.mode}`}>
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
