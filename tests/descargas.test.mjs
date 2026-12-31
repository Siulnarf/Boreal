import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { createDownloads } from '../src/descargas.mjs'

const data = Buffer.concat([Buffer.from('GGUF'), Buffer.alloc(65536, 7)])
const f = { name:'modelo.gguf', size:data.length, rev:'a'.repeat(40),
  hash:createHash('sha256').update(data).digest('hex') }
const repo = 'test/modelo'
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'boreal-descargas-'))
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
async function until(check) {
  for (let i = 0; i < 500; i++) {
    if (check()) return
    await sleep(10)
  }
  assert.fail('La descarga no alcanzó el estado esperado.')
}
function slow() {
  return new Response(new ReadableStream({ start(controller) {
    controller.enqueue(data.subarray(0,1024))
    controller.enqueue(data.subarray(1024,2048))
  }}))
}
function resume(offset) {
  return new Response(data.subarray(offset), {status:206, headers:{
    'Content-Range':'bytes ' + offset + '-' + (f.size - 1) + '/' + f.size,
  }})
}
async function pause(dir) {
  const manager = createDownloads(dir, slow)
  manager.add(repo,f)
  const id = manager.list()[0].id
  await until(() => manager.list()[0].bytes > 0)
  manager.action(id,'pausar')
  await until(() => !manager.busy)
  const job = manager.list()[0]
  assert.equal(job.state,'paused')
  assert.ok(job.bytes > 0 && job.bytes < f.size)
  assert.equal(fs.existsSync(path.join(dir,f.name)),false)
  return job
}

test('Pausa, recupera tras reiniciar y continúa desde el byte guardado de la misma revisión', async t => {
  const dir = folder(t)
  const job = await pause(dir)
  let requested
  const next = createDownloads(dir,(url,options) => {
    requested = [url, options.headers.Range]
    return resume(job.bytes)
  })
  assert.equal(next.list()[0].bytes, job.bytes)
  assert.equal(next.busy,false)
  next.action(job.id,'reanudar')
  await until(()=>!next.busy)
  assert.deepEqual(requested,['https://huggingface.co/'+repo+'/resolve/'+f.rev+'/'+f.name,'bytes='+job.bytes+'-'])
  assert.equal(next.list()[0].state,'done')
  assert.deepEqual(fs.readFileSync(path.join(dir,f.name)),data)
  assert.deepEqual(createDownloads(dir).list(),[])
})

test('El origen ignora Range o envía otro rango. La copia se conserva hasta confirmar el reinicio', async t => {
  const dir = folder(t)
  const job = await pause(dir)
  const partial = path.join(dir,'.descargas',job.id+'.part')
  const before = fs.readFileSync(partial)
  const manager = createDownloads(dir,()=>resume(1))
  manager.action(job.id,'reanudar')
  await until(()=>!manager.busy)
  assert.equal(manager.list()[0].state,'error')
  assert.deepEqual(fs.readFileSync(partial),before)
  const next = createDownloads(dir,()=>new Response(data))
  next.action(job.id,'reanudar')
  await until(()=>!next.busy)
  assert.equal(next.list()[0].state,'restart')
  assert.deepEqual(fs.readFileSync(partial),before)
  next.action(job.id,'reiniciar')
  await until(()=>!next.busy)
  assert.deepEqual(fs.readFileSync(path.join(dir,f.name)),data)
})

test('Una transferencia truncada conserva el parcial y comprueba todo el SHA al reanudar', async t => {
  const dir = folder(t)
  const first = createDownloads(dir,()=>new Response(data.subarray(0,512)))
  first.add(repo,f)
  await until(()=>!first.busy)
  const job = first.list()[0]
  assert.equal(job.state,'error')
  assert.equal(job.bytes,512)
  const corrupt = Buffer.from(data.subarray(0,512))
  corrupt[511] ^= 1
  fs.writeFileSync(path.join(dir,'.descargas',job.id+'.part'),corrupt)
  const next = createDownloads(dir,()=>resume(512))
  next.action(job.id,'reanudar')
  await until(()=>!next.busy)
  assert.equal(next.list()[0].state,'restart')
  assert.match(next.list()[0].status,/SHA-256/)
  assert.equal(fs.existsSync(path.join(dir,f.name)),false)
  next.action(job.id,'cancelar')
  assert.deepEqual(fs.readdirSync(path.join(dir,'.descargas')),[])
})

test('La cola evita duplicados y continúa al pausar, sin borrar parciales antiguos', async t => {
  const dir = folder(t)
  fs.writeFileSync(path.join(dir,'anterior.part'),'old')
  const calls = []
  const manager = createDownloads(dir,url=>{
    calls.push(url)
    return calls.length === 1 ? slow() : new Response(data)
  })
  manager.add(repo,{...f, name:'a.gguf',hash:'c'.repeat(64)})
  manager.add(repo,f)
  assert.throws(()=>manager.add(repo,{...f,name:'otra.gguf'}),/lista/)
  assert.throws(()=>manager.add(repo,{...f,name:'../b.gguf'}),/disponible/)
  assert.equal(manager.list()[1].state,'queued')
  assert.equal(calls.length,1)
  const {id} = manager.list()[0]
  await until(()=>manager.list()[0].bytes>0)
  manager.action(id,'pausar')
  await until(()=>!manager.busy)
  assert.equal(calls.length,2)
  assert.equal(manager.list()[1].state,'done')
  manager.action(id,'cancelar')
  manager.action(manager.list()[0].id,'cancelar')
  assert.deepEqual(fs.readFileSync(path.join(dir,f.name)),data)
  assert.equal(fs.readFileSync(path.join(dir,'anterior.part'),'utf8'),'old')
})
