'use client'

import { useMemo, useState } from 'react'
import { Edit3, Plus, ReceiptText, Search, Trash2 } from 'lucide-react'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { money } from '@/lib/finance'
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

export default function ExpensesPage() {
  const { trip, isAdmin, openExpenseModal, handleDeleteExpense } = useWorkspace()
  const [filterCat, setFilterCat] = useState<'All' | 'Fixed' | Category>('All')
  const [search, setSearch] = useState('')
  const [memberFilter, setMemberFilter] = useState<string>('all')

  const filtered = useMemo(() => {
    if (!trip) return []
    return trip.expenses.filter((e) => {
      if (filterCat === 'Fixed' && !e.isFixed) return false
      if (filterCat !== 'All' && filterCat !== 'Fixed' && e.category !== filterCat) return false
      if (memberFilter !== 'all' && e.paidBy !== memberFilter && !e.splitAmong.includes(memberFilter)) return false
      if (search.trim() && !e.title.toLowerCase().includes(search.trim().toLowerCase())) return false
      return true
    })
  }, [trip, filterCat, memberFilter, search])

  if (!trip) return null

  const total = filtered.reduce((sum, e) => sum + e.amount, 0)

  return (
    <section className="tab-stage card full-card">
      <div className="card-head">
        <div>
          <span className="kicker">LEDGER</span>
          <h2>
            {money(total, trip.currency)} · {filtered.length} expense{filtered.length === 1 ? '' : 's'}
          </h2>
        </div>
        <button
          type="button"
          className="button primary"
          disabled={trip.status === 'closed'}
          onClick={() => openExpenseModal(null)}
        >
          <Plus size={16} /> Add expense
        </button>
      </div>

      <div className="ledger-toolbar">
        <div className="filter-bar">
          <button type="button" className={`filter ${filterCat === 'All' ? 'active' : ''}`} onClick={() => setFilterCat('All')}>
            All <span>{trip.expenses.length}</span>
          </button>
          <button type="button" className={`filter ${filterCat === 'Fixed' ? 'active' : ''}`} onClick={() => setFilterCat('Fixed')}>
            Fixed
          </button>
          {CATEGORIES.map((c) => (
            <button key={c} type="button" className={`filter ${filterCat === c ? 'active' : ''}`} onClick={() => setFilterCat(c)}>
              {c}
            </button>
          ))}
        </div>

        <div className="ledger-search-row">
          <div className="input-with-icon compact">
            <Search size={14} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" />
          </div>
          <select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)}>
            <option value="all">All members</option>
            {trip.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-box padded">
          <ReceiptText size={28} />
          <strong>No matching expenses</strong>
          <p>Try clearing filters or add a new cost.</p>
        </div>
      ) : (
        <div className="ledger">
          <div className="ledger-head">
            <span>Expense</span>
            <span>Paid by</span>
            <span>Split among</span>
            <span>Amount</span>
            <span></span>
          </div>
          {filtered.map((e) => {
            const payer = trip.members.find((m) => m.id === e.paidBy)
            return (
              <div className="ledger-row" key={e.id}>
                <div>
                  <span
                    className="category-icon"
                    style={{ background: `${CATEGORY_COLORS[e.category]}18`, color: CATEGORY_COLORS[e.category] }}
                  >
                    <ReceiptText size={16} />
                  </span>
                  <span>
                    <strong>
                      {e.title}
                      {e.isFixed && <em className="badge-fixed">Fixed</em>}
                      {e.splitType === 'exact' && <em className="badge-exact">Exact</em>}
                    </strong>
                    <small>
                      {e.category} · {new Date(e.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                    </small>
                  </span>
                </div>
                <div>
                  <span className="avatar tiny" style={{ background: payer?.color || '#888' }}>
                    {payer?.initials || '?'}
                  </span>
                  {payer?.name.split(' ')[0] || 'Member'}
                </div>
                <div className="mini-stack">
                  {e.splitAmong.map((id) => {
                    const m = trip.members.find((member) => member.id === id)
                    if (!m) return null
                    return (
                      <span className="avatar tiny" key={id} title={m.name} style={{ background: m.color }}>
                        {m.initials}
                      </span>
                    )
                  })}
                </div>
                <strong>{money(e.amount, trip.currency)}</strong>
                <div className="ledger-actions">
                  <button
                    type="button"
                    className="icon-button tiny-btn"
                    disabled={trip.status === 'closed'}
                    onClick={() => openExpenseModal(e)}
                    aria-label={`Edit ${e.title}`}
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny-btn"
                    disabled={trip.status === 'closed' || !isAdmin}
                    onClick={() => handleDeleteExpense(e.id)}
                    aria-label={`Delete ${e.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
