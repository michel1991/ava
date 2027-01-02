import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { OUTLINES } from '../src/components/carDrawings.jsx'
import { nextZone, ZONES } from '../src/lib/zones.js'

const keys = ZONES.map((z) => z.key)

it('goes through every view, in order, then stops', () => {
  const seen = []
  const taken = {}
  for (let key = nextZone(taken); key; key = nextZone(taken, key)) {
    seen.push(key)
    taken[key] = {}
  }
  expect(seen).toEqual(keys)
})
it('does not ask again for a skipped view, but offers it when the person continues', () => {
  const taken = { avant: {}, arriere: {} } // « droit » was skipped
  expect(nextZone(taken, 'arriere')).toBe('gauche')
  expect(nextZone(taken)).toBe('droit')
})
it('jumps over the views that already have a photo', () => {
  expect(nextZone({ droit: {}, arriere: {} }, 'avant')).toBe('gauche')
  expect(nextZone(Object.fromEntries(keys.map((k) => [k, {}])))).toBeNull()
})
it('draws an outline for every outside view', () => {
  expect(Object.keys(OUTLINES).sort()).toEqual(ZONES.filter((z) => z.ai).map((z) => z.key).sort())
  // The front of the car is on the left when seen from its left side.
  const svg = (key) => renderToStaticMarkup(createElement('svg', null, OUTLINES[key]))
  expect(svg('droit')).toContain('matrix(-1 0 0 1 160 0)')
  expect(svg('gauche')).not.toContain('matrix')
})
