import https from 'node:https'
import { resolve4 } from 'node:dns/promises'
import { BlockList, isIPv4 } from 'node:net'
import os from 'node:os'

// Only public IPv4 origins over HTTPS. Recheck each redirect and pin the actual connection.
const excluded = new BlockList()
for (const range of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
  '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3','168.63.129.16/32']) {
  const [ip,bits] = range.split('/')
  excluded.addSubnet(ip,Number(bits))
}
export function publicAddress(ip) {
  return isIPv4(ip) && !excluded.check(ip) &&
    !Object.values(os.networkInterfaces()).flat().some(i=>i?.address===ip)
}

export function publicURL(input) {
  const invalid = Error('Usa una URL HTTPS pública sin credenciales ni puertos especiales.')
  if (typeof input!=='string' || input.length>2048) throw invalid
  let url
  try {url=new URL(input)} catch {throw invalid}
  if (url.protocol!=='https:' || url.port || url.username || url.password || isIPv4(url.hostname) ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || /\.(local|internal|lan|localhost|home|onion)$/i.test(url.hostname))
    throw invalid
  url.hash=''
  return url
}

function request(url,address,signal) {
  return new Promise((resolve,reject)=>{
    const req=https.get(url,{signal,agent:false,family:4,autoSelectFamily:false,
      lookup:(_host,_opts,done)=>done(null,address,4),
      headers:{Accept:'text/html','Accept-Encoding':'identity','User-Agent':'Boreal/0.10 (public preview)'}},
      async res=>{
        try {
          if ([301,302,303,307,308].includes(res.statusCode) && res.headers.location)
            return resolve({redirect:new URL(res.headers.location,url).href})
          if (res.statusCode!==200 || !/^text\/html\b/i.test(res.headers['content-type']||''))
            throw Error('La página no ofrece HTML público.')
          const chunks=[]
          let size=0
          for await (const chunk of res) {
            if ((size+=chunk.length)>2*1024*1024) throw Error('La página supera el límite de 2 MiB.')
            chunks.push(chunk)
          }
          resolve({html:Buffer.concat(chunks).toString('utf8')})
        } catch(e){reject(e)}
        finally{res.destroy()}
      })
    req.on('error',reject)
  })
}

function clean(text,limit=500) {
  const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}
  return text.replace(/<[^>]{0,1024}>/g,' ').replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi,(_,s)=>{
    if (s[0]!=='#') return entities[s.toLowerCase()]
    const n=Number(s.slice(1).replace(/^x/i,'0x'))
    return n<=0x10ffff ? String.fromCodePoint(n) : ''
  }).replace(/\s+/g,' ').trim().slice(0,limit)
}

export function extractPage(html,url) {
  const source=html.replace(/<!--[^]*?(?:-->|$)|<(script|style)\b[^]*?(?:<\/\1\s*>|$)/gi,' ')
  const meta=new Map()
  for(const tag of source.matchAll(/<meta\s[^<>]{0,4096}>/gi)){
    const attrs={}
    for(const a of tag[0].matchAll(/\s(name|property|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))
      attrs[a[1].toLowerCase()]=a[2]??a[3]??a[4]
    if(attrs.content)meta.set((attrs.name||attrs.property||'').toLowerCase(),clean(attrs.content))
  }
  const title=clean(source.match(/<title\b[^<>]*>([^]{0,2048}?)<\/title>/i)?.[1]||meta.get('og:title')||'',180)
  const description=meta.get('description')||meta.get('og:description')||''
  const heading=clean(source.match(/<h1\b[^<>]*>([^]{0,4096}?)<\/h1>/i)?.[1]||'',180)
  return {url, title,description,heading,shareImage:!!meta.get('og:image')}
}

export async function previewPage(input, dns=resolve4, get=request) {
  const timeout=AbortSignal.timeout(10000)
  const expired=new Promise((_,reject)=>timeout.addEventListener('abort',()=>reject(Error('Tiempo agotado.')),{once:true}))
  for(let i=0;i<4;i++) {
    const url=publicURL(input)
    const ips=await Promise.race([dns(url.hostname),expired])
    if(!ips.length || !ips.every(publicAddress)) throw Error('Solo se permiten destinos públicos.')
    const page=await Promise.race([get(url,ips[0],timeout),expired])
    if(page.redirect){input=page.redirect;continue}
    return extractPage(page.html,url.href)
  }
  throw Error('Demasiadas redirecciones.')
}
