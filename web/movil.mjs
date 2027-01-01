const $ = id=>document.getElementById(id)
let code,model,controller
let messages = [], vision=false, image, timer, chatId, reading, conversation=[]
const stored = (key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function store(key,value) {
  try {localStorage.setItem(key,JSON.stringify(value))}
  catch { $('note').textContent='No se pudo guardar en este dispositivo.' }
}
const scheme=matchMedia('(prefers-color-scheme: dark)')
const modes=['automático','oscuro','claro']
let theme=stored('boreal.theme',0)
function updateTheme(){
  const dark=theme===1 || (!theme && scheme.matches)
  document.documentElement.classList.toggle('dark',dark)
  $('skillsHost').toggleAttribute('dark',dark)
  $('theme').textContent='Tema '+modes[theme]
}
$('theme').onclick=()=>{theme=(theme+1)%3;store('boreal.theme',theme);updateTheme()}
scheme.onchange=updateTheme
updateTheme()
const records=()=> 'boreal.lan.history.'+model
$('remember').checked=stored('boreal.remember',false)
$('remember').onchange=()=>store('boreal.remember',$('remember').checked)
function save(){
  if (!$('remember').checked) return
  chatId ??= crypto.getRandomValues(new Uint32Array(4)).join('-')
  const list=stored(records(),[]).filter(c=>c.id!==chatId)
  list.unshift({id:chatId,rows:conversation.slice(-60)})
  store(records(),list.slice(0,15))
}
$('history').onclick=()=>{
  $('saved').replaceChildren()
  for(const c of stored(records(),[])){
    const b=document.createElement('button')
    b.textContent=c.rows[0].content.slice(0,75)
    b.onclick=()=>{
      reset()
      chatId=c.id
      conversation=c.rows
      messages=c.rows.slice(-14)
      $('archive').close()
      for(const r of conversation)bubble(r.role,r.content)
    }
    $('saved').append(b)
  }
  $('archive').showModal()
}
$('erase').onclick=()=>{
  if(confirm('¿Borrar el historial guardado del modelo?')) {
    store(records(),[])
    $('saved').replaceChildren()
    reset()
  }
}
let skills
function insert(text){
  const combined=[$('draft').value,text].filter(Boolean).join('\n\n')
  if(combined.length>16000)throw Error('Reduce el mensaje antes de añadir la tarea.')
  $('draft').value=combined
  $('library').close()
  $('draft').focus()
}
$('skills').onclick=async()=>{
  $('skills').disabled=true
  try {
    const {setupSkills}=await import('./skills.mjs')
    if ($('chat').hidden) return
    skills ??= setupSkills($('skillsHost'),{chat:true,local:()=>({name:model,vision}),insert})
    $('library').showModal()
    skills()
  } catch { $('note').textContent='No se pudo abrir Skills. Comprueba la conexión.' }
  finally { $('skills').disabled=false }
}
function drop(){
  reading?.abort()
  reading=null
  image=null
  $('attachment').hidden=true
  $('filename').textContent=''
}
$('drop').onclick=drop
const formats=()=>['txt','md','csv','docx','pdf',...(vision?['jpg','jpeg','png','webp']:[])]
$('attach').onclick=()=>{
  $('file').accept=formats().map(ext=>'.'+ext).join(',')
  $('file').click()
}
$('file').onchange=async()=>{
  const file=$('file').files[0]
  $('file').value=''
  if(!file)return
  drop()
  const job=reading=new AbortController()
  $('note').textContent='Preparando archivo…'
  try {
    const {prepareFile}=await import('./adjuntos.mjs')
    job.signal.throwIfAborted()
    const result=await prepareFile(file,formats(),'LAN',job.signal)
    job.signal.throwIfAborted()
    if(result.kind==='image') {
      image=result.url
      $('filename').textContent=file.name
      $('attachment').hidden=false
      $('note').textContent='La foto se enviará con tu próxima pregunta.'
    } else {
      if(!result.text.trim())throw Error('El archivo no contiene texto.')
      const available=15000-$('draft').value.length-file.name.length
      if(available<100)throw Error('Acorta el mensaje para añadir el documento.')
      const text=result.text.slice(0,available)
      $('draft').value+='\nDocumento «'+file.name+'»\n'+text+'\nFin del documento.\n'
      $('note').textContent=(text.length<result.text.length?'Documento recortado. ':'')+'Revisa el texto antes de enviarlo.'
      $('draft').focus()
    }
  } catch(e){if(!job.signal.aborted)$('note').textContent=e.message}
  finally{if(job===reading)reading=null}
}
async function post(path,data,signal) {
  const response = await fetch(path,{method:'POST',signal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+code},body:JSON.stringify(data)})
  if (response.status===401 && !$('chat').hidden) logout()
  if (!response.ok) throw Error((await response.json()).error || 'Acceso no disponible.')
  return response
}
function reset() {
  messages = []
  conversation=[]
  chatId=null
  drop()
  $('draft').value = $('note').textContent = ''
  $('log').replaceChildren()
}
$('login').onsubmit = async e=>{
  e.preventDefault()
  code = $('code').value.replace(/\s/g,'').toUpperCase()
  $('note').textContent = 'Conectando…'
  try {
    const state = await (await post('/modelo',{})).json()
    if (!state.model) throw Error('Activa un modelo en el equipo y espera a que termine de cargar.')
    code=state.token
    vision=state.vision
    timer=setInterval(()=>post('/ping',{}).catch(()=>{}),25000)
    model = $('model').textContent = state.model
    $('code').value = $('note').textContent = ''
    $('login').hidden = true
    $('chat').hidden = $('leave').hidden = false
  } catch(e) { $('note').textContent = e.message }
}
$('leave').onclick = ()=>{post('/salir',{}).catch(()=>{});logout()}
function logout(){
  clearInterval(timer)
  $('library').close()
  $('archive').close()
  controller?.abort()
  code = model = ''
  reset()
  $('chat').hidden = $('leave').hidden = true
  $('login').hidden = false
}
$('clear').onclick = reset
$('stop').onclick = ()=>controller?.abort()
function bubble(role,text) {
  const div = document.createElement('div')
  div.className = role
  div.textContent = text
  $('log').append(div)
  div.scrollIntoView({block:'end'})
  return div
}
$('composer').onsubmit = async e=>{
  e.preventDefault()
  const content = $('draft').value.trim()
  if (reading) { $('note').textContent='Espera a que termine la lectura.';return }
  if (!content || controller) return
  const pending = controller = new AbortController()
  const next = [...messages.slice(-14),{role:'user',content}]
  while (next.length>1 && JSON.stringify(next).length>15000) next.splice(0,2)
  $('attach').disabled=$('history').disabled=$('clear').disabled = $('send').hidden = true
  $('stop').hidden = false
  $('note').textContent = $('draft').value = ''
  $('log').querySelector('p')?.remove()
  bubble('user',content)
  const row = bubble('assistant','Pensando…')
  let answer = ''
  try {
    const response = await post('/chat',{messages:next,model,image},pending.signal)
    drop()
    const reader = response.body.getReader(), decoder = new TextDecoder()
    let buffer = '', complete = false
    while (!complete) {
      const {done,value} = await reader.read()
      if (done) throw Error('Se interrumpió la conexión.')
      const lines = (buffer + decoder.decode(value,{stream:true})).split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        const event = JSON.parse(line)
        if (event.error) throw Error(event.error)
        if (event.queue) {row.textContent='En cola · posición '+event.queue;continue}
        if (event.done) {
          complete=true
          const info=document.createElement('small')
          info.textContent=event.seconds.toFixed(1)+' s'+(event.rate?' · '+event.rate.toFixed(1)+' tokens/s':'')
          row.after(info)
          break
        }
        answer += event.text
        const log = $('log'), follow = log.scrollHeight-log.scrollTop-log.clientHeight<90
        row.textContent = answer
        if(follow) log.scrollTop = log.scrollHeight
      }
    }
    if (!answer.trim()) throw Error('El modelo no devolvió texto.')
    pending.signal.throwIfAborted()
    messages = [...next,{role:'assistant',content:answer}]
    conversation.push(...messages.slice(-2))
    save()
  } catch(e) {
    if (!$('chat').hidden) {
      $('note').textContent = pending.signal.aborted ? 'Generación detenida.' : e.message
      if (!answer) row.remove()
      if (!$('draft').value) $('draft').value = content
    }
  } finally {
    controller = null
    $('attach').disabled=$('history').disabled=$('send').hidden = $('clear').disabled = false
    $('stop').hidden = true
  }
}
