import { expect, it } from 'vitest'
import { judge } from '../src/lib/quality.js'

const W = 480, H = 360
/** Grey picture from a function of the position. */
function picture(level) {
  const px = new Uint8ClampedArray(W * H * 4)
  for (let i = 0; i < W * H; i++) px.fill(level(i % W, Math.floor(i / W)), i * 4, i * 4 + 3)
  return px
}
// Stripes of 24 px, whose edges are `soft` px wide.
const stripes = (soft, light = 1) => (x) => light * (120 + 100 * Math.max(-1, Math.min(1, (Math.abs((x % 48) - 24) - 12) / (soft / 2))))

it('accepts a sharp photo', () => expect(judge(picture(stripes(1)), W, H)).toBeNull())
it('reports a blurred photo', () => expect(judge(picture(stripes(24)), W, H)).toBe('blurry'))
it('accepts a sharp car in front of a plain wall', () =>
  expect(judge(picture((x, y) => (y > H * 0.6 ? stripes(1)(x) : 200)), W, H)).toBeNull())
it('reports a dark photo, but not a black car in daylight', () => {
  expect(judge(picture(stripes(1, 0.15)), W, H)).toBe('dark')
  expect(judge(picture((x, y) => (y > H * 0.25 ? 10 : stripes(1)(x))), W, H)).toBeNull()
})
it('accepts a lit dashboard at night', () => {
  const dashboard = picture((x, y) => (x > 200 && x < 260 && y > 150 && y < 210 && x % 8 < 4 ? 220 : 5))
  expect(judge(dashboard, W, H)).toBe('dark')
  expect(judge(dashboard, W, H, true)).toBeNull()
})
