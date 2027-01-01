const $ = id=>document.getElementById(id)
let code,model,controller
let messages = []
async function post(path,data,signal) {
  const response = await fetch(path,{method:'POST',signal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+code},body:JSON.stringify(data)})
  if (!response.ok) throw Error((await response.json()).error || 'Acceso no disponible.')
  return response
}
function reset() {
  messages = []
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
    model = $('model').textContent = state.model
    $('code').value = $('note').textContent = ''
    $('login').hidden = true
    $('chat').hidden = $('leave').hidden = false
  } catch(e) { $('note').textContent = e.message }
}
$('leave').onclick = ()=>{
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
  if (!content || controller) return
  const pending = controller = new AbortController()
  const next = [...messages.slice(-14),{role:'user',content}]
  while (next.length>1 && JSON.stringify(next).length>15000) next.splice(0,2)
  $('clear').disabled = $('send').hidden = true
  $('stop').hidden = false
  $('note').textContent = $('draft').value = ''
  $('log').querySelector('p')?.remove()
  bubble('user',content)
  const row = bubble('assistant','Pensando…')
  let answer = ''
  try {
    const response = await post('/chat',{messages:next,model},pending.signal)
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
        if (event.done) {complete=true;break}
        answer += event.text
        const log = $('log'), follow = log.scrollHeight-log.scrollTop-log.clientHeight<90
        row.textContent = answer
        if(follow) log.scrollTop = log.scrollHeight
      }
    }
    if (!answer.trim()) throw Error('El modelo no devolvió texto.')
    messages = [...next,{role:'assistant',content:answer}]
  } catch(e) {
    if (!$('chat').hidden) {
      $('note').textContent = pending.signal.aborted ? 'Generación detenida.' : e.message
      if (!answer) row.remove()
      if (!$('draft').value) $('draft').value = content
    }
  } finally {
    controller = null
    $('send').hidden = $('clear').disabled = false
    $('stop').hidden = true
  }
}
