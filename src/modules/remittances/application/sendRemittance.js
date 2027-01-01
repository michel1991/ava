import { signedContent, sendRemittance } from '../domain/remittance.js'
import { AppError, fail } from '../../shared/errors.js'
import { checkImage } from './evidenceFile.js'

/** @param {import('./ports.js').Ports} ports */
export const makeSendRemittance = ({ repository, evidence, directory, clock, crypto }) => async (actorId, command) => {
  const { id, driverId, businessDate, declaredAmount, consent, photo, signature } = command

  // The phone picks the id, so a retry after a network cut finds the first attempt.
  const replay = async () => {
    const found = id ? await repository.findById(id) : null
    if (!found) return null
    if (found.supervisorId !== actorId) fail('CONFLICT', 'This id is already used by another remittance')
    // The first attempt went through but its answer was lost, then the form was corrected: never report the correction as saved.
    const same = found.driverId === driverId && found.businessDate === businessDate && found.declaredAmount === Number(declaredAmount)
    return same ? found : fail('ALREADY_SENT', 'Already recorded with other details')
  }
  const previous = await replay()
  if (previous) return previous

  const [actor, driver] = await Promise.all([directory.actor(actorId), directory.driver(driverId)])
  const photoExt = await checkImage(photo, 'PHOTO_REQUIRED')
  const signatureExt = await checkImage(signature, 'SIGNATURE_REQUIRED')
  const attempt = crypto.uuid() // unique per attempt: cleaning up never touches another attempt's files
  const draft = sendRemittance({
    id, actor, driver, businessDate, declaredAmount, consent,
    handoverPhoto: `${id}/${attempt}-handover.${photoExt}`,
    signature: `${id}/${attempt}-signature.${signatureExt}`,
    now: clock.now(),
  })

  const [photoHash, signatureHash] = await Promise.all(
    [photo, signature].map(async (f) => crypto.sha256(await f.arrayBuffer()))
  )
  const remittance = { ...draft, contentHash: await crypto.sha256(signedContent(draft, photoHash, signatureHash)) }

  const paths = [remittance.handoverPhoto, remittance.signature]
  try {
    await evidence.put(remittance.handoverPhoto, photo)
    await evidence.put(remittance.signature, signature)
    return await repository.insert(remittance)
  } catch (e) {
    // The answer may be lost although the write succeeded: look before deleting evidence.
    /** @type {import('./ports.js').Remittance} */
    const stored = await repository.findById(id).catch(() => undefined) // undefined = unknown, keep the files
    if (stored?.handoverPhoto === remittance.handoverPhoto) return stored
    if (stored !== undefined) await evidence.remove(paths).catch(() => {})
    if (e instanceof AppError && e.code === 'CONFLICT') return (await replay()) ?? Promise.reject(e)
    throw e
  }
}
