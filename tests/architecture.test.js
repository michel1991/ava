import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, normalize, relative } from 'node:path'
import { expect, it } from 'vitest'
import { DEFAULT_ROLES, PERMISSIONS, REQUIRES } from '../src/modules/access/domain/permissions.js'

const files = (dir) => readdirSync(dir, { recursive: true }).map((f) => join(dir, f)).filter((f) => f.endsWith('.js'))
const imports = (f) => [...readFileSync(f, 'utf8').matchAll(/^import .*?from '(.+?)'/gms)].map((m) => m[1])

// The dependency rule of the hexagon: domain <- application <- adapters.
it.each([
  ['domain', /\/(domain|shared)\//],
  ['application', /\/(domain|application|shared)\//],
])('%s depends on nothing outside', (layer, allowed) => {
  const checked = ['remittances', 'access', 'tasks', 'notifications'].map((m) => `src/modules/${m}/${layer}`).filter(existsSync).flatMap(files)
  expect(checked.length).toBeGreaterThan(0)
  for (const f of checked) {
    for (const i of imports(f)) {
      expect(i.startsWith('.'), `${f} imports ${i}`).toBe(true)
      expect('/' + relative('.', normalize(join(f, '..', i))), f).toMatch(allowed)
    }
  }
})
it('shared/errors.js, the only shared file the core uses, has no import', () => {
  expect(imports('src/modules/shared/errors.js')).toEqual([])
})

it('the SQL catalogue and defaults match the code', () => {
  const sql = readFileSync('supabase/remittances.sql', 'utf8')
  const list = (s) => [...s.matchAll(/'([a-z]+\.[a-z.]+)'/g)].map((m) => m[1]).sort()
  const catalogue = sql.match(/insert into public\.permissions \(key\) values([\s\S]+?)on conflict/)[1]
  expect(list(catalogue)).toEqual([...PERMISSIONS].sort())
  for (const role of ['SUPERVISOR', 'TREASURER', 'DRIVER']) {
    expect(list(sql.match(new RegExp(`select '${role}', unnest\\(array\\[([\\s\\S]+?)\\]`))[1])).toEqual([...DEFAULT_ROLES[role]].sort())
  }
  const excluded = list(sql.match(/select 'ADMIN', key from public\.permissions where key not in \((.+?)\)/)[1])
  expect(PERMISSIONS.filter((p) => !excluded.includes(p))).toEqual(DEFAULT_ROLES.ADMIN)
})
it('default roles hold what their actions require', () => {
  for (const [role, held] of Object.entries(DEFAULT_ROLES)) {
    for (const p of held) for (const needed of REQUIRES[p] ?? []) expect(held, `${role}: ${p}`).toContain(needed)
  }
})
