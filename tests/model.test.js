import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { download } from '../src/lib/download.js'

const create = vi.hoisted(() => vi.fn())
vi.mock('onnxruntime-web/wasm', () => ({ env: { wasm: {} }, InferenceSession: { create } }))

const meta = JSON.parse(readFileSync('public/models/damage.json', 'utf8'))
const MODEL = `/models/damage.onnx?v=${meta.version}`
let asked, kept, broken, options

const sized = (size) => new Response(new Uint8Array(size))
beforeEach(() => {
  vi.resetModules()
  asked = []
  kept = new Map()
  broken = ''
  create.mockReset().mockResolvedValue({})
  vi.stubGlobal('location', { href: 'https://site.test/' })
  vi.stubGlobal('fetch', async (url, init) => {
    asked.push(url)
    if (url.endsWith('.json')) options = init
    if (broken && url.includes(broken)) throw new TypeError('Failed to fetch')
    return url.endsWith('.json') ? Response.json(meta) : sized(url.includes('.onnx') ? meta.bytes : __ORT_WASM_BYTES__)
  })
  const key = (url) => new URL(url.url ?? url, 'https://site.test/').href
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (url) => kept.get(key(url))?.clone(),
      put: async (url, response) => void kept.set(key(url), response),
      delete: async (url) => kept.delete(key(url)),
      keys: async () => [...kept.keys()].map((url) => ({ url })),
    }),
    delete: async () => kept.clear(),
  })
})
afterEach(() => vi.unstubAllGlobals())
const heavy = () => asked.filter((url) => !url.endsWith('.json'))
const open = () => import('../src/lib/detect.js') // a new page each time

it('announces the real size of the model that is delivered', () => {
  const model = readFileSync('public/models/damage.onnx')
  expect(meta.bytes).toBe(model.length)
  expect(meta.version).toBe(createHash('sha256').update(model).digest('hex').slice(0, 12))
})

it('downloads nothing heavy before the person asks', async () => {
  const { modelStatus } = await open()
  expect(await modelStatus()).toEqual({ state: 'missing', megabytes: 9 })
  expect(heavy()).toEqual([])
})

it('downloads once per phone, and drops the previous model', async () => {
  kept.set('https://site.test/models/damage.onnx?v=old', sized(1))
  const percents = []
  await (await open()).loadModel((p) => percents.push(p))
  expect(heavy()).toHaveLength(2)
  expect(percents.at(-1)).toBe(99)
  expect([...kept.keys()]).not.toContain('https://site.test/models/damage.onnx?v=old')

  vi.resetModules()
  const { loadModel, modelStatus } = await open()
  expect(await modelStatus()).toEqual({ state: 'ready' })
  await loadModel()
  expect(heavy()).toHaveLength(2)
})

it('a new model is seen at once, asked for, and the previous one goes only when the new one works', async () => {
  const old = 'https://site.test/models/damage.onnx?v=old'
  kept.set(old, sized(1))
  const { loadModel, modelStatus } = await open()
  expect((await modelStatus()).state).toBe('missing')
  expect(options).toEqual({ cache: 'no-cache' })
  broken = '.onnx'
  await expect(loadModel()).rejects.toThrow()
  expect([...kept.keys()]).toContain(old)
  broken = ''
  await loadModel()
  expect([...kept.keys()]).not.toContain(old)
})

it('after a network cut, downloads only what is missing', async () => {
  broken = '.wasm'
  const { loadModel } = await open()
  await expect(loadModel()).rejects.toThrow('Failed to fetch')
  broken = ''
  await loadModel()
  expect(heavy().filter((url) => url === MODEL)).toHaveLength(1)
})

it('a damaged file is not kept', async () => {
  create.mockRejectedValueOnce(new Error('bad model'))
  const { loadModel } = await open()
  await expect(loadModel()).rejects.toThrow('bad model')
  expect(kept.size).toBe(0)
})

it('without a model, says so; without network, does not pretend there is none', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }))
  expect(await (await open()).modelStatus()).toEqual({ state: 'off' })
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  await expect((await open()).modelStatus()).rejects.toThrow()
})

it('refuses a cut file, and gives up on a silent connection', async () => {
  await expect(download(MODEL, { bytes: 5 })).rejects.toThrow('instead of 5')
  vi.stubGlobal('fetch', (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))))
  await expect(download(MODEL, { stallMs: 5 })).rejects.toThrow('network timeout')
})
