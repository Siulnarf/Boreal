import { auxiliaryName } from './gguf.mjs'
import * as gpu from './motores.mjs'
import { exe, engine, win, engineEnv, openDesktop, id as platformId } from './plataforma.mjs'
import { advisor } from './llmfit.mjs'
import { compare, readMatch } from './arena.mjs'
import { localMetadata, remoteMetadata, plan, variants } from './ajuste.mjs'
import catalog from './catalogo/modelos.json' with { type: 'json' }
import { analyze, processMemory } from './recomendador.mjs'
import { measurementFile, recordMeasurement } from './mediciones.mjs'
import { loyalStatus, loyalExecutable, prepareLoyal } from './loyal.mjs'
import { LocalAgent, agentRequest, agentResponse, chooseFolder, workspaceRoot, listFiles, readFile as readAgentFile } from './agente.mjs'
import { nvidia } from './nvidia.mjs'
import http from 'node:http'
import { createLAN, readTokens } from './red.mjs'
import { withAgent } from './chat-ui.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createDownloads } from './descargas.mjs'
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

const motorFile = path.join(data, 'motor-' + platformId + '.json')
const external = !!process.env.BOREAL_SERVER
let preferred = external ? gpu.preference('cpu') : gpu.readPreference(motorFile)
let effective = null, installing = false, installNote = ''
const detected = {cuda: [], vulkan: []}
async function detect(kind) {
  detected[kind] = []
  return detected[kind] = await gpu.probe(kind)
}
async function installMotor(kind) {
  installing = true
  try {
    await gpu.install(kind, text => { installNote = text })
    const found = await detect(kind)
    installNote = found.length ? 'Motor disponible. Selecciónalo y pulsa Aplicar motor.'
      : 'No se detectó una GPU compatible. Comprueba el controlador.'
  } catch (e) {
    installNote = e.message.includes('SHA-256') ? e.message :
      'No se pudo preparar el motor. Revisa la conexión, el espacio libre y los controladores.'
  } finally { installing = false }
}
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
          issue: m.issue || (!process.env.BOREAL_SERVER && !loyalStatus().ready
            ? 'Loyal necesita su motor CPU específico.' : ''),
          loyalSetup: !m.issue && !process.env.BOREAL_SERVER && !loyalStatus().ready,
        }
      : m,
  )
let tuning = null,
  controller = null,
  profile = null
let speed = null
const localAgent = new LocalAgent(async (messages, tools, signal) => {
  const response = await fetch('http://' + host + ':' + internal + '/v1/chat/completions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
    body: JSON.stringify(agentRequest(active, messages, tools)),
  })
  if (!response.ok) throw Error('El modelo no pudo usar herramientas. Prueba un modelo instruct con tool calling.')
  const choice = (await response.json()).choices?.[0]
  if (choice?.finish_reason === 'length') throw Error('Respuesta incompleta. Pide un cambio más pequeño.')
  const message = choice?.message
  if (!message) throw Error('Respuesta de herramientas inválida.')
  return agentResponse(message.content)
})
setInterval(() => {
  for (const pool of [localAgent.sessions,localAgent.backups]) {
    for (const [id,item] of pool)
      if (!item.busy && Date.now() - (item.updated ?? item.at) > 1800000) pool.delete(id)
  }
},60000).unref()
async function readAgentBody(req,limit=16384) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    assert(size <= limit, 'Solicitud demasiado grande.')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
let measurementRevision = 0
const measurementBackend = (model) => effective
  ? effective.kind + ':' + JSON.stringify([effective.device?.name || '',
      effective.kind === 'cpu'
        ? (model ? readProfile(profileFile(data, model, exe))?.threads ?? 0 : 0)
        : preferred.layers])
  : 'cpu:unknown'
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
  requests = 0
const assert = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const json = (res, data, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
async function start(m, trial) {
  const onlyCPU = trial !== undefined || m.id === 'loyal' || external
  const config = onlyCPU ? gpu.preference('cpu') : preferred
  effective = null
  let offload = null
  effective = await gpu.runPreferred(config, detect, async (kind, device, args) => {
    const file = m.id === 'loyal' && !external ? loyalExecutable : device ? gpu.executableFor(kind) : exe
    try {
      offload = await launch(m, trial, file, args, !!device)
    } catch (e) {
      await stopEngine()
      throw e
    }
  })
  effective.offload = offload
  if (m.id === 'loyal' && preferred.mode !== 'cpu') effective.warning = 'Loyal usa su motor específico.'
}
async function launch(m, trial, file, acceleration, accelerated) {
  assert(fs.existsSync(file), 'Falta el motor ' + file + '. Consulta README.md.')
  const saved = accelerated ? null : readProfile(profileFile(data, m, exe))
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
    ...acceleration,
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
  const child = (worker = spawn(file, args, {
    env: accelerated ? gpu.gpuEnv(path.dirname(file)) : engineEnv(path.dirname(file)),
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
  }))
  let failed = false, offload = null, tail = ''
  child.stderr.on('data', (b) => {
    if (accelerated) {
      tail = (tail + b.toString()).slice(-32768)
      const match = tail.match(/offloaded (\d+)\/(\d+) layers to GPU/i)
      if (match) offload = { count:Number(match[1]), total:Number(match[2]) }
    }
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
        if (offload?.count === 0) break
        if (trial === undefined) {
          active = m.id
          profile = saved
          try {
            fs.writeFileSync(last, m.id)
          } catch {
            error = 'No se pudo guardar el último modelo.'
          }
        }
        return offload
      }
    } catch {}
  }
  child.kill()
  throw Error(
    'No se pudo cargar ' + m.name + '. Revisa la memoria disponible y la compatibilidad del GGUF.',
  )
}
async function setMotor(next) {
  assert(!external, 'El motor está fijado por BOREAL_SERVER.')
  assert(!tuning && !loading && !requests && !installing, 'Espera a que termine la operación actual.')
  assert(!gpu.kinds.includes(next.mode) || gpu.installed(next.mode), 'Instala el motor elegido.')
  const current = active
  const previous = preferred
  preferred = next
  try {
    if (current) await change(current, true)
    assert(!current || active === current, 'No se pudo recuperar el modelo.')
    fs.writeFileSync(motorFile + '.tmp', JSON.stringify(next))
    fs.renameSync(motorFile + '.tmp', motorFile)
  } catch (e) {
    preferred = previous
    if (current) await change(current, true)
    throw e
  }
}
async function change(id, reload = false) {
  const all = library(),
    m = all.find((x) => x.id === id),
    prev = all.find((x) => x.id === active)
  assert(m, 'Modelo inexistente')
  assert(!m.issue, m.issue)
  assert(!tuning && !loading && !requests, 'Espera a que termine la respuesta o la carga actual.')
  if (active === id && !reload) return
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
    if (prev && !reload) {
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
        !auxiliaryName(f.rfilename) &&
        !/(mmproj|-\d{5}-of-\d{5})/i.test(f.rfilename) &&
        /^[a-f0-9]{64}$/.test(f.lfs?.sha256),
    )
    .map((f) => ({ name: f.rfilename, size: f.size, hash: f.lfs.sha256, rev: data.sha }))
    .sort((a, b) => a.size - b.size)
}
const downloads = createDownloads(dir)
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
  assert(active && !comparing && !loading && !requests && !tuning && !downloads.busy,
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
const lan = createLAN({
  async vision() {
    const r=await fetch('http://'+host+':'+internal+'/props',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(2500)})
    return (await r.json()).modalities?.vision === true
  },
  model: () => !comparing && !loading && !tuning ? active || '' : '',
  async generate(messages,signal,emit) {
    assert(active && !loading && !tuning && !comparing && !requests,'Motor ocupado.')
    requests++
    try {
      const response = await fetch('http://' + host + ':' + internal + '/v1/chat/completions', {
        method:'POST', signal, headers:{Authorization:'Bearer ' + key,'Content-Type':'application/json'},
        body:JSON.stringify({model:active,messages,stream:true,max_tokens:512,temperature:0.4}),
      })
      return await readTokens(response,emit)
    } finally {requests--}
  }
})
let historyStore, knowledgeStore, previewBusy = false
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
    if (['/gestor/estudio.mjs','/gestor/social.mjs','/gestor/adjuntos.mjs', '/gestor/hibrido.mjs', '/gestor/chat.mjs', '/gestor/agente.mjs','/gestor/chat-agente.mjs','/gestor/skills.mjs'].includes(p)) {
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
          loyal: loyalStatus(),
          profile,
          motor: { preferred, effective: active ? effective : null, external, installing, installNote,
            packages: gpu.available(), detected },
          tuning,
          active,
          loading,
          error,
          downloads: downloads.list(),
          hardware: hardware(),
          speed,
          measurementRevision,
          contextSize,
          contextSizes: CONTEXT_SIZES,
          contextLocked,
          busy: downloads.busy,
          models: library().map(({ file, ...m }) => m),
        })
      assert(headers['x-estudio'] === '1', 'Solicitud inválida')
      if (action === 'web-publica') {
        assert(method==='POST' && !previewBusy,'Espera a que termine la consulta web.')
        const body=await readAgentBody(req)
        assert(!previewBusy,'Espera a que termine la consulta web.')
        previewBusy=true
        try {
          const {previewPage}=await import('./web-publica.mjs')
          return json(res,await previewPage(body.url))
        } catch {
          return json(res,{error:'No se pudo leer la página. Usa una URL HTTPS pública o pega los datos manualmente.'},400)
        } finally {previewBusy=false}
      }
      if (action === 'conocimiento') {
        assert(method==='POST','Usa POST.')
        const {openKnowledge}=await import('./conocimiento.mjs')
        knowledgeStore ??= openKnowledge(path.join(data,'conocimiento.sqlite'))
        return json(res,knowledgeStore.run(await readAgentBody(req,1400000)))
      }
      if (action === 'red') {
        if (method==='GET') return json(res,lan.status())
        assert(method==='POST','Método inválido.')
        if (q.get('modo')==='cerrar') return json(res,lan.stop())
        if (q.get('modo')==='desconectar') return json(res,lan.disconnect(q.get('id')))
        assert(q.get('modo')==='abrir','Operación inválida.')
        return json(res,await lan.start(q.get('ip')))
      }
      if (['agente-elegir','agente-deshacer','agente-listar', 'agente-leer', 'agente-iniciar', 'agente-decidir', 'agente-cerrar'].includes(action)) {
        assert(method === 'POST', 'Usa POST.')
        const body = await readAgentBody(req)
        if (action === 'agente-elegir') return json(res,{root:await chooseFolder()})
        if (action === 'agente-deshacer') return json(res,await localAgent.undo(body.id))
        if (action === 'agente-listar') {
          const root = await workspaceRoot(body.demo === true ? path.join(base, 'docs', 'ejemplo') : body.root)
          return json(res, { root, entries: await listFiles(root, body.path || '') })
        }
        if (action === 'agente-leer') {
          const root = await workspaceRoot(body.root)
          return json(res, { text: await readAgentFile(root, body.path) })
        }
        if (action === 'agente-cerrar') {
          localAgent.close(body.id)
          return json(res, { ok: true })
        }
        assert(active && !loading && !tuning && !comparing && !requests,
          'Activa un modelo y espera a que termine la operación actual.')
        if (action === 'agente-decidir') {
          const session = localAgent.sessions.get(body.id)
          assert(session && session.model === active && typeof body.accept === 'boolean',
            'La sesión o el modelo cambió. Cierra la sesión y empieza otra.')
        }
        if (action === 'agente-iniciar') assert(body.model === active, 'El modelo activo cambió. Vuelve a intentarlo.')
        const controller = new AbortController()
        res.once('close', () => controller.abort())
        const progress = body.stream === true ? event => {
          if (!res.headersSent) res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
          res.write(JSON.stringify(event) + '\n')
        } : undefined
        requests++
        try {
          const result = action === 'agente-iniciar'
            ? await localAgent.start(body.root, body.task, active, body.readOnly !== false, controller.signal, progress)
            : await localAgent.decide(body.id, body.approval, body.accept, controller.signal, progress)
          if (res.headersSent) return res.end(JSON.stringify(result) + '\n')
          return json(res, result)
        } finally { requests-- }
      }
      if (action === 'preparar-loyal') {
        assert(method === 'POST', 'Método inválido.')
        void prepareLoyal()
        return json(res, loyalStatus())
      }
      if (action === 'medicion') {
        assert(method === 'POST' && active && !loading && !tuning &&
          q.get('model') === active && Number(q.get('ctx')) === contextSize,
          'El modelo o contexto cambió.')
        const m = library().find(x => x.id === active && !x.issue)
        assert(m, 'Modelo no disponible.')
        const result = recordMeasurement(measurementFile(data, m, contextSize, measurementBackend(m)),
          Number(q.get('rate')))
        measurementRevision++
        return json(res, result)
      }
      if (action === 'historial') {
        const { openHistory, historyRequest } = await import('./historial.mjs')
        historyStore ??= openHistory(path.join(data, 'chats.sqlite'))
        return json(res, await historyRequest(historyStore, req, q))
      }
      if (req.url === '/gestor/nvidia/models' || req.url === '/gestor/nvidia/chat/completions')
        return await nvidia(req, res, json)
      if (action === 'recomendar') {
        assert(!loading && !tuning, 'Espera a que termine la carga o el ajuste.')
        const engine = worker
        if (!analysis)
          analysis = analyze(library(), active, engine?.pid, data, exe, contextSize, measurementBackend).finally(() => {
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
      if (action === 'motor-instalar') {
        const kind = q.get('kind')
        assert(!external && !installing && !loading && !tuning && gpu.kinds.includes(kind), 'Motor no disponible.')
        void installMotor(kind)
        return json(res, { ok:true })
      }
      if (action === 'motor') {
        await setMotor(gpu.preference(q.get('mode'), q.get('layers') || 'auto', q.get('device') || ''))
        return json(res, { ok:true })
      }
      if (action === 'arena') return await arena(req, res)
      if (action === 'advisor') return json(res, await advisor(q.get('goal'), contextSize))
      if (action === 'optimizar' || action === 'restablecer') {
        assert(effective?.kind === 'cpu' && preferred.mode === 'cpu', 'Selecciona el modo CPU antes de optimizar.')
        const m = library().find((x) => x.id === active)
        assert(
          m && !m.issue && !requests && !loading && !tuning && !downloads.busy,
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
        const f = (await files(repo)).find(item => item.name === name)
        assert(!tuning && !comparing, 'Espera a que termine la operación actual.')
        downloads.add(repo, f)
      } else if (['cancelar', 'pausar', 'reanudar', 'reiniciar'].includes(action)) {
        assert(!tuning, 'Espera a que termine la optimización.')
        downloads.action(q.get('id'), action)
      }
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
    const chatPage = method === 'GET' && (p === '/' || p === '/index.html')
    if (chatPage) {
      h['accept-encoding'] = 'gzip'
      for (const field of ['if-none-match','if-modified-since','range']) delete h[field]
    }
    const upstream = http.request(
      { host, port: internal, method, path: req.url, headers: h },
      (reply) => {
        const out = { ...reply.headers }
        delete out['access-control-allow-origin']
        if (chatPage && reply.statusCode === 200 && /^text\/html/i.test(out['content-type'])) {
          const chunks = []
          reply.on('data', chunk => chunks.push(chunk))
          reply.on('error', () => res.destroy())
          reply.on('end', () => {
            let body = Buffer.concat(chunks)
            try { body = withAgent(body, out) } catch { /* Keep the original response. */ }
            res.writeHead(200, out)
            res.end(body)
          })
          return
        }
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
  console.log('BOREAL 0.10.0 · ' + url + '/gestor · Mantén esta ventana abierta. Ctrl+C para salir.')
  const models = library().filter((m) => !m.issue),
    saved = fs.existsSync(last) && fs.readFileSync(last, 'utf8')
  const id = models.find((x) => x.id === saved)?.id || models[0]?.id
  if (id) void change(id).catch(console.error)
  if (!process.argv.includes('--sin-navegador')) openPanel()
})
process.on('exit', () => worker?.kill())
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', ...(win ? ['SIGBREAK'] : [])])
  process.on(sig, () => process.exit())
