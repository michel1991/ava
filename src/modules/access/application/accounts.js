import { assertCan } from '../domain/permissions.js'
import { fail } from '../../shared/errors.js'

const checkPassword = (p) => {
  if (typeof p !== 'string' || p.length < 8) fail('WEAK_PASSWORD', 'Password must have at least 8 characters')
}

/**
 * Accounts are created by an administrator: public sign-up stays disabled.
 * @param {{ directory: import('../../remittances/application/ports.js').Directory, identity: IdentityProvider }} ports
 *
 * @typedef {Object} IdentityProvider
 * @property {(a: { email: string, password: string, fullName: string, roleKey: string }) => Promise<string>} createAccount
 * @property {(userId: string, password: string) => Promise<void>} setPassword
 */
export const makeCreateAccount = ({ directory, identity }) => async (actorId, { email, password, fullName, roleKey }) => {
  assertCan(await directory.actor(actorId), 'access.manage')
  const cleanEmail = String(email ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) fail('INVALID_EMAIL')
  if (!String(fullName ?? '').trim()) fail('NAME_REQUIRED')
  if (!roleKey) fail('ROLE_REQUIRED')
  checkPassword(password)
  return { id: await identity.createAccount({ email: cleanEmail, password, fullName: fullName.trim(), roleKey }) }
}

export const makeSetPassword = ({ directory, identity }) => async (actorId, { userId, password }) => {
  assertCan(await directory.actor(actorId), 'access.manage')
  if (!userId) fail('NOT_FOUND')
  checkPassword(password)
  await identity.setPassword(userId, password)
  return { id: userId }
}
