import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping'

const maps = new Map()
const loadMap = (url) => {
  if (!maps.has(url)) {
    maps.set(url, fetch(`${url}.map`).then(async (r) => new TraceMap(await r.json())).catch(() => null))
  }
  return maps.get(url)
}

/**
 * Turns "index-a1b2.js:1:4523" into "src/modules/.../NewRemittance.jsx:42:7".
 * Lines of a version that is no longer online are left as they are.
 */
export async function traceStack(stack) {
  const lines = (stack ?? '').split('\n')
  return (await Promise.all(lines.map(async (line) => {
    const m = line.match(/(https?:\/\/[^\s)]+\/assets\/[^\s):]+\.js):(\d+):(\d+)/)
    const map = m && new URL(m[1]).origin === location.origin ? await loadMap(m[1]) : null
    const at = map && originalPositionFor(map, { line: Number(m[2]), column: Number(m[3]) - 1 })
    return at?.source ? `    at ${at.name ?? '(anonymous)'} (${at.source.replace(/^(\.\.\/)+/, '')}:${at.line}:${at.column + 1})` : line
  }))).join('\n')
}
