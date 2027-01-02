import { readFileSync, statSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { DRAWINGS } from '../src/components/carDrawings.jsx'
import HelpVideo, { VIDEO_BYTES } from '../src/components/HelpVideo.jsx'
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
  const screen = ['NewInspection', 'DamageDetection', 'Camera'].map((f) => readFileSync(`src/components/${f}.jsx`, 'utf8')).join()
  for (const words of ['Activer', 'Plus tard', 'Commencer les photos', 'Garder', 'Reprendre', 'Enregistrer le contrôle']) {
    expect(screen).toContain(words)
    expect(guide).toContain(words)
  }
})
it('announces the real size of the video, and loads nothing before a tap', () => {
  expect(statSync('src/assets/controler-un-vehicule.mp4').size).toBe(VIDEO_BYTES)
  expect(renderToStaticMarkup(createElement(HelpVideo))).not.toMatch(/<video|\.mp4/)
})
