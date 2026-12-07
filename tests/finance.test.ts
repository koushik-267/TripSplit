import assert from 'node:assert/strict'
import test from 'node:test'
import {
  balances,
  dailySpending,
  eligibleMembers,
  estimateLegTransit,
  paidAndConsumed,
  settlements,
  splitExpense,
  validateExactSplit,
} from '../lib/finance.ts'
import { mergeConcurrentTrip } from '../lib/merge.ts'
import type { Expense, Member, Trip } from '../lib/types.ts'

const members: Member[] = [
  { id: 'aman', name: 'Aman', initials: 'AK', role: 'admin', color: '#F26A4F', joinedAt: '2025-12-07T00:00:00Z' },
  { id: 'riya', name: 'Riya', initials: 'RS', role: 'member', color: '#7B61FF', joinedAt: '2025-12-07T00:00:00Z' },
  { id: 'karan', name: 'Karan', initials: 'KM', role: 'member', color: '#13A779', joinedAt: '2025-12-07T00:00:00Z', leftAt: '2025-12-10T18:00:00Z' },
  { id: 'neha', name: 'Neha', initials: 'NJ', role: 'member', color: '#E0A12D', joinedAt: '2025-12-10T00:00:00Z' },
]

test('Late joiner and early leaver eligibility rules', () => {
  const day2 = eligibleMembers(members, '2025-12-08T12:00:00Z').map((m) => m.id)
  assert.deepEqual(day2, ['aman', 'riya', 'karan'])

  const day4Morning = eligibleMembers(members, '2025-12-10T09:00:00Z').map((m) => m.id)
  assert.deepEqual(day4Morning, ['aman', 'riya', 'karan', 'neha'])

  const day5 = eligibleMembers(members, '2025-12-11T10:00:00Z').map((m) => m.id)
  assert.deepEqual(day5, ['aman', 'riya', 'neha'])
})

test('Uneven division rounding sums exactly to expense total', () => {
  const expense: Expense = {
    id: 'e-round',
    title: 'Tea & snacks',
    amount: 100, // 100 paise = ₹1.00 split among 3
    category: 'Food',
    date: '2025-12-08T10:00:00Z',
    paidBy: 'aman',
    splitAmong: ['aman', 'riya', 'karan'],
    splitType: 'equal',
  }
  const shares = splitExpense(expense)
  assert.deepEqual(shares, { aman: 34, riya: 33, karan: 33 })
  const sum = Object.values(shares).reduce((a, b) => a + b, 0)
  assert.equal(sum, 100)
})

test('Same person pays and is part of split cancels out own share', () => {
  const expense: Expense = {
    id: 'e-self',
    title: 'Cab ride',
    amount: 30000,
    category: 'Transport',
    date: '2025-12-08T10:00:00Z',
    paidBy: 'aman',
    splitAmong: ['aman', 'riya', 'karan'],
    splitType: 'equal',
  }
  const net = balances([expense], members.slice(0, 3))
  assert.deepEqual(net, { aman: 20000, riya: -10000, karan: -10000 })
})

test('Circular debt A -> B -> C -> A simplifies cleanly to zero payments', () => {
  const simpleMembers = members.slice(0, 3)
  const expenses: Expense[] = [
    {
      id: 'c1',
      title: 'A pays for B',
      amount: 10000,
      category: 'Food',
      date: '2025-12-07T10:00:00Z',
      paidBy: 'aman',
      splitAmong: ['riya'],
      splitType: 'equal',
    },
    {
      id: 'c2',
      title: 'B pays for C',
      amount: 10000,
      category: 'Food',
      date: '2025-12-07T11:00:00Z',
      paidBy: 'riya',
      splitAmong: ['karan'],
      splitType: 'equal',
    },
    {
      id: 'c3',
      title: 'C pays for A',
      amount: 10000,
      category: 'Food',
      date: '2025-12-07T12:00:00Z',
      paidBy: 'karan',
      splitAmong: ['aman'],
      splitType: 'equal',
    },
  ]
  const pays = settlements(expenses, simpleMembers)
  assert.equal(pays.length, 0)
})

test('Exact split validation and paid vs consumed consistency', () => {
  const checkBad = validateExactSplit(1000, { aman: 600, riya: 300 }, ['aman', 'riya'])
  assert.equal(checkBad.valid, false)
  assert.equal(checkBad.difference, 100)

  const checkGood = validateExactSplit(1000, { aman: 650, riya: 350 }, ['aman', 'riya'])
  assert.equal(checkGood.valid, true)

  const exp: Expense = {
    id: 'ex1',
    title: 'Tickets',
    amount: 1000,
    category: 'Activities',
    date: '2025-12-08T12:00:00Z',
    paidBy: 'aman',
    splitAmong: ['aman', 'riya'],
    splitType: 'exact',
    exactAmounts: { aman: 650, riya: 350 },
  }
  const summary = paidAndConsumed([exp], members.slice(0, 2))
  assert.deepEqual(summary, [
    { memberId: 'aman', paid: 1000, consumed: 650, net: 350 },
    { memberId: 'riya', paid: 0, consumed: 350, net: -350 },
  ])
})

test('Daily spending aggregates dynamically and chronologically', () => {
  const exps: Expense[] = [
    {
      id: 'd2',
      title: 'Day 2 dinner',
      amount: 2400,
      category: 'Food',
      date: '2025-12-08T20:00:00Z',
      paidBy: 'riya',
      splitAmong: ['aman', 'riya'],
      splitType: 'equal',
    },
    {
      id: 'd1',
      title: 'Day 1 train',
      amount: 3600,
      category: 'Transport',
      date: '2025-12-07T08:00:00Z',
      paidBy: 'aman',
      splitAmong: ['aman', 'riya'],
      splitType: 'equal',
    },
  ]
  const days = dailySpending(exps)
  assert.equal(days.length, 2)
  assert.equal(days[0].isoDate, '2025-12-07')
  assert.equal(days[0].amount, 3600)
  assert.equal(days[1].isoDate, '2025-12-08')
  assert.equal(days[1].amount, 2400)
})

test('Concurrent trip merge preserves non-conflicting additions from both users', () => {
  const base: Trip = {
    id: 't1',
    code: 'RAJ-100',
    version: 1,
    name: 'Test',
    dates: '7-10 Dec',
    currency: 'INR',
    status: 'active',
    route: [],
    members: members.slice(0, 3),
    expenses: [],
    updatedAt: '2025-12-07T00:00:00Z',
  }
  const local: Trip = {
    ...base,
    expenses: [
      {
        id: 'local-exp',
        title: 'Coffee',
        amount: 500,
        category: 'Food',
        date: '2025-12-08T09:00:00Z',
        paidBy: 'aman',
        splitAmong: ['aman', 'riya'],
        splitType: 'equal',
      },
    ],
  }
  const remote: Trip = {
    ...base,
    version: 2,
    members: members,
    expenses: [
      {
        id: 'remote-exp',
        title: 'Cab',
        amount: 1200,
        category: 'Transport',
        date: '2025-12-08T10:00:00Z',
        paidBy: 'riya',
        splitAmong: ['aman', 'riya'],
        splitType: 'equal',
      },
    ],
  }
  const merged = mergeConcurrentTrip(base, local, remote)
  assert.equal(merged.members.length, 4)
  assert.equal(merged.expenses.length, 2)
  assert.ok(merged.expenses.some((e) => e.id === 'local-exp'))
  assert.ok(merged.expenses.some((e) => e.id === 'remote-exp'))
})

test('Changing travel mode recalculates transit time and stop deletions merge cleanly', () => {
  const s1 = { id: 'del', name: 'Delhi', state: 'Delhi', coordinates: [77.209, 28.6139] as [number, number], date: '', mode: 'train' as const, duration: '', notes: '' }
  const s2 = { id: 'jai', name: 'Jaipur', state: 'Rajasthan', coordinates: [75.7873, 26.9124] as [number, number], date: '', mode: 'cab' as const, duration: '', notes: '' }
  const s3 = { id: 'uda', name: 'Udaipur', state: 'Rajasthan', coordinates: [73.7125, 24.5854] as [number, number], date: '', mode: 'flight' as const, duration: '', notes: '' }

  const byTrain = estimateLegTransit(s1, s2, 'train')
  const byFlight = estimateLegTransit(s1, s2, 'flight')
  const byWalk = estimateLegTransit(s1, s2, 'walk')
  assert.ok(byTrain.km > 200)
  assert.notEqual(byTrain.label, byFlight.label)
  assert.notEqual(byTrain.label, byWalk.label)

  const base: Trip = {
    id: 't2',
    code: 'TST-200',
    version: 1,
    name: 'Route test',
    dates: '7-10 Dec',
    currency: 'INR',
    status: 'active',
    route: [s1, s2, s3],
    members: members.slice(0, 2),
    expenses: [],
    updatedAt: '2025-12-07T00:00:00Z',
  }
  const local = { ...base, route: [s1, s3] }
  const remote = { ...base, version: 2, expenses: [] }
  const merged = mergeConcurrentTrip(base, local, remote)
  assert.deepEqual(merged.route.map((s) => s.id), ['del', 'uda'])
})
