// Accès aux données. Une seule interface, deux moteurs :
//  - Supabase (production) : comptes, base partagée, photos dans le stockage privé ;
//  - démo (aucune configuration) : tout reste dans ce navigateur (IndexedDB).
import { DEMO, supabase } from './supabaseClient.js'
import { uuid as uid } from './uuid.js'
import { openTables, renameKeys, toCamel, toSnake } from '../modules/shared/database.js'
import { insertOnce, photoSender } from '../modules/shared/resend.js'
import { BUCKETS } from '../modules/shared/schema.js'
import { signedUrls } from '../modules/shared/signedUrls.js'

export { DEMO }
/** @typedef {import('../modules/shared/database.js').Row<'vehicles'>} Vehicle */
/** @typedef {import('../modules/shared/database.js').Row<'inspections'>} Inspection */
/** @param {Inspection} a @param {Inspection} b */
const byDateDesc = (a, b) => (a.createdAt < b.createdAt ? 1 : -1)

/* ------------------------------------------------------------------ Supabase */
export function supabaseStore(sb = supabase) {
  const ok = ({ data, error }) => {
    if (error) throw error
    return data
  }
  const { vehicles, inspections } = openTables(sb, ok)
  const sendPhoto = photoSender((path, blob) =>
    sb.storage.from(BUCKETS.inspections).upload(path, blob, { contentType: 'image/jpeg' }).then(ok))
  return {
    async getUser() {
      const { data } = await sb.auth.getSession()
      return data.session?.user ?? null
    },
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s?.user ?? null))
      return () => data.subscription.unsubscribe()
    },
    signIn: (email, password) => sb.auth.signInWithPassword({ email, password }).then(ok),
    signOut: () => sb.auth.signOut(),

    listVehicles: () => vehicles.list({ orderBy: ['plate'] }),
    addVehicle: (v) => vehicles.insert(v, 'single'),
    // 'single' : sans le droit vehicle.manage, aucune ligne ne revient et l'appel échoue au lieu de réussir à vide.
    updateVehicle: (id, v) => vehicles.update({ id }, v, 'single'),
    async deleteVehicle(id) {
      const ins = await this.listInspections(id)
      await vehicles.remove({ id }, 'single')
      await removePhotos(ins)
    },

    // Dernier contrôle de chaque véhicule (pour la liste d'accueil).
    async latestByVehicle() {
      const RECENT = 500
      const newest = (options) => inspections.list({ fields: ['id', 'vehicleId', 'createdAt', 'newCount'], newestBy: 'createdAt', ...options })
      // `detections` est lourd : demander seulement quels contrôles n'en ont aucune.
      const [rows, blank] = await Promise.all([
        newest({ limit: RECENT }),
        inspections.list({ fields: ['id'], where: { detections: '{}' }, newestBy: 'createdAt', limit: RECENT }),
      ])
      const unchecked = new Set(blank.map((r) => r.id))
      for (const r of rows) if (unchecked.has(r.id)) r.detections = {}
      const out = /** @type {Record<string, typeof rows[number]>} */ ({})
      for (const r of rows) out[r.vehicleId] ??= r
      if (rows.length < RECENT) return out
      // Il existe des contrôles plus anciens : chercher ceux des véhicules qui n'ont rien de récent.
      const missing = (await vehicles.list({ fields: ['id'] })).filter((v) => !out[v.id])
      const older = await Promise.all(missing.map((v) => newest({ where: { vehicleId: v.id }, limit: 1 })))
      for (const [r] of older) if (r) out[r.vehicleId] = r
      return out
    },
    listInspections: (vehicleId) => inspections.list({ where: { vehicleId }, newestBy: 'createdAt' }),
    getInspection: (id) => inspections.get({ id }, 'single'),

    /** @param {Partial<Inspection>} data */
    async createInspection(data, blobs) {
      const photos = {}
      for (const [zone, blob] of Object.entries(blobs)) photos[zone] = await sendPhoto(`${data.vehicleId}/${data.id}`, zone, blob)
      return insertOnce({ ...data, photos }, ['km', 'driver', 'note', 'photos'], {
        insert: (row) => inspections.insert(row, 'single'),
        find: (id) => inspections.get({ id }),
      })
    },
    /** @param {Inspection} ins */
    async deleteInspection(ins) {
      await inspections.remove({ id: ins.id }, 'single')
      await removePhotos([ins])
    },

    // Liens temporaires (1 h) vers les photos privées.
    photoUrls: signedUrls((paths, seconds) => sb.storage.from(BUCKETS.inspections).createSignedUrls(paths, seconds).then(ok)),
  }
  // Always after the record: a photo left behind only takes some room, a record without its photos is lost evidence.
  /** @param {Inspection[]} inspections */
  async function removePhotos(inspections) {
    const paths = inspections.flatMap((i) => Object.values(i.photos || {}))
    if (!paths.length) return
    const { error } = await sb.storage.from(BUCKETS.inspections).remove(paths)
    if (error) console.warn('Photos left in storage', error)
  }
}

/* ---------------------------------------------------------------------- Démo */
function demoStore() {
  // Mini-enveloppe IndexedDB : une base, trois tables (vehicles, inspections, photos).
  let dbp
  const open = () =>
    (dbp ??= new Promise((res, rej) => {
      const r = indexedDB.open('controle-demo', 1)
      r.onupgradeneeded = () => ['vehicles', 'inspections', 'photos'].forEach((s) => r.result.createObjectStore(s))
      r.onsuccess = () => res(r.result)
      r.onerror = () => rej(r.error)
    }))
  const tx = async (store, mode, fn) => {
    const db = await open()
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode)
      const req = fn(t.objectStore(store))
      t.oncomplete = () => res(req?.result)
      t.onerror = () => rej(t.error)
    })
  }
  // Les données déjà enregistrées ici sont écrites `new_count` : même format, pour qu'elles restent lisibles.
  const read = (v) => (v instanceof Blob ? v : renameKeys(v, toCamel))
  /** @template {'vehicles'|'inspections'} T @param {T} s @returns {Promise<{ vehicles: Vehicle, inspections: Inspection }[T][]>} */
  const all = async (s) => (await tx(s, 'readonly', (o) => o.getAll())).map(read)
  const get = async (s, k) => read(await tx(s, 'readonly', (o) => o.get(k)))
  const put = (s, k, v) => tx(s, 'readwrite', (o) => o.put(v instanceof Blob ? v : renameKeys(v, toSnake), k))
  const del = (s, k) => tx(s, 'readwrite', (o) => o.delete(k))
  const urls = new Map()
  const user = { id: 'demo', email: 'demo@exemple.local' }

  return {
    getUser: async () => user,
    onAuth: () => () => {},
    signIn: async () => user,
    signOut: async () => {},

    listVehicles: async () => (await all('vehicles')).sort((a, b) => a.plate.localeCompare(b.plate)),
    async addVehicle(v) {
      const row = { ...v, id: uid(), createdAt: new Date().toISOString() }
      await put('vehicles', row.id, row)
      return row
    },
    async updateVehicle(id, v) {
      const row = { ...(await get('vehicles', id)), ...v }
      await put('vehicles', id, row)
      return row
    },
    async deleteVehicle(id) {
      for (const i of await this.listInspections(id)) await this.deleteInspection(i)
      await del('vehicles', id)
    },
    async latestByVehicle() {
      const out = {}
      for (const r of (await all('inspections')).sort(byDateDesc)) out[r.vehicleId] ??= r
      return out
    },
    listInspections: async (vid) => (await all('inspections')).filter((i) => i.vehicleId === vid).sort(byDateDesc),
    getInspection: (id) => get('inspections', id),
    /** @param {Partial<Inspection>} data */
    async createInspection({ id, ...data }, blobs) {
      const photos = {}
      for (const [zone, blob] of Object.entries(blobs)) {
        const path = `${data.vehicleId}/${id}/${zone}.jpg`
        await put('photos', path, blob)
        photos[zone] = path
      }
      const row = { ...data, id, photos, author: user.email, createdAt: new Date().toISOString() }
      await put('inspections', id, row)
      return row
    },
    /** @param {Inspection} ins */
    async deleteInspection(ins) {
      for (const p of Object.values(ins.photos || {})) await del('photos', p)
      await del('inspections', ins.id)
    },
    async photoUrls(paths) {
      const out = {}
      for (const p of paths.filter(Boolean)) {
        if (!urls.has(p)) {
          const b = await get('photos', p)
          if (b) urls.set(p, URL.createObjectURL(b))
        }
        if (urls.has(p)) out[p] = urls.get(p)
      }
      return out
    },
  }
}

/** @type {ReturnType<typeof supabaseStore>} */
export const store = DEMO ? demoStore() : supabaseStore()
