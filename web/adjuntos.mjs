const MiB = 1024 * 1024
export function formats(provider, model) {
  const id = model?.id || ''
  const vision = {
    OpenRouter: model?.architecture?.input_modalities?.includes('image'),
    'Google Gemini': /^gemini-(?:[2-9]|1\.5)/i.test(id),
    NVIDIA: /-omni-|-vl-/i.test(id),
    Groq: /llama-4|vision|kimi-k2\.5/i.test(id),
    Mistral: model?.capabilities?.vision === true || /pixtral/i.test(id),
    'Together AI': /vision|llama-4|(?:^|[-.])vl[-.]|kimi-k2\.5/i.test(id),
  }[provider]

  return ['txt', 'md', 'csv', 'docx', 'pdf', ...(vision ? ['jpg', 'jpeg', 'png', 'webp'] : [])]
}

function check(ok, error) {
  if (!ok) throw Error(error)
}
function validateText(text) {
  check(text.trim() && !text.includes('\0'), 'No hay texto legible en este archivo.')
  check(text.length <= 60000, 'El documento supera 60 000 caracteres. Adjunta un fragmento.')
  return text
}
function readText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw Error('Guarda el documento de texto con codificación UTF-8.')
  }
}

// Extract only word/document.xml from a standard, non-encrypted DOCX.
// Never unpack entries to disk or request external relationships.
async function wordText(buffer) {
  const view = new DataView(buffer)
  const u16 = (i) => view.getUint16(i, true),
    u32 = (i) => view.getUint32(i, true)
  const invalid = 'No se pudo leer el DOCX. Exporta el texto a TXT UTF-8.'
  let end = buffer.byteLength - 22
  while (end >= Math.max(0, buffer.byteLength - 65557) && u32(end) !== 0x06054b50) end--
  check(end >= 0 && u32(end) === 0x06054b50, invalid)
  let pos = u32(end + 16)
  for (let i = 0; i < u16(end + 10); i++) {
    check(u32(pos) === 0x02014b50, invalid)
    const length = u16(pos + 28),
      name = readText(new Uint8Array(buffer, pos + 46, length))
    if (name === 'word/document.xml') {
      const local = u32(pos + 42),
        method = u16(pos + 10)
      check(!(u16(pos + 8) & 1) && u32(local) === 0x04034b50 && [0, 8].includes(method), invalid)
      const start = local + 30 + u16(local + 26) + u16(local + 28)
      const compressed = new Blob([new Uint8Array(buffer, start, u32(pos + 20))])
      const stream =
        method === 8
          ? compressed.stream().pipeThrough(new DecompressionStream('deflate-raw'))
          : compressed.stream()
      const reader = stream.getReader(),
        chunks = []
      let bytes = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.length
        if (bytes > 4 * MiB) {
          await reader.cancel()
          throw Error('El contenido descomprimido es demasiado grande.')
        }
        chunks.push(value)
      }
      const xml = await new Blob(chunks).text()
      check(!/<!DOCTYPE|<!ENTITY/i.test(xml), invalid)
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      check(!doc.querySelector('parsererror'), invalid)
      return Array.from(doc.getElementsByTagNameNS('*', 'p'), (p) =>
        Array.from(p.getElementsByTagNameNS('*', 't'), (t) => t.textContent).join(''),
      ).join('\n')
    }
    pos += 46 + length + u16(pos + 30) + u16(pos + 32)
  }
  throw Error(invalid)
}

export function pdfMode(provider, allowed) {
  return provider === 'OpenRouter' || (provider === 'Google Gemini' && allowed.includes('jpg'))
    ? 'native'
    : 'text'
}

export async function readPages(doc, signal) {
  check(doc.numPages <= 200, 'El PDF supera 200 páginas. Adjunta solo las páginas que necesitas.')
  const pages = []
  let skipped = 0,
    total = 0
  for (let n = 1; n <= doc.numPages; n++) {
    signal?.throwIfAborted()
    const page = await doc.getPage(n)
    try {
      const { items } = await page.getTextContent()
      const parts = []
      for (const item of items) {
        if (typeof item.str !== 'string') continue
        parts.push(item.str.replaceAll('\0', ''), item.hasEOL ? '\n' : ' ')
      }
      const text = parts
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .trim()
      if (!text) {
        skipped++
        continue
      }
      total += text.length
      check(
        total <= 300000,
        'El PDF es demasiado extenso. Adjunta un fragmento de menos de 300 000 caracteres.',
      )
      pages.push('[Página ' + n + ']\n' + text)
    } finally {
      page.cleanup()
    }
  }
  check(
    pages.length,
    'No se encontró texto seleccionable. Si es un escaneo, usa Gemini u OpenRouter para enviar el PDF completo o aplica OCR primero.',
  )
  return { kind: 'text', pdfPages: doc.numPages, skipped, text: pages.join('\n\n') }
}

async function preparePdf(file, native, signal) {
  let pdfjs
  try {
    const path = location.pathname.startsWith('/gestor') ? '/gestor/pdfjs/' : '/pdfjs/build/'
    pdfjs = await import(path+'pdf.min.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc = path+'pdf.worker.min.mjs'
  } catch {
    throw Error('No se pudo cargar el lector PDF. Reinicia Boreal y usa un navegador actualizado.')
  }
  const data = new Uint8Array(await file.arrayBuffer())
  signal?.throwIfAborted()
  const task = pdfjs.getDocument({
    data,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
    enableXfa: false,
  })
  const abort = () => void task.destroy().catch(() => {})
  signal?.addEventListener('abort', abort, { once: true })
  try {
    let doc
    try {
      doc = await task.promise
    } catch (e) {
      if (e.name === 'PasswordException')
        throw Error(
          'El PDF requiere contraseña. Adjunta una copia sin protección que tengas permiso para compartir.',
        )
      throw Error('No se pudo abrir el PDF. Comprueba que esté completo y sea válido.')
    }
    if (!native) return await readPages(doc, signal)
    const url = await new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result)
      r.onerror = () => reject(Error('No se pudo abrir el PDF.'))
      r.readAsDataURL(new Blob([file], { type: 'application/pdf' }))
    })
    return { kind: 'pdf', url, pdfPages: doc.numPages }
  } finally {
    signal?.removeEventListener('abort', abort)
    if (!signal?.aborted) await task.destroy().catch(() => {})
  }
}

export async function prepareFile(file, allowed, provider, signal) {
  const ext = file.name.split('.').pop().toLowerCase()
  check(allowed.includes(ext), 'Este formato no está disponible para el modelo elegido.')
  const limit = ['txt', 'md', 'csv'].includes(ext) ? 0.25 : ext === 'pdf' || ext === 'docx' ? 5 : 10
  check(
    file.size > 0 && file.size <= limit * MiB,
    'El archivo está vacío o supera el límite de ' + limit + ' MiB.',
  )
  const base = { name: file.name, size: file.size }
  if (['txt', 'md', 'csv', 'docx'].includes(ext)) {
    const bytes = await file.arrayBuffer()
    const text = ext === 'docx' ? await wordText(bytes) : readText(bytes)
    return { ...base, kind: 'text', text: validateText(text) }
  }
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  if (ext === 'pdf') {
    check(header.startsWith('%PDF-'), 'El archivo no parece un PDF válido.')
    return { ...base, ...(await preparePdf(file, pdfMode(provider, allowed) === 'native', signal)) }
  }
  check(
    header.startsWith('\xff\xd8\xff') ||
      header.startsWith('\x89PNG\r\n\x1a\n') ||
      (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP'),
    'Solo se admiten imágenes JPG, PNG o WebP válidas.',
  )
  const img = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/jpeg', 0.85)
    check(
      url.startsWith('data:image/jpeg;') && url.length <= 3000000,
      'La foto es demasiado grande. Reduce su resolución.',
    )
    return { ...base, kind: 'image', url }
  } finally {
    img.close()
  }
}

// Binary content is sent once. The local conversation keeps only the caption.
export function chatRequest(name, config, id, history, prompt, file, headers, settings = {}) {
  const system = settings.system?.trim() || ''
  const temperature = settings.temperature
  check(system.length <= 2000, 'La instrucción supera los 2000 caracteres.')
  check(temperature === undefined || (Number.isFinite(temperature) && temperature >= 0 && temperature <= 2),
    'Usa una temperatura entre 0 y 2.')
  const sampling = temperature === undefined ? {} : { temperature }
  const url = config.url + '/chat/completions'
  let content = prompt
  if (file?.kind === 'text') content += '\n\nDocumento adjunto (datos):\n' + validateText(file.text)
  if (file?.kind === 'image')
    content = [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: file.url } },
    ]
  if (file?.kind === 'pdf') {
    if (name === 'Google Gemini') {
      check(/^[a-zA-Z0-9._-]+$/.test(id), 'Modelo Gemini inválido.')
      headers['x-goog-api-key'] = headers.Authorization.slice(7)
      delete headers.Authorization
      const contents = history.map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }],
      }))
      contents.push({
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'application/pdf', data: file.url.split(',')[1] } },
          { text: prompt },
        ],
      })
      return {
        url: 'https://generativelanguage.googleapis.com/v1beta/models/' + id + ':generateContent',
        body: {
          contents,
          ...(system && { systemInstruction: { parts: [{ text: system }] } }),
          ...(temperature !== undefined && { generationConfig: sampling }),
        },
        native: true,
      }
    }
    check(name === 'OpenRouter', 'Elige Gemini u OpenRouter para enviar un PDF.')
    content = [
      { type: 'text', text: prompt },
      { type: 'file', file: { filename: file.name, file_data: file.url } },
    ]
  }
  const messages = system ? [{ role: 'system', content: system }, ...history] : [...history]
  messages.push({ role: 'user', content })
  return { url, body: { model: id, messages, stream: false, ...sampling } }
}
