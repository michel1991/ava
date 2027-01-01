import { expect, it, vi } from 'vitest'
import { createHttpHandler } from '../src/modules/shared/http.js'
import { fail } from '../src/modules/shared/errors.js'
import { jpeg } from './support.js'

const setup = (route) => {
  const report = vi.fn(async () => {})
  const handle = createHttpHandler({
    version: 't', report, routes: { 'x/y': route },
    authenticate: async (r) => (r.headers.get('authorization') ? { id: 'u1' } : null),
  })
  const post = (body, path = 'x/y', headers = { authorization: 'Bearer t' }) =>
    handle(new Request(`http://h/functions/v1/api/${path}`, { method: 'POST', body, headers }))
  return { report, post, handle }
}

it('passes fields and files to the use case', async () => {
  const { post } = setup(async (who, c) => ({ who, a: c.a, size: c.photo.size }))
  const form = new FormData()
  form.append('data', '{"a":1}')
  form.append('photo', jpeg(), 'photo')
  const r = await post(form)
  expect(r.status).toBe(200)
  expect((await r.json()).data).toEqual({ who: 'u1', a: 1, size: 4 })
})
it('maps expected refusals to a status and does not log them', async () => {
  const { post, report } = setup(async () => fail('FORBIDDEN'))
  const r = await post('{}')
  expect(r.status).toBe(403)
  expect((await r.json()).error.code).toBe('FORBIDDEN')
  expect(report).not.toHaveBeenCalled()
})
it('logs unexpected failures with the reference given to the caller, and hides the detail', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { post, report } = setup(async () => { throw new Error('secret table name') })
  const r = await post('{}')
  const body = await r.json()
  expect(r.status).toBe(500)
  expect(JSON.stringify(body)).not.toContain('secret')
  expect(report.mock.calls[0][0]).toMatchObject({ requestId: body.requestId, message: 'secret table name', route: 'x/y', userId: 'u1' })
  log.mockRestore()
})
it('refuses unknown routes, missing tokens and unreadable bodies', async () => {
  const { post } = setup(async () => ({}))
  expect((await post('{}', 'nope')).status).toBe(404)
  expect((await post('{}', 'constructor')).status).toBe(404)
  expect((await post('{}', 'x/y', {})).status).toBe(401)
  expect((await post('not json')).status).toBe(422)
})
it('an internal route works without an account: it checks its own token', async () => {
  const handle = createHttpHandler({
    routes: {}, internal: { 'x/job': async ({ token }) => (token === 't' ? { done: 1 } : fail('FORBIDDEN')) }, authenticate: async () => null, report: async () => {},
  })
  const call = (body) => handle(new Request('http://h/api/x/job', { method: 'POST', body }))
  expect((await call('{"token":"t"}')).status).toBe(200)
  expect((await call('{}')).status).toBe(403)
})
