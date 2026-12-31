import fs from 'node:fs'
import { auxiliaryName } from './gguf.mjs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const valid = f => /^[\w.-]+\/[\w.-]+$/.test(f.repo) && !f.repo.split('/').some(p => /^\.+$/.test(p)) &&
  typeof f.name === 'string' && /^[\w.+-]+\.gguf$/i.test(f.name) &&
  !auxiliaryName(f.name) &&
  !/(mmproj|-\d{5}-of-\d{5})/i.test(f.name) &&
  /^[a-f0-9]{40}$/.test(f.rev) && /^[a-f0-9]{64}$/.test(f.hash) &&
  Number.isSafeInteger(f.size) && f.size >= 24

function check(ok, message) {
  if (!ok) throw Error(message)
}

function length(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return 0
  check(stat.isFile() && stat.nlink === 1, 'El archivo parcial no es independiente.')
  return stat.size
}

class Restart extends Error {}

async function transfer(job, file, signal, request) {
  const { repo, rev, name, size } = job
  const offset = job.bytes = length(file)
  if (offset > size) throw new Restart('El parcial supera el tamaño publicado.')
  const disk = fs.statfsSync(path.dirname(file))
  check(disk.bavail * disk.bsize > size - offset + 500e6, 'Espacio insuficiente en disco.')
  if (offset < size) {
    job.status = 'Conectando'
    const timeout = new AbortController()
    const reset = () => setTimeout(() => timeout.abort(), 45000)
    let timer = reset(), response
    const combined = AbortSignal.any([signal, timeout.signal])
    try {
      const headers = { 'Accept-Encoding': 'identity' }
      if (offset) headers.Range = 'bytes=' + offset + '-'
      const url = 'https://huggingface.co/' + repo + '/resolve/' + rev + '/' + encodeURIComponent(name)
      response = await request(url, { headers, signal: combined })
      if (offset && [200,416].includes(response.status))
        throw new Restart('El servidor no permite continuar desde este punto.')
      check(response.status === 206 || (!offset && response.status === 200),
        'Hugging Face respondió con HTTP ' + response.status + '.')
      if (response.status === 206)
        check(response.headers.get('content-range') === 'bytes ' + offset + '-' + (size - 1) + '/' + size,
          'Rango incorrecto. Se conservó el parcial.')
      const count = response.headers.get('content-length')
      check(count === null || Number(count) === size - offset, 'El tamaño de la respuesta no coincide.')
      combined.throwIfAborted()
      job.status = 'Descargando'
      job.started = performance.now()
      job.offset = offset
      job.output = fs.createWriteStream(file, { flags: offset ? 'a' : 'w' })
      let received = offset
      await pipeline(Readable.fromWeb(response.body, {signal:combined}), async function* (source) {
        for await (const chunk of source) {
          clearTimeout(timer)
          timer = reset()
          received += chunk.length
          check(received <= size, 'Se recibieron datos de más.')
          yield chunk
        }
      }, job.output, { signal: combined })
      job.bytes = offset + job.output.bytesWritten
    } finally {
      delete job.output
      clearTimeout(timer)
      if (response && !response.bodyUsed) await response.body?.cancel().catch(() => {})
    }
  }
  check(length(file) === size, 'Transferencia incompleta.')
  job.status = 'Verificando SHA-256'
  job.rate = 0
  const hash = createHash('sha256')
  let first = true
  for await (const block of fs.createReadStream(file, { signal, highWaterMark: 1024 * 1024 })) {
    if (first && block.toString('utf8', 0, 4) !== 'GGUF') throw new Restart('Cabecera GGUF incorrecta.')
    first = false
    hash.update(block)
  }
  if (hash.digest('hex') !== job.hash) throw new Restart('SHA-256 incorrecto. El modelo no se instaló.')
}

export function createDownloads(dir, request = fetch) {
  const folder = path.join(dir, '.descargas')
  const info = id => path.join(folder, id + '.json')
  const part = id => path.join(folder, id + '.part')
  const jobs = new Map()
  const queue = []
  let current = null
  const paused = (f, id) => ({ ...f, id, bytes: length(part(id)), rate: 0, state:'paused', status:'En pausa' })
  if (fs.existsSync(folder)) {
    for (const file of fs.readdirSync(folder)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(file)) continue
      const id = file.slice(0,-5)
      try {
        const f = JSON.parse(fs.readFileSync(info(id),'utf8'))
        if (!valid(f) || fs.existsSync(path.join(dir, f.name))) continue
        jobs.set(id, paused(f,id))
      } catch { console.warn('No se pudo recuperar la descarga ' + id) }
    }
  }

  async function pump() {
    if (current || !queue.length) return
    const job = queue.shift()
    const { id, name } = job
    const control = new AbortController()
    current = { job, control }
    job.state = 'active'
    try {
      check(!fs.existsSync(path.join(dir,name)), 'Ya existe el archivo.')
      await transfer(job, part(id), control.signal, request)
      control.signal.throwIfAborted()
      // Create the final name exclusively, even if another process installed it meanwhile.
      fs.linkSync(part(id), path.join(dir,name))
      job.state = 'done'
      job.status = 'Instalado'
      try {
        fs.unlinkSync(part(id))
        fs.unlinkSync(info(id))
      } catch { job.status = 'Instalado. Revisa los temporales en .descargas.' }
    } catch (e) {
      try { job.bytes = length(part(id)) } catch {}
      job.state = control.signal.aborted ? 'paused' : e instanceof Restart ? 'restart' : 'error'
      job.status = control.signal.aborted ? 'En pausa' :
        e.name === 'AbortError' || e.message === 'fetch failed' || e.message === 'terminated'
          ? 'Conexión interrumpida.' : e.message
    } finally {
      job.rate = 0
      current = null
      void pump()
    }
  }

  function enqueue(job) {
    job.state = 'queued'
    job.status = 'En cola'
    queue.push(job)
    void pump()
  }

  return {
    get busy() { return !!current },
    list() {
      return [...jobs.values()].map(({ id, name, repo, size, bytes, status, state, rate, output, offset, started }) => {
        if (output) {
          bytes = offset + output.bytesWritten
          rate = Math.round(output.bytesWritten * 1000 / Math.max(performance.now() - started, 1))
        }
        return { id, name, repo, size, bytes, status, state, rate }
      })
    },
    add(repo, f) {
      check(f && valid({ ...f, repo }), 'Archivo no disponible.')
      const { name, hash, rev, size } = f
      check(!fs.existsSync(path.join(dir,name)), 'Ya existe ese archivo.')
      for (const job of jobs.values()) {
        if (job.state === 'done') continue
        check(job.name.toLowerCase() !== name.toLowerCase() && job.hash !== hash,
          'Esta descarga ya figura en la lista. Puedes reanudarla desde allí.')
      }
      fs.mkdirSync(folder, {recursive:true})
      const id = randomUUID()
      const record = { repo, name, hash, rev, size }
      fs.writeFileSync(info(id), JSON.stringify(record), { flag:'wx', flush:true })
      const job = paused(record,id)
      jobs.set(id,job)
      enqueue(job)
    },
    action(id, action) {
      const job = jobs.get(id)
      check(job, 'La descarga ya no está en la lista.')
      if (action === 'pausar' && job.state === 'active') {
        job.status = 'Pausando…'
        current.control.abort()
        return
      }
      check(job.state !== 'active', 'Pausa la descarga primero.')
      if (job.state === 'queued') {
        check(action === 'pausar' || action === 'cancelar', 'La descarga ya está en cola.')
        queue.splice(queue.indexOf(job),1)
        job.state = 'paused'
        job.status = 'En pausa'
        if (action === 'pausar') return
      }
      if (action === 'cancelar') {
        if (job.state !== 'done') {
          fs.rmSync(part(id), {force:true})
          fs.rmSync(info(id), {force:true})
        }
        jobs.delete(id)
        return
      }
      check(['error','restart','paused'].includes(job.state), 'Operación no disponible.')
      if (action === 'reiniciar') {
        fs.rmSync(part(id), {force:true})
        job.bytes = 0
      } else check(action === 'reanudar' && job.state !== 'restart', 'Se necesita reiniciar la descarga.')
      enqueue(job)
    },
  }
}
