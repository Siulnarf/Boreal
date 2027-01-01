import QRCode from './qr/index.js'
import http from 'node:http'
import os from 'node:os'
import { BlockList, isIPv4 } from 'node:net'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'

const files = new Map(['movil.html','movil.mjs','movil.css','skills.mjs','adjuntos.mjs','pdfjs/build/pdf.min.mjs','pdfjs/build/pdf.worker.min.mjs'].map(name =>
  [name === 'movil.html' ? '/' : '/' + name, new URL('../web/' + name,import.meta.url)]))
const privateRanges = new BlockList()
for (const [ip,bits] of [['10.0.0.0',8],['172.16.0.0',12],['192.168.0.0',16]])
  privateRanges.addSubnet(ip,bits)

export function networks(interfaces = os.networkInterfaces()) {
  return Object.entries(interfaces).flatMap(([name,addresses]) => (addresses || []).flatMap(item => {
    const {address,internal,cidr} = item
    const prefix = Number(cidr?.split('/')[1])
    if (internal || !isIPv4(address) || !privateRanges.check(address) ||
        !Number.isInteger(prefix) || prefix < 1 || prefix > 31) return []
    return [{name,address,prefix}]
  }))
}

export function chatInput(body,vision=false) {
  const messages = body?.messages
  if (!Array.isArray(messages) || !messages.length || messages.length > 15 || messages.length % 2 !== 1)
    throw Error('Conversación inválida.')
  return messages.map(({role,content},i) => {
    if (role !== (i%2 ? 'assistant':'user') || typeof content !== 'string' ||
        !content.trim() || content.length > 16000) throw Error('Mensaje inválido.')
    if (body.image && i===messages.length-1) {
      if (!vision || typeof body.image!=='string' || body.image.length>3000000 ||
          !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(body.image)) throw Error('Imagen no admitida.')
      return {role,content:[{type:'text',text:content},{type:'image_url',image_url:{url:body.image}}]}
    }
    return {role,content}
  })
}

export function createLAN({model,generate,vision=async()=>false,interfaces = networks,port = 18082}) {
  let current, starting = false
  function status() {
    const devices = []
    for (const [token,d] of current?.sessions || []) {
      if (!d.job && Date.now()-d.seen>90000) current.sessions.delete(token)
      else devices.push({id:d.id,ip:d.peer,state:d.job?.state || 'Conectado'})
    }
    return {networks:interfaces(),url:current?.url,code:current?.code,qr:current?.qr,devices}
  }
  function disconnect(id) {
    for (const [token,d] of current?.sessions || []) {
      if (d.id!==id) continue
      current.sessions.delete(token)
      d.job?.controller.abort()
    }
    return status()
  }
  function stop() {
    if (starting) throw Error('Espera a que termine el inicio.')
    const old = current
    current = undefined
    old?.server.close()
    old?.server.closeAllConnections()
    return status()
  }
  async function start(address) {
    if (starting || current) throw Error('El chat de red ya está en uso.')
    const nic = interfaces().find(n=>n.address===address)
    if (!nic) throw Error('Elige una dirección de red disponible.')
    const subnet = new BlockList()
    subnet.addSubnet(address,nic.prefix)
    const code = randomBytes(8).toString('hex').toUpperCase()
    let url, running = false
    const sessions = new Map(), queue = []
    const sendEvent = (res,data)=>res.write(JSON.stringify(data)+'\n')
    function pump() {
      if (running || !queue.length) return
      const job = queue.shift()
      running = true
      job.state='Generando'
      job.start()
      queue.forEach((q,i)=>sendEvent(q.res,{queue:i+1}))
    }
    const server = http.createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
      const headers = req.headers
      res.setHeader('Cache-Control','no-store')
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
      const send = (status,value,type='application/json; charset=utf-8') => {
        res.writeHead(status,{'Content-Type':type})
        res.end(Buffer.isBuffer(value) ? value : JSON.stringify(value))
      }
      const peer = req.socket.remoteAddress
      if (current?.server !== server || !isIPv4(peer) || !subnet.check(peer) ||
          (peer!==address && !privateRanges.check(peer)) ||
          'http://' + headers.host !== url || (headers.origin && headers.origin !== url) ||
          (headers['sec-fetch-site'] && !['none','same-origin'].includes(headers['sec-fetch-site'])))
        return send(403,{})
      if (req.method==='GET' && files.has(req.url)) {
        try {
          const bytes = await readFile(files.get(req.url))
          return send(200,bytes,req.url==='/' ? 'text/html; charset=utf-8' :
            req.url.endsWith('.css') ? 'text/css' : 'text/javascript; charset=utf-8')
        } catch {return send(503,{error:'Recurso no disponible.'})}
      }
      if (req.method!=='POST' || !['/modelo','/chat','/ping','/salir'].includes(req.url)) return send(404,{})
      const denied = ()=>send(401,{error:'Clave incorrecta o sesión cerrada.'})
      if (req.url==='/modelo') {
        if (headers.authorization !== 'Bearer ' + code) return denied()
        status()
        if (sessions.size>=24) return send(429,{error:'Demasiadas sesiones.'})
        const name=model()
        if (!name) return send(409,{error:'Activa un modelo en el equipo.'})
        const images=await vision().catch(()=>false)
        if (model()!==name || current?.server!==server) return send(409,{error:'Vuelve a conectar.'})
        const token=randomBytes(24).toString('hex')
        sessions.set(token,{peer,id:randomBytes(8).toString('hex'),seen:Date.now(),images,name})
        return send(200,{model:name,vision:images,token})
      }
      const token=headers.authorization?.match(/^Bearer ([0-9a-f]{48})$/)?.[1]
      const device = sessions.get(token)
      if (!device || device.peer!==peer || (!device.job && Date.now()-device.seen>90000)) return denied()
      device.seen=Date.now()
      if (req.url==='/salir') { disconnect(device.id); return send(200,{}) }
      if (req.url==='/ping') return send(200,{model:model()})
      if (headers['content-type']!=='application/json') return send(415,{error:'Se requiere JSON.'})
      let body,messages
      try {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          if ((size+=chunk.length)>(device.images?3065536:65536)) return send(413,{error:'Conversación demasiado extensa.'})
          chunks.push(chunk)
        }
        body = JSON.parse(Buffer.concat(chunks).toString())
        messages = chatInput(body,device.images)
      } catch {return send(400,{error:'Mensaje inválido. Inicia un chat nuevo.'})}
      if (!sessions.has(token)) return denied()
      if (model()!==device.name || model()!==body.model) return send(409,{error:'Cambió el modelo. Vuelve a conectar.'})
      if (device.job || queue.length>=8 || current?.server !== server) return send(429,{error:'Motor ocupado. Inténtalo en un momento.'})
      const controller = new AbortController()
      const job = device.job = {controller,res,state:'En cola'}
      const ready = new Promise(resolve=>{job.start=resolve})
      res.once('close',()=>controller.abort())
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(300000)])
      const cancel = ()=>{
        const pos = queue.indexOf(job)
        if(pos>=0) {
          queue.splice(pos,1)
          queue.forEach((q,i)=>sendEvent(q.res,{queue:i+1}))
          job.start()
        }
      }
      signal.addEventListener('abort',cancel,{once:true})
      try {
        res.setHeader('Content-Type','application/x-ndjson')
        queue.push(job)
        if (running) sendEvent(res,{queue:queue.length})
        pump()
        await ready
        signal.throwIfAborted()
        if(model()!==device.name || current?.server!==server) throw Error()
        const start=Date.now()
        const rate=await generate(messages,signal,text=>sendEvent(res,{text}))
        res.end(JSON.stringify({done:true,seconds:(Date.now()-start)/1000,rate:Number.isFinite(rate)?rate:undefined})+'\n')
      } catch {
        res.end(JSON.stringify({error:'No se pudo completar la respuesta. Revisa el modelo o acorta el mensaje.'})+'\n')
      } finally {
        signal.removeEventListener('abort',cancel)
        device.job=null
        device.seen=Date.now()
        if(job.state==='Generando') running=false
        pump()
      }
    })
    server.maxConnections=32
    server.setTimeout(330000)
    starting = true
    try {
      server.listen({host:address,port,exclusive:true})
      await once(server,'listening')
      url = 'http://' + address + ':' + server.address().port
      const matrix=new QRCode(0,0)
      matrix.addData(url)
      matrix.make()
      current = {url,code,server,sessions,qr:matrix.modules}
      server.on('error',()=>{if(current?.server===server)stop()})
      return status()
    } catch {throw Error('No se pudo abrir el puerto '+port+'. Comprueba la dirección y si el puerto está ocupado.')}
    finally {starting=false}
  }
  return {status,start,stop,disconnect}
}

export async function readTokens(response,emit) {
  if (!response.ok) throw Error('Motor no disponible.')
  let buffer = '',rate
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (buffer+chunk).split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data==='[DONE]') return rate
      const part = JSON.parse(data)
      if (Number.isFinite(part.timings?.predicted_per_second)) rate=part.timings.predicted_per_second
      if (part.error) throw Error('Respuesta interrumpida.')
      const text = part.choices?.[0]?.delta?.content
      if (typeof text === 'string' && text) emit(text)
    }
  }
  throw Error('Respuesta incompleta.')
}
