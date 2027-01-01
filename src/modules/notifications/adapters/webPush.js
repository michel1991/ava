import { buildPushPayload } from '@block65/webcrypto-web-push'

/**
 * Sends through the push service of the browser (Google, Apple, Mozilla, Microsoft). Returns null without keys.
 * @returns {import('../application/index.js').Ports['push']}
 */
export function webPush({ publicKey, privateKey, subject }) {
  if (!publicKey || !privateKey || !subject) return null
  return {
    publicKey,
    async send({ endpoint, p256dh, auth }, content, topic) {
      const request = await buildPushPayload(
        // `topic`: if the phone is off, a newer message on the same subject replaces this one. Kept one day.
        { data: JSON.stringify(content), options: { ttl: 86_400, urgency: 'high', topic } },
        { endpoint, expirationTime: null, keys: { p256dh, auth } },
        { publicKey, privateKey, subject }
      )
      const response = await fetch(endpoint, { ...request, method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000) })
      const answer = await response.text()
      if (!response.ok) throw Object.assign(new Error(`${response.status} ${answer.slice(0, 300)}`), { status: response.status })
    },
  }
}
