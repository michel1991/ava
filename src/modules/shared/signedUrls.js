const MINUTE = 60_000

/**
 * Temporary links to private photos. The browser keeps a photo under its link, so a new link downloads the photo again.
 * The same link is given for 30 minutes of its hour: the screen that receives it has at least 30 minutes left to use it.
 * @param {(paths: string[], seconds: number) => Promise<{ path: string, signedUrl: string }[]>} sign
 * @returns {(paths: (string | null | undefined)[]) => Promise<Record<string, string>>}
 */
export function signedUrls(sign, now = Date.now) {
  const known = new Map()
  return async (paths) => {
    const list = [...new Set(paths.filter(Boolean))]
    const start = now()
    for (const [path, link] of known) if (link.until <= start) known.delete(path)
    const missing = list.filter((path) => !known.has(path))
    const rows = missing.length ? await sign(missing, 3600) : []
    for (const r of rows) if (r.signedUrl) known.set(r.path, { url: r.signedUrl, until: start + 30 * MINUTE })
    return Object.fromEntries(list.filter((path) => known.has(path)).map((path) => [path, known.get(path).url]))
  }
}
