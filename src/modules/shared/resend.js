import { uuid } from '../../lib/uuid.js'
import { fail } from './errors.js'

// After a network cut, the same form is sent again with the same id: nothing is recorded twice.

/** Sends each photo once and returns its path. A photo taken again is another file, with another path. */
export function photoSender(upload) {
  const sent = new WeakMap()
  return async (folder, name, blob) => {
    if (!sent.has(blob)) {
      const path = `${folder}/${name}-${uuid()}.jpg`
      await upload(path, blob)
      sent.set(blob, path)
    }
    return sent.get(blob)
  }
}

const text = (value) => JSON.stringify(value && typeof value === 'object' ? Object.entries(value).sort() : (value ?? null))

/**
 * The id is already taken: the first attempt went through and only its answer was lost. Returns that record.
 * If the form was corrected in between, says so: never report the correction as saved.
 */
export async function insertOnce(row, fields, { insert, find }) {
  try {
    return await insert(row)
  } catch (e) {
    if (e.code !== 'CONFLICT' && e.code !== '23505') throw e
    const saved = await find(row.id)
    return saved && fields.every((f) => text(saved[f]) === text(row[f])) ? saved : fail('ALREADY_RECORDED')
  }
}
