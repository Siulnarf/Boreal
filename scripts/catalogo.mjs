// Datos derivados de 51bodila/all-uncensored-ai. Ver src/catalogo/LICENSE.
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'

const revision = '77f01c8987b935f0e6c7610a37e429df10cd2852'
const url = 'https://raw.githubusercontent.com/51bodila/all-uncensored-ai/' + revision + '/data/models.json'
const bytes = process.argv[2] ? await fs.readFile(process.argv[2])
  : Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(30000) })).arrayBuffer())
if (createHash('sha256').update(bytes).digest('hex') !== '260a2134749e50eee52e61e3cfd4295911210303e8de705fe67f8e2d7daee234')
  throw Error('El catálogo no corresponde a la revisión aprobada.')
const unique = new Map()
for (const m of JSON.parse(bytes).models) {
  if (m.platform !== 'computer' || !['original', 'uncensored'].includes(m.kind) ||
      !/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(m.gguf)) continue
  const sizes = Object.values(m.qs || {}).filter(q => q[1] === 1 && q[0] > 0).map(q => q[0])
  if (!sizes.length) continue
  unique.set(m.gguf.toLowerCase(), { name: m.name, repo: m.gguf, kind: m.kind,
    untested: !!m.untested })
}
const rows = [...unique.values()].sort((a,b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1)
console.log(rows.length, rows.filter(r => r.kind === 'original').length, rows.slice(0,2))
await fs.writeFile(new URL('../src/catalogo/modelos.json', import.meta.url),
  '[\n' + rows.map(row => '  ' + JSON.stringify(row)).join(',\n') + '\n]\n')
