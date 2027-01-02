import { can } from '../../access/domain/permissions.js'
import { discrepancy, isOverdue, STATUS } from '../../remittances/domain/remittance.js'

// The only place that says who must act on what. It relies on permissions and on the people named in the record,
// never on a role name, and follows the read rules of supabase/remittances.sql: nobody is sent to a screen they cannot open.
// Pure: the server can call taskForRemittance(), taskForIncident() or maySettle() for each account.

/** @typedef {import('../../shared/database.js').Row<'remittances'>} Remittance */
/** @typedef {import('../../shared/database.js').Row<'incidents'>} Incident */
/** @typedef {import('../../shared/database.js').Row<'incidentEvents'>} IncidentEvent */
/** `driverId`: the driver linked to this account, if any. @typedef {{ id: string, isActive: boolean, permissions: string[], driverId?: string|null }} Actor */

// Nothing in the database says these are done: the person says so, or they leave after KEEP_DAYS.
export const DISMISSIBLE = ['CHECK_DISCREPANCY', 'REMITTANCE_CANCELLED', 'INCIDENT_TAKEN', 'INCIDENT_RESOLVED']
export const KEEP_DAYS = 7
const isRecent = (date, now) => now - new Date(date).getTime() < KEEP_DAYS * 86_400_000

/** Could this person ever have a task? @param {Actor} actor */
export const canHaveTasks = (actor) =>
  ['remittance.receive', 'remittance.cancel', 'remittance.read.own', 'incident.handle', 'incident.report'].some((p) => can(actor, p))

/** What this remittance asks of this person, or null. @param {Actor} actor @param {Remittance} r */
export function taskForRemittance(actor, r, now = new Date()) {
  const sentByMe = r.supervisorId === actor.id
  const concernsMe = sentByMe || r.treasurerId === actor.id || (actor.driverId && r.driverId === actor.driverId)
  const canRead = can(actor, 'remittance.read.all') || (concernsMe && can(actor, 'remittance.read.own'))
  if (!canRead) return null
  if (r.status === STATUS.SENT) {
    if (can(actor, 'remittance.receive') && !sentByMe) return 'RECEIVE_REMITTANCE'
    // Nobody received it in time: whoever may cancel it can step in.
    return can(actor, 'remittance.cancel') && isOverdue(r, now) ? 'CHASE_REMITTANCE' : null
  }
  if (!concernsMe) return null
  if (discrepancy(r) !== 0 && r.treasurerId !== actor.id && isRecent(r.receivedAt, now)) return 'CHECK_DISCREPANCY'
  if (r.status === STATUS.CANCELLED && r.cancelledBy !== actor.id && isRecent(r.cancelledAt, now)) return 'REMITTANCE_CANCELLED'
  return null
}

/** What this incident asks of this person, or null. @param {Actor} actor @param {Incident} i */
export function taskForIncident(actor, i, now = new Date()) {
  const reportedByMe = i.reporterId === actor.id && can(actor, 'incident.report')
  if (i.status === 'OPEN') {
    const mayHandle = can(actor, 'incident.handle') && (i.supervisorId === actor.id || reportedByMe || can(actor, 'incident.read.all'))
    if (i.handlerId === actor.id && mayHandle) return 'FOLLOW_INCIDENT'
    // Someone is on it: the others have nothing to do.
    if (i.handlerId) return reportedByMe && isRecent(i.handledAt, now) ? 'INCIDENT_TAKEN' : null
    // A driver may resolve their own incident, but it waits for their supervisor: it is not a task for the driver.
    const waitsForOthers = reportedByMe && i.supervisorId && i.supervisorId !== actor.id && !can(actor, 'incident.read.all')
    return mayHandle && !waitsForOthers ? 'HANDLE_INCIDENT' : null
  }
  // The record keeps the name of who resolved it, not the account.
  return reportedByMe && i.resolvedByName !== i.reporterName && isRecent(i.resolvedAt, now) ? 'INCIDENT_RESOLVED' : null
}

/** Who settles the expenses of the others. Same rule as "settle" in supabase/updates/20270102131036_settle_expense.sql. @param {Actor} actor */
export const settlesExpenses = (actor) => can(actor, 'incident.handle') && can(actor, 'incident.read.all')

/** Is this note an expense that this person can settle? Never their own. @param {Actor} actor @param {IncidentEvent} e */
export const maySettle = (actor, e) => Boolean(settlesExpenses(actor) && e.toRefund && !e.settledAt && e.authorId !== actor.id)

/**
 * Everything that waits for this person. `expenses`: notes to refund, whatever became of their incident.
 * @param {Actor} actor @param {Remittance[]} remittances @param {Incident[]} incidents @param {IncidentEvent[]} expenses
 */
export function tasksFor(actor, remittances, incidents, expenses, now = new Date()) {
  const task = (type, area, record) => ({ id: `${type}/${record.id}`, type, path: `#/${area}/${record.id}`, record })
  const all = [
    ...remittances.map((r) => task(taskForRemittance(actor, r, now), 'remittances', r)),
    ...incidents.map((i) => task(taskForIncident(actor, i, now), 'incidents', i)),
    ...expenses.filter((e) => maySettle(actor, e)).map((e) => ({ id: `SETTLE_EXPENSE/${e.id}`, type: 'SETTLE_EXPENSE', path: `#/incidents/${e.incidentId}`, record: e })),
  ].filter((t) => t.type)
  // A supervisor who also drives gets the same remittance twice.
  return [...new Map(all.map((t) => [t.id, t])).values()]
}
