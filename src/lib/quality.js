// Photo floue ou trop sombre ? Un simple calcul sur une petite copie, sans IA ni téléchargement.
// C'est un conseil : il ne bloque jamais, et mieux vaut se taire que se tromper.
//
// Réglé sur 80 photos de voitures (jeu « car-parts-and-damage-dataset ») : aucune fausse alerte sur les originales,
// 79 signalées une fois floutées de 2 px sur 480. Un flou léger n'est pas signalé. À ajuster avec de vraies photos de contrôles.
const SIDE = 480 // plus grand côté de la copie ; les seuils ne valent que pour cette taille
const DARK = 60 // sur 255
const BLURRY = 8 // pour une photo bien éclairée
const TILES = 8

const at = (sorted, part) => sorted[Math.floor((sorted.length - 1) * part)]

/**
 * @param {ArrayLike<number>} px rouge, vert, bleu, opacité de chaque point
 * @param {boolean} [nightOk] vrai pour un écran lumineux sur fond noir, comme le compteur
 * @returns {'dark'|'blurry'|null}
 */
export function judge(px, w, h, nightOk = false) {
  const grey = new Float32Array(w * h)
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]
  const bright = at(grey.slice().sort(), 0.9) // les parties claires : une voiture noire en plein jour n'est pas une photo sombre
  if (bright < DARK && !nightOk) return 'dark'

  // Force des contours (écart type du laplacien), case par case. On garde la 2e meilleure case :
  // une portière ou un ciel sans détail ne rendent pas la photo floue.
  const sum = new Float64Array(TILES ** 2), squares = new Float64Array(TILES ** 2), count = new Float64Array(TILES ** 2)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const edge = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - w] - grey[i + w]
      const t = Math.floor((y / h) * TILES) * TILES + Math.floor((x / w) * TILES)
      sum[t] += edge
      squares[t] += edge * edge
      count[t]++
    }
  const edges = squares.map((s, t) => Math.sqrt(s / count[t] - (sum[t] / count[t]) ** 2)).sort()
  // Moins de lumière, moins de contraste : le seuil baisse avec elle.
  return at(edges, 0.97) < BLURRY * Math.min(1, bright / 200) ? 'blurry' : null
}

/** Défaut visible de la photo, ou null. @param {Blob} blob @param {boolean} [nightOk] */
export async function photoProblem(blob, nightOk) {
  const bmp = await createImageBitmap(blob)
  const k = Math.min(1, SIDE / Math.max(bmp.width, bmp.height))
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
  const g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return judge(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, nightOk)
}
