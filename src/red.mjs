import http from 'node:http'
import os from 'node:os'
import { BlockList, isIPv4 } from 'node:net'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'

const files = new Map(['movil.html','movil.mjs','movil.css'].map(name =>
  [name === 'movil.html' ? '/' : '/' + name, readFileSync(new URL('../web/' + name,import.meta.url))]))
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

export function chatInput(body) {
  const messages = body?.messages
  if (!Array.isArray(messages) || !messages.length || messages.length > 15 || messages.length % 2 !== 1)
    throw Error('Conversación inválida.')
  return messages.map(({role,content},i) => {
    if (role !== (i%2 ? 'assistant':'user') || typeof content !== 'string' ||
        !content.trim() || content.length > 8000) throw Error('Mensaje inválido.')
    return {role,content}
  })
}

export function createLAN({model,generate,interfaces = networks,port = 18082}) {
  let current, starting = false
  const status = () => ({networks:interfaces(),url:current?.url,code:current?.code})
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
    let url, busy = false
    const server = http.createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
      const headers = req.headers
      res.setHeader('Cache-Control','no-store')
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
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
      if (req.method==='GET' && files.has(req.url))
        return send(200,files.get(req.url),req.url==='/' ? 'text/html; charset=utf-8' :
          req.url.endsWith('.css') ? 'text/css' : 'text/javascript; charset=utf-8')
      if (req.method!=='POST' || !['/modelo','/chat'].includes(req.url)) return send(404,{})
      if (headers.authorization !== 'Bearer ' + code) return send(401,{error:'Clave incorrecta o caducada.'})
      if (req.url==='/modelo') return send(200,{model:model()})
      if (headers['content-type']!=='application/json') return send(415,{error:'Se requiere JSON.'})
      let body,messages
      try {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          if ((size+=chunk.length)>65536) return send(413,{error:'Conversación demasiado extensa.'})
          chunks.push(chunk)
        }
        body = JSON.parse(Buffer.concat(chunks).toString())
        messages = chatInput(body)
      } catch {return send(400,{error:'Mensaje inválido. Inicia un chat nuevo.'})}
      if (!model() || model()!==body.model) return send(409,{error:'Cambió el modelo. Vuelve a conectar.'})
      if (busy || current?.server !== server) return send(429,{error:'Motor ocupado. Inténtalo en un momento.'})
      busy = true
      const controller = new AbortController()
      res.once('close',()=>controller.abort())
      try {
        res.setHeader('Content-Type','application/x-ndjson')
        await generate(messages,AbortSignal.any([controller.signal,AbortSignal.timeout(300000)]),
          text=>res.write(JSON.stringify({text})+'\n'))
        res.end('{"done":true}\n')
      } catch {
        res.end(JSON.stringify({error:'No se pudo completar la respuesta. Revisa el modelo o acorta el mensaje.'})+'\n')
      } finally {busy=false}
    })
    server.maxConnections=32
    server.setTimeout(330000)
    starting = true
    try {
      server.listen({host:address,port,exclusive:true})
      await once(server,'listening')
      url = 'http://' + address + ':' + server.address().port
      current = {url,code,server}
      server.on('error',()=>{if(current?.server===server)stop()})
      return status()
    } catch {throw Error('No se pudo abrir el puerto '+port+'. Comprueba la dirección y si el puerto está ocupado.')}
    finally {starting=false}
  }
  return {status,start,stop}
}

export async function readTokens(response,emit) {
  if (!response.ok) throw Error('Motor no disponible.')
  let buffer = ''
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (buffer+chunk).split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data==='[DONE]') return
      const part = JSON.parse(data)
      if (part.error) throw Error('Respuesta interrumpida.')
      const text = part.choices?.[0]?.delta?.content
      if (typeof text === 'string' && text) emit(text)
    }
  }
  throw Error('Respuesta incompleta.')
}
