import type { Category, Expense, Member, Stop } from './types'

export function splitExpense(expense: Expense): Record<string, number> {
  if (expense.splitType === 'exact' && expense.exactAmounts) {
    const entries = expense.splitAmong.length
      ? expense.splitAmong.map((id) => [id, Math.max(0, Math.round(expense.exactAmounts?.[id] ?? 0))] as const)
      : Object.entries(expense.exactAmounts).map(([id, val]) => [id, Math.max(0, Math.round(val))] as const)
    return Object.fromEntries(entries)
  }

  const ids = expense.splitAmong
  if (!ids.length) return {}
  const total = Math.max(0, Math.round(expense.amount))
  const base = Math.floor(total / ids.length)
  let remainder = total - base * ids.length
  return Object.fromEntries(ids.map((id) => [id, base + (remainder-- > 0 ? 1 : 0)]))
}

export function validateExactSplit(
  totalAmount: number,
  exactAmounts: Record<string, number>,
  participantIds: string[],
): { valid: boolean; sum: number; difference: number } {
  const sum = participantIds.reduce((acc, id) => acc + Math.max(0, Math.round(exactAmounts[id] ?? 0)), 0)
  const target = Math.max(0, Math.round(totalAmount))
  return {
    valid: participantIds.length > 0 && sum === target,
    sum,
    difference: target - sum,
  }
}

export function isMemberEligibleOnDate(member: Member, date: string): boolean {
  const time = new Date(date).getTime()
  if (Number.isNaN(time)) return true
  const joined = new Date(member.joinedAt).getTime()
  const left = member.leftAt ? new Date(member.leftAt).getTime() : Infinity
  return time >= joined && time <= left
}

export function eligibleMembers(members: Member[], date: string): Member[] {
  return members.filter((member) => isMemberEligibleOnDate(member, date))
}

export function balances(expenses: Expense[], members: Member[]): Record<string, number> {
  const result = Object.fromEntries(members.map((member) => [member.id, 0]))
  for (const expense of expenses) {
    result[expense.paidBy] = (result[expense.paidBy] || 0) + expense.amount
    for (const [memberId, share] of Object.entries(splitExpense(expense))) {
      result[memberId] = (result[memberId] || 0) - share
    }
  }
  return result
}

export type MemberSpendSummary = {
  memberId: string
  paid: number
  consumed: number
  net: number
}

export function paidAndConsumed(expenses: Expense[], members: Member[]): MemberSpendSummary[] {
  const paidMap = Object.fromEntries(members.map((m) => [m.id, 0]))
  const consumedMap = Object.fromEntries(members.map((m) => [m.id, 0]))

  for (const expense of expenses) {
    paidMap[expense.paidBy] = (paidMap[expense.paidBy] || 0) + expense.amount
    for (const [memberId, share] of Object.entries(splitExpense(expense))) {
      consumedMap[memberId] = (consumedMap[memberId] || 0) + share
    }
  }

  return members.map((member) => {
    const paid = paidMap[member.id] || 0
    const consumed = consumedMap[member.id] || 0
    return {
      memberId: member.id,
      paid,
      consumed,
      net: paid - consumed,
    }
  })
}

export function settlements(expenses: Expense[], members: Member[]) {
  const net = balances(expenses, members)
  const debtors = Object.entries(net)
    .filter(([, v]) => v < 0)
    .map(([id, value]) => ({ id, value: -value }))
    .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id))
  const creditors = Object.entries(net)
    .filter(([, v]) => v > 0)
    .map(([id, value]) => ({ id, value }))
    .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id))

  const payments: { from: string; to: string; amount: number }[] = []
  let d = 0
  let c = 0
  while (d < debtors.length && c < creditors.length) {
    const amount = Math.min(debtors[d].value, creditors[c].value)
    if (amount > 0) payments.push({ from: debtors[d].id, to: creditors[c].id, amount })
    debtors[d].value -= amount
    creditors[c].value -= amount
    if (debtors[d].value === 0) d++
    if (creditors[c].value === 0) c++
  }
  return payments
}

export function categoryBreakdown(expenses: Expense[], categories: Category[]) {
  return categories
    .map((category) => ({
      category,
      value: expenses.filter((e) => e.category === category).reduce((sum, e) => sum + e.amount, 0),
    }))
    .filter((item) => item.value > 0)
}

export function dailySpending(expenses: Expense[]) {
  const buckets = new Map<string, number>()
  for (const expense of expenses) {
    const d = new Date(expense.date)
    const key = Number.isNaN(d.getTime()) ? 'Unknown' : d.toISOString().slice(0, 10)
    buckets.set(key, (buckets.get(key) || 0) + expense.amount)
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([isoDate, amount], index) => {
      const parsed = new Date(`${isoDate}T00:00:00Z`)
      const label = Number.isNaN(parsed.getTime())
        ? `Day ${index + 1}`
        : parsed.toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' })
      return { isoDate, label, amount }
    })
}

export function legDistanceKm(from: Stop, to: Stop): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const [lon1, lat1] = from.coordinates
  const [lon2, lat2] = to.coordinates
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

export function totalRouteDistanceKm(stops: Stop[]): number {
  if (stops.length < 2) return 0
  let total = 0
  for (let i = 0; i < stops.length - 1; i++) {
    total += legDistanceKm(stops[i], stops[i + 1])
  }
  return total
}

const MODE_SPEEDS_KMH: Record<string, { speed: number; bufferMinutes: number }> = {
  flight: { speed: 680, bufferMinutes: 75 },
  train: { speed: 65, bufferMinutes: 20 },
  cab: { speed: 52, bufferMinutes: 10 },
  bus: { speed: 42, bufferMinutes: 15 },
  bike: { speed: 38, bufferMinutes: 5 },
  walk: { speed: 4.5, bufferMinutes: 0 },
}

export function estimateLegTransit(
  from: Stop,
  to: Stop,
  mode: string,
): { km: number; label: string } {
  const km = legDistanceKm(from, to)
  const cfg = MODE_SPEEDS_KMH[mode] ?? MODE_SPEEDS_KMH.cab
  const totalMinutes = Math.max(5, Math.round((km / cfg.speed) * 60 + cfg.bufferMinutes))
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours === 0) return { km, label: `~${mins}m` }
  if (mins === 0) return { km, label: `~${hours}h` }
  return { km, label: `~${hours}h ${mins}m` }
}

const currencyLocales: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  AUD: 'en-AU',
  SGD: 'en-SG',
  AED: 'en-AE',
  JPY: 'ja-JP',
}

export const currencySymbols: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AUD: 'A$',
  SGD: 'S$',
  AED: 'د.إ',
  JPY: '¥',
}

export function money(minorUnits: number, currency = 'INR') {
  const safeCurrency = currency || 'INR'
  const locale = currencyLocales[safeCurrency] || 'en-US'
  const rounded = Math.round(minorUnits)
  const hasDecimals = rounded % 100 !== 0
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(rounded / 100)
  } catch {
    return `${safeCurrency} ${(rounded / 100).toFixed(hasDecimals ? 2 : 0)}`
  }
}

export function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'TR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const memberPalette = ['#F26A4F', '#7B61FF', '#13A779', '#E0A12D', '#EC6F9E', '#2D8CE0', '#0EA5E9', '#D97706']

export function pickMemberColor(index: number): string {
  return memberPalette[index % memberPalette.length]
}
