import { fail } from '../../shared/errors.js'
import { assertCan, can } from '../../access/domain/permissions.js'
import { money } from './money.js'

/** @typedef {import('../../shared/database.js').Row<'remittances'>} Remittance */

export const STATUS = { SENT: 'SENT', RECEIVED: 'RECEIVED', CANCELLED: 'CANCELLED' }
export const OVERDUE_AFTER_HOURS = 24
export const MAX_AGE_DAYS = 7
export const CONSENT = 'Lu et approuvé'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const text = (v, max = 1000) => {
  const s = String(v ?? '').trim()
  if (s.length > max) fail('TEXT_TOO_LONG', `Text is limited to ${max} characters`)
  return s || null
}

/**
 * "SENT" is the first state: nothing exists before the driver has signed.
 * @param {Record<string, any> & { driver: import('../../shared/database.js').Row<'drivers'> }} command
 */
export function sendRemittance({ id, actor, driver, businessDate, declaredAmount, consent, handoverPhoto, signature, now }) {
  assertCan(actor, 'remittance.send')
  if (!UUID.test(id ?? '')) fail('INVALID_ID')
  if (!driver?.isActive) fail('DRIVER_NOT_FOUND')
  if (driver.supervisorId && driver.supervisorId !== actor.id) fail('NOT_YOUR_DRIVER')
  if (driver.userId && driver.userId === actor.id) fail('SAME_PERSON', 'A driver cannot collect their own cash')
  assertBusinessDate(businessDate, now)
  if (consent !== true) fail('CONSENT_REQUIRED')
  if (!handoverPhoto) fail('PHOTO_REQUIRED')
  if (!signature) fail('SIGNATURE_REQUIRED')
  return Object.freeze({
    id: id.toLowerCase(),
    driverId: driver.id,
    driverName: driver.fullName,
    supervisorId: actor.id,
    supervisorName: actor.name,
    businessDate,
    declaredAmount: money(declaredAmount),
    handoverPhoto,
    signature,
    signedAt: now.toISOString(),
    status: STATUS.SENT,
  })
}

/** @param {Remittance} remittance */
export function receiveRemittance(remittance, { actor, receivedAmount, receiptPhoto, comment, now }) {
  assertCan(actor, 'remittance.receive')
  // Fixed rule, whatever the configured permissions: two people handle every remittance.
  if (remittance.supervisorId === actor.id) fail('SAME_PERSON', 'The sender cannot receive the same remittance')
  assertStillSent(remittance)
  if (!receiptPhoto) fail('PHOTO_REQUIRED')
  const amount = money(receivedAmount, { allowZero: false })
  const note = text(comment)
  if (amount !== remittance.declaredAmount && !note) fail('COMMENT_REQUIRED', 'A discrepancy must be explained')
  return Object.freeze({
    ...remittance,
    status: STATUS.RECEIVED,
    treasurerId: actor.id,
    treasurerName: actor.name,
    receivedAmount: amount,
    receiptPhoto,
    comment: note,
    receivedAt: now.toISOString(),
  })
}

/** @param {Remittance} remittance */
export function cancelRemittance(remittance, { actor, reason, now }) {
  assertCan(actor, 'remittance.cancel')
  if (remittance.status === STATUS.CANCELLED) failProcessed(remittance)
  if (isHandler(remittance, actor)) fail('HANDLER_CANNOT_CANCEL', 'Neither the sender nor the receiver can cancel a received remittance')
  const why = text(reason)
  if (!why) fail('REASON_REQUIRED')
  return Object.freeze({
    ...remittance,
    status: STATUS.CANCELLED,
    cancelledBy: actor.id,
    cancelledByName: actor.name,
    cancelReason: why,
    cancelledAt: now.toISOString(),
  })
}

// Fixed rule, whatever the configured permissions. Once the cash is counted, those who held it cannot make it disappear.
// Also enforced by guard_remittance in the database.
const isHandler = (r, actor) => r.status === STATUS.RECEIVED && [r.supervisorId, r.treasurerId].includes(actor.id)

/** 'YES', 'NO', or 'SOMEONE_ELSE': has the permission, but handled the cash. @param {Remittance} r */
export function mayCancel(r, actor) {
  if (!can(actor, 'remittance.cancel') || r.status === STATUS.CANCELLED) return 'NO'
  return isHandler(r, actor) ? 'SOMEONE_ELSE' : 'YES'
}

/** @param {Remittance} r */
export const discrepancy = (r) => (r.status === STATUS.RECEIVED ? r.receivedAmount - r.declaredAmount : 0)

/** @param {Remittance} r */
export const isOverdue = (r, now = new Date()) =>
  r.status === STATUS.SENT && now - new Date(r.signedAt) > OVERDUE_AFTER_HOURS * 3_600_000

/** What the signature commits to. Key order is fixed, so the hash can be recomputed later. @param {Partial<Remittance>} r */
export const signedContent = (r, photoHash, signatureHash) =>
  JSON.stringify([
    r.id, r.driverId, r.driverName, r.supervisorId, r.businessDate, r.declaredAmount,
    r.signedAt, CONSENT, photoHash, signatureHash,
  ])

function assertStillSent(r) {
  if (r.status !== STATUS.SENT) failProcessed(r)
}
const failProcessed = (r) => fail('ALREADY_PROCESSED', `Remittance is ${r.status}`, { status: r.status })

function assertBusinessDate(d, now) {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? Date.parse(d) : NaN
  // One day of tolerance: the server runs in UTC, users may be ahead of it.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== d) fail('INVALID_DATE')
  if (time > now.getTime() + 86_400_000) fail('DATE_IN_FUTURE')
  if (time < Date.parse(now.toISOString().slice(0, 10)) - MAX_AGE_DAYS * 86_400_000) fail('DATE_TOO_OLD')
}
