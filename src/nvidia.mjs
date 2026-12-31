const base = 'https://integrate.api.nvidia.com/v1'
const supported = (id) =>
  typeof id === 'string' &&
  /^nvidia\/[a-z0-9.-]*nemotron[a-z0-9.-]*$/i.test(id) &&
  !/guard|embed|rerank|reward|moderation|decision|retriev|safety/i.test(id)

function cleanMessage(m, model) {
  if (!['user', 'assistant'].includes(m?.role)) return null
  if (typeof m.content === 'string') return { role: m.role, content: m.content }
  if (
    m.role !== 'user' ||
    !/-omni-|-vl-/i.test(model) ||
    !Array.isArray(m.content) ||
    m.content.length !== 2
  )
    return null
  const [prompt, image] = m.content
  const url = image?.image_url?.url
  if (
    prompt?.type !== 'text' ||
    typeof prompt.text !== 'string' ||
    image?.type !== 'image_url' ||
    typeof url !== 'string' ||
    url.length > 3000000 ||
    !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(url)
  )
    return null
  return {
    role: 'user',
    content: [
      { type: 'text', text: prompt.text },
      { type: 'image_url', image_url: { url } },
    ],
  }
}

export async function nvidia(req, res, json) {
  const chat = req.url === '/gestor/nvidia/chat/completions'
  const fail = (status) => json(res, { error: 'No se pudo completar la solicitud a NVIDIA.' }, status)
  if (req.method !== (chat ? 'POST' : 'GET')) return fail(405)
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  const options = {
    redirect: 'error',
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(chat ? 115000 : 20000)]),
    headers: { Accept: 'application/json' },
  }
  try {
    if (chat) {
      const auth = req.headers.authorization
      if (!/^Bearer [\x21-\x7e]{8,512}$/.test(auth || '')) return fail(401)
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415)
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 4 * 1024 * 1024) return fail(413)
        chunks.push(chunk)
      }
      let payload
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString())
      } catch {
        return fail(400)
      }
      const { model, messages } = payload ?? {}
      if (!supported(model) || !Array.isArray(messages) || !messages.length) return fail(400)
      const { temperature } = payload
      if (temperature !== undefined && (!Number.isFinite(temperature) || temperature < 0 || temperature > 2))
        return fail(400)
      const safeMessages = messages.map((m, index) => {
        if (!index && m?.role === 'system' && messages.length > 1 &&
            typeof m.content === 'string' && m.content.length <= 2000)
          return { role: 'system', content: m.content }
        return cleanMessage(m, model)
      })
      if (safeMessages.some((m) => !m)) return fail(400)
      options.method = 'POST'
      options.headers.Authorization = auth
      options.headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify({
        model,
        messages: safeMessages,
        temperature,
        stream: false,
      })
    }
    const upstream = await fetch(base + (chat ? '/chat/completions' : '/models'), options)
    if (!upstream.ok) {
      await upstream.body?.cancel()
      return fail(upstream.status)
    }
    const result = await upstream.json()
    if (!chat)
      return json(res, { data: result.data.filter((m) => supported(m.id)).map(({ id }) => ({ id })) })
    return json(res, { choices: [{ message: { content: result.choices?.[0]?.message?.content } }] })
  } catch (err) {
    if (!res.destroyed) return fail(err.name === 'TimeoutError' ? 504 : 502)
  }
}
