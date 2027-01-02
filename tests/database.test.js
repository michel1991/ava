import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openTables, translator } from '../src/modules/shared/database.js'
import { BUCKETS, TABLES } from '../src/modules/shared/schema.js'

// A name changed in one place and forgotten in another must fail here, not in front of a user.

const updates = readdirSync('supabase/updates').filter((f) => f.endsWith('.sql')).sort()
const allSql = () => ['schema.sql', 'remittances.sql', ...updates.map((f) => `updates/${f}`)].map((f) => readFileSync(`supabase/${f}`, 'utf8')).join('\n')

/** 20270115093000_mileage.sql: a date and a time that exist, then the subject in snake_case. */
function isTimestamped(name) {
  const [, ...parts] = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/.exec(name) ?? []
  if (!parts.length) return false
  const [year, month, day, hour, minute, second] = parts
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}.000Z`
  const date = new Date(iso)
  return !Number.isNaN(date.getTime()) && date.toISOString() === iso // 31 February would become 3 March
}

/** Why a script of supabase/updates could lose data or fail when "migrate" runs it again. */
function updateProblems(name, text) {
  // The body of a function is not run by the script. A `do $$` block is, so it stays checked.
  const sql = text.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/create or replace function[^$;]+\$\$[\s\S]*?\$\$/gi, '')
  return [
    [!isTimestamped(name), 'name it YYYYMMDDHHmmss_subject.sql, in UTC'],
    [/\b(drop\s+(table|column|schema)|truncate|delete\s+from)\b/i.test(sql), 'it deletes data'],
    [/^\s*(begin|commit|rollback)\s*;/im.test(sql), 'no begin / commit: migrate already uses a transaction'],
    [/\b(create\s+table|add\s+column)\s+(?!if\s+not\s+exists)/i.test(sql), 'add "if not exists", the script runs several times'],
  ].filter(([bad]) => bad).map(([, why]) => `${name}: ${why}`)
}

/** Tables and columns as the SQL files leave them, `alter table ... rename column a to b` included. */
function sqlTables() {
  const sql = allSql().replace(/--.*$/gm, '')
  const tables = {}
  for (const [, name, body] of sql.matchAll(/create table if not exists public\.(\w+) \(\n([\s\S]+?)\n\);/g)) {
    // Columns are indented by two spaces; the rest of a long constraint is indented further.
    tables[name] = [...body.matchAll(/^ {2}(\w+)/gm)].map((m) => m[1]).filter((c) => !['constraint', 'primary', 'unique', 'check'].includes(c))
  }
  for (const [, name, column] of sql.matchAll(/alter table public\.(\w+) add column if not exists (\w+)/g)) tables[name].push(column)
  for (const [, name, from, to] of sql.matchAll(/alter table public\.(\w+) rename column (\w+) to (\w+)/g)) {
    tables[name] = tables[name].map((c) => (c === from ? to : c))
  }
  return tables
}
const sources = ['src', 'supabase/functions'].flatMap((dir) =>
  readdirSync(dir, { recursive: true }).map((f) => join(dir, String(f))).filter((f) => /\.jsx?$/.test(f) && !f.endsWith('shared/schema.js')))
const code = (file) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '')

it('schema.js lists exactly the tables and columns of the SQL files', () => {
  const described = Object.values(TABLES).map((t) => [t.name, t.fields.map(translator(t).column).sort()])
  const real = Object.entries(sqlTables()).map(([name, columns]) => [name, columns.sort()])
  expect(Object.fromEntries(described)).toEqual(Object.fromEntries(real))
})

it('the folders of schema.js are those of the SQL files, and are not named elsewhere', () => {
  const sql = allSql()
  const created = [...sql.matchAll(/insert into storage\.buckets [^;]+;/g)].flatMap(([s]) => [...s.matchAll(/\('(\w+)', '\w+'/g)].map((m) => m[1]))
  expect(Object.values(BUCKETS).sort()).toEqual(created.sort())
  expect(sources.filter((f) => /storage\s*\.from\(['"`]|signedUrls\(['"`]|bucket = ['"`]/.test(code(f)))).toEqual([])
})

it('only shared/database.js queries the tables', () => {
  const found = sources.filter((f) => !f.endsWith('shared/database.js') && /(?<!storage|Array)\s*\.from\(/.test(code(f)))
  expect(found).toEqual([])
})

it('no other file writes the name of a column as the database does', () => {
  const names = new Set(Object.values(sqlTables()).flat().filter((c) => c.includes('_')))
  const allowed = ['src/modules/access/adapters/supabase.js: full_name'] // account metadata, not a column
  const found = sources.flatMap((f) => [...new Set(code(f).match(/\b[a-z]+(?:_[a-z]+)+\b/g))].filter((w) => names.has(w)).map((w) => `${f}: ${w}`))
  expect(found).toEqual(allowed)
})

it('every name used in the code exists in schema.js', { timeout: 60_000 }, () => {
  let output = ''
  try {
    execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'jsconfig.json', '--pretty', 'false'], { encoding: 'utf8' })
  } catch (e) {
    output = e.stdout
    if (!output) throw e
  }
  // The project is not written in TypeScript: only unknown names count, not the other remarks.
  expect(output.split('\n').filter((l) => /error TS(2339|2551|2353|2559|2561|2820)|error TS(2322: T|2345: Argument of t)ype '"/.test(l))).toEqual([])
})

describe('the translation', () => {
  const drivers = { name: 'drivers', fields: ['id', 'fullName', 'isActive'], renamed: { fullName: 'names' } }
  it('follows one line of schema.js when a column is renamed', () => {
    expect(translator(drivers).toRow({ fullName: 'Jean', isActive: true })).toEqual({ names: 'Jean', is_active: true })
    expect(translator(drivers).fromRow({ id: 1, names: 'Jean' })).toEqual({ id: 1, fullName: 'Jean' })
  })
  it('refuses a name it does not know', () => {
    expect(() => translator(drivers).toRow({ name: 'Jean' })).toThrow('Unknown column "name" in table "drivers"')
  })
  it('leaves the content of JSON columns alone', () => {
    const detections = { avant: [{ isNew: true, some_key: 1 }] }
    const { toRow, fromRow } = translator(TABLES.inspections)
    expect(fromRow(toRow({ detections }))).toEqual({ detections })
  })
  it('keeps "no row" as it is', () => expect(translator(drivers).fromRow(null)).toBeNull())
})

it('a query is sent with the names of the database', async () => {
  const calls = []
  const query = new Proxy({}, {
    get: (_, method) => (method === 'then' ? (done) => done({ data: [{ id: 'i', new_count: 2 }] }) : (...args) => (calls.push([method, ...args]), query)),
  })
  const { inspections } = openTables({ from: (name) => (calls.push(['from', name]), query) }, ({ data }) => data)
  const rows = await inspections.list({ fields: ['id', 'newCount'], where: { vehicleId: 'v' }, newestBy: 'createdAt', before: '2027-01-01', limit: 5 })
  expect(rows).toEqual([{ id: 'i', newCount: 2 }])
  expect(calls).toEqual([
    ['from', 'inspections'], ['select', 'id,new_count'], ['eq', 'vehicle_id', 'v'], ['order', 'created_at', { ascending: false }], ['lt', 'created_at', '2027-01-01'], ['limit', 5],
  ])
})

it('"nothing in it" is asked with "is": "= null" never matches', async () => {
  const calls = []
  const query = new Proxy({}, { get: (_, method) => (method === 'then' ? (done) => done({ data: [] }) : (...args) => (calls.push([method, ...args]), query)) })
  await openTables({ from: () => query }, ({ data }) => data).incidents.list({ where: { handlerId: null } })
  expect(calls).toContainEqual(['is', 'handler_id', null])
})

it('the scripts of supabase/updates keep the data and can run again', () => {
  expect(updates.flatMap((f) => updateProblems(f, readFileSync(`supabase/updates/${f}`, 'utf8')))).toEqual([])
  expect(updateProblems('20270115093000_mileage.sql', 'alter table public.vehicles add column if not exists mileage integer;')).toEqual([])
  expect(updateProblems('mileage.sql', 'begin;\ndrop table public.vehicles;\ncreate table public.a (\n  id int\n);\ncommit;')).toHaveLength(4)
  const purge = 'begin delete from public.a; end $$;'
  expect(updateProblems('20270115093000_purge.sql', `create or replace function public.purge() returns trigger language plpgsql as $$ ${purge}`)).toEqual([])
  expect(updateProblems('20270115093000_purge.sql', `do $$ ${purge}`)).toHaveLength(1)
})

it('the names of the scripts give the order they run in', () => {
  const valid = ['20270115093000_mileage.sql', '20280229235959_trip_2.sql']
  const invalid = ['2027-01-15-mileage.sql', '20270115_mileage.sql', '202701150930_mileage.sql', '20270115093000123_mileage.sql', '20270115093000-mileage.sql',
    '20270115093000_Mileage.sql', '20270115093000_kilométrage.sql', '20270115093000.sql', '20270231093000_mileage.sql', '20270115250000_mileage.sql']
  expect([...valid, ...invalid].filter(isTimestamped)).toEqual(valid)
  const times = updates.map((f) => f.slice(0, 14))
  expect(times.filter((t, i) => times.indexOf(t) !== i)).toEqual([]) // the same second twice: the order would depend on the subject
})

it('the activity log only follows columns that exist', () => {
  const tables = sqlTables()
  const followed = [...allSql().matchAll(/create trigger log_activity after [a-z ]+ on public\.(\w+)\s+for each row execute function public\.log_activity\((.+?)\)/g)]
  expect(followed.length).toBeGreaterThan(0)
  for (const [, table, columns] of followed) expect(tables[table]).toEqual(expect.arrayContaining([...columns.matchAll(/'(\w+)'/g)].map((m) => m[1])))
})
