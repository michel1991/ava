// Détection des dégâts dans le navigateur, avec un modèle YOLOv8 exporté en ONNX.
// Aucun serveur IA : le modèle est téléchargé une fois, quand la personne le demande, puis tourne sur le téléphone.
//
// Fichiers attendus dans public/models/ (voir scripts/export_model.py) :
//   damage.onnx  le modèle (sortie YOLOv8 : [1, 4 + nb_classes, N])
//   damage.json  { "names": ["dent", "scratch", ...], "imgsz": 640, "bytes": ..., "version": "..." }

import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { download } from './download.js'

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'models/'

// Traduction des classes les plus courantes des jeux de données libres (CarDD, etc.).
const FR = {
  dent: 'Bosse',
  scratch: 'Rayure',
  crack: 'Fissure',
  'glass shatter': 'Vitre brisée',
  glass_shatter: 'Vitre brisée',
  'lamp broken': 'Phare cassé',
  lamp_broken: 'Phare cassé',
  'tire flat': 'Pneu crevé',
  tire_flat: 'Pneu crevé',
  damage: 'Dégât',
  rust: 'Rouille',
  'broken part': 'Pièce cassée',
  'missing part': 'Pièce manquante',
  paint: 'Peinture abîmée',
  // Modèle fourni (vineetsarpal/yolov11n-car-damage, Apache-2.0)
  'front-windscreen-damage': 'Pare-brise abîmé',
  'headlight-damage': 'Phare abîmé',
  'rear-windscreen-damage': 'Lunette arrière abîmée',
  'runningboard-damage': 'Bas de caisse abîmé',
  'sidemirror-damage': 'Rétroviseur abîmé',
  'taillight-damage': 'Feu arrière abîmé',
  'bonnet-dent': 'Bosse sur le capot',
  'boot-dent': 'Bosse sur le coffre',
  'doorouter-dent': 'Bosse sur une portière',
  'fender-dent': 'Bosse sur une aile',
  'front-bumper-dent': 'Bosse pare-chocs avant',
  'quaterpanel-dent': 'Bosse aile arrière',
  'rear-bumper-dent': 'Bosse pare-chocs arrière',
  'roof-dent': 'Bosse sur le toit',
}
export const labelFr = (name) => FR[String(name).toLowerCase()] || name

// Gardé à part du cache normal du navigateur : lui seul permet de savoir si un nouveau téléchargement est nécessaire.
const CACHE = 'ia'
// Le moteur voyage compressé : environ 23 % de sa taille (mesuré avec zstd, utilisé par Cloudflare).
const RUNTIME = { url: runtimeUrl, bytes: __ORT_WASM_BYTES__, traffic: __ORT_WASM_BYTES__ * 0.23 }

const openCache = () => globalThis.caches?.open(CACHE).catch(() => null) // absent sans HTTPS, parfois refusé en navigation privée

// null : aucun modèle installé. Une coupure du réseau est une erreur, pas une absence de modèle.
async function describe() {
  // Toujours vérifié auprès du serveur : les en-têtes gardent models/ une semaine, et une ancienne fiche cacherait un nouveau modèle.
  const response = await fetch(BASE + 'damage.json', { cache: 'no-cache' })
  const meta = response.ok ? await response.json().catch(() => null) : null
  if (!meta?.names?.length) return null
  const model = { url: `${BASE}damage.onnx?v=${meta.version ?? ''}`, bytes: meta.bytes, traffic: meta.bytes ?? 10e6 }
  return { meta, files: [model, RUNTIME] }
}

/**
 * Où en est l'IA sur ce téléphone, sans rien télécharger de lourd. Échoue si le réseau coupe.
 * @returns {Promise<{ state: 'off'|'ready'|'missing', megabytes?: number }>} 'ready' : loadModel() ne téléchargera rien de lourd
 */
export async function modelStatus() {
  if (loading) return { state: 'ready' } // déjà chargé, ou téléchargement en cours : loadModel() le rejoint
  const found = await describe()
  if (!found) return { state: 'off' }
  const cache = await openCache()
  const missing = []
  for (const f of found.files) if (!(await cache?.match(f.url))) missing.push(f)
  return missing.length ? { state: 'missing', megabytes: Math.ceil(missing.reduce((n, f) => n + f.traffic, 0) / 1e6) } : { state: 'ready' }
}

let loading = null
let onProgress = (_percent) => {}

/** Charge le modèle une seule fois. Échoue si le réseau coupe : on peut rappeler, un fichier déjà complet n'est pas repris. */
export function loadModel(progress = onProgress) {
  onProgress = progress
  return (loading ??= load().catch((e) => {
    loading = null
    throw e
  }))
}

async function load() {
  const found = await describe()
  if (!found) throw new Error('No model installed')
  const cache = await openCache()
  const total = found.files.reduce((n, f) => n + f.traffic, 0)
  let done = 0
  const read = async ({ url, bytes, traffic }) => {
    const kept = await cache?.match(url)
    const data = kept
      ? new Uint8Array(await kept.arrayBuffer())
      : await download(url, { bytes, onBytes: (n) => onProgress(Math.min(99, Math.floor(((done + (traffic * n) / (bytes ?? traffic)) / total) * 100))) })
    done += traffic
    // Téléphone plein : l'IA marche quand même, elle sera téléchargée à nouveau la prochaine fois.
    if (!kept) await cache?.put(url, new Response(data)).catch(() => {})
    return data
  }
  // Variante « wasm » d'ONNX Runtime : fonctionne sur tous les navigateurs, fichiers servis par le site lui-même.
  const ort = await import('onnxruntime-web/wasm')
  const model = await read(found.files[0])
  ort.env.wasm.wasmBinary = await read(found.files[1])
  try {
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
    await dropOldFiles(cache, found.files)
    return { ort, session, names: found.meta.names, size: found.meta.imgsz || 640 }
  } catch (e) {
    await globalThis.caches?.delete(CACHE).catch(() => {}) // un fichier abîmé ne doit pas bloquer les essais suivants
    throw e
  }
}

async function dropOldFiles(cache, files) {
  const current = files.map((f) => new URL(f.url, location.href).href)
  for (const old of (await cache?.keys()) ?? []) if (!current.includes(old.url)) await cache.delete(old)
}

// img : HTMLImageElement ou ImageBitmap. Renvoie [{label, name, score, box:[x,y,w,h]}] (box en 0..1).
export async function detect(img, { conf = 0.35, iou = 0.45 } = {}) {
  const m = await loadModel()
  const S = m.size
  const W = img.width,
    H = img.height
  // Mise à l'échelle « letterbox » : l'image garde ses proportions dans un carré S×S.
  const k = Math.min(S / W, S / H)
  const w = Math.round(W * k),
    h = Math.round(H * k)
  const dx = (S - w) / 2,
    dy = (S - h) / 2
  const c = new OffscreenCanvas(S, S)
  const g = c.getContext('2d')
  g.fillStyle = '#727272'
  g.fillRect(0, 0, S, S)
  g.drawImage(img, dx, dy, w, h)
  const px = g.getImageData(0, 0, S, S).data
  const input = new Float32Array(3 * S * S)
  for (let i = 0, n = S * S; i < n; i++) {
    input[i] = px[i * 4] / 255
    input[i + n] = px[i * 4 + 1] / 255
    input[i + 2 * n] = px[i * 4 + 2] / 255
  }
  const feeds = { [m.session.inputNames[0]]: new m.ort.Tensor('float32', input, [1, 3, S, S]) }
  const out = (await m.session.run(feeds))[m.session.outputNames[0]]
  return decode(out.data, out.dims, { names: m.names, k, dx, dy, W, H, conf, iou })
}

// Sortie YOLOv8 [1, 4 + nb_classes, N] -> liste de dégâts, boîtes ramenées à l'image d'origine (0..1).
export function decode(d, dims, { names, k, dx, dy, W, H, conf = 0.35, iou = 0.45 }) {
  const [, , N] = dims
  const rows = 4 + names.length // un modèle de segmentation ajoute des colonnes de masque après les classes : on les ignore
  const found = []
  for (let j = 0; j < N; j++) {
    let best = 0,
      cls = -1
    for (let c = 4; c < rows; c++) {
      const s = d[c * N + j]
      if (s > best) (best = s), (cls = c - 4)
    }
    if (best < conf) continue
    const cx = d[j],
      cy = d[N + j],
      bw = d[2 * N + j],
      bh = d[3 * N + j]
    const x = (cx - bw / 2 - dx) / k / W,
      y = (cy - bh / 2 - dy) / k / H
    found.push({
      name: names[cls] ?? String(cls),
      label: labelFr(names[cls] ?? cls),
      score: Math.round(best * 100) / 100,
      box: [x, y, bw / k / W, bh / k / H].map((v) => Math.round(v * 1000) / 1000),
    })
  }
  return nms(found, iou)
}

export function iouOf(a, b) {
  const x1 = Math.max(a[0], b[0]),
    y1 = Math.max(a[1], b[1])
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]),
    y2 = Math.min(a[1] + a[3], b[1] + b[3])
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  return inter / (a[2] * a[3] + b[2] * b[3] - inter || 1)
}

function nms(list, thr) {
  const keep = []
  for (const d of list.sort((a, b) => b.score - a.score))
    if (!keep.some((k) => k.name === d.name && iouOf(k.box, d.box) > thr)) keep.push(d)
  return keep.slice(0, 30)
}

// Nouveau ou déjà connu ? Les photos d'une même zone sont prises depuis le même point
// (le calque fantôme y aide), donc un dégât déjà vu se retrouve à peu près au même endroit.
// Un dégât est « connu » s'il est du même type et recouvre (ou touche presque) un dégât du contrôle précédent.
export function markNew(current, previous) {
  if (!previous) return current.map((d) => ({ ...d, isNew: false, baseline: true }))
  const near = (a, b) => {
    const ca = [a[0] + a[2] / 2, a[1] + a[3] / 2],
      cb = [b[0] + b[2] / 2, b[1] + b[3] / 2]
    return iouOf(a, b) > 0.1 || Math.hypot(ca[0] - cb[0], ca[1] - cb[1]) < 0.12
  }
  return current.map((d) => ({ ...d, isNew: !previous.some((p) => p.name === d.name && near(d.box, p.box)) }))
}
