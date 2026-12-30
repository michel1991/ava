import { cancelRemittance } from '../domain/remittance.js'
import { fail } from '../../shared/errors.js'
import { assertCan } from '../../access/domain/permissions.js'

/** @param {import('./ports.js').Ports} ports */
export const makeCancelRemittance = ({ repository, directory, clock }) => async (actorId, { id, reason }) => {
  const actor = await directory.actor(actorId)
  assertCan(actor, 'remittance.cancel')
  const current = (await repository.findById(id)) ?? fail('NOT_FOUND')
  const next = cancelRemittance(current, { actor, reason, now: clock.now() })
  return (await repository.saveIfSent(next)) ?? fail('ALREADY_PROCESSED')
}
