import { store } from '../../lib/store.js'
import { uuid } from '../../lib/uuid.js'
import { VERSION } from '../../version.js'
import { renameKeys, toCamel, toSnake } from '../shared/database.js'
import { fail } from '../shared/errors.js'
import { systemClock, webCrypto } from '../shared/runtime.js'
import { assertCan, can, DEFAULT_ROLES } from '../access/domain/permissions.js'
import { maySettle, tasksFor } from '../tasks/domain/tasks.js'
import { makeRemittanceUseCases } from '../remittances/application/index.js'

// Demo mode: same use cases as the server, other adapters. Everything stays in this browser.
// A separate database from version 1's "controle-demo": going back to version 1 cannot break it.
const TABLES = ['roles', 'granted', 'profiles', 'drivers', 'remittances', 'events', 'incidents', 'errors', 'files', 'incidentEvents']
export const DEMO_USERS = [
  { id: 'demo-admin', name: 'Awa (administratrice)', roleKey: 'ADMIN' },
  { id: 'demo-supervisor', name: 'Paul (superviseur)', roleKey: 'SUPERVISOR' },
  { id: 'demo-treasurer', name: 'Marie (trésorière)', roleKey: 'TREASURER' },
  { id: 'demo-driver', name: 'Jean Mbarga (chauffeur)', roleKey: 'DRIVER' },
]
const LABELS = { ADMIN: 'Administrateur', SUPERVISOR: 'Superviseur', TREASURER: 'Trésorier', DRIVER: 'Chauffeur' }
/**
 * @template {keyof import('../shared/database.js').Tables} T
 * @typedef {import('../shared/database.js').Row<T>} Row
 */
/**
 * @typedef {{
 *   roles: Row<'roles'>, granted: Row<'rolePermissions'>, profiles: Row<'profiles'>, drivers: Row<'drivers'>, remittances: Row<'remittances'>,
 *   events: Row<'remittanceEvents'>, incidents: Row<'incidents'>, errors: Row<'errorLogs'>, files: Blob,
 *   incidentEvents: Row<'incidentEvents'>,
 * }} Stored
 */
const USER_KEY = 'demo-user'
// Rows already in a browser say `full_name`: same format, so they stay readable. These two tables never did.
const AS_IS = ['remittances', 'files']
const stored = (table, value) => (AS_IS.includes(table) ? value : renameKeys(value, toSnake))
const read = (table, value) => (AS_IS.includes(table) ? value : renameKeys(value, toCamel))

export function demoBackend() {
  let opening
  const open = () =>
    (opening ??= (async () => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open('controle-demo-v2', 2)
        r.onupgradeneeded = ({ oldVersion }) => {
          TABLES.filter((t) => !r.result.objectStoreNames.contains(t)).forEach((t) => r.result.createObjectStore(t))
          // A demo opened before the follow-up of incidents: same new rights as supabase/updates/20270102124040_incident_follow_up.sql.
          if (oldVersion !== 1) return
          for (const [roleKey, permission] of [['DRIVER', 'incident.handle'], ['TREASURER', 'incident.handle'], ['TREASURER', 'incident.read.all']]) {
            r.transaction.objectStore('granted').put(stored('granted', { roleKey, permission }), `${roleKey}/${permission}`)
          }
        }
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
      await seed(db)
      return db
    })())
  const run = (db, table, mode, fn) =>
    new Promise((resolve, reject) => {
      const t = db.transaction(table, mode)
      const req = fn(t.objectStore(table))
      t.oncomplete = () => resolve(req?.result)
      t.onerror = t.onabort = () => reject(t.error)
    })
  /** @template {keyof Stored} T @param {T} t @returns {Promise<Stored[T][]>} */
  const all = async (t) => (await run(await open(), t, 'readonly', (s) => s.getAll())).map((v) => read(t, v))
  /** @template {keyof Stored} T @param {T} t @returns {Promise<Stored[T]>} */
  const get = async (t, k) => read(t, await run(await open(), t, 'readonly', (s) => s.get(k)))
  /** @template {keyof Stored} T @param {T} t @param {string} k @param {Partial<Stored[T]>} v */
  const put = async (t, k, v) => run(await open(), t, 'readwrite', (s) => s.put(stored(t, v), k))
  const del = async (t, k) => run(await open(), t, 'readwrite', (s) => s.delete(k))

  async function seed(db) {
    if (await run(db, 'roles', 'readonly', (s) => s.count())) return
    const at = new Date().toISOString()
    const write = (t, k, v) => run(db, t, 'readwrite', (s) => s.put(stored(t, v), k))
    for (const [key, permissions] of Object.entries(DEFAULT_ROLES)) {
      await write('roles', key, { key, label: LABELS[key], isSystem: true, createdAt: at })
      for (const permission of permissions) await write('granted', `${key}/${permission}`, { roleKey: key, permission })
    }
    for (const u of DEMO_USERS) {
      await write('profiles', u.id, { userId: u.id, email: `${u.roleKey.toLowerCase()}@demo.local`, fullName: u.name, roleKey: u.roleKey, isActive: true, createdAt: at })
    }
    const driver = (id, fullName, phone, userId) => write('drivers', id, { id, fullName, phone, supervisorId: 'demo-supervisor', userId, isActive: true, createdAt: at })
    await driver('driver-1', 'Jean Mbarga', '6 77 00 00 01', 'demo-driver')
    await driver('driver-2', 'Esther Ngo', '6 77 00 00 02', null)
  }

  const myId = () => {
    try {
      return DEMO_USERS.find((u) => u.id === localStorage.getItem(USER_KEY))?.id ?? DEMO_USERS[0].id
    } catch {
      return DEMO_USERS[0].id
    }
  }
  const actor = async (id) => {
    const p = await get('profiles', id)
    if (!p) return null
    const granted = (await all('granted')).filter((g) => g.roleKey === p.roleKey)
    return { id: p.userId, name: p.fullName, isActive: p.isActive, roleKey: p.roleKey, permissions: granted.map((g) => g.permission) }
  }
  const me = () => actor(myId())
  const need = async (permission) => {
    const a = await me()
    assertCan(a, permission)
    return a
  }
  const newest = (key) => (a, b) => (a[key] < b[key] ? 1 : -1)

  const event = (r, fromStatus, actorId, actorName) =>
    put('events', `${r.id}/${r.status}`, { remittanceId: r.id, actorId, actorName, fromStatus, toStatus: r.status, occurredAt: new Date().toISOString() })
  const useCases = makeRemittanceUseCases({
    clock: systemClock,
    crypto: { uuid, sha256: async (d) => (crypto.subtle ? webCrypto.sha256(d) : 'demo-without-https') },
    directory: {
      actor,
      async driver(id) {
        const d = await get('drivers', id)
        return d
      },
    },
    evidence: { put: (path, file) => put('files', path, file), remove: (paths) => Promise.all(paths.map((p) => del('files', p))) },
    repository: {
      findById: async (id) => (await get('remittances', id)) ?? null,
      async insert(r) {
        if (await get('remittances', r.id)) fail('CONFLICT')
        await put('remittances', r.id, r)
        await event(r, null, r.supervisorId, r.supervisorName)
        return r
      },
      async saveIf(status, r) {
        if ((await get('remittances', r.id))?.status !== status) return null
        await put('remittances', r.id, r)
        await event(r, status, r.cancelledBy ?? r.treasurerId, r.cancelledByName ?? r.treasurerName)
        return r
      },
    },
  })

  const urls = new Map()
  async function fileUrls(paths) {
    const out = {}
    for (const p of paths.filter(Boolean)) {
      if (!urls.has(p)) {
        const file = await get('files', p)
        if (file) urls.set(p, URL.createObjectURL(file))
      }
      if (urls.has(p)) out[p] = urls.get(p)
    }
    return out
  }

  async function visibleRemittances() {
    const a = await me()
    const rows = await all('remittances')
    if (can(a, 'remittance.read.all')) return rows
    if (!can(a, 'remittance.read.own')) return []
    const mine = (await all('drivers')).find((d) => d.userId === a.id)?.id
    return rows.filter((r) => r.supervisorId === a.id || r.treasurerId === a.id || r.driverId === mine)
  }
  async function visibleIncidents() {
    const a = await me()
    const rows = (await all('incidents')).sort(newest('createdAt'))
    return can(a, 'incident.read.all') ? rows : rows.filter((i) => i.reporterId === a.id || (i.supervisorId === a.id && can(a, 'incident.handle')))
  }
  /** An incident this person may handle. */
  async function handledIncident(id) {
    const a = await need('incident.handle')
    return { a, incident: (await visibleIncidents()).find((i) => i.id === id) ?? fail('FORBIDDEN') }
  }
  async function openIncident(id) {
    const found = await handledIncident(id)
    return found.incident.status === 'RESOLVED' ? fail('INCIDENT_IS_CLOSED') : found
  }
  const incidentEvent = (a, { id = uuid(), ...event }) =>
    put('incidentEvents', id, { id, ...event, authorId: a.id, authorName: a.name, createdAt: new Date().toISOString() })
  async function keepAnAdministrator(change, undo) {
    await change()
    const profiles = await all('profiles')
    const granted = await all('granted')
    const safe = profiles.some((p) => p.isActive && granted.some((g) => g.roleKey === p.roleKey && g.permission === 'access.manage'))
    if (safe) return
    await undo()
    fail('LAST_ADMIN')
  }

  return {
    me,
    demoUsers: DEMO_USERS,
    switchUser(id) {
      localStorage.setItem(USER_KEY, id)
      location.hash = '#/'
      location.reload()
    },
    access: {
      async overview() {
        await need('access.manage')
        const [roles, granted, profiles] = await Promise.all([all('roles'), all('granted'), all('profiles')])
        return { roles: roles.sort((a, b) => (a.createdAt > b.createdAt ? 1 : a.createdAt < b.createdAt ? -1 : 0)), granted, profiles }
      },
      async grant(role, permissions) {
        await need('access.manage')
        for (const permission of permissions) await put('granted', `${role}/${permission}`, { roleKey: role, permission })
      },
      async revoke(role, permission) {
        await need('access.manage')
        const k = `${role}/${permission}`
        await keepAnAdministrator(() => del('granted', k), () => put('granted', k, { roleKey: role, permission }))
      },
      async createRole(key, label) {
        await need('access.manage')
        if (await get('roles', key)) fail('CONFLICT')
        await put('roles', key, { key, label, isSystem: false, createdAt: new Date().toISOString() })
      },
      async deleteRole(key) {
        await need('access.manage')
        if ((await all('profiles')).some((p) => p.roleKey === key)) fail('ROLE_IN_USE')
        for (const g of (await all('granted')).filter((x) => x.roleKey === key)) await del('granted', `${key}/${g.permission}`)
        await del('roles', key)
      },
      async updateProfile(id, patch) {
        await need('access.manage')
        const before = await get('profiles', id)
        await keepAnAdministrator(() => put('profiles', id, { ...before, ...patch }), () => put('profiles', id, before))
      },
      createAccount: async () => fail('DEMO_ONLY'),
      setPassword: async () => fail('DEMO_ONLY'),
    },
    activity: { list: async (_options) => [] }, // written by the database, see ActivityLog.jsx
    drivers: {
      async list() {
        const a = await me()
        const rows = (await all('drivers')).sort((x, y) => x.fullName.localeCompare(y.fullName))
        return can(a, 'driver.manage.all') ? rows : rows.filter((d) => d.supervisorId === a.id || d.userId === a.id)
      },
      async save({ id = uuid(), ...row }) {
        const a = await me()
        if (!can(a, 'driver.manage') && !can(a, 'driver.manage.all')) fail('FORBIDDEN')
        const before = (await get('drivers', id)) ?? { id, isActive: true, userId: null, supervisorId: a.id, createdAt: new Date().toISOString() }
        await put('drivers', id, { ...before, ...row })
      },
    },
    remittances: {
      /** @param {{ status?: string[], limit?: number }} [options] */
      list: async ({ status, limit = 100 } = {}) =>
        (await visibleRemittances()).filter((r) => !status || status.includes(r.status)).sort(newest('signedAt')).slice(0, limit),
      get: async (id) => (await visibleRemittances()).find((r) => r.id === id) ?? null,
      events: async (id) => (await all('events')).filter((e) => e.remittanceId === id).sort((a, b) => (a.occurredAt > b.occurredAt ? 1 : -1)),
      fileUrls,
      send: (command) => useCases.send(myId(), command),
      receive: (command) => useCases.receive(myId(), command),
      cancel: (command) => useCases.cancel(myId(), command),
    },
    tasks: {
      /** @param {import('../tasks/domain/tasks.js').Actor} a */
      async list(a) {
        const driverId = (await all('drivers')).find((d) => d.userId === a.id)?.id
        return tasksFor({ ...a, driverId }, await visibleRemittances(), await visibleIncidents(), await all('incidentEvents'))
      },
    },
    incidents: {
      list: visibleIncidents,
      get: async (id) => (await visibleIncidents()).find((i) => i.id === id) ?? null,
      async report({ id, vehicleId, kind, description }, blobs) {
        const a = await need('incident.report')
        const photos = blobs.map((_, i) => `${a.id}/${id}/${i + 1}.jpg`)
        for (const [i, b] of blobs.entries()) await put('files', photos[i], b)
        const vehicle = vehicleId && (await store.listVehicles()).find((v) => v.id === vehicleId)
        const driver = (await all('drivers')).find((d) => d.userId === a.id)
        await put('incidents', id, {
          id, vehicleId, kind, description, photos, plate: vehicle?.plate ?? null, reporterId: a.id, reporterName: a.name,
          supervisorId: driver?.supervisorId ?? null, status: 'OPEN', createdAt: new Date().toISOString(),
        })
      },
      events: async (incidentId) => (await all('incidentEvents')).filter((e) => e.incidentId === incidentId).sort((x, y) => (x.createdAt > y.createdAt ? 1 : -1)),
      async take({ id, handlerId }) {
        const { a, incident } = await openIncident(id)
        if ((incident.handlerId ?? null) !== (handlerId ?? null)) fail('ALREADY_TAKEN')
        await put('incidents', id, { ...incident, handlerId: a.id, handlerName: a.name, handledAt: new Date().toISOString() })
        await incidentEvent(a, { incidentId: id, kind: 'TAKEN' })
      },
      async addNote({ id, incidentId, body, amount = null, toRefund = false }, blob) {
        const { a } = await handledIncident(incidentId)
        const photo = blob ? `${a.id}/${incidentId}/note-${id}.jpg` : null
        if (blob) await put('files', photo, blob)
        await incidentEvent(a, { id, incidentId, kind: 'NOTE', body, amount, toRefund, photo })
      },
      async settle(id, comment) {
        const a = await me()
        const note = await get('incidentEvents', id)
        if (note?.settledAt) fail('ALREADY_SETTLED')
        if (!note || !maySettle(a, note)) fail('FORBIDDEN')
        await put('incidentEvents', id, { ...note, settledBy: a.id, settledByName: a.name, settledAt: new Date().toISOString(), settledComment: comment || null })
      },
      async resolve(id, resolution) {
        const { a, incident } = await openIncident(id)
        await put('incidents', id, { ...incident, status: 'RESOLVED', resolution, resolvedByName: a.name, resolvedAt: new Date().toISOString() })
      },
      photoUrls: fileUrls,
    },
    errors: {
      list: async () => (await need('error.read'), (await all('errors')).sort(newest('createdAt')).slice(0, 200)),
      async resolve(ids) {
        for (const id of ids) await put('errors', id, { ...(await get('errors', id)), resolvedAt: new Date().toISOString() })
      },
      async report(entry) {
        const id = uuid()
        await put('errors', id, { id, ...entry, appVersion: VERSION, userId: myId(), createdAt: new Date().toISOString() })
      },
    },
  }
}
