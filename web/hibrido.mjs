export function setupHybrid({ $, el, api, button, row, browse, gib, state, refresh }) {
  let catalog, running = false, signature, previousCtx
  const left = $('arenaA'), right = $('arenaB')
  const label = m => m.kind === 'original' ? 'Original' : 'Modificado · uncensored'
  const render = () => {
    if (!catalog) return
    const query = $('catalogQuery').value.trim().toLowerCase()
    const kind = $('catalogKind').value
    const matches = catalog.filter(m => (!kind || m.kind === kind) &&
      (m.name + ' ' + m.repo).toLowerCase().includes(query))
    $('catalogCount').textContent = matches.length + ' de ' + catalog.length + ' repositorios'
    $('catalogRows').replaceChildren(...matches.map(m => {
      const open = button('Ver GGUF', () => {
        document.querySelector('#localArea form input').value = m.repo
        browse(m.repo, true)
        $('results').scrollIntoView({ block: 'center' })
      })
      const item = row(m.name, label(m) + (m.untested ? ' · Sin probar' : ''), open)
      const link = el('a', m.repo + ' ↗')
      link.href = 'https://huggingface.co/' + m.repo
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      item.querySelector('.text').append(link)
      return item
    }))
  }
  $('catalogPanel').ontoggle = async () => {
    if (!catalog && $('catalogPanel').open) {
      try { catalog = await api('catalogo'); render() }
      catch (e) { $('catalogCount').textContent = e.message }
    }
  }
  $('catalogQuery').oninput = $('catalogKind').onchange = render

  function memory(item, name, repo) {
    const info = el('small', '')
    const check = button('Calcular RAM', async () => {
      check.disabled = true
      info.textContent = 'Leyendo cabecera GGUF…'
      try {
        const r = await api('memoria', repo ? { name, repo } : { name })
        info.textContent = (r.arch ? 'KV estimada · ' + r.arch : 'Estimación general') +
          ' · ' + gib(r.need) + ' a ' + r.ctx + ' tokens · ' +
          (r.fits ? 'Cabe con margen' : r.cap < r.ctx ? 'Supera el contexto del modelo' : 'Poca RAM libre') +
          (r.max ? ' · Máximo sugerido ' + r.max : ' · Sin contexto recomendado')
        if (r.max && !state().contextLocked && r.max !== state().contextSize) {
          info.append(' ', button('Elegir ' + r.max, () => {
            $('ctxSelect').value = String(r.max)
            $('ctxSelect').dispatchEvent(new Event('change'))
            $('tuner').scrollIntoView({ block: 'center' })
          }))
        }
      } catch (e) { info.textContent = e.message }
      finally { check.disabled = false }
    }, 'ramLink')
    item.querySelector('.text').append(check, info)
    return item
  }

  function sync(s) {
    if (previousCtx && previousCtx !== s.contextSize) {
      $('results').replaceChildren(el('div', 'El contexto cambió. Repite la búsqueda.', 'item'))
    }
    previousCtx = s.contextSize
    const models = s.models.filter(m => !m.issue)
    const ids = models.map(m => m.id)
    if (signature !== JSON.stringify(ids)) {
      signature = JSON.stringify(ids)
      const oldA = left.value, oldB = right.value
      for (const select of [left, right])
        select.replaceChildren(...models.map(m => new Option(m.name, m.id)))
      left.value = ids.includes(oldA) ? oldA : ids.includes(s.active) ? s.active : ids[0]
      right.value = ids.includes(oldB) && oldB !== left.value ? oldB : ids.find(id => id !== left.value)
    }
    $('arenaRun').disabled = !!(running || s.comparing || s.loading || s.tuning || s.busy ||
      !s.active || ids.length < 2 || left.value === right.value || !$('arenaPrompt').value.trim())
    $('arenaHelp').textContent = s.comparing || running ? 'Comparando en local… El chat se reanudará al terminar.'
      : ids.length < 2 ? 'Necesitas dos GGUF disponibles en la biblioteca.'
      : !s.active ? 'Activa un modelo para empezar.' : left.value === right.value ? 'Elige dos modelos distintos.'
      : 'Se ejecutan por turnos con la misma pregunta. El chat y la API se pausan hasta recuperar el modelo inicial.'
  }
  const update = () => { if (state().models) sync(state()) }
  left.onchange = right.onchange = $('arenaPrompt').oninput = update
  $('arenaRun').onclick = async () => {
    const out = $('arenaOutput')
    const controls = [left, right, $('arenaPrompt')]
    running = true
    controls.forEach(c => c.disabled = true)
    update()
    out.replaceChildren()
    try {
      const res = await fetch('/gestor/arena', {
        method: 'POST', headers: { 'X-Estudio': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ a: left.value, b: right.value, prompt: $('arenaPrompt').value }),
      })
      const result = await res.json()
      if (!res.ok) throw Error(result.error)
      for (const answer of result.answers) {
        const box = el('article', '')
        box.append(el('strong', answer.id))
        if (!answer.error) box.append(el('small', (answer.ms / 1000).toFixed(2) + ' s sin carga' +
          (answer.tokens ? ' · ' + answer.tokens + ' tokens' : '') +
          (answer.rate ? ' · ' + answer.rate.toFixed(1) + ' tok/s' : '')))
        box.append(el('p', answer.error || answer.text))
        out.append(box)
      }
      if (result.warning) out.append(el('p', result.warning))
    } catch (e) { out.textContent = e.message }
    finally {
      running = false
      controls.forEach(c => c.disabled = false)
      await refresh()
    }
  }
  return { sync, memory }
}
