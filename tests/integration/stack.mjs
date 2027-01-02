// Checks a real installation end to end: accounts, permissions, row level security, triggers, files.
//   SUPABASE_URL=http://<node>:30081 ANON_KEY=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:stack
// With SERVICE_ROLE_KEY as well, it also checks the rules that hold even for the server function.
// On an empty Supabase started for the occasion, as on each pull request: npm run test:database
// It creates accounts and records that cannot all be deleted: use a test installation, never production.
import { createClient } from '@supabase/supabase-js'
import { supabaseBackend } from '../../src/modules/backend/supabaseBackend.js'

const { SUPABASE_URL: url, ANON_KEY: key, SERVICE_ROLE_KEY: serverKey, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
const tag = Date.now().toString(36)
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`)
}
const code = (p) => Promise.resolve(p).then(() => 'NO_ERROR', (e) => e.code ?? e.message)
const refuses = async (name, p, expected) => {
  const got = await code(p)
  check(name, got === expected, `expected ${expected}, got ${got}`)
}
async function session(email, password) {
  const sb = createClient(url, key, { auth: { persistSession: false } })
  const { data, error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw error
  return { sb, id: data.user.id, ...supabaseBackend(sb) }
}
const jpeg = (n) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, n])], { type: 'image/jpeg' })
const png = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1])], { type: 'image/png' })
const today = new Date().toISOString().slice(0, 10)

const admin = await session(ADMIN_EMAIL, ADMIN_PASSWORD)
check('first account is administrator', (await admin.me()).permissions.includes('access.manage'))

const password = 'motdepasse-' + tag
const people = {}
for (const [name, roleKey] of [['sup', 'SUPERVISOR'], ['sup2', 'SUPERVISOR'], ['tre', 'TREASURER'], ['dri', 'DRIVER']]) {
  const email = `${name}-${tag}@example.com`
  await admin.access.createAccount({ email, password, fullName: `${name} ${tag}`, roleKey })
  people[name] = await session(email, password)
}
const { sup, sup2, tre, dri } = people
await refuses('same e-mail twice', admin.access.createAccount({ email: `sup-${tag}@example.com`, password, fullName: 'x', roleKey: 'DRIVER' }), 'EMAIL_TAKEN')
await refuses('unknown role', admin.access.createAccount({ email: `z-${tag}@example.com`, password, fullName: 'x', roleKey: 'NOPE' }), 'ROLE_REQUIRED')
await refuses('supervisor cannot create accounts', sup.access.createAccount({ email: `y-${tag}@example.com`, password, fullName: 'x', roleKey: 'ADMIN' }), 'FORBIDDEN')
{
  const { error } = await createClient(url, key, { auth: { persistSession: false } }).auth.signUp({ email: `pub-${tag}@example.com`, password })
  check('public sign-up is closed', Boolean(error), 'sign-up accepted')
}

// --- drivers
await sup.drivers.save({ fullName: `Jean ${tag}`, phone: '677000001' })
const driver = (await sup.drivers.list()).find((d) => d.fullName === `Jean ${tag}`)
check('supervisor owns the driver they add', driver?.supervisorId === sup.id, driver)
check('another supervisor does not see them', !(await sup2.drivers.list()).some((d) => d.id === driver.id))
await refuses('supervisor cannot link an account', sup.drivers.save({ id: driver.id, userId: dri.id }), 'FORBIDDEN')
await admin.drivers.save({ id: driver.id, userId: dri.id })

// --- remittance: send
const id = crypto.randomUUID()
const command = { id, driverId: driver.id, businessDate: today, declaredAmount: 25000, consent: true, photo: jpeg(1), signature: png() }
await refuses('treasurer cannot send', tre.remittances.send(command), 'FORBIDDEN')
await refuses('driver cannot send', dri.remittances.send(command), 'FORBIDDEN')
await refuses('not your driver', sup2.remittances.send(command), 'NOT_YOUR_DRIVER')
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)
await refuses('a day older than 7 days', sup.remittances.send({ ...command, businessDate: daysAgo(8) }), 'DATE_TOO_OLD')
await refuses('no consent', sup.remittances.send({ ...command, consent: false }), 'CONSENT_REQUIRED')
const twice = await Promise.all([sup.remittances.send(command), sup.remittances.send(command)])
check('two simultaneous sends make one remittance', twice.every((r) => r.id === id && r.status === 'SENT') && twice[0].handoverPhoto === twice[1].handoverPhoto, twice)
await refuses('a corrected date is not silently ignored', sup.remittances.send({ ...command, businessDate: daysAgo(1) }), 'ALREADY_SENT')
const r = await sup.remittances.get(id)
check('supervisor sees it', r?.declaredAmount === 25000)
check('its driver sees it', (await dri.remittances.get(id))?.id === id)
check('another supervisor does not', (await sup2.remittances.get(id)) === null)
const seen = await tre.remittances.fileUrls([r.handoverPhoto, r.signature])
check('treasurer gets the photos', Object.keys(seen).length === 2, seen)
const photo = await fetch(seen[r.handoverPhoto] ?? url)
check('the photo downloads', photo.ok && (await photo.arrayBuffer()).byteLength === 4, photo.status)
check('another supervisor does not get the photos', Object.keys(await sup2.remittances.fileUrls([r.handoverPhoto]).catch(() => ({}))).length === 0)

// --- direct database access, bypassing the app
const direct = async (who, q) => (await q(who.sb)).error
check('no direct insert', await direct(sup, (s) => s.from('remittances').insert({ id: crypto.randomUUID() })))
check('no direct update', await direct(tre, (s) => s.from('remittances').update({ status: 'RECEIVED' }).eq('id', id)))
check('no direct delete', await direct(admin, (s) => s.from('remittances').delete().eq('id', id)))
check('no direct evidence upload', await direct(sup, (s) => s.storage.from('remittances').upload(`${id}/x.jpg`, jpeg(9), { contentType: 'image/jpeg' })))
await tre.sb.storage.from('remittances').remove([r.handoverPhoto])
check('evidence cannot be deleted', Object.keys(await sup.remittances.fileUrls([r.handoverPhoto])).length === 1)
await sup.sb.from('profiles').update({ role_key: 'ADMIN' }).eq('user_id', sup.id)
check('nobody promotes themselves', (await sup.me()).roleKey === 'SUPERVISOR')
check('nobody grants themselves an action', await direct(sup, (s) => s.from('role_permissions').insert({ role_key: 'SUPERVISOR', permission: 'access.manage' })))
{
  const anon = createClient(url, key, { auth: { persistSession: false } })
  const results = await Promise.all(['remittances', 'profiles', 'drivers', 'vehicles', 'incidents', 'error_logs'].map((t) => anon.from(t).select('*')))
  check('signed out: nothing is readable', results.every((x) => x.error || x.data.length === 0))
}

// --- remittance: receive
await refuses('supervisor cannot receive', sup.remittances.receive({ id, receivedAmount: 25000, photo: jpeg(2) }), 'FORBIDDEN')
await refuses('a gap needs a comment', tre.remittances.receive({ id, receivedAmount: 24000, photo: jpeg(2) }), 'COMMENT_REQUIRED')
const done = await tre.remittances.receive({ id, receivedAmount: 24000, comment: 'Il manque 1 000', photo: jpeg(2) })
check('treasurer receives', done.status === 'RECEIVED' && done.receivedAmount === 24000, done)
const events = await admin.remittances.events(id)
check('two traced events', events.map((e) => e.toStatus).join() === 'SENT,RECEIVED', events)
check('the log is for the administrator', (await tre.remittances.events(id)).length === 0)

// --- cancel
await refuses('the screen was out of date', admin.remittances.cancel({ id, reason: 'x', status: 'SENT' }), 'ALREADY_PROCESSED')
await admin.access.grant('TREASURER', ['remittance.cancel'])
await refuses('the treasurer cannot cancel what they received', tre.remittances.cancel({ id, reason: 'x', status: 'RECEIVED' }), 'HANDLER_CANNOT_CANCEL')
await admin.access.revoke('TREASURER', 'remittance.cancel')
await admin.access.grant('SUPERVISOR', ['remittance.cancel'])
await refuses('nor the supervisor who sent it', sup.remittances.cancel({ id, reason: 'x', status: 'RECEIVED' }), 'HANDLER_CANNOT_CANCEL')
await admin.access.revoke('SUPERVISOR', 'remittance.cancel')
if (serverKey) {
  // The triggers behind the use cases: a bug in the server function must not get past them either.
  const server = createClient(url, serverKey, { auth: { persistSession: false } })
  const blocked = async (name, query, expected) => {
    const { error } = await query
    check(name, error?.message === expected, error ?? 'accepted')
  }
  const cancelled = { status: 'CANCELLED', cancelled_by: admin.id, cancelled_by_name: 'x', cancel_reason: 'x', cancelled_at: new Date().toISOString() }
  const row = () => server.from('remittances')
  await blocked('server: what was signed never changes', row().update({ ...cancelled, declared_amount: 1 }).eq('id', id), 'REMITTANCE_IS_IMMUTABLE')
  await blocked('server: nor what was counted', row().update({ ...cancelled, received_amount: 1 }).eq('id', id), 'REMITTANCE_IS_IMMUTABLE')
  await blocked('server: a received remittance does not go back', row().update({ status: 'SENT' }).eq('id', id), 'INVALID_TRANSITION')
  await blocked('server: nobody cancels what they received', row().update({ ...cancelled, cancelled_by: tre.id }).eq('id', id), 'HANDLER_CANNOT_CANCEL')
  await blocked('server: a remittance is never deleted', row().delete().eq('id', id), 'REMITTANCE_IS_IMMUTABLE')
  await blocked('server: its trace is never rewritten', server.from('remittance_events').update({ actor_name: 'x' }).eq('remittance_id', id), 'EVENT_IS_IMMUTABLE')
  await blocked('server: nor deleted', server.from('remittance_events').delete().eq('remittance_id', id), 'EVENT_IS_IMMUTABLE')
}
const undone = await admin.remittances.cancel({ id, reason: 'Mauvaise recette', status: 'RECEIVED' })
check('a received remittance is cancelled, and keeps what was counted', undone.status === 'CANCELLED' && undone.receivedAmount === 24000 && undone.treasurerId === tre.id, undone)
check('with its trace', (await admin.remittances.events(id)).at(-1).fromStatus === 'RECEIVED')
await refuses('it is cancelled once', admin.remittances.cancel({ id, reason: 'x', status: 'CANCELLED' }), 'ALREADY_PROCESSED')
check('the treasurer is told', (await tre.tasks.list(await tre.me())).some((t) => t.type === 'REMITTANCE_CANCELLED' && t.record.id === id))
const id2 = crypto.randomUUID()
await sup.remittances.send({ ...command, id: id2 })
check('administrator cancels with a reason', (await admin.remittances.cancel({ id: id2, reason: 'Erreur de saisie' })).status === 'CANCELLED')

// --- configurable permissions
await admin.access.createRole(`T_${tag.toUpperCase()}`, `Test ${tag}`)
await admin.access.updateProfile(sup2.id, { roleKey: `T_${tag.toUpperCase()}` })
check('a role without actions sees nothing', (await sup2.sb.from('vehicles').select('*')).data.length === 0 && (await sup2.me()).permissions.length === 0)
await admin.access.grant(`T_${tag.toUpperCase()}`, ['remittance.read.own', 'remittance.read.all', 'remittance.receive'])
const id3 = crypto.randomUUID()
await sup.remittances.send({ ...command, id: id3 })
check('an action ticked by the administrator works at once', (await sup2.remittances.receive({ id: id3, receivedAmount: 25000, photo: jpeg(3) })).status === 'RECEIVED')
await admin.access.updateProfile(sup2.id, { isActive: false })
check('a deactivated account loses access at once', (await sup2.remittances.list()).length === 0)
await refuses('the last administrator cannot be removed', admin.access.updateProfile(admin.id, { isActive: false }), 'LAST_ADMIN')
await refuses('nor lose the management of rights', admin.access.revoke('ADMIN', 'access.manage'), 'LAST_ADMIN')

// --- same person on both sides, even with both permissions
await admin.access.grant('SUPERVISOR', ['remittance.read.all', 'remittance.receive'])
const id4 = crypto.randomUUID()
await sup.remittances.send({ ...command, id: id4 })
await refuses('nobody receives what they sent', sup.remittances.receive({ id: id4, receivedAmount: 25000, photo: jpeg(4) }), 'SAME_PERSON')
await admin.access.revoke('SUPERVISOR', 'remittance.receive')
await admin.access.revoke('SUPERVISOR', 'remittance.read.all')
await admin.remittances.cancel({ id: id4, reason: 'test' })

// --- vehicles (version 1 tables) and incidents
const vehicle = (await sup.sb.from('vehicles').insert({ plate: `T${tag}` }).select().single()).data
check('supervisor adds a vehicle', Boolean(vehicle))
check('driver sees vehicles', (await dri.sb.from('vehicles').select('*').eq('id', vehicle.id)).data.length === 1)
const renamed = await sup.sb.from('vehicles').update({ plate: `U${tag}` }).eq('id', vehicle.id).select().single()
check('supervisor edits a vehicle', renamed.data?.plate === `U${tag}`, renamed.error)
check('driver cannot edit one', Boolean((await dri.sb.from('vehicles').update({ plate: 'X' }).eq('id', vehicle.id).select().single()).error))
await dri.sb.from('vehicles').delete().eq('id', vehicle.id)
check('driver cannot delete one', (await sup.sb.from('vehicles').select('*').eq('id', vehicle.id)).data.length === 1)
check('treasurer sees no vehicle', (await tre.sb.from('vehicles').select('*')).data.length === 0)
const incidentId = crypto.randomUUID()
const incident = { id: incidentId, vehicleId: vehicle.id, kind: 'BREAKDOWN', description: 'Pneu crevé' }
await dri.incidents.report(incident, [jpeg(5)])
const mine = (await sup.incidents.list()).find((i) => i.id === incidentId)
check('the supervisor of the driver sees the incident', mine?.plate === renamed.data.plate && mine?.reporterName.startsWith('dri'), mine)
check('and its photo', Object.keys(await sup.incidents.photoUrls(mine.photos)).length === 1)
await refuses('treasurer cannot report', tre.incidents.report({ ...incident, id: crypto.randomUUID() }, []), 'FORBIDDEN')
check('the treasurer sees it too', (await tre.incidents.get(incidentId))?.id === incidentId)
const [first, second] = await Promise.all([code(sup.incidents.take(mine)), code(tre.incidents.take(mine))])
check('two people tap at the same time: only one takes it', [first, second].sort().join() === 'ALREADY_TAKEN,NO_ERROR', [first, second])
const taken = await dri.incidents.get(incidentId)
await (taken.handlerId === sup.id ? sup : tre).incidents.take(mine)
check('the same tap sent again after a network cut is accepted, and recorded once', (await dri.incidents.events(incidentId)).length === 1)
check('the driver sees who is on it', [sup.id, tre.id].includes(taken.handlerId) && Boolean(taken.handlerName && taken.handledAt), taken)
await dri.sb.from('incidents').update({ handler_id: admin.id }).eq('id', incidentId)
check('nobody can name someone else', (await dri.incidents.get(incidentId)).handlerId === dri.id)
const note = { id: crypto.randomUUID(), incidentId, body: 'Pour le pneu', amount: 30000 }
const proof = jpeg(7)
await tre.incidents.addNote(note, proof)
await tre.incidents.addNote(note, proof)
const history = await dri.incidents.events(incidentId)
check('the history, with a note sent twice recorded once', history.map((e) => e.kind).join() === 'TAKEN,TAKEN,NOTE' && history[2].authorId === tre.id && history[2].amount === 30000, history)
check('the driver gets the photo of the note', Object.keys(await dri.incidents.photoUrls([history[2].photo])).length === 1)
check('nobody writes in the name of the database', await direct(tre, (s) => s.from('incident_events').insert({ incident_id: incidentId, kind: 'TAKEN' })))
check('nor edits a note', await direct(tre, (s) => s.from('incident_events').update({ body: 'x' }).eq('id', note.id)))
await admin.access.updateProfile(sup2.id, { isActive: true, roleKey: 'SUPERVISOR' })
check('another supervisor sees neither the incident nor its history', (await sup2.incidents.get(incidentId)) === null && (await sup2.incidents.events(incidentId)).length === 0)
check('nor the photo of the note', Object.keys(await sup2.incidents.photoUrls([history[2].photo]).catch(() => ({}))).length === 0)
await refuses('and cannot add a note', sup2.incidents.addNote({ id: crypto.randomUUID(), incidentId, body: 'x', amount: 1000 }), 'FORBIDDEN')
await refuses('an amount is positive', tre.incidents.addNote({ id: crypto.randomUUID(), incidentId, body: 'x', amount: -1 }), 'INTERNAL')
await sup.incidents.resolve(incidentId, 'Pneu remplacé')
check('supervisor closes it', (await dri.incidents.list())[0].resolvedByName.startsWith('sup'))
await refuses('nobody rewrites the explanation afterwards', admin.incidents.resolve(incidentId, 'Autre texte'), 'INCIDENT_IS_CLOSED')
await tre.incidents.addNote({ id: crypto.randomUUID(), incidentId, body: 'Remboursé', amount: 3000 })
check('a note can still be added, without reopening it', (await dri.incidents.events(incidentId)).length === 4 && (await dri.incidents.get(incidentId)).status === 'RESOLVED')
const expense = { id: crypto.randomUUID(), incidentId, body: 'Rustine', amount: 2000, toRefund: true }
await dri.incidents.addNote(expense)
await refuses('the supervisor does not settle an expense', sup.incidents.settle(expense.id, ''), 'FORBIDDEN')
await refuses('nor does its author', dri.incidents.settle(expense.id, ''), 'FORBIDDEN')
check('nobody writes who settled it', await direct(tre, (s) => s.from('incident_events').update({ settled_by: admin.id }).eq('id', expense.id)))
await tre.incidents.settle(expense.id, 'Espèces')
check('the driver sees who settled it', (await dri.incidents.events(incidentId)).find((e) => e.id === expense.id).settledByName.startsWith('tre'))
await refuses('an expense is settled once', admin.incidents.settle(expense.id, ''), 'ALREADY_SETTLED')
await refuses('a note without a refund has nothing to settle', admin.incidents.settle(note.id, ''), 'NOTHING_TO_SETTLE')
const ownExpense = { id: crypto.randomUUID(), incidentId, body: 'Taxi', amount: 1500, toRefund: true }
await tre.incidents.addNote(ownExpense)
await refuses('the treasurer does not settle their own expense', tre.incidents.settle(ownExpense.id, ''), 'OWN_EXPENSE')
await admin.incidents.settle(ownExpense.id, '')
const shared = { id: crypto.randomUUID(), incidentId, body: 'Huile', amount: 4000, toRefund: true }
await dri.incidents.addNote(shared)
const settled = await Promise.all([code(tre.incidents.settle(shared.id, 'un')), code(admin.incidents.settle(shared.id, 'deux'))])
check('two people settle at the same time: only one does', settled.sort().join() === 'ALREADY_SETTLED,NO_ERROR', settled)
await refuses('nor takes it', tre.incidents.take({ ...taken, handlerId: dri.id }), 'ALREADY_TAKEN')
const own = { ...incident, id: crypto.randomUUID() }
await dri.incidents.report(own, [])
await dri.incidents.resolve(own.id, 'Réparé sur place')
check('a driver resolves their own incident', (await sup.incidents.get(own.id)).resolvedByName.startsWith('dri'))
await dri.incidents.report(incident, [jpeg(5)]).then(() => check('the same incident under the same id, with another photo', false), (e) => check('an incident sent again is not recorded twice', e.code === 'ALREADY_RECORDED', e.code))

// --- error log
await dri.errors.report({ source: 'client', code: 'TEST', message: `test ${tag}`, stack: 'at x', route: '#/', context: { a: 1 }, userAgent: 'node', requestId: null })
check('administrator reads the error', (await admin.errors.list()).some((e) => e.message === `test ${tag}` && e.userId === dri.id))
check('others do not', (await dri.errors.list()).length === 0)
const bad = await dri.sb.functions.invoke('api/nowhere', { body: {} })
check('unknown route is a clean 404', bad.error?.context?.status === 404)

// --- activity log
await sup.sb.from('vehicles').delete().eq('id', vehicle.id)
const deleted = (await admin.activity.list({ action: 'DELETE' })).find((e) => e.record.id === vehicle.id)
check('a deletion says who did it', deleted?.actorId === sup.id && deleted?.record.plate === renamed.data.plate, deleted)
check('a change of role is logged', (await admin.activity.list()).some((e) => e.record.userId === sup2.id && e.previous?.isActive === true && e.actorId === admin.id))
check('the activity log is for the administrator', (await sup.activity.list()).length === 0)
check('nobody deletes from it', await direct(admin, (s) => s.from('activity_log').delete().eq('id', deleted?.id ?? 0)))

console.log(failures ? `\n${failures} failure(s)` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
