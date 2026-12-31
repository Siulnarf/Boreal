import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { auxiliaryIssue } from './gguf.mjs'

export const dir = path.join(import.meta.dirname, '..', 'modelos')
fs.mkdirSync(dir, { recursive: true })
const cpu = os.cpus()[0]?.model.trim() || 'CPU'
export const hardware = () => ({
  cpu,
  threads: os.availableParallelism(),
  total: os.totalmem(),
  free: os.freemem(),
  folder: dir,
})
const snapshots = new Map()
export function scan(folder = dir) {
  const items = [],
    seen = new Set()
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const id = entry.name,
      file = path.join(folder, id)
    if (!entry.isFile() || !/[.]gguf$/i.test(id) || /mmproj|-\d{5}-of-\d{5}/i.test(id)) continue
    seen.add(file)
    let fd
    try {
      const { size, mtimeMs } = fs.statSync(file)
      const old = snapshots.get(file)
      if (!old || old.size !== size || old.mtimeMs !== mtimeMs) {
        snapshots.set(file, { size, mtimeMs, since: old ? Date.now() : mtimeMs })
      }
      const snap = snapshots.get(file)
      let issue = ''
      if (Date.now() - snap.since < 2500) issue = 'Comprobando archivo…'
      else if (snap.issue !== undefined) issue = snap.issue
      else {
        fd = fs.openSync(file, 'r')
        const buf = Buffer.alloc(65536)
        const read = fs.readSync(fd, buf, 0, buf.length, 0)
        const valid =
          read >= 24 &&
          buf.toString('ascii', 0, 4) === 'GGUF' &&
          [2, 3].includes(buf.readUInt32LE(4)) &&
          buf.readBigUInt64LE(8) > 0n &&
          buf.readBigUInt64LE(16) > 0n
        issue = snap.issue = valid ? auxiliaryIssue(id, buf.subarray(0, read)) : 'Cabecera GGUF inválida o incompleta'
      }
      items.push({ id, name: id.slice(0, -5), file, size, issue })
    } catch {
      items.push({ id, name: id, file, size: 0, issue: 'Archivo en uso o inaccesible' })
    } finally {
      if (fd !== undefined) fs.closeSync(fd)
    }
  }
  for (const file of snapshots.keys()) if (!seen.has(file)) snapshots.delete(file)
  return items
}
