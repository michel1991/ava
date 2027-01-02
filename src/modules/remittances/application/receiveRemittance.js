import { STATUS, receiveRemittance } from '../domain/remittance.js'
import { fail } from '../../shared/errors.js'
import { assertCan } from '../../access/domain/permissions.js'
import { checkImage } from './evidenceFile.js'

/** @param {import('./ports.js').Ports} ports */
export const makeReceiveRemittance = ({ repository, evidence, directory, clock, crypto }) => async (actorId, command) => {
  const { id, receivedAmount, comment, photo } = command
  const actor = await directory.actor(actorId)
  assertCan(actor, 'remittance.receive') // before the lookup: do not reveal whether an id exists
  const current = (await repository.findById(id)) ?? fail('NOT_FOUND')

  // Retry of a request that did go through.
  if (current.status === STATUS.RECEIVED && current.treasurerId === actorId && current.receivedAmount === Number(receivedAmount)) {
    return current
  }

  const ext = await checkImage(photo, 'PHOTO_REQUIRED')
  const receiptPhoto = `${current.id}/${crypto.uuid()}-receipt.${ext}`
  const next = receiveRemittance(current, { actor, receivedAmount, receiptPhoto, comment, now: clock.now() })

  try {
    await evidence.put(receiptPhoto, photo)
    return (await repository.saveIf(STATUS.SENT, next)) ?? fail('ALREADY_PROCESSED')
  } catch (e) {
    // The answer may be lost although the write succeeded: look before deleting evidence.
    /** @type {import('./ports.js').Remittance} */
    const stored = await repository.findById(id).catch(() => undefined) // undefined = unknown, keep the file
    if (stored?.receiptPhoto === receiptPhoto) return stored
    if (stored !== undefined) await evidence.remove([receiptPhoto]).catch(() => {})
    throw e
  }
}
