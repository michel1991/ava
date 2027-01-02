import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FILE_MS, patientFetch, READ_MS } from '../src/lib/patientFetch.js'
import { supabaseBackend } from '../src/modules/backend/supabaseBackend.js'

// A server that accepts the connection and never answers.
const silence = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(silence))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const open = () => supabaseBackend(createClient('https://api.test', 'key', { global: { fetch: patientFetch }, auth: { persistSession: false } }))
const failure = (promise) => promise.then(() => 'answered', (e) => e.code)

it('a screen that gets no answer says the network is the problem', async () => {
  const code = failure(open().incidents.list())
  await vi.advanceTimersByTimeAsync(READ_MS)
  expect(await code).toBe('NETWORK')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('photos get more time than a screen, then fail too', async () => {
  let code
  failure(open().remittances.send({ id: 'r', photo: new Blob(['p']), signature: new Blob(['s']) })).then((c) => (code = c))
  await vi.advanceTimersByTimeAsync(FILE_MS - 1)
  expect(code).toBeUndefined()
  await vi.advanceTimersByTimeAsync(1)
  expect(code).toBe('NETWORK')
})

it('a photo of an incident fails the same way', async () => {
  const code = failure(open().incidents.report({ id: 'i' }, [new Blob(['p'])]))
  await vi.advanceTimersByTimeAsync(FILE_MS)
  expect(await code).toBe('NETWORK')
})

it('an answer that stops in the middle fails as well', async () => {
  vi.stubGlobal('fetch', async (_url, { signal }) => new Response(new ReadableStream({
    start: (stream) => signal.addEventListener('abort', () => stream.error(signal.reason)),
  })))
  const code = failure(open().incidents.list())
  await vi.advanceTimersByTimeAsync(READ_MS)
  expect(await code).toBe('NETWORK')
})

it('an expense whose answer was lost is not settled twice: the second try says it is done', async () => {
  const lost = failure(open().incidents.settle('e', 'Espèces'))
  await vi.advanceTimersByTimeAsync(READ_MS)
  expect(await lost).toBe('NETWORK') // the dialog stays open with its comment
  vi.stubGlobal('fetch', async () => Response.json({ code: 'P0001', message: 'ALREADY_SETTLED' }, { status: 400 }))
  expect(await failure(open().incidents.settle('e', 'Espèces'))).toBe('ALREADY_SETTLED') // the screen then shows who settled it
})
