import { gunzipSync, brotliDecompressSync, inflateSync } from 'node:zlib'

// Preserve llama.cpp's UI and its origin, including the chat history in the browser.
export function withAgent(bytes, headers) {
  const decode = { gzip: gunzipSync, br: brotliDecompressSync, deflate: inflateSync }[headers['content-encoding']]
  if (headers['content-encoding'] && !decode && headers['content-encoding'] !== 'identity') return bytes
  const html = (decode ? decode(bytes, { maxOutputLength: 32 * 1024 ** 2 }) : bytes).toString('utf8')
  const end = html.toLowerCase().lastIndexOf('</body>')
  if (end < 0) return bytes
  const script = '<script type="module" src="/gestor/chat-agente.mjs"></script>'
  const result = Buffer.from(html.slice(0,end) + script + html.slice(end))
  for (const key of ['content-encoding','transfer-encoding','etag','last-modified','content-md5']) delete headers[key]
  headers['content-length'] = result.length
  headers['cache-control'] = 'no-store'
  headers['x-frame-options'] = 'DENY'
  return result
}
