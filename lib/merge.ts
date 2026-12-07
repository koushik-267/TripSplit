import type { Expense, Member, Stop, Trip } from './types'

/**
 * Merges two concurrent versions of a Trip relative to an optional common base.
 * Respects deletions (stops, expenses) made on local when remote did not touch them,
 * and preserves new additions from both sides.
 */
export function mergeConcurrentTrip(base: Trip | null, local: Trip, remote: Trip): Trip {
  const baseExpenseIds = new Set(base?.expenses.map((e) => e.id) ?? [])
  const baseMemberIds = new Set(base?.members.map((m) => m.id) ?? [])
  const baseStopIds = new Set(base?.route.map((s) => s.id) ?? [])

  // Merge members
  const memberMap = new Map<string, Member>()
  for (const m of remote.members) memberMap.set(m.id, m)
  for (const m of local.members) {
    if (!memberMap.has(m.id) && !baseMemberIds.has(m.id)) {
      memberMap.set(m.id, m)
    } else if (memberMap.has(m.id)) {
      const rem = memberMap.get(m.id)!
      const baseM = base?.members.find((b) => b.id === m.id)
      const leftAt = m.leftAt !== baseM?.leftAt ? m.leftAt : rem.leftAt
      const role = m.role !== baseM?.role ? m.role : rem.role
      memberMap.set(m.id, { ...rem, leftAt, role })
    }
  }

  // Merge expenses
  const localExpenseIds = new Set(local.expenses.map((e) => e.id))
  const expenseMap = new Map<string, Expense>()
  for (const e of remote.expenses) {
    const baseE = base?.expenses.find((b) => b.id === e.id)
    const deletedLocally = base && baseExpenseIds.has(e.id) && !localExpenseIds.has(e.id)
    const unchangedRemotely = baseE && JSON.stringify(e) === JSON.stringify(baseE)
    if (deletedLocally && unchangedRemotely) continue
    expenseMap.set(e.id, e)
  }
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

  // Merge route (preserves stop edits & deletions cleanly)
  let mergedRoute: Stop[] = remote.route
  if (base) {
    const localRouteChanged = JSON.stringify(local.route) !== JSON.stringify(base.route)
    const remoteRouteChanged = JSON.stringify(remote.route) !== JSON.stringify(base.route)
    if (localRouteChanged && !remoteRouteChanged) {
      mergedRoute = local.route
    } else if (localRouteChanged && remoteRouteChanged) {
      const localIds = new Set(local.route.map((s) => s.id))
      const remoteIds = new Set(remote.route.map((s) => s.id))
      const keptRemote = remote.route.filter((s) => {
        const deletedLocally = baseStopIds.has(s.id) && !localIds.has(s.id)
        const baseStop = base.route.find((b) => b.id === s.id)
        const unchangedRemotely = baseStop && JSON.stringify(s) === JSON.stringify(baseStop)
        return !(deletedLocally && unchangedRemotely)
      })
      const extraLocalStops = local.route.filter((s) => !remoteIds.has(s.id) && !baseStopIds.has(s.id))
      mergedRoute = [...keptRemote, ...extraLocalStops]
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
