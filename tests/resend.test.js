import { expect, it } from 'vitest'
import { supabaseStore } from '../src/lib/store.js'
import { deletionMessage } from '../src/modules/shared/ui/messages.js'

const conflict = { code: '23505', message: 'duplicate key' }

// A small fake of Supabase: one table in memory, and the list of what was done, in order.
function fake({ loseAnswer = false, failDelete = false } = {}) {
  const rows = new Map()
  const done = []
  const answer = (data, error = null) => Promise.resolve({ data, error })
  const from = (table) => {
    let result = () => [...rows.values()]
    const query = {
      select: () => query, eq: () => query, order: () => query,
      insert: (row) => {
        result = () => {
          if (rows.has(row.id)) throw conflict
          rows.set(row.id, row)
          if (loseAnswer) throw ((loseAnswer = false), new TypeError('Failed to fetch'))
          return [row]
        }
        return query
      },
      delete: () => ((result = () => {
        if (failDelete) throw new TypeError('Failed to fetch')
        done.push(`row of ${table}`)
        return [{ id: 'i' }]
      }), query),
      then: (ok, ko) => run((r) => r).then(ok, ko),
      single: () => run((r) => r[0]), maybeSingle: () => run((r) => r[0] ?? null),
    }
    const run = async (pick) => {
      try {
        return await answer(pick(result()))
      } catch (error) {
        return answer(null, error)
      }
    }
    return query
  }
  const storage = { from: () => ({
    upload: (path) => (done.push(path), answer({})),
    remove: (paths) => (done.push(`photos ${paths.length}`), answer(null, { message: 'storage down' })),
  }) }
  return { rows, done, store: supabaseStore(/** @type {any} */ ({ from, storage })) }
}
const form = { id: 'i', vehicleId: 'v', km: 10, driver: null, note: null }

it('an inspection sent again after a lost answer is recorded once, and its photo sent once', async () => {
  const { rows, done, store } = fake({ loseAnswer: true })
  const photo = new Blob(['a'])
  await expect(store.createInspection(form, { avant: photo })).rejects.toThrow('Failed to fetch')
  expect((await store.createInspection(form, { avant: photo })).id).toBe('i')
  expect([rows.size, done.length]).toEqual([1, 1])
})
it('a correction made after a lost answer is never reported as saved', async () => {
  const { store } = fake({ loseAnswer: true })
  const photo = new Blob(['a'])
  await store.createInspection(form, { avant: photo }).catch(() => {})
  await expect(store.createInspection({ ...form, km: 11 }, { avant: photo })).rejects.toMatchObject({ code: 'ALREADY_RECORDED' })
  await expect(store.createInspection(form, { avant: new Blob(['b']) })).rejects.toMatchObject({ code: 'ALREADY_RECORDED' })
})
it('the photos are deleted after the record, and kept when the record could not be deleted', async () => {
  const inspection = /** @type {any} */ ({ id: 'i', photos: { avant: 'p' } })
  const works = fake()
  await works.store.deleteInspection(inspection) // a photo left behind is not a failure
  expect(works.done).toEqual(['row of inspections', 'photos 1'])
  const fails = fake({ failDelete: true })
  await expect(fails.store.deleteInspection(inspection)).rejects.toThrow()
  expect(fails.done).toEqual([])
})
it('a deletion that reached the database but deleted nothing does not blame the connection', () => {
  expect(deletionMessage({ code: 'PGRST116' })).toMatch('n’existe plus')
  expect(deletionMessage(new TypeError('Failed to fetch'))).toMatch('connexion')
})
