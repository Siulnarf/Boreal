import { spawnSync } from 'node:child_process'
import { formats, prepareFile, chatRequest, readPages, pdfMode } from '../web/adjuntos.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { candidates, measure, select, readProfile, profileFile } from '../src/optimizador.mjs'
import { scan } from '../src/biblioteca.mjs'

test('CPU automática y candidatos acotados sin duplicados', () => {
  assert.deepEqual(candidates(1), [0, 1])
  assert.deepEqual(candidates(8), [0, 4, 2, 8])
  assert.ok(Math.max(...candidates(128)) <= 32)
})
test('solo cambia la CPU si la mediana mejora más del cinco por ciento', () => {
  const baseline = { threads: 0, rate: 100 }
  assert.equal(select([baseline, { threads: 8, rate: 105 }]), baseline)
  assert.equal(select([baseline, { threads: 2, rate: 109 }, { threads: 4, rate: 110 }]).threads, 4)
})
test('un modelo modificado invalida su perfil y se ignoran ajustes corruptos', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boreal-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const m = { id: 'test', file: path.join(dir, 'test.gguf') }
  fs.writeFileSync(m.file, 'invalid')
  const file = profileFile(dir, m, process.execPath)
  fs.writeFileSync(file, '{')
  assert.equal(readProfile(file), null)
  fs.appendFileSync(m.file, '+')
  assert.notEqual(profileFile(dir, m, process.execPath), file)
  fs.utimesSync(m.file, 1, 1)
  fs.writeFileSync(m.file + '.part', '')
  assert.match(scan(dir)[0].issue, /inválida/)
  assert.equal(scan(dir).length, 1)
})
test('el script de la interfaz se puede compilar', () => {
  const html = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8')
  const source = html.split('<script type="module">')[1].split('</script>')[0]
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: source })
  assert.equal(result.status, 0, result.stderr.toString())
})

test('descarta el calentamiento y toma la mediana de las tres respuestas', async (t) => {
  const lengths = []
  const rates = [100, 5, 20, 7]
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    const n = JSON.parse(init.body).n_predict
    lengths.push(n)
    return Response.json({ timings: { predicted_n: n, predicted_per_second: rates.shift() } })
  })
  const rate = await measure('http://localhost', 'test', new AbortController().signal)
  assert.equal(rate, 7)
  assert.deepEqual(lengths, [3, 16, 16, 16])
})

test('una generación incompleta no puede convertirse en un perfil', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ timings: { predicted_n: 2, predicted_per_second: 500 } }),
  )
  await assert.rejects(
    measure('http://localhost', 'test', new AbortController().signal),
    /medición completa/,
  )
})

import { nvidia } from '../src/nvidia.mjs'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'

function invokeNvidia(payload) {
  const req = Readable.from(payload ? [Buffer.from(JSON.stringify(payload))] : [])
  req.method = payload ? 'POST' : 'GET'
  req.url = '/gestor/nvidia/' + (payload ? 'chat/completions' : 'models')
  req.headers = { authorization: 'Bearer nvapi-test-only', 'content-type': 'application/json' }
  return nvidia(req, new EventEmitter(), (_, body, status = 200) => ({ body, status }))
}
test('NVIDIA lista solo Nemotron de chat sin reenviar credenciales', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      data: [
        { id: 'nvidia/nemotron-3-ultra-550b-a55b' },
        { id: 'nvidia/nemotron-3.5-embed-8b' },
        { id: 'nvidia/nemotron-guard' },
        { id: 'otro/modelo' },
      ],
    }),
  )
  const r = await invokeNvidia()
  assert.equal(r.body.data.length, 1)
  assert.equal(mock.mock.calls[0].arguments[1].headers.Authorization, undefined)
})
test('NVIDIA acepta solo mensajes de chat hacia un destino fijo', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { content: 'OK' } }] }),
  )
  const messages = [{ role: 'user', content: 'Hola' }]
  assert.equal((await invokeNvidia({ model: 'otro/modelo', messages })).status, 400)
  assert.equal(mock.mock.callCount(), 0)
  const result = await invokeNvidia({ model: 'nvidia/nemotron-3.5-lightning-30b-a3b', messages })
  const [url, options] = mock.mock.calls[0].arguments
  assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions')
  assert.equal(options.redirect, 'error')
  assert.equal(options.headers.Authorization, 'Bearer nvapi-test-only')
  assert.deepEqual(JSON.parse(options.body).messages, messages)
  assert.equal(result.body.choices[0].message.content, 'OK')
})

test('los formatos dependen del modelo y del proveedor', () => {
  assert.ok(formats('NVIDIA', { id: 'nvidia/nemotron-3.5-super-vl-120b-a12b' }).includes('jpg'))
  assert.ok(!formats('NVIDIA', { id: 'nvidia/nemotron-3-ultra-550b-a55b' }).includes('jpg'))
  assert.ok(formats('OpenRouter', { id: 'test' }).includes('pdf'))
  assert.ok(formats('DeepSeek', { id: 'text' }).includes('pdf'))
})
test('valida texto, tamaño y tipo antes del envío', async () => {
  const file = await prepareFile(new File(['áéí'], 'datos.csv'), ['csv'])
  assert.equal(file.text, 'áéí')
  await assert.rejects(prepareFile(new File(['no'], 'ejemplo.pdf'), ['pdf']), /PDF válido/)
  await assert.rejects(prepareFile(new File(['a'.repeat(60001)], 'archivo.txt'), ['txt']), /60 000/)
  await assert.rejects(prepareFile(new File(['abc'], 'foo.exe'), ['txt']), /formato/)
})
test('PDF usa el protocolo del proveedor sin incluir la clave en la URL', () => {
  const pdf = { name: 'ejemplo.pdf', kind: 'pdf', url: 'data:application/pdf;base64,JVBERg==' }
  const headers = { Authorization: 'Bearer secret' }
  const gemini = chatRequest('Google Gemini', {}, 'gemini-2.5-flash', [], 'Lee', pdf, headers)
  assert.equal(headers['x-goog-api-key'], 'secret')
  assert.equal(headers.Authorization, undefined)
  assert.ok(!gemini.url.includes('secret'))
  assert.equal(gemini.body.contents[0].parts[0].inlineData.data, 'JVBERg==')
  const router = chatRequest('OpenRouter', { url: 'https://example.com' }, 'test', [], 'Lee', pdf, {})
  assert.equal(router.body.messages[0].content[1].file.file_data, pdf.url)
})
test('Nemotron solo acepta datos de imagen en modelos de visión y nunca URL externas', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { content: 'OK' } }] }),
  )
  const model = 'nvidia/nemotron-3.5-super-vl-120b-a12b'
  const m = (url, id = model) =>
    chatRequest('NVIDIA', { url: '/gestor/nvidia' }, id, [], 'Mira', { kind: 'image', url }, {}).body
  const uri = 'data:image/jpeg;base64,/9j/ABCD'
  assert.equal((await invokeNvidia(m('https://example.com/image.jpg'))).status, 400)
  assert.equal((await invokeNvidia(m(uri, 'nvidia/nemotron-3-ultra-550b-a55b'))).status, 400)
  assert.equal(mock.mock.callCount(), 0)
  assert.equal((await invokeNvidia(m(uri))).status, 200)
})

import { recommend } from '../src/recomendador.mjs'
const G = 2 ** 30
const sample = { total: 16 * G, free: 8 * G, threads: 8, disk: 30 * G }
test('distingue conversación y código, y limita por CPU', () => {
  assert.equal(recommend(sample, [], '', 'chat').pick.id, 'qwen2.5-3b-instruct-q4_k_m.gguf')
  assert.equal(recommend(sample, [], '', 'code').pick.id, 'qwen2.5-coder-3b-instruct-q4_k_m.gguf')
  assert.equal(recommend({ ...sample, threads: 4 }, [], '', 'chat').pick.params, 1.5)
})
test('no recomienda descargas que exceden disco o memoria', () => {
  assert.equal(recommend({ ...sample, disk: 100 }, [], '', 'chat').reason, 'disk')
  assert.equal(recommend({ ...sample, free: G }, [], '', 'chat').pick, null)
  assert.equal(recommend({ ...sample, free: 4 * G }, [], '', 'chat').pick.params, 0.5)
})
test('limita la RAM recuperable a una parte del archivo activo y de la memoria residente', () => {
  const models = [{ id: 'loyal', size: 6 * G }]
  const hw = { ...sample, free: G, resident: 5 * G }
  assert.equal(recommend(hw, models, 'loyal', 'chat').reclaim, 4 * G)
  assert.equal(recommend(hw, models, '', 'chat').reclaim, 0)
  assert.ok(
    Math.abs(recommend({ ...hw, resident: 8 * G }, models, 'loyal', 'chat').reclaim - 4.8 * G) < 1,
  )
})
test('rapidez usa mediciones, omite archivos dañados y no descarga duplicados', () => {
  const models = [
    { id: 'start', size: 1e8, rate: 10 },
    { id: 'bad', size: 1e8, rate: 500, issue: 'no válido' },
    { id: 'fast', size: 2e8, rate: 100 },
    { id: 'Qwen2.5-3B-Instruct-Q4_K_M.gguf', size: 2104932768 },
  ]
  assert.equal(recommend(sample, models, 'start', 'speed').pick.id, 'fast')
  assert.equal(recommend({ ...sample, disk: 0 }, models, 'start', 'chat').pick.installed, true)
})

test('los ocho proveedores permiten adjuntar PDF y solo dos usan el archivo completo', () => {
  for (const name of [
    'OpenRouter',
    'Google Gemini',
    'NVIDIA',
    'Groq',
    'Mistral',
    'DeepSeek',
    'Together AI',
    'Cerebras',
  ]) {
    const types = formats(name, { id: 'gemini-2.5-flash' })
    assert.ok(types.includes('pdf'))
    assert.equal(
      pdfMode(name, types),
      ['Google Gemini', 'OpenRouter'].includes(name) ? 'native' : 'text',
    )
  }
  assert.equal(pdfMode('Google Gemini', formats('Google Gemini', { id: 'gemma-test' })), 'text')
})

function pdfFixture(pages) {
  return {
    numPages: pages.length,
    getPage: async (n) => ({
      getTextContent: async () => ({ items: pages[n - 1].map((str) => ({ str, hasEOL: true })) }),
      cleanup() {},
    }),
  }
}
test('la extracción conserva páginas y avisa de páginas sin texto', async () => {
  const result = await readPages(pdfFixture([['Uno', 'Dos'], [], ['Tres']]))
  assert.equal(result.text, '[Página 1]\nUno\nDos\n\n[Página 3]\nTres')
  assert.equal(result.skipped, 1)
  assert.equal(result.pdfPages, 3)
  result.text = 'Texto revisado'
  const body = chatRequest('NVIDIA', { url: '/gestor/nvidia' }, 'test', [], 'Resumen', result, {}).body
  assert.match(body.messages[0].content, /Texto revisado/)
  assert.doesNotMatch(JSON.stringify(body), /Uno|base64/)
})
test('un escaneo sin texto, un PDF excesivo o una lectura cancelada no producen envíos parciales', async () => {
  await assert.rejects(readPages(pdfFixture([[]])), /OCR/)
  await assert.rejects(readPages({ numPages: 201 }), /200 páginas/)
  await assert.rejects(readPages(pdfFixture([['x'.repeat(300001)]])), /extenso/)
  await assert.rejects(readPages(pdfFixture([['Texto']]), AbortSignal.abort()), { name: 'AbortError' })
})

import {
  CONTEXT_SIZES,
  DEFAULT_CONTEXT,
  parseContext,
  readContext,
  contextOverhead,
} from '../src/contexto.mjs'

test('valida y lee el tamaño de contexto con respaldo y prioridad de entorno', (t) => {
  assert.equal(DEFAULT_CONTEXT, 8192)
  assert.deepEqual(CONTEXT_SIZES, [4096, 8192, 16384, 32768])
  assert.equal(parseContext('8192'), 8192)
  assert.equal(parseContext(' 16384 '), 16384)
  assert.equal(parseContext(32768), 32768)
  for (const bad of [0, 5000, 'abc', '8192px', '', null, undefined, 65536]) {
    assert.equal(parseContext(bad), null)
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boreal-ctx-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'contexto.txt')
  assert.equal(readContext(file, ''), 8192)
  fs.writeFileSync(file, '16384\n')
  assert.equal(readContext(file, ''), 16384)
  assert.equal(readContext(file, '4096'), 4096)
  fs.writeFileSync(file, 'corrupto')
  assert.equal(readContext(file, ''), 8192)
  assert.throws(() => readContext(file, '1234'), /BOREAL_CTX/)
})

test('un contexto mayor reserva RAM adicional en el recomendador', () => {
  assert.equal(contextOverhead(4096), 0)
  assert.ok(contextOverhead(8192) > 0)
  assert.ok(contextOverhead(16384) > contextOverhead(8192))
  assert.ok(contextOverhead(32768) > contextOverhead(16384))
  const tight = { total: 8 * G, free: 4.5 * G, threads: 8, disk: 30 * G }
  const at4k = recommend(tight, [], '', 'chat', 4096)
  const at32k = recommend(tight, [], '', 'chat', 32768)
  assert.ok(at4k.pick && at32k.pick)
  assert.ok(at32k.pick.params < at4k.pick.params)
})

import { platformPaths } from '../src/plataforma.mjs'

test('Windows y Linux seleccionan motores separados para cada arquitectura', () => {
  const root = path.resolve('proyecto con espacios')
  const windows = platformPaths(root, 'win32', 'x64')
  assert.equal(windows.executable, path.join(root, 'runtime', 'llama', 'llama-server.exe'))
  for (const arch of ['x64', 'arm64']) {
    const linux = platformPaths(root, 'linux', arch)
    assert.equal(linux.executable, path.join(root, 'runtime', 'linux-' + arch, 'llama', 'llama-server'))
    assert.notEqual(linux.runtime, windows.runtime)
  }
  assert.throws(() => platformPaths(root, 'linux', 'ia32'), /Linux/)
})

test('el lanzador Linux conserva saltos LF y el instalador detecta su plataforma', () => {
  const text = fs.readFileSync(new URL('../Boreal.sh', import.meta.url), 'utf8')
  assert.ok(text.startsWith('#!/usr/bin/env bash\n'))
  assert.ok(!text.includes('\r'))
  for (const arch of ['x86_64', 'aarch64']) assert.ok(text.includes(arch))
})

import { fitArgs, fitReport } from '../src/llmfit.mjs'

test('Advisor limita tareas, contexto y motor sin activar el panel de llmfit', () => {
  for (const goal of ['general', 'chat', 'coding', 'reasoning']) {
    const args = fitArgs(goal, 8192)
    assert.equal(args[args.indexOf('--use-case') + 1], goal)
    assert.equal(args[args.indexOf('--max-context') + 1], '8192')
    assert.equal(args[args.indexOf('--runtime') + 1], 'llamacpp')
    assert.ok(args.includes('--no-dashboard') && args.includes('--no-cluster'))
  }
  assert.throws(() => fitArgs('--profile', 8192))
  assert.throws(() => fitArgs('chat', 0))
})

test('Advisor conserva el modo estimado y descarta modelos incompatibles y comandos', () => {
  const model = { name: 'org/test', runnable: true, format: 'gguf', run_mode_label: 'GPU',
    effective_context_length: 4096, best_quant: 'Q4_K_M', estimated_tps: 21, memory_required_gb: 4, disk_size_gb: 2,
    verify_command: 'ignored' }
  const r = fitReport({ system: { gpu_vram_gb: 8 }, models: [
    model, { ...model, runnable: false }, { ...model, format: 'mlx' },
  ] }, 8192)
  assert.equal(r.models.length, 1)
  assert.equal(r.models[0].mode, 'GPU')
  assert.equal(r.models[0].context, 4096)
  assert.equal(r.models[0].speed, 21)
  assert.equal(r.models[0].memory, 4)
  assert.equal(r.models[0].verify_command, undefined)
  assert.equal(r.models[0].cpuBytes, 3.5 * 2 ** 30)
  assert.equal(r.vram, 8)
})

test('Advisor tolera equipos sin GPU y catálogos vacíos', () => {
  assert.equal(fitReport({ system: {}, models: [] }, 4096).vram, null)
  assert.throws(() => fitReport({ system: {} }, 4096))
})

import { metadata, plan, variants, remoteMetadata } from '../src/ajuste.mjs'
import { compare, readMatch } from '../src/arena.mjs'
import catalog from '../src/catalogo/modelos.json' with { type: 'json' }

function sampleHeader() {
  const out = Buffer.alloc(600)
  out.write('GGUF')
  out.writeUInt32LE(3,4)
  out.writeBigUInt64LE(1n,8)
  const entries = { 'general.architecture':'qwen2', 'qwen2.block_count':24,
    'qwen2.attention.head_count':14, 'qwen2.attention.head_count_kv':2,
    'qwen2.embedding_length':896, 'qwen2.context_length':8192 }
  out.writeBigUInt64LE(BigInt(Object.keys(entries).length),16)
  let pos = 24
  function string(s) {
    pos = out.writeBigUInt64LE(BigInt(s.length),pos)
    pos += out.write(s,pos)
  }
  for (const [key,value] of Object.entries(entries)) {
    string(key)
    pos = out.writeUInt32LE(typeof value === 'string' ? 8 : 4,pos)
    if (typeof value === 'string') string(value)
    else pos = out.writeUInt32LE(value,pos)
  }
  return out.subarray(0,pos)
}

test('GGUF calcula KV con atención agrupada y respeta el contexto nativo', () => {
  const info = metadata(sampleHeader())
  assert.equal(info.perToken, 12288)
  const r = plan(2 ** 30, { free: 8e9, total: 8e9 }, 16384, info)
  assert.equal(r.max, 8192)
  assert.equal(r.fits, false)
  assert.equal(r.need, 2 ** 31 + 16384 * 12288)
})

test('Cabeceras dañadas y longitudes imposibles usan estimación general', () => {
  const b = sampleHeader()
  assert.equal(metadata(b.subarray(0,32)), null)
  b.writeBigUInt64LE(2n ** 63n,24)
  assert.equal(metadata(b), null)
})

test('Lee cabeceras remotas recibidas como Uint8Array', async t => {
  const bytes = sampleHeader()
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(bytes), {
    status: 206, headers: { 'Content-Range': 'bytes 0-999/3000' },
  }))
  assert.deepEqual(await remoteMetadata('https://example.com'), metadata(bytes))
})

test('Una descarga completa se cancela cuando el origen ignora Range', async t => {
  const response = new Response(sampleHeader())
  t.mock.method(globalThis, 'fetch', async () => response)
  assert.equal(await remoteMetadata('https://example.com'), null)
  assert.equal(response.bodyUsed, true)
})

test('Prioriza Q4 y baja a Q3 si el disco no permite Q4', () => {
  const list = [{name:'a-Q3_K_M.gguf',size:2e9},{name:'a-Q4_K_M.gguf',size:3e9}]
  const hw = { total: 10e9, free: 9e9 }
  assert.ok(variants(list,hw,4096)[1].recommended)
  assert.ok(variants(list,{...hw,disk:3e9},4096)[0].recommended)
  assert.ok(variants(list,{...hw,free:1e9},4096).every(r => !r.recommended))
})

test('Catálogo local sin duplicados ni comandos externos', () => {
  assert.ok(catalog.length > 0)
  assert.equal(new Set(catalog.map(m => m.repo.toLowerCase())).size, catalog.length)
  for (const m of catalog) {
    assert.match(m.repo, /^[\w.-]+\/[\w.-]+$/)
    assert.deepEqual(Object.keys(m).sort(), ['kind','name','repo','untested'])
  }
})

test('Arena limita la pregunta y rechaza modelos duplicados', async () => {
  const body = (a,b,prompt) => [Buffer.from(JSON.stringify({a,b,prompt}))]
  await assert.rejects(readMatch(body('a','a','Hola')))
  await assert.rejects(readMatch(body('a','b','a'.repeat(2001))))
  assert.equal((await readMatch(body('a','b',' Hola '))).prompt, 'Hola')
})

test('Arena conserva la primera respuesta y restaura el modelo aunque falle el segundo', async () => {
  const history = []
  const ask = async (id, prompt) => {
    history.push(prompt)
    return {choices:[{message:{content:'Hola'}}]}
  }
  const result = await compare({a:'a',b:'b',prompt:'Pregunta'}, 'c', async id => {
    history.push(id)
    if (id === 'b') throw Error('Sin RAM')
  }, ask, new AbortController().signal)
  assert.deepEqual(history, ['a','Pregunta','b','c'])
  assert.equal(result.answers[0].text, 'Hola')
  assert.equal(result.answers[1].error, 'Sin RAM')
})

test('Chat aplica el mensaje de sistema una vez y acepta temperatura cero sin cambiar el historial', () => {
  const history = [{ role: 'user', content: 'Hola' }, { role: 'assistant', content: 'Hola' }]
  const send = settings => chatRequest('Local', { url: '/v1' }, 'qwen', history, '¿Qué es SSH?', null, {}, settings)
  const { url, body } = send({ system: '  Responde en español. ', temperature: 0 })
  assert.equal(url, '/v1/chat/completions')
  assert.equal(body.temperature, 0)
  assert.deepEqual(body.messages[0], { role: 'system', content: 'Responde en español.' })
  assert.equal(body.messages.length, 4)
  assert.equal(history.length, 2)
  assert.equal(send().body.messages[0].role, 'user')
  assert.ok(!('temperature' in send().body))
  for (const temperature of [-1, 3, NaN, '0']) assert.throws(() => send({ temperature }))
})

test('Gemini usa ajustes nativos al adjuntar un PDF', () => {
  const { body } = chatRequest('Google Gemini', { url: '' }, 'gemini-2.5-flash', [], 'Resume',
    { kind: 'pdf', url: 'data:application/pdf;base64,JVBERg==' }, { Authorization: 'Bearer example' },
    { system: 'En español', temperature: 0.3 })
  assert.deepEqual(body.systemInstruction.parts, [{ text: 'En español' }])
  assert.equal(body.generationConfig.temperature, 0.3)
  assert.equal(body.contents[0].role, 'user')
})

test('NVIDIA admite solo un sistema inicial y valida la temperatura', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices: [{ message: { content: 'OK' } }] }))
  const system = { role: 'system', content: 'Breve' }
  const user = { role: 'user', content: 'Hola' }
  const data = { model: 'nvidia/nemotron-3.5-lightning-30b-a3b', messages: [system, user], temperature: 0.3 }
  assert.equal((await invokeNvidia({ ...data, messages: [user, system] })).status, 400)
  assert.equal((await invokeNvidia({ ...data, temperature: 5 })).status, 400)
  assert.equal((await invokeNvidia(data)).status, 200)
  assert.equal(mock.mock.callCount(), 1)
  const sent = JSON.parse(mock.mock.calls[0].arguments[1].body)
  assert.deepEqual(sent.messages, data.messages)
  assert.equal(sent.temperature, 0.3)
})

import { streamAnswer, chatError } from '../web/chat.mjs'
import { openHistory, historyRequest } from '../src/historial.mjs'

test('Smart Chat procesa SSE dividido incluso entre bytes UTF-8 y mide velocidad', async () => {
  const input = new TextEncoder().encode(
    'data: {"choices":[{"delta":{"role":"assistant"}}]}\r\n\r\n' +
    'data: {"choices":[{"delta":{"content":"¡Sí!"}}]}\n\n' +
    'data: {"choices":[],"timings":{"predicted_per_second":21.5}}\n\ndata: [DONE]\n\n')
  const parts = []
  const result = await streamAnswer(new ReadableStream({
    start(c) {
      for (const byte of input) c.enqueue(Uint8Array.of(byte))
      c.close()
    },
  }), token => parts.push(token))
  assert.deepEqual(parts, ['¡Sí!'])
  assert.deepEqual(result, { text:'¡Sí!', rate:21.5 })
})

test('Un flujo incompleto o vacío no se agrega al historial', async () => {
  for (const body of ['data: {"choices":[{"delta":{"content":"hola"}}]}\n', 'data: [DONE]\n'])
    await assert.rejects(streamAnswer(new Response(body).body, () => {}))
})

test('El límite de generación se distingue de una respuesta completa', async () => {
  const body = 'data: {"choices":[{"delta":{"content":"Inicio"},"finish_reason":null}]}\n\n' +
    'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n'
  const tokens = []
  const result = await streamAnswer(new Response(body).body, t => tokens.push(t))
  assert.equal(result.finishReason, 'length')
  assert.equal(result.text, 'Inicio')
  assert.deepEqual(tokens, ['Inicio'])
})

test('Los errores de contexto y disponibilidad ofrecen acciones distintas', () => {
  assert.match(chatError(400, 'n_ctx exceeded'), /contexto/)
  assert.match(chatError(503), /no está disponible/)
  assert.match(chatError(500), /memoria/)
})

test('Historial separa modelos y conserva solo turnos completos sin datos adicionales', async () => {
  const db = openHistory(':memory:')
  try {
    const messages = [{role:'user',content:'Prueba'}, {role:'assistant',content:'Hola'}]
    const { id } = db.save('uno', [{...messages[0],extra:'privado'}, messages[1]])
    assert.deepEqual(db.read('uno',id),messages)
    assert.equal(db.list('uno')[0].title, 'Prueba')
    assert.equal(db.list('dos').length,0)
    assert.throws(() => db.read('dos',id))
    assert.throws(() => db.save('uno',messages.slice(0,1)))
    assert.equal(db.remove('dos',id).deleted,0)
    assert.equal(db.remove('uno',id).deleted,1)
    assert.equal(db.list('uno').length,0)
    const request = Readable.from([Buffer.alloc(1024*1024+1)])
    request.method = 'POST'
    await assert.rejects(historyRequest(db,request,new URLSearchParams({model:'uno'})),/1 MiB/)
  } finally { db.close() }
})

test('El escáner distingue el auxiliar Gemma 4 incluso renombrado y permite el GGUF principal', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'boreal-mtp-'))
  t.after(() => fs.rmSync(folder, {recursive:true,force:true}))
  for (const [name, arch] of [['renombrado.gguf','gemma4-assistant'],['principal.gguf','gemma4'],['mtp-gemma-4-12B-it.gguf','gemma4-assistant']]) {
    const header = sampleHeader()
    const pos = header.indexOf('qwen2')
    const b = Buffer.concat([header.subarray(0,pos),Buffer.from(arch)])
    b.writeBigUInt64LE(1n,16)
    b.writeBigUInt64LE(BigInt(arch.length),pos-8)
    const file = path.join(folder,name)
    fs.writeFileSync(file,b)
    fs.utimesSync(file,1,1)
  }
  const models = scan(folder)
  assert.equal(models.length,3)
  assert.deepEqual(models.filter(m => !m.issue).map(m => m.id),['principal.gguf'])
  assert.ok(models.filter(m => m.issue).every(m => m.issue.includes('auxiliar MTP')))
})
