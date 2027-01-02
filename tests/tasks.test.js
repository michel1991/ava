import { expect, it, vi } from 'vitest'
import { taskForIncident, taskForRemittance, tasksFor } from '../src/modules/tasks/domain/tasks.js'
import { NOW, person } from './support.js'

const ago = (hours) => new Date(NOW.getTime() - hours * 3_600_000).toISOString()
const sent = { id: 'r', status: 'SENT', supervisorId: 'sup', driverId: 'd1', declaredAmount: 100, signedAt: ago(1) }
const received = { ...sent, status: 'RECEIVED', treasurerId: 'tre', receivedAmount: 90, receivedAt: ago(1) }
const cancelled = { ...sent, status: 'CANCELLED', cancelledBy: 'adm', cancelledAt: ago(1) }
const open = { id: 'i', status: 'OPEN', supervisorId: 'sup', reporterId: 'dri', reporterName: 'Jean', createdAt: ago(1) }
const resolved = { ...open, status: 'RESOLVED', resolvedByName: 'Paul', resolvedAt: ago(1) }

const people = [
  person('sup', 'SUPERVISOR'), person('sup2', 'SUPERVISOR'), person('tre', 'TREASURER'), person('adm', 'ADMIN'),
  person('dri', 'DRIVER', { driverId: 'd1' }), person('dri2', 'DRIVER', { driverId: 'd2' }), person('new', 'DRIVER', { permissions: [] }),
]
/** Who has something to do, and what. */
const who = (rule, record) => Object.fromEntries(people.map((p) => [p.id, rule(p, record, NOW)]).filter(([, task]) => task))

it.each([
  ['sent', taskForRemittance, sent, { tre: 'RECEIVE_REMITTANCE' }],
  ['sent for more than 24 h', taskForRemittance, { ...sent, signedAt: ago(25) }, { tre: 'RECEIVE_REMITTANCE', adm: 'CHASE_REMITTANCE' }],
  ['received with a discrepancy', taskForRemittance, received, { sup: 'CHECK_DISCREPANCY', dri: 'CHECK_DISCREPANCY' }],
  ['received without discrepancy', taskForRemittance, { ...received, receivedAmount: 100 }, {}],
  ['discrepancy of last month', taskForRemittance, { ...received, receivedAt: ago(24 * 30) }, {}],
  ['cancelled by someone else', taskForRemittance, cancelled, { sup: 'REMITTANCE_CANCELLED', dri: 'REMITTANCE_CANCELLED' }],
  ['cancelled after being received', taskForRemittance, { ...received, ...cancelled }, { sup: 'REMITTANCE_CANCELLED', tre: 'REMITTANCE_CANCELLED', dri: 'REMITTANCE_CANCELLED' }],
  ['cancelled by the supervisor', taskForRemittance, { ...cancelled, cancelledBy: 'sup' }, { dri: 'REMITTANCE_CANCELLED' }],
  ['incident open', taskForIncident, open, { sup: 'HANDLE_INCIDENT', tre: 'HANDLE_INCIDENT', adm: 'HANDLE_INCIDENT' }],
  ['incident reported by a supervisor', taskForIncident, { ...open, supervisorId: null, reporterId: 'sup' }, { sup: 'HANDLE_INCIDENT', tre: 'HANDLE_INCIDENT', adm: 'HANDLE_INCIDENT' }],
  ['incident taken by the treasurer', taskForIncident, { ...open, handlerId: 'tre', handledAt: ago(1) }, { tre: 'FOLLOW_INCIDENT', dri: 'INCIDENT_TAKEN' }],
  ['incident taken last month', taskForIncident, { ...open, handlerId: 'sup', handledAt: ago(24 * 30) }, { sup: 'FOLLOW_INCIDENT' }],
  ['incident taken by its reporter', taskForIncident, { ...open, handlerId: 'dri', handledAt: ago(1) }, { dri: 'FOLLOW_INCIDENT' }],
  ['incident resolved', taskForIncident, resolved, { dri: 'INCIDENT_RESOLVED' }],
  ['incident resolved by its reporter', taskForIncident, { ...resolved, resolvedByName: 'Jean' }, {}],
])('%s', (_, rule, record, expected) => expect(who(rule, record)).toEqual(expected))

it('follows the permissions, not the role', () => {
  const both = person('sup', 'SUPERVISOR', { permissions: ['remittance.read.all', 'remittance.receive'] })
  expect(taskForRemittance(both, sent, NOW)).toBeNull() // never one's own remittance
  expect(taskForRemittance({ ...both, id: 'other' }, sent, NOW)).toBe('RECEIVE_REMITTANCE')
  expect(taskForRemittance({ ...both, id: 'other', isActive: false }, sent, NOW)).toBeNull()
})
it('an expense waits for whoever handles every incident, never for its author', () => {
  const expense = { id: 'e', incidentId: 'i', toRefund: true, amount: 3000, authorId: 'dri' }
  const settlers = (e) => people.filter((p) => tasksFor(p, [], [], [e], NOW).length).map((p) => p.id)
  expect(settlers(expense)).toEqual(['tre', 'adm'])
  expect(settlers({ ...expense, authorId: 'tre' })).toEqual(['adm'])
  expect(settlers({ ...expense, settledAt: ago(1) })).toEqual([])
  expect(settlers({ ...expense, toRefund: false })).toEqual([])
  expect(tasksFor(people[2], [], [resolved], [expense], NOW).map((t) => t.path)).toEqual(['#/incidents/i']) // even once the incident is resolved
})
it('lists a record once and links to its screen', () => {
  const list = tasksFor(people[0], [received, received], [open], [], NOW)
  expect(list.map((t) => t.path)).toEqual(['#/remittances/r', '#/incidents/i'])
})

it.each([[undefined, 5], [0, 0], ['0', 0], ['10', 10], ['abc', 5], [0.01, 5], [-1, 5], [99999, 5]])('TASKS_REFRESH_MINUTES: %s gives %s', async (value, expected) => {
  vi.stubGlobal('APP_CONFIG', { TASKS_REFRESH_MINUTES: value })
  vi.resetModules()
  expect((await import('../src/lib/supabaseClient.js')).TASKS_REFRESH_MINUTES).toBe(expected)
  vi.unstubAllGlobals()
})
