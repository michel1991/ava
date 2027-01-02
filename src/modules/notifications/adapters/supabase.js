import { fail } from '../../shared/errors.js'
import { openTables, translator } from '../../shared/database.js'
import { TABLES } from '../../shared/schema.js'
import { unwrap } from '../../shared/supabase.js'

// Server-side adapters: `db` holds the service key.

/** @returns {import('../application/index.js').Ports['subscriptions']} */
export const supabaseSubscriptions = (db, { pushSubscriptions } = openTables(db, unwrap)) => ({
  save: (subscription) => pushSubscriptions.upsert([subscription]),
  remove: (where) => pushSubscriptions.remove(where),
  get: (endpoint) => pushSubscriptions.get({ endpoint }),
})

/** @returns {import('../application/index.js').Ports['person']} */
export const supabasePerson = (db, directory, { drivers } = openTables(db, unwrap)) => async (userId) => {
  const [actor, driver] = await Promise.all([directory.actor(userId), drivers.get({ userId })])
  return actor && { ...actor, driverId: driver?.id }
}

/** @returns {import('../application/index.js').Ports['queue']} */
export const supabaseQueue = (db, tables = openTables(db, unwrap)) => ({
  async claim(token) {
    const answer = await db.rpc('claim_push_deliveries', { token: String(token) })
    if (answer.error?.message === 'FORBIDDEN' || answer.error?.code === '22P02') fail('FORBIDDEN')
    return unwrap(answer).map(translator(TABLES.pushDeliveries).fromRow)
  },
  update: (id, changes) => tables.pushDeliveries.update({ id }, changes),
  subject: (table, id) => tables[table].get({ id }),
})
