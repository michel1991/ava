import { backend } from '../modules/backend/index.js'
import { AppError } from '../modules/shared/errors.js'
import { ENVIRONMENT } from './supabaseClient.js'

// Sends unexpected errors to the administrator's "Erreurs" screen, with what is needed to debug them.
// Expected refusals (wrong amount, missing permission...) are answers, not errors: they are not sent.
const QUEUE_KEY = 'error-queue'
const MAX_QUEUE = 30
const REPEAT_MS = 60_000
const REPORTED_CODES = ['INTERNAL', 'FUNCTION_MISSING', 'NOT_INSTALLED']
const lastSent = new Map()
let flushing = false

const cut = (v, n) => (v == null ? null : String(v).slice(0, n))
const readQueue = () => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY)) ?? []
  } catch {
    return []
  }
}
const writeQueue = (q) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE)))
  } catch {
    // Storage full or blocked: the console still has the error.
  }
}

export function reportError(error, context = {}) {
  console.error(error, context)
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : error?.message || 'Unknown error')
  if (error instanceof AppError && !REPORTED_CODES.includes(error.code)) return
  // The same failure in a loop is one line, not a thousand.
  const fingerprint = `${error?.code}|${e.message}|${e.stack?.split('\n')[1]}`
  if (Date.now() - (lastSent.get(fingerprint) ?? 0) < REPEAT_MS) return
  lastSent.set(fingerprint, Date.now())

  writeQueue([
    ...readQueue(),
    {
      source: 'client',
      code: cut(typeof error?.code === 'string' && error.code ? error.code : e.name, 80),
      message: cut(e.message || e.name, 2000),
      stack: cut(e.stack, 8000),
      route: cut(location.hash || '#/', 300),
      context: safeContext({ environment: ENVIRONMENT, online: navigator.onLine, screen: `${innerWidth}x${innerHeight}`, ...error?.details, ...context }),
      user_agent: cut(navigator.userAgent, 400),
      request_id: cut(error?.details?.requestId, 60),
    },
  ])
  flushErrors()
}

// Kept on the phone until they can be sent: offline, signed out, or database unavailable.
export async function flushErrors() {
  if (flushing) return
  flushing = true
  try {
    for (let q = readQueue(); q.length; q = readQueue()) {
      await backend.errors.report(q[0])
      writeQueue(readQueue().slice(1))
    }
  } catch {
    // Next attempt at the next error, sign-in or reconnection.
  } finally {
    flushing = false
  }
}

function safeContext(context) {
  try {
    const json = JSON.stringify(context)
    return json.length <= 3500 ? JSON.parse(json) : { truncated: json.slice(0, 3000) }
  } catch {
    return {}
  }
}

export function installErrorReporter() {
  addEventListener('error', (e) => e.error && reportError(e.error, { kind: 'window.onerror' }))
  addEventListener('unhandledrejection', (e) => reportError(e.reason, { kind: 'unhandledrejection' }))
  addEventListener('online', flushErrors)
}
