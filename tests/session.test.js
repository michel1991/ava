import { expect, it } from 'vitest'
import { supabaseBackend } from '../src/modules/backend/supabaseBackend.js'

const ROWS = {
  profiles: { user_id: 'u', full_name: 'Paul', role_key: 'SUPERVISOR', is_active: true },
  role_permissions: [{ role_key: 'SUPERVISOR', permission: 'remittance.send' }, { role_key: 'TREASURER', permission: 'remittance.receive' }],
}
// Nothing is answered until `answer()`: what has been asked by then was asked at the same time.
function setup(rows = ROWS) {
  const asked = []
  let answer
  const ready = new Promise((resolve) => (answer = resolve))
  const from = (name) => {
    asked.push(name)
    const query = { select: () => query, eq: () => query, maybeSingle: () => query, then: (done) => ready.then(() => done({ data: rows[name], error: null })) }
    return query
  }
  const auth = { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) }
  return { backend: supabaseBackend({ from, auth }), asked, answer }
}

it('asks for the profile and the rights at the same time, and keeps only the rights of the role', async () => {
  const { backend, asked, answer } = setup()
  const me = backend.me()
  await new Promise((resolve) => setTimeout(resolve))
  expect(asked).toEqual(['profiles', 'role_permissions'])
  answer()
  expect(await me).toEqual({ id: 'u', name: 'Paul', roleKey: 'SUPERVISOR', isActive: true, permissions: ['remittance.send'] })
})

it('gives no right to an account without a role or without a profile', async () => {
  for (const profiles of [{ ...ROWS.profiles, role_key: null }, null]) {
    const { backend, answer } = setup({ ...ROWS, profiles })
    answer()
    expect((await backend.me()).permissions).toEqual([])
  }
})
