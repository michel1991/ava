import { fail } from '../../shared/errors.js'

export const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAGIC = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47] }

// Trusts the bytes, not the declared type. Returns the extension.
export async function checkImage(file, missingCode) {
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) fail(missingCode)
  if (file.size > MAX_FILE_BYTES) fail('PAYLOAD_TOO_LARGE')
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const ext = Object.keys(MAGIC).find((k) => MAGIC[k].every((b, i) => head[i] === b))
  return ext ?? fail('INVALID_IMAGE')
}
