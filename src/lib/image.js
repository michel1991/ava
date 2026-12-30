// Réduit une photo (max 1600 px, JPEG 80 %) : ~250 Ko au lieu de 4 Mo,
// pour économiser les données mobiles et l'espace gratuit de Supabase (1 Go ≈ 4 000 photos).
export async function shrink(fileOrBlob, max = 1600) {
  const bmp = await createImageBitmap(fileOrBlob, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
  return { blob, bitmap: await createImageBitmap(blob) }
}

export const fmtDate = (iso) =>
  iso
    ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : ''
export const fmtNum = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('fr-FR'))
