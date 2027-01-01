import { beforeEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { makeNotificationUseCases } from '../src/modules/notifications/application/index.js'
import { contentOf, isPushService, NOTIFICATIONS, retryAt } from '../src/modules/notifications/domain/notification.js'
import { ID, NOW, person } from './support.js'

const endpoint = 'https://fcm.googleapis.com/fcm/send/abc'
const sent = { id: ID, status: 'SENT', supervisorId: 'sup', signedAt: NOW.toISOString(), declaredAmount: 25000, driverName: 'Jean' }

function setup({ who = person('tre', 'TREASURER'), subject = sent, attempts = 1, kind = 'RECEIVE_REMITTANCE', fails = null } = {}) {
  const ports = {
    subscriptions: { get: vi.fn(async () => ({ endpoint, userId: who.id })), save: vi.fn(), remove: vi.fn() },
    queue: { claim: async () => [{ id: 1, endpoint, kind, subjectId: ID, attempts }], update: vi.fn(), subject: async () => subject },
    person: async () => who,
    push: { publicKey: 'k', send: vi.fn(async () => { if (fails) throw Object.assign(new Error(`refused by ${endpoint}`), fails) }) },
    report: vi.fn(),
    clock: { now: () => NOW },
  }
  return { ...ports, ...makeNotificationUseCases(ports) }
}

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))

it('tells the treasurer, without anything sensitive', async () => {
  const w = setup()
  await w.dispatch({ token: 't' })
  const content = w.push.send.mock.calls[0][1]
  expect(content).toMatchObject({ title: 'Recette à réceptionner', url: `#/remittances/${ID}` })
  expect(JSON.stringify(content)).not.toMatch(/25|Jean/)
  expect(w.queue.update).toHaveBeenCalledWith(1, { status: 'SENT' })
})
it.each([
  ['someone who is not concerned', { who: person('dri', 'DRIVER') }],
  ['a deactivated account', { who: person('tre', 'TREASURER', { isActive: false }) }],
  ['a remittance already received', { subject: { ...sent, status: 'RECEIVED', receivedAmount: 25000 } }],
  ['a deleted record', { subject: null }],
])('does not notify %s', async (_, options) => {
  const w = setup(options)
  await w.dispatch({ token: 't' })
  expect(w.push.send).not.toHaveBeenCalled()
  expect(w.queue.update).toHaveBeenCalledWith(1, { status: 'SKIPPED' })
})
it('tries again later after a temporary failure, without logging it', async () => {
  const w = setup({ fails: { status: 503 } })
  await w.dispatch({ token: 't' })
  expect(w.queue.update).toHaveBeenCalledWith(1, { nextAttemptAt: '2027-01-10T12:01:00.000Z' })
  expect(w.report).not.toHaveBeenCalled()
})
it.each([['after the 5th attempt', { attempts: 5, fails: { status: 503 } }], ['at once when the request is refused', { fails: { status: 403 } }]])(
  'gives up %s and logs it, without the address of the phone', async (_, options) => {
    const w = setup(options)
    await w.dispatch({ token: 't' })
    expect(w.queue.update).toHaveBeenCalledWith(1, { status: 'FAILED' })
    expect(w.report.mock.calls[0][0]).toMatchObject({ code: 'PUSH_FAILED', userId: 'tre' })
    expect(JSON.stringify(w.report.mock.calls[0][0])).not.toContain('abc')
  })
it('forgets a device that no longer exists', async () => {
  const w = setup({ fails: { status: 410 } })
  await w.dispatch({ token: 't' })
  expect(w.subscriptions.remove).toHaveBeenCalledWith({ endpoint })
  expect(w.queue.update).not.toHaveBeenCalled()
})
it('waits 1, 5, 30 then 120 minutes, and retries only what can succeed', () => {
  const wait = (status, attempts) => { const at = retryAt({ status, attempts, now: NOW }); return at && (+new Date(at) - +NOW) / 60_000 }
  expect([1, 2, 3, 4, 5].map((n) => wait(undefined, n))).toEqual([1, 5, 30, 120, null])
  expect([429, 500, 400, 401, 413].map((s) => wait(s, 1))).toEqual([1, 1, null, null, null])
})
it('without keys, offers nothing and sends nothing', async () => {
  const off = makeNotificationUseCases({ ...setup(), push: null })
  expect(await off.key()).toEqual({ publicKey: null })
  expect(await off.dispatch({ token: 't' })).toEqual({ handled: 0 })
})
it('only calls the push services of the browsers', async () => {
  for (const ok of [endpoint, 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/x', 'https://par02p.notify.windows.com/w/?token=x']) expect(isPushService(ok), ok).toBe(true)
  for (const bad of ['http://fcm.googleapis.com/x', 'https://rest:3000/', 'https://fcm.googleapis.com.evil.com/', 'https://fcm.googleapis.com:8443/', 'https://evil.com/fcm.googleapis.com', 'x', undefined]) expect(isPushService(bad), bad).toBe(false)
  const w = setup()
  await expect(w.subscribe('tre', { endpoint: 'https://evil.com/' })).rejects.toMatchObject({ code: 'PUSH_UNSUPPORTED' })
  await w.subscribe('tre', { endpoint, p256dh: 'p', auth: 'a', userId: 'someone else' })
  expect(w.subscriptions.save).toHaveBeenCalledWith({ endpoint, p256dh: 'p', auth: 'a', userId: 'tre' })
})
it('the kinds and the limit of attempts match the SQL', () => {
  const sql = readFileSync('supabase/updates/2027-01-02-notifications.sql', 'utf8')
  const kinds = [...sql.match(/check \(kind in \((.+?)\)/)[1].matchAll(/\w+/g)].map(([k]) => k)
  expect(kinds.sort()).toEqual(Object.keys(NOTIFICATIONS).sort())
  expect([...sql.matchAll(/attempts < (\d)/g)].map((m) => m[1])).toEqual(['5', '5'])
  expect(contentOf({ kind: 'HANDLE_INCIDENT', subjectId: ID }).url).toBe(`#/incidents/${ID}`)
})
