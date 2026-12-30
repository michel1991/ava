import { fail } from '../../shared/errors.js'
import { unwrap } from '../../shared/supabase.js'
import { fromRow, toRow } from './mapping.js'

// Server-side adapters. `db` is a Supabase client holding the service key: never import this from the UI.

/** @returns {import('../application/ports.js').RemittanceRepository} */
export const supabaseRepository = (db) => ({
  findById: async (id) =>
    /^[0-9a-f-]{36}$/i.test(id ?? '') ? fromRow(unwrap(await db.from('remittances').select('*').eq('id', id).maybeSingle())) : null,
  async insert(remittance) {
    const { data, error } = await db.from('remittances').insert(toRow(remittance)).select().single()
    if (error?.code === '23505') fail('CONFLICT')
    return fromRow(unwrap({ data, error }))
  },
  saveIfSent: async ({ id, ...rest }) =>
    fromRow(unwrap(await db.from('remittances').update(toRow(rest)).eq('id', id).eq('status', 'SENT').select().maybeSingle())),
})

/** @returns {import('../application/ports.js').EvidenceStore} */
export const supabaseEvidence = (db, bucket = 'remittances') => ({
  async put(path, file) {
    const contentType = path.endsWith('.png') ? 'image/png' : 'image/jpeg'
    unwrap(await db.storage.from(bucket).upload(path, await file.arrayBuffer(), { contentType }))
  },
  remove: async (paths) => void unwrap(await db.storage.from(bucket).remove(paths)),
})
