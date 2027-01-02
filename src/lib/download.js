/**
 * Télécharge un gros fichier en suivant l'avancement. Échoue si plus rien n'arrive pendant `stallMs` :
 * sur un réseau faible, une connexion morte peut sinon rester ouverte sans fin.
 * @param {string} url
 * @param {{ bytes?: number, onBytes?: (received: number) => void, stallMs?: number }} [options] `bytes` : taille attendue, une fois décompressé
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function download(url, { bytes, onBytes, stallMs = 30_000 } = {}) {
  const controller = new AbortController()
  let timer
  const alive = () => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort(new DOMException('network timeout', 'AbortError')), stallMs)
  }
  try {
    alive()
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new TypeError(`Failed to fetch ${url}: ${response.status}`)
    const reader = response.body.getReader()
    const parts = []
    let received = 0
    for (let step = await reader.read(); !step.done; step = await reader.read()) {
      alive()
      parts.push(step.value)
      received += step.value.length
      onBytes?.(received)
    }
    if (bytes && received !== bytes) throw new TypeError(`Failed to fetch ${url}: ${received} bytes instead of ${bytes}`)
    return new Uint8Array(await new Blob(parts).arrayBuffer())
  } finally {
    clearTimeout(timer)
  }
}
