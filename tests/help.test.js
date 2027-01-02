import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { DRAWINGS } from '../src/components/carDrawings.jsx'
import { Guide } from '../src/components/InspectionHelp.jsx'
import { ZONES } from '../src/lib/zones.js'

const guide = renderToStaticMarkup(createElement(Guide))

it('shows a picture for every zone to photograph', () => {
  expect(Object.keys(DRAWINGS).sort()).toEqual(ZONES.map((z) => z.key).sort())
  expect(guide).toContain(`Prenez les ${ZONES.length} photos`)
})
// When this fails because a new model sees scratches: update the help, DamageDetection.jsx and docs/utilisation/.
it('says that scratches are not detected, as long as the model does not know them', () => {
  const { names } = JSON.parse(readFileSync('public/models/damage.json', 'utf8'))
  expect(names.filter((name) => /scratch/i.test(name))).toEqual([])
  expect(guide).toContain('ne voit pas les rayures')
})
it('uses the words of the screen', () => {
  const screen = ['NewInspection', 'DamageDetection'].map((f) => readFileSync(`src/components/${f}.jsx`, 'utf8')).join()
  for (const words of ['Activer', 'Plus tard', 'Enregistrer le contrôle']) {
    expect(screen).toContain(words)
    expect(guide).toContain(words)
  }
})
