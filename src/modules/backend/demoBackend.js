import { store } from '../../lib/store.js'
import { uuid } from '../../lib/uuid.js'
import { VERSION } from '../../version.js'
import { fail } from '../shared/errors.js'
import { systemClock, webCrypto } from '../shared/runtime.js'
import { assertCan, can, DEFAULT_ROLES } from '../access/domain/permissions.js'
import { makeRemittanceUseCases } from '../remittances/application/index.js'

// Demo mode: same use cases as the server, other adapters. Everything stays in this browser.
// A separate database from version 1's "controle-demo": going back to version 1 cannot break it.
const TABLES = ['roles', 'granted', 'profiles', 'drivers', 'remittances', 'events', 'incidents', 'errors', 'files']
export const DEMO_USERS = [
  { id: 'demo-admin', name: 'Awa (administratrice)', roleKey: 'ADMIN' },
  { id: 'demo-supervisor', name: 'Paul (superviseur)', roleKey: 'SUPERVISOR' },
  { id: 'demo-treasurer', name: 'Marie (trésorière)', roleKey: 'TREASURER' },
  { id: 'demo-driver', name: 'Jean Mbarga (chauffeur)', roleKey: 'DRIVER' },
]
const LABELS = { ADMIN: 'Administrateur', SUPERVISOR: 'Superviseur', TREASURER: 'Trésorier', DRIVER: 'Chauffeur' }
const USER_KEY = 'demo-user'

export function demoBackend() {
  let opening
  const open = () =>
    (opening ??= (async () => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open('controle-demo-v2', 1)
        r.onupgradeneeded = () => TABLES.forEach((t) => r.result.createObjectStore(t))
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
  const all = async (t) => run(await open(), t, 'readonly', (s) => s.getAll())
  const get = async (t, k) => run(await open(), t, 'readonly', (s) => s.get(k))
  const put = async (t, k, v) => run(await open(), t, 'readwrite', (s) => s.put(v, k))
  const del = async (t, k) => run(await open(), t, 'readwrite', (s) => s.delete(k))

  async function seed(db) {
    if (await run(db, 'roles', 'readonly', (s) => s.count())) return
    const at = new Date().toISOString()
    const write = (t, k, v) => run(db, t, 'readwrite', (s) => s.put(v, k))
    for (const [key, permissions] of Object.entries(DEFAULT_ROLES)) {
      await write('roles', key, { key, label: LABELS[key], is_system: true, created_at: at })
      for (const permission of permissions) await write('granted', `${key}/${permission}`, { role_key: key, permission })
    }
    for (const u of DEMO_USERS) {
      await write('profiles', u.id, { user_id: u.id, email: `${u.roleKey.toLowerCase()}@demo.local`, full_name: u.name, role_key: u.roleKey, is_active: true, created_at: at })
    }
    const driver = (id, full_name, phone, user_id) => write('drivers', id, { id, full_name, phone, supervisor_id: 'demo-supervisor', user_id, is_active: true, created_at: at })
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
    const granted = (await all('granted')).filter((g) => g.role_key === p.role_key)
    return { id: p.user_id, name: p.full_name, isActive: p.is_active, roleKey: p.role_key, permissions: granted.map((g) => g.permission) }
  }
  const me = () => actor(myId())
  const need = async (permission) => {
    const a = await me()
    assertCan(a, permission)
    return a
  }
  const newest = (key) => (a, b) => (a[key] < b[key] ? 1 : -1)

  const event = (r, fromStatus, actorId, actorName) =>
    put('events', `${r.id}/${r.status}`, { remittance_id: r.id, actor_id: actorId, actor_name: actorName, from_status: fromStatus, to_status: r.status, occurred_at: new Date().toISOString() })
  const useCases = makeRemittanceUseCases({
    clock: systemClock,
    crypto: { uuid, sha256: async (d) => (crypto.subtle ? webCrypto.sha256(d) : 'demo-without-https') },
    directory: {
      actor,
      async driver(id) {
        const d = await get('drivers', id)
        return d && { id: d.id, fullName: d.full_name, supervisorId: d.supervisor_id, userId: d.user_id, isActive: d.is_active }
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
      async saveIfSent(r) {
        if ((await get('remittances', r.id))?.status !== 'SENT') return null
        await put('remittances', r.id, r)
        await event(r, 'SENT', r.treasurerId ?? r.cancelledBy, r.treasurerName ?? r.cancelledByName)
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
    const mine = (await all('drivers')).find((d) => d.user_id === a.id)?.id
    return rows.filter((r) => r.supervisorId === a.id || r.treasurerId === a.id || r.driverId === mine)
  }
  async function keepAnAdministrator(change, undo) {
    await change()
    const profiles = await all('profiles')
    const granted = await all('granted')
    const safe = profiles.some((p) => p.is_active && granted.some((g) => g.role_key === p.role_key && g.permission === 'access.manage'))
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
        return { roles: roles.sort((a, b) => (a.created_at > b.created_at ? 1 : a.created_at < b.created_at ? -1 : 0)), granted, profiles }
      },
      async grant(role, permissions) {
        await need('access.manage')
        for (const permission of permissions) await put('granted', `${role}/${permission}`, { role_key: role, permission })
      },
      async revoke(role, permission) {
        await need('access.manage')
        const k = `${role}/${permission}`
        await keepAnAdministrator(() => del('granted', k), () => put('granted', k, { role_key: role, permission }))
      },
      async createRole(key, label) {
        await need('access.manage')
        if (await get('roles', key)) fail('CONFLICT')
        await put('roles', key, { key, label, is_system: false, created_at: new Date().toISOString() })
      },
      async deleteRole(key) {
        await need('access.manage')
        if ((await all('profiles')).some((p) => p.role_key === key)) fail('ROLE_IN_USE')
        for (const g of (await all('granted')).filter((x) => x.role_key === key)) await del('granted', `${key}/${g.permission}`)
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
    drivers: {
      async list() {
        const a = await me()
        const rows = (await all('drivers')).sort((x, y) => x.full_name.localeCompare(y.full_name))
        return can(a, 'driver.manage.all') ? rows : rows.filter((d) => d.supervisor_id === a.id || d.user_id === a.id)
      },
      async save({ id = uuid(), ...row }) {
        const a = await me()
        if (!can(a, 'driver.manage') && !can(a, 'driver.manage.all')) fail('FORBIDDEN')
        const before = (await get('drivers', id)) ?? { id, is_active: true, user_id: null, supervisor_id: a.id, created_at: new Date().toISOString() }
        await put('drivers', id, { ...before, ...row })
      },
    },
    remittances: {
      list: async ({ status, limit = 100 } = {}) =>
        (await visibleRemittances()).filter((r) => !status || r.status === status).sort(newest('signedAt')).slice(0, limit),
      get: async (id) => (await visibleRemittances()).find((r) => r.id === id) ?? null,
      events: async (id) => (await all('events')).filter((e) => e.remittance_id === id).sort((a, b) => (a.occurred_at > b.occurred_at ? 1 : -1)),
      fileUrls,
      send: (command) => useCases.send(myId(), command),
      receive: (command) => useCases.receive(myId(), command),
      cancel: (command) => useCases.cancel(myId(), command),
    },
    incidents: {
      async list() {
        const a = await me()
        const rows = (await all('incidents')).sort(newest('created_at'))
        return can(a, 'incident.read.all') ? rows : rows.filter((i) => i.reporter_id === a.id || (i.supervisor_id === a.id && can(a, 'incident.handle')))
      },
      async report({ id, vehicle_id, kind, description }, blobs) {
        const a = await need('incident.report')
        const photos = blobs.map((_, i) => `${a.id}/${id}/${i + 1}.jpg`)
        for (const [i, b] of blobs.entries()) await put('files', photos[i], b)
        const vehicle = vehicle_id && (await store.listVehicles()).find((v) => v.id === vehicle_id)
        const driver = (await all('drivers')).find((d) => d.user_id === a.id)
        await put('incidents', id, {
          id, vehicle_id, kind, description, photos, plate: vehicle?.plate ?? null, reporter_id: a.id, reporter_name: a.name,
          supervisor_id: driver?.supervisor_id ?? null, status: 'OPEN', created_at: new Date().toISOString(),
        })
      },
      async resolve(id, resolution) {
        const a = await need('incident.handle')
        await put('incidents', id, { ...(await get('incidents', id)), status: 'RESOLVED', resolution, resolved_by_name: a.name, resolved_at: new Date().toISOString() })
      },
      photoUrls: fileUrls,
    },
    errors: {
      list: async () => (await need('error.read'), (await all('errors')).sort(newest('created_at')).slice(0, 200)),
      async resolve(ids) {
        for (const id of ids) await put('errors', id, { ...(await get('errors', id)), resolved_at: new Date().toISOString() })
      },
      async report(entry) {
        const id = uuid()
        await put('errors', id, { id, ...entry, app_version: VERSION, user_id: myId(), created_at: new Date().toISOString() })
      },
    },
  }
}
