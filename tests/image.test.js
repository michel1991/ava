import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { shrink } from '../src/lib/image.js'

afterEach(() => vi.unstubAllGlobals())

// Node has no canvas: this one only remembers what it was asked.
function fakeCanvas({ width, height, fail = false }) {
  const asked = {}
  vi.stubGlobal('createImageBitmap', async () => ({ width, height, close() {} }))
  vi.stubGlobal('OffscreenCanvas', class {
    constructor(w, h) { Object.assign(asked, { w, h }) }
    getContext = () => ({ drawImage() {} })
    async convertToBlob(options) {
      if (fail) throw new Error('EncodingError')
      Object.assign(asked, options)
      return new Blob(['small'], { type: options.type })
    }
  })
  return asked
}

it('reduces a phone photo to a 1280 px JPEG', async () => {
  const asked = fakeCanvas({ width: 3024, height: 4032 })
  const { blob } = await shrink(new Blob(['original']))
  expect(asked).toEqual({ w: 960, h: 1280, type: 'image/jpeg', quality: 0.6 })
  expect(await blob.text()).toBe('small')
})

it('does not enlarge a small photo', async () => {
  const asked = fakeCanvas({ width: 800, height: 600 })
  await shrink(new Blob(['original']))
  expect(asked).toMatchObject({ w: 800, h: 600 })
})

it('fails instead of giving back the original photo', async () => {
  fakeCanvas({ width: 4032, height: 3024, fail: true })
  await expect(shrink(new Blob(['original']))).rejects.toThrow('EncodingError')
})

it('every screen that takes a photo reduces it', () => {
  const screens = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.jsx?$/.test(f))
    .map((f) => [f, readFileSync(`src/${f}`, 'utf8')])
    .filter(([f, code]) => /<Camera\b|type="file"/.test(code) && !f.endsWith('Camera.jsx'))
  expect(screens.length).toBeGreaterThan(0)
  expect(screens.filter(([, code]) => !/await shrink\(file\)/.test(code)).map(([f]) => f)).toEqual([])
})
