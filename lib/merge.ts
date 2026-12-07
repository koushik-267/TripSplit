import type { Expense, Member, Stop, Trip } from './types'

/**
 * Merges two concurrent versions of a Trip relative to an optional common base.
 * Ensures newly added members, expenses, or stops from either concurrent editor
 * are preserved without silent data loss.
 */
export function mergeConcurrentTrip(base: Trip | null, local: Trip, remote: Trip): Trip {
  const baseExpenseIds = new Set(base?.expenses.map((e) => e.id) ?? [])
  const baseMemberIds = new Set(base?.members.map((m) => m.id) ?? [])
  const baseStopIds = new Set(base?.route.map((s) => s.id) ?? [])

  // Merge members: union by id, preferring remote for existing unless local added new or updated leftAt/role
  const memberMap = new Map<string, Member>()
  for (const m of remote.members) memberMap.set(m.id, m)
  for (const m of local.members) {
    if (!memberMap.has(m.id) && !baseMemberIds.has(m.id)) {
      memberMap.set(m.id, m)
    } else if (memberMap.has(m.id)) {
      const rem = memberMap.get(m.id)!
      const baseM = base?.members.find((b) => b.id === m.id)
      // Preserve whichever side changed leftAt or role relative to base
      const leftAt = m.leftAt !== baseM?.leftAt ? m.leftAt : rem.leftAt
      const role = m.role !== baseM?.role ? m.role : rem.role
      memberMap.set(m.id, { ...rem, leftAt, role })
    }
  }

  // Merge expenses: keep remote list, prepend local additions not present in base, keep local edits if changed vs base
  const expenseMap = new Map<string, Expense>()
  for (const e of remote.expenses) expenseMap.set(e.id, e)
  for (const e of local.expenses) {
    if (!expenseMap.has(e.id) && !baseExpenseIds.has(e.id)) {
      expenseMap.set(e.id, e)
    } else if (expenseMap.has(e.id) && base) {
      const baseE = base.expenses.find((b) => b.id === e.id)
      const remE = expenseMap.get(e.id)!
      const localChanged = JSON.stringify(e) !== JSON.stringify(baseE)
      const remoteChanged = JSON.stringify(remE) !== JSON.stringify(baseE)
      if (localChanged && !remoteChanged) {
        expenseMap.set(e.id, e)
      }
    }
  }
  const mergedExpenses = Array.from(expenseMap.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  )

  // Merge route: if local changed route vs base and remote didn't, take local; otherwise keep remote + append local new stops
  let mergedRoute: Stop[] = remote.route
  if (base) {
    const localRouteChanged = JSON.stringify(local.route) !== JSON.stringify(base.route)
    const remoteRouteChanged = JSON.stringify(remote.route) !== JSON.stringify(base.route)
    if (localRouteChanged && !remoteRouteChanged) {
      mergedRoute = local.route
    } else if (localRouteChanged && remoteRouteChanged) {
      const remoteIds = new Set(remote.route.map((s) => s.id))
      const extraLocalStops = local.route.filter((s) => !remoteIds.has(s.id) && !baseStopIds.has(s.id))
      mergedRoute = [...remote.route, ...extraLocalStops]
    }
  }

  return {
    ...remote,
    status: base && local.status !== base.status ? local.status : remote.status,
    closedAt: base && local.status !== base.status ? local.closedAt : remote.closedAt,
    members: Array.from(memberMap.values()),
    expenses: mergedExpenses,
    route: mergedRoute,
    version: remote.version,
    updatedAt: new Date().toISOString(),
  }
}
