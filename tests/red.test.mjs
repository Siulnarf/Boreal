import test from 'node:test'
import assert from 'node:assert/strict'
import { createLAN, networks, readTokens, chatInput } from '../src/red.mjs'

test('LAN ofrece únicamente interfaces IPv4 privadas con prefijo válido',()=>{
  const nic = address=>({address,cidr:address+'/24'})
  const list=networks({wifi:[nic('192.168.1.5'),nic('10.0.1.1'),nic('172.31.5.4'),nic('172.32.1.1'),
    nic('127.0.0.1'),nic('0.0.0.0'),nic('::1'),nic('203.0.113.1'),{...nic('10.2.1.1'),internal:true}]})
  assert.deepEqual(list.map(n=>n.address),['192.168.1.5','10.0.1.1','172.31.5.4'])
})

test('El chat móvil solo forma turnos de texto y descarta opciones de motor',()=>{
  const valid={role:'user',content:'Hola'}
  assert.deepEqual(chatInput({messages:[{...valid,tools:[{}]}],stream:false}),[valid])
  for(const messages of [[],[{role:'system',content:'x'}],[valid,valid,valid],[{...valid,content:['x']}],
    [{...valid,content:'a'.repeat(16001)}]])assert.throws(()=>chatInput({messages}))
})

const local = {port:0,interfaces:()=>[{address:'127.0.0.1',prefix:32}],model:()=> 'modelo.gguf'}
test('LAN inicia apagada, exige clave, rechaza otros orígenes y aísla el gestor',async t=>{
  const lan = createLAN({...local,generate:async(messages,signal,emit)=>emit('Hola')})
  t.after(()=>lan.stop())
  assert.equal(lan.status().code,undefined)
  await assert.rejects(lan.start('0.0.0.0'))
  const {url,code}=await lan.start('127.0.0.1')
  const headers={authorization:'Bearer '+code,'content-type':'application/json'}
  const post=(route,data={},h=headers)=>fetch(url+route,{method:'POST',headers:h,body:JSON.stringify(data)})
  assert.match(await (await fetch(url)).text(),/Conecta con tu equipo/)
  for (const route of ['/gestor','/gestor/estado','/gestor/agente-iniciar','/v1/chat/completions','/props'])
    assert.equal((await post(route)).status,404)
  assert.equal((await post('/modelo',{},{})).status,401)
  assert.equal((await post('/chat',{}, {...headers,authorization:'Bearer incorrecta'})).status,401)
  assert.equal((await post('/chat',{}, {...headers,origin:'http://otro.test'})).status,403)
  assert.equal((await post('/modelo',{}, {...headers,'x-forwarded-for':'127.0.0.2'})).status,200)
  const {model,token}=await (await post('/modelo')).json()
  headers.authorization="Bearer "+token
  const messages=[{role:'user',content:'Hola'}]
  assert.equal((await post('/chat',{model:'otro',messages})).status,409)
  assert.equal((await post('/chat',{model,messages:[]})).status,400)
  const output=await (await post('/chat',{model,messages})).text()
  const events=output.trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(events[0].text,'Hola')
  assert.equal(events[1].done,true)
  assert.ok(events[1].seconds>=0)
  assert.ok(lan.status().qr.length>=21)
  lan.disconnect(lan.status().devices.at(-1).id)
  assert.equal((await post('/ping')).status,401)
  lan.stop()
  assert.equal(lan.status().url,undefined)
  assert.notEqual((await lan.start('127.0.0.1')).code,code)
})

test('Cerrar el acceso cancela una generación en curso',async t=>{
  let resolve
  const aborted=new Promise(done=>{resolve=done})
  const lan=createLAN({...local,generate:async(msg,signal,emit)=>{
    signal.addEventListener('abort',resolve,{once:true})
    emit('inicio')
    await aborted
  }})
  t.after(()=>lan.stop())
  const {url,code}=await lan.start('127.0.0.1')
  const {token}=await (await fetch(url+'/modelo',{method:'POST',headers:{authorization:'Bearer '+code}})).json()
  const response=await fetch(url+'/chat',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({model:local.model(),messages:[{role:'user',content:'hola'}]})})
  assert.equal(response.status,200)
  lan.stop()
  await aborted
})

test('De llama.cpp solo se reenvía el contenido visible',async()=>{
  const output=[]
  const input='data: {"choices":[{"delta":{"content":"sí","reasoning_content":"interno"}}]}\n\ndata: [DONE]\n\n'
  await readTokens(new Response(input),text=>output.push(text))
  assert.deepEqual(output,['sí'])
  await assert.rejects(readTokens(new Response(''),()=>{}))
})

test('El chat rechaza imágenes sin visión y solo admite imágenes JPEG integradas',()=>{
  const body={messages:[{role:'user',content:'Describe'}],image:'data:image/jpeg;base64,/9j/AAAA'}
  assert.throws(()=>chatInput(body))
  assert.equal(chatInput(body,true)[0].content[1].image_url.url,body.image)
  assert.throws(()=>chatInput({...body,image:'http://otro.test'},true))
})

test('Tres dispositivos esperan en orden y una desconexión retira el turno pendiente',{timeout:8000},async t=>{
  let release
  const gate=new Promise(resolve=>{release=resolve})
  const calls=[]
  const lan=createLAN({...local,generate:async(messages,signal,emit)=>{
    calls.push(messages[0].content)
    emit('Inicio')
    await gate
    return 12.5
  }})
  t.after(()=>{release();lan.stop()})
  const {url,code}=await lan.start('127.0.0.1')
  const start=async content=>{
    const {token}=await (await fetch(url+'/modelo',{method:'POST',headers:{authorization:'Bearer '+code}})).json()
    return fetch(url+'/chat',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({model:local.model(),messages:[{role:'user',content}]})})
  }
  const a=await start('a'),b=await start('b'),c=await start('c')
  assert.deepEqual(calls,['a'])
  assert.deepEqual(lan.status().devices.map(d=>d.state),['Generando','En cola','En cola'])
  lan.disconnect(lan.status().devices[1].id)
  release()
  const result=await Promise.all([a.text(),b.text(),c.text()])
  assert.match(result[1],/error/)
  assert.match(result[2],/"queue":2/)
  assert.match(result[2],/"rate":12.5/)
  assert.deepEqual(calls,['a','c'])
})
