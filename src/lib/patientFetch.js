// On a weak network a dead connection can stay open without an end: the screen would say "Chargement…" for ever.
// Long enough for a slow 3G: 180 s is enough for 300 KB of photos at 15 kbit/s.
export const READ_MS = 30_000
export const FILE_MS = 180_000

/**
 * `fetch` that gives up. Inspections, remittances and incidents can be sent again without being recorded twice (see modules/shared/resend.js).
 * The words "network timeout" become the NETWORK message of the app. An AbortError is not retried by supabase-js: 30 s is enough of a wait.
 * @type {typeof fetch}
 */
export const patientFetch = (input, init = {}) => {
  if (init.signal) return fetch(input, init) // the caller has its own limit
  const controller = new AbortController()
  const hasFile = init.body != null && typeof init.body !== 'string'
  // Never cleared: the limit also covers reading the answer, and does nothing once it is read.
  setTimeout(() => controller.abort(new DOMException('network timeout', 'AbortError')), hasFile ? FILE_MS : READ_MS)
  return fetch(input, { ...init, signal: controller.signal })
}
