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
})
