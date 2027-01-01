import { AppError, httpStatus } from './errors.js'

const CORS = {
  'access-control-allow-origin': '*', // authentication is a bearer token, never a cookie
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-request-id, x-app-version',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
}
const MAX_BODY = 12 * 1024 * 1024

/**
 * Driving adapter: HTTP to use cases. Knows nothing about Supabase or Deno, so it is tested as is.
 * @param {{
 *   routes: Record<string, (actorId: string, command: object) => Promise<object>>,
 *   internal?: Record<string, (command: any) => Promise<object>>,
 *   authenticate: (request: Request) => Promise<{ id: string, email?: string }|null>,
 *   report: (entry: object) => Promise<void>,
 *   version?: string,
 * }} deps `internal`: routes called by the database, not by a person. Each one checks its own token.
 */
export const createHttpHandler = ({ routes, internal = {}, authenticate, report, version = '' }) => async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  const requestId = (request.headers.get('x-request-id') || crypto.randomUUID()).slice(0, 60)
  const reply = (status, body) =>
    Response.json({ ...body, requestId }, { status, headers: { ...CORS, 'x-request-id': requestId } })
  const route = new URL(request.url).pathname.split('/api/').pop().replace(/\/+$/, '')
  if (request.method === 'GET' && route === 'health') return reply(200, { ok: true, version })

  let user = null
  try {
    if (request.method === 'POST' && Object.hasOwn(internal, route)) return reply(200, { data: await internal[route](await readCommand(request)) })
    if (request.method !== 'POST' || !Object.hasOwn(routes, route)) throw new AppError('NOT_FOUND', `No route ${request.method} ${route}`)
    user = await authenticate(request)
    if (!user) throw new AppError('UNAUTHENTICATED')
    return reply(200, { data: await routes[route](user.id, await readCommand(request)) })
  } catch (e) {
    const expected = e instanceof AppError && e.code !== 'INTERNAL'
    const code = expected ? e.code : 'INTERNAL'
    if (!expected) {
      // Full detail goes to the platform log and the error table; the caller only gets the reference.
      console.error(JSON.stringify({ level: 'error', requestId, route, version, message: e?.message, stack: e?.stack }))
      const cause = e?.cause && { code: e.cause.code, details: e.cause.details, hint: e.cause.hint }
      await report({
        source: 'server', code, message: String(e?.message ?? e).slice(0, 2000), stack: e?.stack?.slice(0, 8000), route,
        context: cause ? { cause } : {}, appVersion: version, requestId, userId: user?.id ?? null,
      }).catch((x) => console.error('error log unavailable', x?.message))
    }
    return reply(httpStatus(code), { error: { code, ...(expected && e.details ? { details: e.details } : {}) } })
  }
}

// JSON, or multipart with a `data` JSON field plus files.
async function readCommand(request) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw new AppError('PAYLOAD_TOO_LARGE')
  try {
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) return asObject(await request.json())
    const form = await request.formData()
    const files = Object.fromEntries([...form].filter(([k, v]) => k !== 'data' && typeof v !== 'string'))
    return { ...asObject(JSON.parse(form.get('data'))), ...files }
  } catch {
    throw new AppError('INVALID_REQUEST', 'Unreadable request body')
  }
}
const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
