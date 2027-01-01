// Met le contenu d'un dossier dans un fichier .zip, sans outil à installer : Node.js suffit.
// Usage : node scripts/zip.mjs <dossier> <fichier.zip>
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

const UTF8 = 0x0800
const DEFLATE = 8
const DATE = (1 << 5) | 1 // 1er janvier 1980 : le même contenu donne toujours le même fichier

const [folder, target] = process.argv.slice(2)
if (!folder || !target) throw new Error('Usage : node scripts/zip.mjs <dossier> <fichier.zip>')

const files = readdirSync(folder, { recursive: true }).map(String).filter((f) => statSync(join(folder, f)).isFile()).sort()
const parts = []
const directory = []
let offset = 0
for (const file of files) {
  const name = Buffer.from(file.replaceAll('\\', '/'))
  const content = readFileSync(join(folder, file))
  const packed = deflateRawSync(content)
  // Les 26 octets communs à l'en-tête du fichier et à la table finale
  const common = Buffer.alloc(26)
  common.writeUInt16LE(20, 0)
  common.writeUInt16LE(UTF8, 2)
  common.writeUInt16LE(DEFLATE, 4)
  common.writeUInt16LE(DATE, 8)
  common.writeUInt32LE(crc32(content), 10)
  common.writeUInt32LE(packed.length, 14)
  common.writeUInt32LE(content.length, 18)
  common.writeUInt16LE(name.length, 22)
  parts.push(Buffer.from('PK\x03\x04'), common, name, packed)

  const end = Buffer.alloc(14)
  end.writeUInt32LE((0o100644 << 16) >>> 0, 6) // droits : lecture pour tous
  end.writeUInt32LE(offset, 10)
  directory.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 3]), common, end, name)
  offset += 30 + name.length + packed.length
}
const table = Buffer.concat(directory)
const last = Buffer.alloc(18)
last.writeUInt16LE(files.length, 4)
last.writeUInt16LE(files.length, 6)
last.writeUInt32LE(table.length, 8)
last.writeUInt32LE(offset, 12)
writeFileSync(target, Buffer.concat([...parts, table, Buffer.from('PK\x05\x06'), last]))
console.log(`${target} : ${files.length} fichiers`)
