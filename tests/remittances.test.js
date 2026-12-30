import { describe, expect, it } from 'vitest'
import { discrepancy, isOverdue } from '../src/modules/remittances/domain/remittance.js'
import { ID, jpeg, NOW, person, sendCommand, world } from './support.js'

const code = (p) => p.then(() => 'NO_ERROR', (e) => e.code ?? e.message)

describe('send', () => {
  it('creates a signed remittance with its evidence', async () => {
    const w = world()
    const r = await w.send('sup', sendCommand())
    expect(r).toMatchObject({ status: 'SENT', declaredAmount: 25000, driverName: 'Jean', supervisorId: 'sup' })
    expect(r.contentHash).toMatch(/^[0-9a-f]{64}$/)
    expect([...w.files.keys()].sort()).toEqual([r.handoverPhoto, r.signature].sort())
  })
  it.each([
    ['CONSENT_REQUIRED', { consent: false }],
    ['PHOTO_REQUIRED', { photo: undefined }],
    ['SIGNATURE_REQUIRED', { signature: undefined }],
    ['INVALID_IMAGE', { photo: new Blob(['<script>']) }],
    ['INVALID_AMOUNT', { declaredAmount: 0 }],
    ['INVALID_AMOUNT', { declaredAmount: 12.5 }],
    ['INVALID_AMOUNT', { declaredAmount: '1e5' }],
    ['INVALID_DATE', { businessDate: '2027-02-30' }],
    ['DATE_IN_FUTURE', { businessDate: '2027-01-15' }],
    ['DATE_TOO_OLD', { businessDate: '2027-01-02' }],
    ['DRIVER_NOT_FOUND', { driverId: 'd2' }],
    ['NOT_YOUR_DRIVER', { driverId: 'd3' }],
    ['INVALID_ID', { id: '../x' }],
  ])('refuses: %s', async (expected, extra) => {
    const w = world()
    expect(await code(w.send('sup', sendCommand(extra)))).toBe(expected)
    expect(w.files.size).toBe(0)
  })
  it.each(['tre', 'adm', 'dri', 'nobody'])('is forbidden to %s by default', async (who) => {
    expect(await code(world().send(who, sendCommand()))).toBe('FORBIDDEN')
  })
  it('a retry returns the first record, without new files', async () => {
    const w = world()
    const first = await w.send('sup', sendCommand())
    expect(await w.send('sup', sendCommand())).toEqual(first)
    expect(w.files.size).toBe(2)
    expect(await code(w.send('sup', sendCommand({ declaredAmount: 1 })))).toBe('ALREADY_SENT')
  })
  it('a corrected date is never silently ignored', async () => {
    const w = world()
    await w.send('sup', sendCommand())
    expect(await code(w.send('sup', sendCommand({ businessDate: '2027-01-09' })))).toBe('ALREADY_SENT')
    expect(w.rows.get(ID).businessDate).toBe('2027-01-10')
    expect(w.files.size).toBe(2)
  })
  it('another person cannot reuse an id', async () => {
    const w = world({ people: [person('sup', 'SUPERVISOR'), person('sup2', 'SUPERVISOR')] })
    await w.send('sup', sendCommand())
    expect(await code(w.send('sup2', sendCommand({ driverId: 'd3' })))).toBe('CONFLICT')
  })
  it('accepts a working day up to 7 days back', async () => {
    expect((await world().send('sup', sendCommand({ businessDate: '2027-01-03' }))).status).toBe('SENT')
  })
  it('removes the files when the database refuses, keeps them when only the answer is lost', async () => {
    const refused = world({ failOn: { insertBefore: true } })
    expect(await code(refused.send('sup', sendCommand()))).toBe('db down')
    expect(refused.files.size).toBe(0)
    const lost = world({ failOn: { insertAfter: true } })
    expect((await lost.send('sup', sendCommand())).status).toBe('SENT')
    expect(lost.files.size).toBe(2)
  })
})

describe('receive', () => {
  const receive = (extra) => ({ id: ID, receivedAmount: 25000, photo: jpeg(2), ...extra })
  it('closes the remittance; the comment is optional when amounts match', async () => {
    const w = world()
    await w.send('sup', sendCommand())
    const r = await w.receive('tre', receive())
    expect(r).toMatchObject({ status: 'RECEIVED', treasurerId: 'tre', comment: null })
    expect(discrepancy(r)).toBe(0)
  })
  it('requires a comment when amounts differ', async () => {
    const w = world()
    await w.send('sup', sendCommand())
    expect(await code(w.receive('tre', receive({ receivedAmount: 20000 })))).toBe('COMMENT_REQUIRED')
    const r = await w.receive('tre', receive({ receivedAmount: 20000, comment: 'Il manque 5 000' }))
    expect(discrepancy(r)).toBe(-5000)
  })
  it('never lets the sender receive, even with every permission', async () => {
    const all = person('boss', 'SUPERVISOR', { permissions: ['remittance.send', 'remittance.receive'] })
    const w = world({ people: [all] })
    w.ports.directory.driver = async () => ({ id: 'd1', fullName: 'Jean', supervisorId: null, userId: null, isActive: true })
    await w.send('boss', sendCommand())
    expect(await code(w.receive('boss', receive()))).toBe('SAME_PERSON')
  })
  it('only one of two simultaneous validations wins, and the loser leaves no file', async () => {
    const w = world({ people: [person('sup', 'SUPERVISOR'), person('tre', 'TREASURER'), person('tre2', 'TREASURER')] })
    await w.send('sup', sendCommand())
    const results = await Promise.all([code(w.receive('tre', receive())), code(w.receive('tre2', receive()))])
    expect(results.sort()).toEqual(['ALREADY_PROCESSED', 'NO_ERROR'])
    expect(w.files.size).toBe(3)
  })
  it('refuses a deactivated account', async () => {
    const w = world({ people: [person('sup', 'SUPERVISOR'), person('tre', 'TREASURER', { isActive: false })] })
    await w.send('sup', sendCommand())
    expect(await code(w.receive('tre', receive()))).toBe('FORBIDDEN')
  })
})

describe('cancel', () => {
  it('needs a reason, works only while SENT', async () => {
    const w = world()
    await w.send('sup', sendCommand())
    expect(await code(w.cancel('sup', { id: ID, reason: 'x' }))).toBe('FORBIDDEN')
    expect(await code(w.cancel('adm', { id: ID, reason: '  ' }))).toBe('REASON_REQUIRED')
    expect((await w.cancel('adm', { id: ID, reason: 'Montant faux' })).status).toBe('CANCELLED')
    expect(await code(w.receive('tre', { id: ID, receivedAmount: 25000, photo: jpeg() }))).toBe('ALREADY_PROCESSED')
  })
})

it('a sent remittance is overdue after 24 hours', () => {
  const r = { status: 'SENT', signedAt: '2027-01-09T11:00:00Z' }
  expect(isOverdue(r, NOW)).toBe(true)
  expect(isOverdue({ ...r, signedAt: '2027-01-10T11:00:00Z' }, NOW)).toBe(false)
  expect(isOverdue({ ...r, status: 'RECEIVED' }, NOW)).toBe(false)
})
