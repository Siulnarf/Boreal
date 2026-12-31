import { chatRequest } from './adjuntos.mjs'

export function chatError(status, detail = '') {
  if (/context|n_ctx|tokens exceed/i.test(detail))
    return 'El historial supera el contexto del modelo. Inicia un chat nuevo o aumenta el contexto si tienes memoria.'
  if (status === 503) return 'El modelo no está disponible. Comprueba que esté cargado y vuelve a intentar.'
  if (status === 429) return 'El motor está ocupado. Espera un momento y vuelve a intentar.'
  if (status >= 500) return 'El motor falló al generar la respuesta. Comprueba el modelo y la memoria disponible.'
  return 'El motor rechazó la consulta. Revisa el modelo o inicia un chat nuevo.'
}

export async function streamAnswer(body, emit) {
  let buffer = '', rate, text = '', finishReason
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') {
        if (!text.trim()) throw Error('Respuesta vacía. Prueba otra pregunta.')
        return { text, rate, ...(finishReason && { finishReason }) }
      }
      if (!data) continue
      const event = JSON.parse(data)
      if (event.error) throw Error('El motor interrumpió la respuesta.')
      if (event.choices?.[0]?.finish_reason) finishReason = event.choices[0].finish_reason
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
  let model = '', context, history = [], task, pending, ready = false, busy = false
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
    $('localSend').disabled = !ready || locked || !!pending || !draft.value.trim()
    $('localCancel').hidden = !task
    $('continueChat').hidden = $('discardPartial').hidden = !pending
    $('continueChat').disabled = !ready || locked
    $('discardPartial').disabled = locked
    for (const field of [draft, $('localSystem'), $('localTemp'), picker, $('localReset'), $('historyList')])
      field.disabled = locked
    for (const id of ['saveChat','exportChat','retryChat','editChat'])
      $(id).disabled = locked || !!pending || !history.length
    $('retryChat').disabled ||= !ready || !!draft.value
    $('loadChat').disabled = $('deleteChat').disabled = locked || !picker.value
  }
  function reset() {
    history = []
    pending = null
    draft.value = notice.textContent = ''
    draw()
    controls()
  }
  function discard() {
    return !(history.length || draft.value || pending) || confirm('¿Reemplazar la conversación actual? Los cambios sin guardar se perderán.')
  }
  $('localReset').onclick = () => { if (discard()) reset() }
  $('localCancel').onclick = () => task?.abort()
  $('discardPartial').onclick = () => {
    if (!pending) return
    if (pending.previous) history = pending.previous
    else draft.value = pending.prompt
    pending = null
    notice.textContent = 'Respuesta parcial descartada.'
    draw()
    controls()
  }
  draft.oninput = picker.onchange = controls
  $('editChat').onclick = () => {
    if (draft.value && !confirm('¿Reemplazar el borrador?')) return
    draft.value = history.at(-2).content
    history = history.slice(0,-2)
    draw()
    controls()
    draft.focus()
  }
  async function send(mode = 'send') {
    const settings = settingsFor('local')
    if (!settings || !ready || task || busy) return
    const continuing = mode === 'continue'
    const retry = mode === 'retry'
    if (continuing ? !pending : !!pending) return
    const prompt = continuing ? pending.prompt : retry ? history.at(-2)?.content : draft.value.trim()
    if (!prompt) return
    const prior = continuing ? pending.prior : retry ? history.slice(0,-2) : history
    let partial = continuing ? pending.text : ''
    const previous = continuing ? pending.previous : retry ? history : null
    if (retry) history = prior
    pending = null
    const current = task = new AbortController()
    const measuredModel = model, measuredContext = context
    controls()
    notice.textContent = 'Generando en tu equipo…'
    if (retry) log.lastElementChild.remove()
    if (!continuing && !retry) bubble('user', prompt)
    const target = continuing ? log.lastElementChild.lastElementChild : bubble('assistant', '')
    log.scrollTop = log.scrollHeight
    const start = performance.now()
    let first
    try {
      const { url, body } = chatRequest('Local', { url: '/v1' }, model, prior, prompt, null, {}, settings)
      if (continuing) body.messages.push(
        { role:'assistant', content:partial },
        { role:'user', content:'Continúa desde donde te quedaste, sin repetir el texto anterior.' },
      )
      const response = await fetch(url, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:current.signal,
        body:JSON.stringify({ ...body, stream:true, repeat_penalty:1.1, max_tokens:300 }),
      })
      if (!response.ok) {
        const detail = await response.text()
        throw Error(chatError(response.status, detail))
      }
      const result = await streamAnswer(response.body, token => {
        if (first === undefined) first = ((performance.now() - start) / 1000).toFixed(2)
        const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 80
        partial += token
        target.append(token)
        if (follow) log.scrollTop = log.scrollHeight
      })
      if (task !== current) return
      if (result.rate && measuredContext) {
        const q = new URLSearchParams({ model:measuredModel, ctx:String(measuredContext), rate:String(result.rate) })
        void fetch('/gestor/medicion?' + q, { method:'POST', headers:{'X-Estudio':'1'} }).catch(() => {})
      }
      if (result.finishReason === 'length') {
        pending = { prior, prompt, text:partial, previous }
        draft.value = ''
        markdown(target, partial)
        notice.textContent = 'Respuesta incompleta por el límite de tokens. Puedes continuarla.'
        return
      }
      history = [...prior, {role:'user',content:prompt}, {role:'assistant',content:partial}]
      draft.value = ''
      markdown(target, partial)
      notice.textContent = 'Primer texto en ' + first + ' s · Total ' +
        ((performance.now() - start) / 1000).toFixed(2) + ' s' +
        (result.rate ? ' · ' + result.rate.toFixed(1) + ' tok/s' : '')
    } catch (e) {
      if (task === current) {
        if (partial.trim()) {
          pending = { prior, prompt, text:partial, previous }
          draft.value = ''
          markdown(target, partial)
          notice.textContent = current.signal.aborted ? 'Respuesta detenida. Puedes continuarla.' :
            'Respuesta interrumpida. Puedes continuarla.'
        } else {
          if (previous) history = previous
          draw()
          if (!previous) draft.value = prompt
          notice.textContent = current.signal.aborted ? 'Respuesta detenida.' :
            (e.message === 'Se perdió la conexión antes de completar la respuesta.' ? e.message :
              'No se pudo completar la consulta. ' + e.message)
        }
      }
    } finally {
      if (task === current) { task = null; controls() }
    }
  }
  $('localSend').onclick = () => send()
  $('retryChat').onclick = () => send('retry')
  $('continueChat').onclick = () => send('continue')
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
        pending = null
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
    context = s.contextSize
    ready = !!s.active && !s.loading && !s.tuning && !s.comparing
    if (ready && model !== s.active) {
      task?.abort()
      task = null
      if (model) reset()
      model = s.active
      picker.replaceChildren(new Option('Pulsa Ver historial',''))
    }
    $('chatAvailability').hidden = ready
    $('chatActiveModel').textContent = ready ? 'Modelo activo: ' + s.active : 'Sin modelo disponible para conversar.'
    controls()
  }
}
