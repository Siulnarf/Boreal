import { chatRequest } from './adjuntos.mjs'

export async function streamAnswer(body, emit) {
  let buffer = '', rate, text = ''
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') {
        if (!text.trim()) throw Error('Respuesta vacía. Prueba otra pregunta.')
        return { text, rate }
      }
      if (!data) continue
      const event = JSON.parse(data)
      if (event.error) throw Error('El motor interrumpió la respuesta.')
      const token = event.choices?.[0]?.delta?.content
      if (typeof token === 'string' && token) {
        text += token
        emit(token)
      }
      const speed = event.timings?.predicted_per_second
      if (Number.isFinite(speed) && speed > 0) rate = speed
    }
  }
  throw Error('Se perdió la conexión antes de completar la respuesta.')
}

function node(tag, text = '') {
  const e = document.createElement(tag)
  e.textContent = text
  return e
}

// Lightweight highlighting for common programming keywords and literals.
function codeLine(code, line) {
  const pattern = /("[^"\n]*"|'[^'\n]*'|\/\/.*|#.*|\b(?:import|from|export|def|class|function|return|const|let|var|async|await|for|while|in|if|else|elif|try|except|catch|throw|new|true|false|null|True|False|None|\d+)\b)/g
  for (const [i, part] of line.split(pattern).entries()) {
    if (i % 2 === 0) code.append(part)
    else {
      const span = node('span', part)
      span.className = /^(#|\/\/)/.test(part) ? 'comment' : /^["'\d]/.test(part) ? 'literal' : 'keyword'
      code.append(span)
    }
  }
  code.append('\n')
}

// Build only known DOM nodes. Model output never becomes HTML.
export function markdown(box, text) {
  box.replaceChildren()
  let code, list
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('~~~') || line.startsWith('\x60\x60\x60')) {
      if (code) { code = null; continue }
      list = null
      const pre = node('pre'), copy = node('button','Copiar código')
      const source = code = node('code')
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(source.textContent); copy.textContent = 'Copiado' }
        catch { copy.textContent = 'Selecciona y copia el código' }
      }
      pre.append(copy, code)
      box.append(pre)
      continue
    }
    if (code) { codeLine(code, line); continue }
    const match = line.match(/^(\d+\.|[-*]|#{1,4})\s+(.+)/)
    let block
    if (match && !match[1].startsWith('#')) {
      const kind = /^\d/.test(match[1]) ? 'ol' : 'ul'
      if (list?.localName !== kind) box.append(list = node(kind))
      list.append(block = node('li'))
    } else {
      list = null
      if (!line.trim()) continue
      box.append(block = node(match ? 'h4' : 'p'))
    }
    for (const part of (match?.[2] ?? line).split(/(\x60[^\x60]+\x60|\*\*.+?\*\*)/g)) {
      if (/^\x60.+\x60$/.test(part)) block.append(node('code', part.slice(1,-1)))
      else if (/^\*\*.+\*\*$/.test(part)) block.append(node('strong', part.slice(2,-2)))
      else block.append(part)
    }
  }
}

export function setupChat($, settingsFor) {
  const draft = $('localDraft'), log = $('localLog'), notice = $('localNotice')
  const picker = $('savedChats')
  let model = '', history = [], task, ready = false, busy = false
  function bubble(role, text) {
    const card = node('article'), content = node('div', text)
    card.append(node('strong', role === 'user' ? 'Tú' : 'Boreal'), content)
    log.append(card)
    return content
  }
  function draw() {
    log.replaceChildren()
    for (const m of history) {
      const box = bubble(m.role, m.content)
      if (m.role === 'assistant') markdown(box, m.content)
    }
    log.scrollTop = log.scrollHeight
  }
  function controls() {
    const locked = !!task || busy
    $('localSend').disabled = !ready || locked || !draft.value.trim()
    $('localCancel').hidden = !task
    for (const field of [draft, $('localSystem'), $('localTemp'), picker, $('localReset'), $('historyList')])
      field.disabled = locked
    for (const id of ['saveChat','exportChat','retryChat','editChat'])
      $(id).disabled = locked || !history.length
    $('retryChat').disabled ||= !ready || !!draft.value
    $('loadChat').disabled = $('deleteChat').disabled = locked || !picker.value
  }
  function reset() {
    history = []
    draft.value = notice.textContent = ''
    draw()
    controls()
  }
  function discard() {
    return !(history.length || draft.value) || confirm('¿Reemplazar la conversación actual? Los cambios sin guardar se perderán.')
  }
  $('localReset').onclick = () => { if (discard()) reset() }
  $('localCancel').onclick = () => task?.abort()
  draft.oninput = picker.onchange = controls
  $('editChat').onclick = () => {
    if (draft.value && !confirm('¿Reemplazar el borrador?')) return
    draft.value = history.at(-2).content
    history = history.slice(0,-2)
    draw()
    controls()
    draft.focus()
  }
  async function send(retry) {
    const settings = settingsFor('local')
    if (!settings || !ready || task || busy) return
    const prompt = retry ? history.at(-2).content : draft.value.trim()
    if (!prompt) return
    const prior = retry ? history.slice(0,-2) : history
    const current = task = new AbortController()
    controls()
    notice.textContent = 'Generando en tu equipo…'
    if (retry) log.lastElementChild.remove()
    else bubble('user', prompt)
    const answer = bubble('assistant', '')
    log.scrollTop = log.scrollHeight
    const start = performance.now()
    let first
    try {
      const { url, body } = chatRequest('Local', { url: '/v1' }, model, prior, prompt, null, {}, settings)
      const response = await fetch(url, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:current.signal,
        body:JSON.stringify({ ...body, stream:true, repeat_penalty:1.1, max_tokens:300 }),
      })
      if (!response.ok) throw Error('El motor rechazó la consulta. Revisa el modelo o inicia un chat nuevo.')
      const result = await streamAnswer(response.body, token => {
        if (first === undefined) first = ((performance.now() - start) / 1000).toFixed(2)
        const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 80
        answer.append(token)
        if (follow) log.scrollTop = log.scrollHeight
      })
      if (task !== current) return
      history = [...prior, {role:'user',content:prompt}, {role:'assistant',content:result.text}]
      draft.value = ''
      markdown(answer, result.text)
      notice.textContent = 'Primer texto en ' + first + ' s · Total ' +
        ((performance.now() - start) / 1000).toFixed(2) + ' s' +
        (result.rate ? ' · ' + result.rate.toFixed(1) + ' tok/s' : '')
    } catch (e) {
      if (task === current) {
        draw()
        notice.textContent = current.signal.aborted ? 'Respuesta detenida.' : e.message
      }
    } finally {
      if (task === current) { task = null; controls() }
    }
  }
  $('localSend').onclick = () => send(false)
  $('retryChat').onclick = () => send(true)
  $('exportChat').onclick = () => {
    const link = node('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify({model,messages:history},null,2)], {type:'application/json'}))
    link.download = 'Boreal-chat.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  async function storage(action) {
    if (busy || task || !model) return
    if (action === 'load' && !discard()) return
    if (action === 'delete' && !confirm('¿Eliminar esta copia guardada del equipo?')) return
    const owner = model
    const query = new URLSearchParams({ model })
    if (action === 'load' || action === 'delete') query.set('id', picker.value)
    busy = true
    controls()
    try {
      const r = await fetch('/gestor/historial?' + query, {
        headers: { 'X-Estudio':'1', 'Content-Type':'application/json' },
        method: action === 'save' ? 'POST' : action === 'delete' ? 'DELETE' : 'GET',
        body: action === 'save' ? JSON.stringify(history) : undefined,
      })
      const data = await r.json()
      if (model !== owner) return
      if (!r.ok) throw Error(data.error)
      if (action === 'list') {
        picker.replaceChildren(new Option(data.length ? 'Selecciona una conversación' : 'Sin copias para este modelo',''),
          ...data.map(item => new Option(new Date(item.saved).toLocaleString() + ' · ' + item.title, item.id)))
      } else if (action === 'load') {
        history = data
        draft.value = ''
        draw()
      } else picker.replaceChildren(new Option('Pulsa Ver historial para actualizar',''))
      notice.textContent = { save:'Copia guardada en el equipo.', load:'Copia abierta. Los cambios son temporales.',
        delete:'Copia eliminada.', list:'Historial del modelo activo.' }[action]
    } catch (e) { notice.textContent = e.message }
    finally { busy = false; controls() }
  }
  $('historyList').onclick = () => storage('list')
  $('saveChat').onclick = () => storage('save')
  $('loadChat').onclick = () => storage('load')
  $('deleteChat').onclick = () => storage('delete')
  return s => {
    ready = !!s.active && !s.loading && !s.tuning && !s.comparing
    if (ready && model !== s.active) {
      task?.abort()
      task = null
      if (model) reset()
      model = s.active
      picker.replaceChildren(new Option('Pulsa Ver historial',''))
    }
    $('chatAvailability').hidden = ready
    controls()
  }
}
