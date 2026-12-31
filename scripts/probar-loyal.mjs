import { spawn } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { loyalExecutable, loyalStatus } from '../src/loyal.mjs'
import { root, engineEnv } from '../src/plataforma.mjs'

if (!loyalStatus().ready) throw Error('Prepara primero el motor Loyal desde el panel.')
const model = path.join(root, 'modelos', 'loyal-6gb.gguf')
const socket = net.createServer()
await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve))
const port = socket.address().port
await new Promise(resolve => socket.close(resolve))
const key = randomUUID()
const child = spawn(loyalExecutable, ['--model', model, '--alias', 'loyal', '--ctx-size', '4096',
  '--gpu-layers', '0', '--parallel', '1', '--jinja', '--reasoning-format', 'deepseek',
  '--host', '127.0.0.1', '--port', String(port), '--api-key', key], {
  env: engineEnv(path.dirname(loyalExecutable)), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
})
let ended = false, tail = ''
child.on('error', () => { ended = true })
child.on('exit', () => { ended = true })
child.stderr.on('data', b => { tail = (tail + b.toString()).slice(-4000) })
const base = 'http://127.0.0.1:' + port
const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
try {
  let ready = false
  const deadline = Date.now() + 600000
  while (!ended && Date.now() < deadline) {
    try {
      const r = await fetch(base + '/health', { headers, signal: AbortSignal.timeout(2000) })
      if (r.ok && (await r.json()).status === 'ok') { ready = true; break }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  if (!ready) throw Error('No se pudo cargar Loyal. ' + tail)
  const r = await fetch(base + '/v1/chat/completions', { method: 'POST', headers,
    signal: AbortSignal.timeout(180000), body: JSON.stringify({ model: 'loyal',
      messages: [{ role: 'user', content: 'Responde con una palabra: hola.' }], max_tokens: 16 }) })
  const result = await r.json()
  if (!r.ok || !result.choices?.length) throw Error('El motor no generó una respuesta.')
  console.log('Loyal cargado y generación verificada.')
} finally { child.kill() }
