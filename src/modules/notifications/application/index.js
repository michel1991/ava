import { fail } from '../../shared/errors.js'
import { concerns, contentOf, isPushService, NOTIFICATIONS, retryAt } from '../domain/notification.js'

/**
 * @typedef {import('../../shared/database.js').Row<'pushSubscriptions'>} Subscription
 * @typedef {import('../../shared/database.js').Row<'pushDeliveries'>} Delivery
 *
 * @typedef {Object} Ports
 * @property {{
 *   save: (s: Partial<Subscription>) => Promise<void>,
 *   remove: (where: Partial<Subscription>) => Promise<void>,
 *   get: (endpoint: string) => Promise<Subscription|null>,
 * }} subscriptions
 * @property {{
 *   claim: (token: string) => Promise<Delivery[]>,
 *   update: (id: number, changes: Partial<Delivery>) => Promise<void>,
 *   subject: (table: string, id: string) => Promise<any>,
 * }} queue
 * @property {(userId: string) => Promise<import('../../tasks/domain/tasks.js').Actor|null>} person
 * @property {{ publicKey: string, send: (s: Subscription, content: object, topic: string) => Promise<void> } | null} push
 *   null = no key on the server: the feature is off. `send` throws an error with the HTTP `status`.
 * @property {(entry: object) => Promise<any>} report
 * @property {import('../../remittances/application/ports.js').Clock} clock
 */

/** @param {Ports} ports */
export function makeNotificationUseCases({ subscriptions, queue, person, push, report, clock }) {
  async function deliver(delivery) {
    const { id, endpoint, kind, subjectId, attempts } = delivery
    let userId = null
    try {
      const subscription = await subscriptions.get(endpoint)
      if (!subscription) return // turned off in the meantime
      userId = subscription.userId
      // Asked again at each attempt: someone may have done the work, or lost the right to see it.
      const [owner, subject] = await Promise.all([person(userId), queue.subject(NOTIFICATIONS[kind].table, subjectId)])
      if (!owner || !subject || !concerns(kind, owner, subject, clock.now())) return await queue.update(id, { status: 'SKIPPED' })
      await push.send(subscription, contentOf(delivery), subjectId.replaceAll('-', ''))
      await queue.update(id, { status: 'SENT' })
    } catch (e) {
      // The phone no longer wants them. Its queue goes with it.
      if (e.status === 404 || e.status === 410) return subscriptions.remove({ endpoint })
      const reason = String(e.message).replaceAll(endpoint, '(device)') // the address is a secret of the phone
      console.warn(JSON.stringify({ level: 'warn', route: 'push/dispatch', delivery: id, attempts, reason }))
      const nextAttemptAt = retryAt({ status: e.status, attempts, now: clock.now() })
      if (nextAttemptAt) return queue.update(id, { nextAttemptAt })
      await queue.update(id, { status: 'FAILED' })
      await report({
        source: 'server', code: 'PUSH_FAILED', message: `Notification not delivered: ${reason}`.slice(0, 2000),
        route: 'push/dispatch', context: { kind, subjectId, attempts, service: new URL(endpoint).hostname }, userId,
      })
    }
  }

  return {
    key: async () => ({ publicKey: push?.publicKey ?? null }),
    async subscribe(userId, { endpoint, p256dh, auth }) {
      if (!isPushService(endpoint)) fail('PUSH_UNSUPPORTED', 'Unknown push service')
      if (!(await person(userId))?.isActive) fail('FORBIDDEN')
      await subscriptions.save({ endpoint, p256dh, auth, userId })
      return {}
    },
    async unsubscribe(userId, { endpoint }) {
      await subscriptions.remove({ endpoint: String(endpoint), userId })
      return {}
    },
    /** Called by the database, not by a person: the token is checked by `claim`. */
    async dispatch({ token }) {
      if (!push) return { handled: 0 }
      const deliveries = await queue.claim(token)
      await Promise.all(deliveries.map(deliver))
      return { handled: deliveries.length }
    },
  }
}
