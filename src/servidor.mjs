import { exe, engine, win, engineEnv, openDesktop } from './plataforma.mjs'
import { advisor } from './llmfit.mjs'
import { compare, readMatch } from './arena.mjs'
import { localMetadata, remoteMetadata, plan, variants } from './ajuste.mjs'
import catalog from './catalogo/modelos.json' with { type: 'json' }
import { analyze, processMemory } from './recomendador.mjs'
import { nvidia } from './nvidia.mjs'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { randomUUID, createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { setTimeout as sleep } from 'node:timers/promises'

import { dir, scan, hardware } from './biblioteca.mjs'
import { candidates, measure, profileFile, readProfile, select } from './optimizador.mjs'
import { CONTEXT_SIZES, parseContext, readContext } from './contexto.mjs'
const base = path.dirname(import.meta.dirname)
const data = path.join(base, 'datos')
fs.mkdirSync(data, { recursive: true })

const host = '127.0.0.1',
  port = Number(process.env.BOREAL_PORT || 18081),
  url = 'http://' + host + ':' + port
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error('BOREAL_PORT debe estar entre 1 y 65535.')

const last = path.join(data, 'activo.txt')
const ctxFile = path.join(data, 'contexto.txt')
const contextLocked = process.env.BOREAL_CTX !== undefined && process.env.BOREAL_CTX.trim() !== ''
let contextSize = readContext(ctxFile)
const library = () =>
  scan().map((m) =>
    m.id.toLowerCase() === 'loyal-6gb.gguf'
      ? {
          ...m,
          id: 'loyal',
          name: 'Loyal 6GB',
          issue:
            !process.env.BOREAL_SERVER &&
            (fs.existsSync(path.join(engine, 'boreal-stock.txt')) ||
              fs.existsSync(path.join(engine, 'nexora-stock.txt')))
              ? 'Loyal necesita el motor parcheado. Consulta README.md.'
              : m.issue,
        }
      : m,
  )
let tuning = null,
  controller = null,
  profile = null
let speed = null
async function readSpeed() {
  const engine = worker
  try {
    const r = await fetch('http://' + host + ':' + internal + '/metrics', {
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(2500),
    })
    const value = Number(
      (await r.text()).match(/^llamacpp:predicted_tokens_seconds\s+([\d.e+-]+)/m)?.[1],
    )
    if (worker === engine && active && Number.isFinite(value) && value > 0) speed = value
  } catch {}
}
let active = '',
  loading = '',
  error = '',
  worker,
  internal,
  key,
  job = null,
  abort,
  requests = 0
const assert = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const json = (res, data, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
async function start(m, trial) {
  assert(fs.existsSync(exe), 'Falta el motor ' + exe + '. Consulta README.md.')
  const saved = readProfile(profileFile(data, m, exe))
  const threads = trial ?? saved?.threads
  const probe = http.createServer()
  await new Promise((resolve, reject) => probe.once('error', reject).listen(0, host, resolve))
  internal = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  key = randomUUID()
  const args = [
    '--metrics',
    '--model',
    m.file,
    '--alias',
    m.id,
    '--ctx-size',
    String(contextSize),
    '--parallel',
    '1',
    '--gpu-layers',
    '0',
    '--jinja',
    '--host',
    host,
    '--port',
    String(internal),
    '--api-key',
    key,
  ]
  if (threads) args.push('--threads', String(threads))
  if (m.id === 'loyal')
    args.push(
      '--reasoning-format',
      'deepseek',
      '--temp',
      '1',
      '--top-p',
      '0.95',
      '--top-k',
      '20',
      '--min-p',
      '0',
      '--presence-penalty',
      '1.5',
    )
  const child = (worker = spawn(exe, args, {
    env: engineEnv(path.dirname(exe)),
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
  }))
  let failed = false
  child.stderr.on('data', (b) => {
    if (/error|failed/i.test(b.toString())) console.error(b.toString().replaceAll(key, '***'))
  })
  child.on('error', () => (failed = true))
  child.once('exit', () => {
    failed = true
    if (worker === child && active) {
      active = ''
      error = 'El motor se detuvo. Vuelve a activar el modelo.'
    }
  })
  const deadline = Date.now() + 600_000
  while (Date.now() < deadline && !failed) {
    if (trial !== undefined) controller.signal.throwIfAborted()
    await sleep(750)
    try {
      const r = await fetch('http://' + host + ':' + internal + '/health', {
        headers: { Authorization: 'Bearer ' + key },
        signal: AbortSignal.timeout(1500),
      })
      if ((await r.json()).status === 'ok' && !failed) {
        if (trial === undefined) {
          active = m.id
          profile = saved
          try {
            fs.writeFileSync(last, m.id)
          } catch {
            error = 'No se pudo guardar el último modelo.'
          }
        }
        return
      }
    } catch {}
  }
  child.kill()
  throw Error(
    'No se pudo cargar ' + m.name + '. Revisa la memoria disponible y la compatibilidad del GGUF.',
  )
}
async function change(id) {
  const all = library(),
    m = all.find((x) => x.id === id),
    prev = all.find((x) => x.id === active)
  assert(m, 'Modelo inexistente')
  assert(!m.issue, m.issue)
  assert(!tuning && !loading && !requests, 'Espera a que termine la respuesta o la carga actual.')
  if (active === id) return
  loading = id
  profile = null
  speed = null
  error = ''
  active = ''
  try {
    await stopEngine()
    await start(m)
  } catch (e) {
    error = e.message
    if (prev) {
      loading = prev.id
      try {
        await start(prev)
      } catch {
        error += ' Tampoco se pudo recuperar el anterior.'
      }
    }
  } finally {
    loading = ''
  }
}
async function setContext(raw) {
  assert(!contextLocked, 'El contexto está fijado por la variable BOREAL_CTX.')
  const next = parseContext(raw)
  assert(next, 'Tamaño de contexto inválido. Usa ' + CONTEXT_SIZES.join(', ') + '.')
  assert(!tuning && !loading && !requests, 'Espera a que termine la respuesta o la carga actual.')
  if (next === contextSize) return
  const prevCtx = contextSize
  const current = active
  const m = current ? library().find((x) => x.id === current) : null
  if (!current) {
    try {
      fs.writeFileSync(ctxFile, String(next))
    } catch {
      throw Error('No se pudo guardar el tamaño de contexto.')
    }
    contextSize = next
    return
  }
  assert(m, 'Modelo inexistente')
  contextSize = next
  loading = current
  profile = null
  speed = null
  error = ''
  active = ''
  try {
    await stopEngine()
    await start(m)
    try {
      fs.writeFileSync(ctxFile, String(next))
    } catch {
      error = 'No se pudo guardar el tamaño de contexto.'
    }
  } catch (e) {
    contextSize = prevCtx
    error = e.message
    try {
      await start(m)
    } catch {
      error += ' Tampoco se pudo recuperar el modelo anterior.'
    }
  } finally {
    loading = ''
  }
}
async function stopEngine() {
  const child = worker
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return
  await new Promise((resolve) => {
    child.once('exit', resolve)
    if (!child.kill()) resolve()
  })
}

async function calibrate(m, reset) {
  const signal = controller.signal
  const results = []
  const reuseDefault = worker?.pid && !profile?.threads
  active = ''
  profile = null
  speed = null
  error = ''
  loading = m.id
  try {
    const file = profileFile(data, m, exe)
    if (reset) {
      fs.rmSync(file, { force: true })
      return
    }
    const options = candidates(os.availableParallelism())
    for (const [index, threads] of options.entries()) {
      signal.throwIfAborted()
      tuning = { step: index + 1, total: options.length, threads, results }
      if (index !== 0 || !reuseDefault) {
        await stopEngine()
        await start(m, threads)
      }
      signal.throwIfAborted()
      const rate = await measure('http://' + host + ':' + internal, key, signal)
      results.push({ threads, rate })
    }
    signal.throwIfAborted()
    const selected = select(results)
    fs.writeFileSync(file + '.tmp', JSON.stringify({ ...selected, results }, null, 2))
    fs.renameSync(file + '.tmp', file)
  } catch (e) {
    error = signal.aborted ? 'Calibración cancelada.' : e.message
  } finally {
    tuning = { restoring: true }
    try {
      await stopEngine()
      await start(m)
    } catch (e) {
      error = e.message
    } finally {
      controller = null
      tuning = null
      loading = ''
    }
  }
}
const hf = 'https://huggingface.co'
async function lookup(route) {
  const r = await fetch(hf + '/api/models' + route, { signal: AbortSignal.timeout(20000) })
  assert(r.ok, 'Hugging Face no respondió o el repositorio es privado.')
  return r.json()
}
async function files(repo) {
  assert(
    /^[\w.-]+\/[\w.-]+$/.test(repo) && !repo.split('/').some((x) => /^\.+$/.test(x)),
    'Repositorio inválido',
  )
  const data = await lookup('/' + repo + '?blobs=true')
  return data.siblings
    .filter(
      (f) =>
        /^[\w.+-]+\.gguf$/i.test(f.rfilename) &&
        !/(mmproj|-\d{5}-of-\d{5})/i.test(f.rfilename) &&
        /^[a-f0-9]{64}$/.test(f.lfs?.sha256),
    )
    .map((f) => ({ name: f.rfilename, size: f.size, hash: f.lfs.sha256, rev: data.sha }))
    .sort((a, b) => a.size - b.size)
}
async function download(repo, name) {
  assert(!abort, 'Ya hay una descarga en curso.')
  const control = (abort = new AbortController())
  job = { name, bytes: 0, size: 0, status: 'Consultando' }
  const tmp = path.join(dir, randomUUID() + '.part')
  try {
    const f = (await files(repo)).find((x) => x.name === name)
    assert(f && /^[a-f0-9]{40}$/.test(f.rev), 'Archivo no disponible')
    const target = path.join(dir, name)
    assert(!fs.existsSync(target), 'Ya existe ese archivo.')
    const disk = fs.statfsSync(dir)
    assert(disk.bavail * disk.bsize > f.size + 500e6, 'Espacio insuficiente en disco.')
    job.size = f.size
    job.status = 'Descargando'
    const r = await fetch(hf + '/' + repo + '/resolve/' + f.rev + '/' + encodeURIComponent(name), {
      signal: control.signal,
    })
    assert(r.ok, 'Descarga rechazada por Hugging Face (' + r.status + ').')
    const hash = createHash('sha256')
    let header = Buffer.alloc(0)
    await pipeline(
      r.body,
      async function* (stream) {
        for await (const b of stream) {
          job.bytes += b.length
          assert(job.bytes <= f.size, 'Tamaño incorrecto')
          if (header.length < 4)
            header = Buffer.concat([header, Buffer.from(b).subarray(0, 4 - header.length)])
          hash.update(b)
          yield b
        }
      },
      fs.createWriteStream(tmp, { flags: 'wx' }),
      { signal: control.signal },
    )
    assert(
      header.toString() === 'GGUF' && job.bytes === f.size && hash.digest('hex') === f.hash,
      'Archivo incorrecto. Reintenta la descarga.',
    )
    if (fs.existsSync(target)) throw Error('Ya existe ese archivo.')
    fs.linkSync(tmp, target)
    job.status = 'Instalado'
  } catch (e) {
    job.status = control.signal.aborted ? 'Cancelado' : 'Error: ' + e.message
  } finally {
    abort = null
    fs.rmSync(tmp, { force: true })
  }
}
let analysis = null
let comparing = false
async function capacity() {
  const hw = hardware()
  const model = library().find(m => m.id === active)
  if (model) hw.free = Math.min(hw.total, hw.free + 0.8 * Math.min(model.size, await processMemory(worker?.pid)))
  try {
    const disk = fs.statfsSync(dir)
    hw.disk = disk.bavail * disk.bsize
  } catch {}
  return hw
}

async function arena(req, res) {
  const match = await readMatch(req)
  const all = library()
  assert([match.a, match.b].every(id => all.some(m => m.id === id && !m.issue)), 'Revisa los archivos elegidos.')
  assert(active && !comparing && !loading && !requests && !tuning && !abort,
    'Activa un modelo y espera a que termine la operación actual.')
  const cancel = new AbortController()
  res.once('close', () => cancel.abort())
  comparing = true
  try {
    const load = async id => {
      await change(id)
      assert(active === id, 'No se pudo cargar el modelo.')
    }
    const ask = async (model, content, signal) => {
      const reply = await fetch('http://' + host + ':' + internal + '/v1/chat/completions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
        body: JSON.stringify({ model, messages: [{ role: 'user', content }], temperature: 0, max_tokens: 256 }),
      })
      assert(reply.ok, 'El motor rechazó la pregunta. Prueba con un texto más breve.')
      return reply.json()
    }
    return json(res, await compare(match, active, load, ask, cancel.signal))
  } finally { comparing = false }
}
const app = http.createServer(async (req, res) => {
  try {
    const { method, headers } = req
    if (
      ![host + ':' + port, 'localhost:' + port].includes(headers.host) ||
      (headers.origin && headers.origin !== 'http://' + headers.host) ||
      headers['sec-fetch-site'] === 'cross-site'
    )
      return json(res, {}, 403)
    const { pathname: p, searchParams: q } = new URL(req.url, url)
    if (p === '/gestor/pdfjs/pdf.min.mjs' || p === '/gestor/pdfjs/pdf.worker.min.mjs') {
      const source = fs.createReadStream(path.join(base, 'web', 'pdfjs', 'build', path.basename(p)))
      source.on('error', () => res.destroy())
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      })
      return source.pipe(res)
    }
    if (p === '/gestor/adjuntos.mjs' || p === '/gestor/hibrido.mjs') {
      res.writeHead(200, {
        'Content-Type': 'text/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      return res.end(fs.readFileSync(path.join(base, 'web', path.basename(p))))
    }
    if (p === '/gestor' || p === '/gestor/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY',
      })
      return res.end(fs.readFileSync(path.join(base, 'web', 'index.html')))
    }
    if (p.startsWith('/gestor/')) {
      const action = p.slice(8)
      if (action === 'estado')
        return json(res, {
          app: 'Boreal', comparing,
          profile,
          tuning,
          active,
          loading,
          error,
          job,
          hardware: hardware(),
          speed,
          contextSize,
          contextSizes: CONTEXT_SIZES,
          contextLocked,
          busy: !!abort,
          models: library().map(({ file, ...m }) => m),
        })
      assert(headers['x-estudio'] === '1', 'Solicitud inválida')
      if (req.url === '/gestor/nvidia/models' || req.url === '/gestor/nvidia/chat/completions')
        return await nvidia(req, res, json)
      if (action === 'recomendar') {
        assert(!loading && !tuning, 'Espera a que termine la carga o el ajuste.')
        const engine = worker
        if (!analysis)
          analysis = analyze(library(), active, engine?.pid, data, exe, contextSize).finally(() => {
            analysis = null
          })
        const report = await analysis
        assert(
          engine === worker &&
            report.active === active &&
            report.ctx === contextSize &&
            !loading &&
            !tuning,
          'El modelo cambió. Vuelve a analizar.',
        )
        return json(res, report)
      }
      const repo = q.get('repo'),
        name = q.get('name')
      if (action === 'buscar') {
        const term = (q.get('q') || '').trim().slice(0, 120)
        if (/^[\w.-]+\/[\w.-]+$/.test(term)) return json(res, [term])
        const rows = await lookup(
          '?filter=gguf&sort=downloads&limit=16&search=' + encodeURIComponent(term),
        )
        return json(
          res,
          rows.map((x) => x.id),
        )
      }
      if (action === 'catalogo') return json(res, catalog)
      if (action === 'archivos') {
        const list = await files(repo)
        return json(res, variants(list, await capacity(), contextSize))
      }
      if (action === 'memoria') {
        let meta, bytes
        if (repo) {
          const f = (await files(repo)).find(item => item.name === name)
          assert(f && /^[a-f0-9]{40}$/.test(f.rev), 'Archivo no disponible')
          bytes = f.size
          meta = await remoteMetadata(hf + '/' + repo + '/resolve/' + f.rev + '/' + encodeURIComponent(name)).catch(() => null)
        } else {
          const m = library().find(item => item.id === name && !item.issue)
          assert(m, 'Revisa el archivo local.')
          bytes = m.size
          meta = localMetadata(m.file)
        }
        const hw = await capacity()
        return json(res, { ctx: contextSize, ...plan(bytes, hw, contextSize, meta) })
      }
      assert(method === 'POST', 'Usa POST')
      assert(!comparing, 'Espera a que termine la comparación local.')
      if (action === 'arena') return await arena(req, res)
      if (action === 'advisor') return json(res, await advisor(q.get('goal'), contextSize))
      if (action === 'optimizar' || action === 'restablecer') {
        const m = library().find((x) => x.id === active)
        assert(
          m && !m.issue && !requests && !loading && !tuning && !abort,
          'Espera a que termine la operación actual.',
        )
        controller = new AbortController()
        void calibrate(m, action === 'restablecer')
      } else if (action === 'detener') controller?.abort()
      else if (action === 'carpeta') {
        assert(openDesktop(dir), 'Abre la carpeta manualmente: ' + dir)
      } else if (action === 'activar') await change(name)
      else if (action === 'contexto') await setContext(q.get('size'))
      else if (action === 'descargar') {
        assert(!tuning && !abort, 'Descarga en curso')
        void download(repo, name).catch(console.error)
      } else if (action === 'cancelar') abort?.abort()
      else throw Error('Operación desconocida')
      return json(res, { ok: true })
    }
    if (comparing) return json(res, { error: { message: 'Comparación local en curso' } }, 503)
    if (!active) {
      if (p === '/') {
        res.writeHead(302, { Location: '/gestor' })
        return res.end()
      }
      return json(res, { error: { message: 'Modelo sin cargar' } }, 503)
    }
    const h = { ...headers, host: host + ':' + internal, authorization: 'Bearer ' + key }
    delete h.origin
    const upstream = http.request(
      { host, port: internal, method, path: req.url, headers: h },
      (reply) => {
        const out = { ...reply.headers }
        delete out['access-control-allow-origin']
        res.writeHead(reply.statusCode, out)
        reply.pipe(res)
      },
    )
    const tracked = method === 'POST'
    if (tracked) requests++
    res.once('close', () => {
      if (tracked) {
        requests--
        if (active) void readSpeed()
      }
      upstream.destroy()
    })
    upstream.on('error', () => (res.headersSent ? res.destroy() : json(res, {}, 502)))
    req.pipe(upstream)
  } catch (e) {
    json(res, { error: e.message }, 400)
  }
})
function openPanel() {
  const target = url + '/gestor'
  if (process.argv.includes('--sin-navegador') || !openDesktop(target)) console.log('Abre ' + target)
}
app.on('error', async (e) => {
  try {
    if (
      e.code === 'EADDRINUSE' &&
      (await (await fetch(url + '/gestor/estado', { signal: AbortSignal.timeout(2000) })).json()).app ===
        'Boreal'
    ) {
      openPanel()
      return
    }
  } catch {}
  console.error(
    'Puerto ' + port + ' ocupado. Cierra el servidor anterior y vuelve a intentar.',
    e.message,
  )
  process.exitCode = 1
})
app.listen(port, host, () => {
  console.log('BOREAL · ' + url + '/gestor · Mantén esta ventana abierta. Ctrl+C para salir.')
  const models = library().filter((m) => !m.issue),
    saved = fs.existsSync(last) && fs.readFileSync(last, 'utf8')
  const id = models.find((x) => x.id === saved)?.id || models[0]?.id
  if (id) void change(id).catch(console.error)
  if (!process.argv.includes('--sin-navegador')) openPanel()
})
process.on('exit', () => worker?.kill())
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', ...(win ? ['SIGBREAK'] : [])])
  process.on(sig, () => process.exit())
