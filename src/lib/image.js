// Réduit une photo avant l'envoi : 80 à 300 Ko au lieu de 2 à 5 Mo, car les téléphones sont souvent en 3G.
// 1280 px et 60 % gardent lisibles les chiffres d'un reçu ; l'IA travaille de toute façon en 640 px.
// JPEG et pas WebP : Safari ne sait pas écrire le WebP (il rendrait un PNG, bien plus lourd), et le serveur n'accepte que JPEG et PNG.
// Un échec lève une erreur : la photo d'origine n'est jamais envoyée à la place.
export async function shrink(fileOrBlob, max = 1280) {
  const bmp = await createImageBitmap(fileOrBlob, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k))
  const g = c.getContext('2d')
  g.imageSmoothingQuality = 'high' // sans ce réglage, la réduction ajoute du grain : photo plus lourde et moins nette
  g.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close() // une photo de 12 Mpx occupe 48 Mo de mémoire
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.6 })
  return { blob, bitmap: await createImageBitmap(blob) }
}

export const fmtDate = (iso) =>
  iso
    ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : ''
export const fmtNum = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('fr-FR'))
