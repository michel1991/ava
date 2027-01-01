import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { expect, it } from 'vitest'

it('zip.mjs packs a folder that can be read back', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zip-'))
  mkdirSync(join(dir, 'in/sous-dossier'), { recursive: true })
  writeFileSync(join(dir, 'in/vide.txt'), '')
  writeFileSync(join(dir, 'in/sous-dossier/été.txt'), 'bonjour '.repeat(500))
  execFileSync(process.execPath, ['scripts/zip.mjs', join(dir, 'in'), join(dir, 'out.zip')])

  const zip = readFileSync(join(dir, 'out.zip'))
  const end = zip.length - 22
  const found = {}
  let at = zip.readUInt32LE(end + 16)
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const [packed, nameLength, start] = [zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt32LE(at + 42)]
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    const data = start + 30 + nameLength
    found[name] = inflateRawSync(zip.subarray(data, data + packed)).toString()
    at += 46 + nameLength
  }
  expect(found).toEqual({ 'vide.txt': '', 'sous-dossier/été.txt': 'bonjour '.repeat(500) })
})
