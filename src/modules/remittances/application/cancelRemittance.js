import { cancelRemittance, STATUS } from '../domain/remittance.js'
import { fail } from '../../shared/errors.js'
import { assertCan } from '../../access/domain/permissions.js'

/** @param {import('./ports.js').Ports} ports */
export const makeCancelRemittance = ({ repository, directory, clock }) => async (actorId, { id, reason, status = STATUS.SENT }) => {
  const actor = await directory.actor(actorId)
  assertCan(actor, 'remittance.cancel')
  const current = (await repository.findById(id)) ?? fail('NOT_FOUND')
  // `status` is what the person saw: if it was received in the meantime, they must look again before cancelling.
  if (current.status !== status) fail('ALREADY_PROCESSED')
  const next = cancelRemittance(current, { actor, reason, now: clock.now() })
  return (await repository.saveIf(status, next)) ?? fail('ALREADY_PROCESSED')
}
