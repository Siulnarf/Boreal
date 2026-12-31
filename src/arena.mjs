export async function readMatch(req) {
  const parts = []
  let total = 0
  for await (const part of req) {
    total += part.length
    if (total > 16384) throw Error('La solicitud supera 16 KiB.')
    parts.push(part)
  }
  const { a, b, prompt } = JSON.parse(Buffer.concat(parts).toString('utf8'))
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b || a === b)
    throw Error('Elige dos modelos distintos.')
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000)
    throw Error('Escribe una pregunta de hasta 2000 caracteres.')
  return { a, b, prompt: prompt.trim() }
}

export async function compare({ a, b, prompt }, original, load, ask, signal) {
  const answers = []
  let warning = ''
  try {
    for (const id of [a, b]) {
      signal.throwIfAborted()
      try {
        await load(id)
        signal.throwIfAborted()
        const start = performance.now()
        const result = await ask(id, prompt, signal)
        const text = result.choices?.[0]?.message?.content
        if (typeof text !== 'string' || !text.trim()) throw Error('Respuesta vacía. Prueba otra pregunta.')
        answers.push({ id, text, ms: Math.round(performance.now() - start),
          tokens: result.usage?.completion_tokens, rate: result.timings?.predicted_per_second })
      } catch (e) {
        answers.push({ id, error: e.name === 'TimeoutError' ? 'Tiempo agotado.' : e.message })
      }
    }
  } finally {
    try { await load(original) } catch { warning = 'No se pudo recuperar el modelo inicial. Revisa la biblioteca.' }
  }
  return { answers, warning }
}
