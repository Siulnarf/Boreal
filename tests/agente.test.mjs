import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { agentRequest, agentResponse, agentTools } from '../src/agente.mjs'
import { setupAgent, agentTask } from '../web/agente.mjs'
import { withAgent } from '../src/chat-ui.mjs'
import { gzipSync } from 'node:zlib'

test('DTF prepara texto y calcula el ancho, sin atribuir visión al modelo', () => {
  const message = skillPrompt({instructions:dtfBrief, task:'Tigre', references:[{foto:'tigre.png'}], width:'28'})
  assert.match(message,/3307 px/)
  assert.match(message,/tigre.png/)
  assert.match(message,/No has recibido imágenes/)
  assert.match(message,/transparencia alfa/)
})

test('Skills admite instrucciones personalizadas y rechaza entradas incompletas o excesivas', () => {
  const args = {instructions:'Resume', task:'Ficha', references:[{texto:'azul'}]}
  assert.match(skillPrompt(args),/Resume[\s\S]*azul/)
  for (const change of [{instructions:''},{task:' '},{width:-1},{references:[{texto:'x'.repeat(12000)}]}])
    assert.throws(() => skillPrompt({...args,...change}))
})

test('El chat conserva el HTML original e incorpora el agente en la respuesta gzip', () => {
  const source = '<html><body><main>Conversación</main></body></html>'
  const headers = {'content-encoding':'gzip','content-length':2,etag:'old'}
  const bytes = withAgent(gzipSync(source),headers)
  assert.match(bytes.toString(), /Conversación.*gestor\/chat-agente.mjs/)
  assert.equal(headers['content-length'],bytes.length)
  assert.equal(headers['content-encoding'],undefined)
  assert.equal(headers.etag,undefined)
  const plain = Buffer.from('sin interfaz')
  assert.equal(withAgent(plain,{}),plain)
})
import { workspaceRoot, scopedPath, listFiles, readFile, proposeEdit, applyEdit, LocalAgent } from '../src/agente.mjs'

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'boreal-agent-'))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  await fs.writeFile(path.join(root, 'app.js'), 'const x = 1')
  await fs.writeFile(path.join(root, '.env'), 'SECRET=1')
  // Windows puede abreviar TEMP en formato 8.3. Usa la misma raíz real que el servidor.
  return workspaceRoot(root)
}

test('El explorador limita rutas y oculta archivos sensibles', async t => {
  const root = await fixture(t)
  assert.equal(await workspaceRoot(root), await fs.realpath(root))
  assert.deepEqual((await listFiles(root)).map(x => x.name), ['app.js'])
  for (const p of ['../outside.js', '.env', '.git/config', 'C:\\outside.js', 'a/../../x.js', 'file:stream.js'])
    await assert.rejects(scopedPath(root, p))
  assert.equal(await readFile(root, 'app.js'), 'const x = 1')
})

test('Una propuesta exige aprobación y detecta cambios concurrentes', async t => {
  const root = await fixture(t)
  const p = await proposeEdit(root, 'app.js', 'const x = 2')
  assert.equal(await readFile(root, 'app.js'), 'const x = 1')
  await fs.writeFile(path.join(root, 'app.js'), 'const x = 3')
  await assert.rejects(applyEdit(root, p), /cambió/)
  await applyEdit(root, await proposeEdit(root, 'app.js', 'const x = 4'))
  assert.equal(await readFile(root, 'app.js'), 'const x = 4')
})

test('El agente espera una decisión humana antes de escribir', async t => {
  const root = await fixture(t)
  let calls = 0
  const agent = new LocalAgent(async () => ++calls === 1 ? { tool_calls: [{
    id: 'call1', type: 'function', function: { name: 'proponer',
      arguments: JSON.stringify({ ruta: 'app.js', contenido: 'const x = 2' }) },
  }] } : { content: 'Terminado.' })
  const s = await agent.start(root, 'Cambia x', 'local', false)
  assert.equal(await readFile(root, 'app.js'), 'const x = 1')
  await assert.rejects(agent.decide(s.id, 'incorrecto', true))
  const done = await agent.decide(s.id, s.pending.id, true)
  assert.equal(done.done, true)
  assert.equal(await readFile(root, 'app.js'), 'const x = 2')
  assert.equal(done.undo,'app.js')
  await agent.undo(s.id)
  assert.equal(await readFile(root,'app.js'),'const x = 1')
  await assert.rejects(agent.undo(s.id))
  agent.close(s.id)
})

test('Deshacer protege modificaciones posteriores y el progreso detalla los pasos', async t => {
  const root = await fixture(t)
  const agent = new LocalAgent(async messages => messages.length === 2 ?
    agentResponse('{"accion":"proponer","ruta":"nueva.md","contenido":"primera"}') : {content:'Fin'})
  const steps = []
  const progress = event => steps.push(event.step)
  const s = await agent.start(root,'Crea la nota','local',false,undefined,progress)
  await agent.decide(s.id,s.pending.id,true,undefined,progress)
  assert.deepEqual(steps,[1,2])
  await fs.writeFile(path.join(root,'nueva.md'),'segunda')
  await assert.rejects(agent.undo(s.id), /cambió/)
  assert.equal(await readFile(root,'nueva.md'),'segunda')
  agent.close(s.id)
  assert.equal(agent.backups.size,0)
})

test('El modo de consulta bloquea escrituras aunque el modelo las solicite', async t => {
  const root = await fixture(t)
  const agent = new LocalAgent(async (messages, tools) => {
    assert.deepEqual(tools.map(t => t.function.name), ['listar','leer'])
    if (messages.length === 2) return agentResponse('{"accion":"proponer","ruta":"app.js","contenido":"otro"}')
    return { content:'Fin' }
  })
  const s = await agent.start(root, 'Revisa el código', 'local', true)
  assert.equal(s.pending, null)
  assert.equal(s.log[0].type, 'error')
  assert.equal(await readFile(root, 'app.js'), 'const x = 1')
  assert.equal(agent.sessions.size, 0)
})

test('La salida estructurada conserva el resultado de la lectura y excluye herramientas desconocidas', async t => {
  const root = await fixture(t)
  assert.throws(() => agentResponse('{"accion":"terminal"}'))
  const agent = new LocalAgent(async messages => {
    const req = agentRequest('modelo', messages, agentTools)
    assert.equal(req.response_format.schema.oneOf.length,5)
    if (messages.length === 2) return agentResponse('{"accion":"leer","ruta":"app.js"}')
    assert.match(req.messages.at(-1).content, /const x = 1/)
    return agentResponse('{"accion":"final","respuesta":"Leído"}')
  })
  const view = await agent.start(root,'Inspecciona app.js')
  assert.equal(view.log.at(-1).text,'Leído')
})

test('Rechazar un archivo nuevo cierra la sesión e invalida la aprobación', async t => {
  const root = await fixture(t)
  const agent = new LocalAgent(async () => agentResponse('{"accion":"proponer","ruta":"otro.md","contenido":"texto"}'))
  const s = await agent.start(root, 'Crea un archivo', 'local', false)
  const view = await agent.decide(s.id,s.pending.id,false)
  assert.equal(view.done,true)
  await assert.rejects(agent.decide(s.id,s.pending.id,true))
  await assert.rejects(fs.stat(path.join(root,'otro.md')), {code:'ENOENT'})
})

test('La prueba Node se ejecuta solo al aprobar y el registro incluye el resultado', async t => {
  const root = await fixture(t)
  await fs.writeFile(path.join(root,'ejemplo.test.mjs'),"import fs from 'node:fs'; fs.writeFileSync('salida.txt','OK')")
  const agent = new LocalAgent(async messages => messages.length === 2 ?
    agentResponse('{"accion":"pruebas"}') : {content:'Fin'})
  const s = await agent.start(root,'Verifica el proyecto','local',false)
  await assert.rejects(fs.stat(path.join(root,'salida.txt')), {code:'ENOENT'})
  const view = await agent.decide(s.id,s.pending.id,true)
  assert.match(view.log[1].text,/Pruebas superadas/)
  assert.equal(await readFile(root,'salida.txt'),'OK')
})

test('El ejemplo del panel elige solo lectura y envía la tarea al modelo activo', async t => {
  const html = await fs.readFile(new URL('../web/index.html',import.meta.url),'utf8')
  const elements = new Map()
  const get = id => {
    assert.ok(html.includes('id="' + id + '"'), id)
    if (!elements.has(id)) elements.set(id, {value:'', replaceChildren(){}, append(){}})
    return elements.get(id)
  }
  const old = globalThis.document
  globalThis.document = { createElement: () => ({}) }
  t.after(() => { globalThis.document = old })
  t.mock.method(globalThis,'fetch',async (url,options) => {
    const body = JSON.parse(options.body)
    if (url === '/gestor/agente-listar') {
      assert.equal(body.demo,true)
      return Response.json({root:'demo',entries:[{type:'file',name:'nota.txt'}]})
    }
    assert.equal(url,'/gestor/agente-iniciar')
    assert.equal(body.readOnly,true)
    assert.equal(body.model,'local.gguf')
    assert.match(body.task,/nota.txt/)
    return Response.json({id:'sesion',done:true,log:[{type:'tool',text:'leer · nota.txt'}]})
  })
  const sync = setupAgent(get)
  await get('agentDemo').onclick()
  assert.equal(get('agentStart').disabled,true)
  sync({active:'local.gguf'})
  assert.equal(get('agentStart').disabled,false)
  await get('agentStart').onclick()
  assert.match(get('agentStatus').textContent,/Sesión finalizada/)
})

import { defaults, normalizeSkill, compatible, parseSkill, markdown, skillPrompt, dtfBrief } from '../web/skills.mjs'

test('La auditoría social se puede exportar y usar con un modelo de texto', () => {
  const skill = defaults.find(s=>s.id==='social')
  assert.equal(compatible(skill,{name:'modelo local'}),true)
  const imported = parseSkill(markdown(skill),'SKILL.md')
  assert.equal(imported.instructions,skill.instructions)
  const task = agentTask('TikTok, mejorar consultas',imported,'modelo local')
  assert.match(task,/Instagram/)
  assert.match(task,/TikTok, mejorar consultas/)
})

test('Biblioteca conserva los campos de un skill al exportar e importar', () => {
  const skill = {name:'Estampa "Luz"',type:'image',model:'Qwen',instructions:'Conservar color.\nFondo plano.'}
  assert.deepEqual(parseSkill(markdown(skill),'SKILL.md'),skill)
  const raw = '---\r\nname: portada\r\ndescription: ejemplar\r\n---\r\n# Guía\r\nHola'
  assert.deepEqual(parseSkill(raw,'SKILL.md'),{name:'portada',model:'',type:'text',instructions:'# Guía\nHola'})
  assert.throws(()=>normalizeSkill({...skill,type:'exec'}))
  assert.throws(()=>parseSkill('','vacío.md'))
  assert.throws(()=>parseSkill('x'.repeat(6001),'largo.md'))
})

test('La compatibilidad requiere capacidades y respeta el filtro por modelo', () => {
  const image = {type:'image',model:'qwen'}
  assert.equal(compatible(image,{name:'Qwen Image'}),false)
  assert.equal(compatible(image,{name:'Qwen Image',image:true}),true)
  assert.equal(compatible(image,{name:'Otro',image:true}),false)
  assert.equal(compatible({type:'vision'},{name:'Qwen Image',image:true}),false)
  assert.equal(compatible({type:'vision'},{name:'local',vision:true}),true)
  assert.equal(compatible({type:'text'},{name:'local',vision:true}),true)
  assert.equal(compatible({type:'text'},{name:''}),false)
})

test('El prompt para generador externo omite las instrucciones de chat y los nombres de fotos', () => {
  const args = {instructions:'Ilustración',task:'Tigre',references:[{foto:'privada.jpg'}]}
  assert.equal(skillPrompt({...args,type:'image'}),'Ilustración\n\nTigre')
  assert.match(skillPrompt({...args,type:'vision'}),/realmente adjuntas/)
})

test('El agente combina solo skills de texto compatibles y limita la tarea completa', () => {
  const skill = {type:'text',model:'llama',instructions:'Usa citas de autor y año.'}
  const result = agentTask('Lee pauta.md',skill,'Llama-3')
  assert.match(result,/autor y año[\s\S]*Lee pauta.md/)
  assert.equal(agentTask('Leer',null,'local'),'Leer')
  assert.throws(()=>agentTask('Leer',skill,'otro'))
  assert.throws(()=>agentTask('Leer',{...skill,type:'image'},'llama'))
  assert.throws(()=>agentTask('x'.repeat(6000),skill,'llama'))
})
