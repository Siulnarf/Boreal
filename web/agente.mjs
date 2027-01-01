import { defaults, personalSkills, compatible } from './skills.mjs'

export function agentTask(text, skill, model) {
  if (!skill) return text
  if (skill.type !== 'text' || !compatible(skill,{name:model})) throw Error('Skill incompatible con el modelo activo.')
  const task = 'Skill elegida por el usuario\n' + skill.instructions + '\n\nTarea concreta\n' + text.trim()
  if (task.length > 6000) throw Error('Acorta la tarea o el skill. Juntos superan los 6000 caracteres.')
  return task
}

export function setupAgent($) {
  let root = '', current = '', session = null, busy = false, ready = false
  let model = '', controller, owner
  const status = text => { $('agentStatus').textContent = text }
  const picker = $('agentSkill')
  let signature, available = []
  const chosen = () => available.find(skill=>skill.id===picker.value)
  function refreshSkills() {
    if (session) return
    let mine = []
    try { mine = personalSkills() } catch { status('No se pudo leer la biblioteca personal.') }
    const list = [...mine,...defaults].filter(s=>s.type==='text' && compatible(s,{name:model}))
    const next = JSON.stringify([model,list])
    if (signature===next) return
    const previous = chosen()
    signature = next
    available = list
    picker.replaceChildren(element('option','Sin skill'))
    if (picker.firstChild) picker.firstChild.value = ''
    for (const skill of list) {
      const option = element('option',skill.name)
      option.value = skill.id
      picker.append(option)
    }
    if (previous && list.some(s=>JSON.stringify(s)===JSON.stringify(previous))) picker.value = previous.id
    else picker.value = ''
  }
  picker.onchange = () => {
    $('agentSkillReview').open = !!chosen()
    controls()
  }
  async function api(action, body) {
    const r = await fetch('/gestor/agente-' + action, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Estudio': '1' }, body: JSON.stringify(body),
      signal: controller?.signal })
    if (r.headers.get('content-type')?.includes('application/x-ndjson')) {
      let buffer = '', last
      for await (const part of r.body.pipeThrough(new TextDecoderStream())) {
        const lines = (buffer + part).split('\n')
        buffer = lines.pop()
        for (const line of lines) {
          last = JSON.parse(line)
          if (last.step) {
            show(last)
            status('Paso ' + last.step + ' de 12 · Esperando al modelo…')
          }
        }
      }
      if (!last || last.step) throw Error('Se perdió la conexión. Revisa los archivos antes de continuar.')
      return last
    }
    const data = await r.json()
    if (!r.ok) throw Error(data.error || 'No se completó la operación.')
    return data
  }
  function controls() {
    picker.disabled = busy || !!session || !ready
    const skill = chosen()
    $('agentSkillReview').hidden = !skill
    $('agentSkillText').textContent = skill?.instructions || ''
    let invalid = false
    try {
      const task = agentTask($('agentTask').value,skill,model)
      $('agentSkillInfo').textContent = skill ? task.length + ' / 6000 caracteres · Se mantienen los permisos elegidos.' :
        'Solo skills de texto compatibles con el modelo activo.'
    } catch(e) { invalid = true; $('agentSkillInfo').textContent = e.message }
    $('agentStart').disabled = invalid || busy || !root || !ready || !!session || !$('agentTask').value.trim()
    $('agentClose').hidden = !session
    $('agentClose').disabled = busy
    $('agentStop').hidden = !controller
    $('agentUndo').hidden = !session?.undo || !!session.pending || busy
    $('agentChoose').disabled = busy || !!session
    $('agentDemo').disabled = $('agentMode').disabled = $('agentTask').disabled =
      $('agentOpen').disabled = busy || !!session
    $('agentRoot').disabled = busy || !!session
    $('agentUp').disabled = busy
    $('agentApprove').disabled = $('agentReject').disabled = busy || !ready || owner !== model
  }
  async function run(fn) {
    if (busy) return
    busy = true
    controls()
    try { await fn() } catch (e) { status(e.name === 'AbortError' ? 'Tarea detenida. Se conservan los cambios ya aprobados.' : e.message) }
    finally { busy = false; controller = null; controls() }
  }
  const element = (tag, text) => {
    const e = document.createElement(tag)
    e.textContent = text
    return e
  }
  async function folder(relative, project = root, demo = false) {
    const result = await api('listar', { root:project, path: relative, demo })
    root = result.root
    $('agentRoot').value = root
    current = relative
    $('agentLocation').textContent = root + (current ? '/' + current : '')
    $('agentUp').hidden = !current
    $('agentPreview').hidden = true
    $('agentFileName').textContent = ''
    $('agentFiles').replaceChildren()
    for (const entry of result.entries.sort((a,b) =>
      a.type.localeCompare(b.type) || a.name.localeCompare(b.name))) {
      const relativePath = current ? current + '/' + entry.name : entry.name
      const b = element('button', (entry.type === 'directory' ? '▸ ' : '') + entry.name)
      b.className = 'soft'
      b.onclick = () => run(async () => {
        if (entry.type === 'directory') await folder(relativePath)
        else {
          const file = await api('leer', { root, path: relativePath })
          for (const row of $('agentFiles').children) row.removeAttribute('aria-current')
          b.setAttribute('aria-current','true')
          $('agentFileName').textContent = relativePath
          $('agentPreview').textContent = file.text
          $('agentPreview').hidden = false
        }
      })
      $('agentFiles').append(b)
    }
    if (!session) status('Carpeta abierta. Solo se muestran archivos de texto admitidos.')
  }
  $('agentChoose').onclick = () => run(async () => {
    const selected = await api('elegir',{})
    if (selected.root) await folder('',selected.root)
  })
  $('agentOpen').onclick = () => run(() => folder('', $('agentRoot').value.trim()))
  $('agentDemo').onclick = () => run(async () => {
    picker.value = ''
    await folder('', '', true)
    $('agentMode').value = 'read'
    $('agentTask').value = 'Usa leer para abrir nota.txt. ¿Dónde y a qué hora comienza el taller?'
  })
  $('agentUp').onclick = () => run(() => folder(current.split('/').slice(0,-1).join('/')))
  $('agentRoot').oninput = () => {
    root = current = ''
    $('agentLocation').textContent = $('agentFileName').textContent = $('agentPreview').textContent = ''
    $('agentPreview').hidden = $('agentUp').hidden = true
    $('agentFiles').replaceChildren()
    status('Pulsa Abrir carpeta para confirmar la ruta.')
    controls()
  }
  $('agentTask').oninput = controls
  function show(view) {
    session = view
    const labels = {tool:'Herramienta',assistant:'Modelo',result:'Boreal',error:'Error'}
    $('agentLog').replaceChildren(...view.log.map(item => {
      const row = element('p', labels[item.type] + ' · ' + item.text)
      row.className = item.type
      return row
    }))
    $('agentApproval').hidden = !view.pending
    if (view.pending) {
      const p = view.pending.proposal
      $('agentApprovalTitle').textContent = p ? 'Revisar cambio · ' + p.path :
        'Ejecutar node --test en el proyecto'
      $('agentBefore').hidden = $('agentAfter').hidden = !p
      $('agentBefore').textContent = p ? 'ANTES\n' + (p.before ?? '(archivo nuevo)') : ''
      $('agentAfter').textContent = p ? 'DESPUÉS\n' + p.after : ''
      $('agentWarning').textContent = root + ' · ' + (p ? 'Revisa el archivo completo antes de guardarlo.' :
        'Las pruebas ejecutan código con tus permisos y pueden acceder a otros archivos y a la red. Autoriza solo proyectos de confianza.')
      $('agentApprove').textContent = p ? 'Guardar cambio' : 'Ejecutar pruebas'
      status('Esperando tu decisión.')
    } else status(view.log.at(-1)?.type === 'error' ? 'Tarea interrumpida. Revisa el registro.' :
      !view.log.some(i => i.type === 'tool') ? 'El modelo respondió sin usar herramientas. No se verificó ningún archivo.' :
      'Sesión finalizada. Revisa las acciones en el registro.')
  }
  $('agentStop').onclick = () => controller?.abort()
  $('agentStart').onclick = () => run(async () => {
    const selected = picker.value
    refreshSkills()
    if (selected !== picker.value) throw Error('El skill cambió. Revisa la selección antes de iniciar.')
    const task = agentTask($('agentTask').value,chosen(),model)
    owner = model
    controller = new AbortController()
    controls()
    status('El modelo está inspeccionando el proyecto…')
    show(await api('iniciar', { root, model, stream:true, task, readOnly:$('agentMode').value === 'read' }))
  })
  async function decide(accept) {
    await run(async () => {
      if (!session?.pending) return
      status('Procesando la decisión…')
      if (accept) {
        controller = new AbortController()
        controls()
      }
      const view = await api('decidir', { id: session.id, approval: session.pending.id, accept, stream:true })
      show(view)
      if (accept) await folder(current)
    })
  }
  $('agentApprove').onclick = () => decide(true)
  $('agentReject').onclick = () => decide(false)
  $('agentUndo').onclick = () => run(async () => {
    if (!session?.undo || !confirm('¿Deshacer el cambio en ' + session.undo + '? Si el agente creó el archivo, se eliminará.')) return
    const result = await api('deshacer',{id:session.id})
    session.undo = result.undo
    await folder(current)
    status('Cambio deshecho · ' + result.restored)
  })
  $('agentClose').onclick = () => run(async () => {
    if (session?.undo && !confirm('Al cerrar perderás las copias para deshacer. ¿Cerrar sesión?')) return
    if (session) await api('cerrar', { id: session.id })
    session = null
    $('agentApproval').hidden = true
    $('agentLog').replaceChildren()
    status('Sesión cerrada.')
  })
  controls()
  return s => {
    model = s.active
    refreshSkills()
    ready = !!model && !s.loading && !s.tuning && !s.comparing
    $('agentModel').textContent = session && owner !== model ? 'Modelo cambiado. Cierra esta sesión antes de continuar.' :
      ready ? 'Modelo local · ' + model : 'Activa un modelo en En mi equipo y espera a que termine la carga.'
    controls()
  }
}
