import { fail } from '../../shared/errors.js'
import { openTables } from '../../shared/database.js'
import { BUCKETS } from '../../shared/schema.js'
import { unwrap } from '../../shared/supabase.js'

// Server-side adapters. `db` is a Supabase client holding the service key: never import this from the UI.

/** @returns {import('../application/ports.js').RemittanceRepository} */
export const supabaseRepository = (db, { remittances } = openTables(db, unwrap)) => ({
  findById: async (id) => (/^[0-9a-f-]{36}$/i.test(id ?? '') ? remittances.get({ id }) : null),
  insert: (remittance) =>
    remittances.insert(remittance, 'single').catch((e) => {
      if (e.cause?.code === '23505') fail('CONFLICT')
      throw e
    }),
  saveIfSent: ({ id, ...changes }) => remittances.update({ id, status: 'SENT' }, changes, 'maybeSingle'),
})

/** @returns {import('../application/ports.js').EvidenceStore} */
export const supabaseEvidence = (db, bucket = BUCKETS.remittances) => ({
  async put(path, file) {
    const contentType = path.endsWith('.png') ? 'image/png' : 'image/jpeg'
    unwrap(await db.storage.from(bucket).upload(path, await file.arrayBuffer(), { contentType }))
  },
  remove: async (paths) => void unwrap(await db.storage.from(bucket).remove(paths)),
})
