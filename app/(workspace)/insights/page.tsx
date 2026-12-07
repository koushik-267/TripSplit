'use client'

import { Activity, ArrowRight, BarChart3, Check, Copy, Download, Flag, Lock, ShieldCheck, Unlock } from 'lucide-react'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { categoryBreakdown, dailySpending, money, paidAndConsumed, settlements } from '@/lib/finance'
import type { Category } from '@/lib/types'

const CATEGORY_COLORS: Record<Category, string> = {
  Stay: '#7b61ff',
  Food: '#f26a4f',
  Transport: '#1a9c90',
  Activities: '#e0a12d',
  Shopping: '#ec6f9e',
  Other: '#89939d',
}

const CATEGORIES: Category[] = ['Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other']

export default function InsightsPage() {
  const { trip, isAdmin, toggleTripStatus, showToast } = useWorkspace()
  if (!trip) return null

  const total = trip.expenses.reduce((s, e) => s + e.amount, 0)
  const perPersonAvg = trip.members.length ? Math.round(total / trip.members.length) : 0
  const categories = categoryBreakdown(trip.expenses, CATEGORIES)
  const days = dailySpending(trip.expenses)
  const maxDaily = Math.max(1, ...days.map((d) => d.amount))
  const memberStats = paidAndConsumed(trip.expenses, trip.members)
  const maxMemberVal = Math.max(1, ...memberStats.flatMap((m) => [m.paid, m.consumed]))
  const payments = settlements(trip.expenses, trip.members)

  const copySettlementPlan = async () => {
    const lines = [
      `${trip.name} (${trip.code}) — Settlement`,
      `Total: ${money(total, trip.currency)} | Avg/person: ${money(perPersonAvg, trip.currency)}`,
      '',
      ...payments.map((p) => {
        const from = trip.members.find((m) => m.id === p.from)?.name || p.from
        const to = trip.members.find((m) => m.id === p.to)?.name || p.to
        return `• ${from} pays ${to}: ${money(p.amount, trip.currency)}`
      }),
    ]
    await navigator.clipboard?.writeText(lines.join('\n'))
    showToast('Settlement copied')
  }

  const downloadCsv = () => {
    const header = ['Title', 'Category', 'Date', 'Paid By', 'Split Type', 'Amount']
    const rows = trip.expenses.map((e) => {
      const payer = trip.members.find((m) => m.id === e.paidBy)?.name || e.paidBy
      return [
        `"${e.title.replaceAll('"', '""')}"`,
        e.category,
        e.date,
        `"${payer}"`,
        e.splitType,
        (e.amount / 100).toFixed(2),
      ].join(',')
    })
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${trip.code.toLowerCase()}-expenses.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast('CSV exported')
  }

  const donutGradient =
    total > 0 && categories.length > 0
      ? `conic-gradient(${categories
          .map((item, index) => {
            const start = (categories.slice(0, index).reduce((s, i) => s + i.value, 0) / total) * 100
            const end = (categories.slice(0, index + 1).reduce((s, i) => s + i.value, 0) / total) * 100
            return `${CATEGORY_COLORS[item.category]} ${start}% ${end}%`
          })
          .join(',')})`
      : 'conic-gradient(var(--surface-3) 0% 100%)'

  return (
    <div className="tab-stage insights-stack">
      <section className={`card closure-banner ${trip.status}`}>
        <div>
          <span className="kicker">{trip.status === 'closed' ? 'TRIP CLOSED' : 'LIVE REPORT'}</span>
          <h2>
            Total {money(total, trip.currency)} · {money(perPersonAvg, trip.currency)} / person
          </h2>
        </div>
        <div className="closure-actions">
          <button type="button" className="button secondary" onClick={downloadCsv} disabled={!trip.expenses.length}>
            <Download size={15} /> CSV
          </button>
          <button type="button" className="button secondary" onClick={copySettlementPlan}>
            <Copy size={15} /> Copy plan
          </button>
          <button
            type="button"
            className={`button ${trip.status === 'closed' ? 'secondary' : 'primary'}`}
            onClick={toggleTripStatus}
            disabled={!isAdmin}
          >
            {trip.status === 'closed' ? <Unlock size={15} /> : <Lock size={15} />}
            {trip.status === 'closed' ? 'Reopen trip' : 'Close trip'}
          </button>
        </div>
      </section>

      <div className="insights-grid">
        <section className="card chart-card">
          <div className="card-head">
            <div>
              <span className="kicker">CATEGORIES</span>
              <h2>Spend breakdown</h2>
            </div>
            <strong>{money(total, trip.currency)}</strong>
          </div>
          {categories.length === 0 ? (
            <div className="empty-box">
              <p>Add expenses to see category chart.</p>
            </div>
          ) : (
            <div className="donut-area">
              <div className="donut" style={{ background: donutGradient }}>
                <div>
                  <span>Total</span>
                  <strong>{money(total, trip.currency)}</strong>
                </div>
              </div>
              <div className="legend">
                {categories.map((item) => (
                  <div key={item.category}>
                    <i style={{ background: CATEGORY_COLORS[item.category] }} />
                    <span>{item.category}</span>
                    <strong>{money(item.value, trip.currency)}</strong>
                    <small>{Math.round((item.value / total) * 100)}%</small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="card chart-card">
          <div className="card-head">
            <div>
              <span className="kicker">DAILY TREND</span>
              <h2>Spending by day</h2>
            </div>
            <Activity size={19} />
          </div>
          {days.length === 0 ? (
            <div className="empty-box">
              <p>Add expenses to see daily trend.</p>
            </div>
          ) : (
            <div className="bar-chart">
              {days.map((d) => (
                <div key={d.isoDate}>
                  <div className="bar" style={{ height: `${Math.max(16, (d.amount / maxDaily) * 150)}px` }}>
                    <span>{money(d.amount, trip.currency)}</span>
                  </div>
                  <small>{d.label}</small>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card paid-consumed-card">
          <div className="card-head">
            <div>
              <span className="kicker">PAID VS. CONSUMED</span>
              <h2>Contribution vs. share</h2>
            </div>
            <BarChart3 size={19} />
          </div>
          <div className="paid-consumed-list">
            {memberStats.map((stat) => {
              const member = trip.members.find((m) => m.id === stat.memberId)!
              const paidPct = Math.round((stat.paid / maxMemberVal) * 100)
              const consumedPct = Math.round((stat.consumed / maxMemberVal) * 100)
              return (
                <div className="pc-row" key={member.id}>
                  <div className="pc-person">
                    <span className="avatar tiny" style={{ background: member.color }}>
                      {member.initials}
                    </span>
                    <div>
                      <strong>{member.name}</strong>
                      <small className={stat.net >= 0 ? 'positive' : 'negative'}>
                        Net {stat.net >= 0 ? '+' : '−'}
                        {money(Math.abs(stat.net), trip.currency)}
                      </small>
                    </div>
                  </div>
                  <div className="pc-bars">
                    <div className="pc-bar-line">
                      <span>Paid</span>
                      <div>
                        <i className="paid" style={{ width: `${paidPct}%` }} />
                      </div>
                      <strong>{money(stat.paid, trip.currency)}</strong>
                    </div>
                    <div className="pc-bar-line">
                      <span>Share</span>
                      <div>
                        <i className="consumed" style={{ width: `${consumedPct}%` }} />
                      </div>
                      <strong>{money(stat.consumed, trip.currency)}</strong>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="card settlement-card">
          <div className="card-head">
            <div>
              <span className="kicker">SETTLEMENT PLAN</span>
              <h2>{payments.length === 0 ? 'Everyone is square' : `${payments.length} minimized transfers`}</h2>
            </div>
            <span className="balanced-pill">
              <Flag size={13} /> Simplified
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="empty-box">
              <Check size={28} />
              <strong>No payments needed</strong>
            </div>
          ) : (
            <div className="settlements">
              {payments.map((p, index) => {
                const from = trip.members.find((m) => m.id === p.from)
                const to = trip.members.find((m) => m.id === p.to)
                return (
                  <div key={index}>
                    <span className="avatar" style={{ background: from?.color || '#888' }}>
                      {from?.initials || '?'}
                    </span>
                    <strong>{from?.name || p.from}</strong>
                    <span className="pays-arrow">
                      pays <ArrowRight size={13} />
                    </span>
                    <span className="avatar" style={{ background: to?.color || '#888' }}>
                      {to?.initials || '?'}
                    </span>
                    <strong>{to?.name || p.to}</strong>
                    <b>{money(p.amount, trip.currency)}</b>
                  </div>
                )
              })}
            </div>
          )}

          <div className="settlement-note">
            <ShieldCheck size={19} />
            <p>Deterministic integer rounding & circular debt simplification.</p>
          </div>
        </section>
      </div>
    </div>
  )
}
