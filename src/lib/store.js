// Accès aux données. Une seule interface, deux moteurs :
//  - Supabase (production) : comptes, base partagée, photos dans le stockage privé ;
//  - démo (aucune configuration) : tout reste dans ce navigateur (IndexedDB).
import { createClient } from '@supabase/supabase-js'

// Configuration : d'abord public/config.js (lu au démarrage, remplaçable sans recompiler,
// par exemple par une ConfigMap Kubernetes), sinon les variables du fichier .env.
const CFG = globalThis.APP_CONFIG || {}
const URL_ = CFG.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL
const KEY = CFG.SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY
export const DEMO = !URL_ || !KEY

const uid = () => crypto.randomUUID()
const byDateDesc = (a, b) => (a.created_at < b.created_at ? 1 : -1)

/* ------------------------------------------------------------------ Supabase */
function supabaseStore() {
  const sb = createClient(URL_, KEY)
  const ok = ({ data, error }) => {
    if (error) throw error
    return data
  }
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

    listVehicles: () => sb.from('vehicles').select('*').order('plate').then(ok),
    addVehicle: (v) => sb.from('vehicles').insert(v).select().single().then(ok),
    async deleteVehicle(id) {
      const ins = await this.listInspections(id)
      await removePhotos(ins)
      await sb.from('vehicles').delete().eq('id', id).then(ok)
    },

    // Dernier contrôle de chaque véhicule (pour la liste d'accueil).
    async latestByVehicle() {
      const rows = await sb
        .from('inspections')
        .select('id, vehicle_id, created_at, new_count')
        .order('created_at', { ascending: false })
        .limit(500)
        .then(ok)
      const out = {}
      for (const r of rows) out[r.vehicle_id] ??= r
      return out
    },
    listInspections: (vehicleId) =>
      sb.from('inspections').select('*').eq('vehicle_id', vehicleId).order('created_at', { ascending: false }).then(ok),
    getInspection: (id) => sb.from('inspections').select('*').eq('id', id).single().then(ok),

    async createInspection(data, blobs) {
      const id = uid()
      const photos = {}
      for (const [zone, blob] of Object.entries(blobs)) {
        const path = `${data.vehicle_id}/${id}/${zone}.jpg`
        await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' }).then(ok)
        photos[zone] = path
      }
      return sb.from('inspections').insert({ ...data, id, photos }).select().single().then(ok)
    },
    async deleteInspection(ins) {
      await removePhotos([ins])
      await sb.from('inspections').delete().eq('id', ins.id).then(ok)
    },

    // Liens temporaires (1 h) vers les photos privées.
    async photoUrls(paths) {
      const list = [...new Set(paths.filter(Boolean))]
      if (!list.length) return {}
      const rows = await sb.storage.from('photos').createSignedUrls(list, 3600).then(ok)
      return Object.fromEntries(rows.filter((r) => r.signedUrl).map((r) => [r.path, r.signedUrl]))
    },
  }
  async function removePhotos(inspections) {
    const paths = inspections.flatMap((i) => Object.values(i.photos || {}))
    if (paths.length) await sb.storage.from('photos').remove(paths)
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
  const all = (s) => tx(s, 'readonly', (o) => o.getAll())
  const get = (s, k) => tx(s, 'readonly', (o) => o.get(k))
  const put = (s, k, v) => tx(s, 'readwrite', (o) => o.put(v, k))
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
      const row = { ...v, id: uid(), created_at: new Date().toISOString() }
      await put('vehicles', row.id, row)
      return row
    },
    async deleteVehicle(id) {
      for (const i of await this.listInspections(id)) await this.deleteInspection(i)
      await del('vehicles', id)
    },
    async latestByVehicle() {
      const out = {}
      for (const r of (await all('inspections')).sort(byDateDesc)) out[r.vehicle_id] ??= r
      return out
    },
    listInspections: async (vid) => (await all('inspections')).filter((i) => i.vehicle_id === vid).sort(byDateDesc),
    getInspection: (id) => get('inspections', id),
    async createInspection(data, blobs) {
      const id = uid()
      const photos = {}
      for (const [zone, blob] of Object.entries(blobs)) {
        const path = `${data.vehicle_id}/${id}/${zone}.jpg`
        await put('photos', path, blob)
        photos[zone] = path
      }
      const row = { ...data, id, photos, author: user.email, created_at: new Date().toISOString() }
      await put('inspections', id, row)
      return row
    },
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

export const store = DEMO ? demoStore() : supabaseStore()
