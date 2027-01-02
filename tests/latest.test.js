import { expect, it } from 'vitest'
import { supabaseStore } from '../src/lib/store.js'

it('a vehicle last inspected more than 500 inspections ago still shows its last one', async () => {
  const inspections = [
    ...Array.from({ length: 500 }, (_, i) => ({ id: `n${i}`, vehicle_id: 'busy', created_at: '2027-01-02', new_count: 0 })),
    { id: 'old', vehicle_id: 'quiet', created_at: '2026-01-01', new_count: 1 },
  ]
  const tables = { inspections, vehicles: [{ id: 'busy' }, { id: 'quiet' }, { id: 'never' }] }
  const from = (name) => {
    let rows = tables[name]
    const query = {
      select: () => query, order: () => query,
      eq: (column, value) => ((rows = rows.filter((r) => r[column] === value)), query),
      limit: (n) => ((rows = rows.slice(0, n)), query),
      then: (done) => done({ data: rows, error: null }),
    }
    return query
  }
  const latest = await supabaseStore(/** @type {any} */ ({ from })).latestByVehicle()
  expect(Object.values(latest).map((r) => r.id)).toEqual(['n0', 'old'])
  expect(latest.busy.detections).toBeUndefined()
})

it('the list knows which inspections the AI did not look at, without loading the detections', async () => {
  const inspections = [
    { id: 'a', vehicle_id: 'v1', created_at: '2027-01-02', new_count: 0, detections: '{}' },
    { id: 'b', vehicle_id: 'v2', created_at: '2027-01-01', new_count: 0, detections: '{"avant":[]}' },
  ]
  const from = () => {
    let rows = inspections
    let columns
    const query = {
      select: (c) => ((columns = c.split(',')), query), order: () => query, limit: () => query,
      eq: (column, value) => ((rows = rows.filter((r) => r[column] === value)), query),
      then: (done) => done({ data: rows.map((r) => Object.fromEntries(columns.map((c) => [c, r[c]]))), error: null }),
    }
    return query
  }
  const latest = await supabaseStore(/** @type {any} */ ({ from })).latestByVehicle()
  expect(latest.v1.detections).toEqual({})
  expect(latest.v2.detections).toBeUndefined()
})
