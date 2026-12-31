import fs from 'node:fs'
import { CONTEXT_SIZES } from './contexto.mjs'
import { estimateRam } from './recomendador.mjs'

const GiB = 2 ** 30
export const limit = 2 ** 20

// Only read the bounded metadata prefix. Never allocate based on a length in a GGUF.
export function metadata(buf) {
  try {
    if (buf.toString('utf8', 0, 4) !== 'GGUF' || ![2, 3].includes(buf.readUInt32LE(4))) return null
    let offset = 16
    function take(n) {
      if (!Number.isSafeInteger(n) || n < 0 || n > buf.length - offset) throw RangeError()
      offset += n
      return offset - n
    }
    const u32 = () => buf.readUInt32LE(take(4))
    const u64 = () => Number(buf.readBigUInt64LE(take(8)))
    const string = () => {
      const i = take(u64())
      return buf.toString('utf8', i, offset)
    }
    const values = new Map()
    const count = Math.min(u64(), 1024)
    const widths = [1,1,2,2,4,4,4,1,0,0,8,8,8]
    for (let i = 0; i < count; i++) {
      const key = string(), type = u32()
      if (key.startsWith('tokenizer.')) break
      if (type === 8) values.set(key, string())
      else if (type === 4) values.set(key, u32())
      else if (type === 9) {
        const sub = u32(), n = u64()
        if (sub === 8 && n <= 256) {
          for (let j = 0; j < n; j++) take(u64())
        } else if (widths[sub]) take(n * widths[sub])
        else return null
      } else if (widths[type]) take(widths[type])
      else return null
    }
    const arch = values.get('general.architecture')
    if (!['llama','qwen2','qwen3','gemma','gemma2','mistral','phi3'].includes(arch)) return null
    const get = key => values.get(arch + '.' + key)
    const layers = get('block_count'), heads = get('attention.head_count')
    const kv = get('attention.head_count_kv') ?? heads
    const dim = get('embedding_length') / heads
    const k = get('attention.key_length') ?? dim, v = get('attention.value_length') ?? dim
    const max = get('context_length')
    if (![layers, heads, kv, k, v, max].every(n => Number.isSafeInteger(n) && n > 0) ||
        kv > heads || layers > 1024 || heads > 4096 || Math.max(k,v) > 65536) return null
    return { arch, max, perToken: 2 * layers * kv * (k + v) }
  } catch { return null }
}

export function localMetadata(file) {
  const fd = fs.openSync(file, 'r')
  try {
    const b = Buffer.alloc(limit)
    return metadata(b.subarray(0, fs.readSync(fd, b, 0, limit, 0)))
  } finally { fs.closeSync(fd) }
}

export async function remoteMetadata(url) {
  const res = await fetch(url, { headers: { Range: 'bytes=0-' + (limit - 1) },
    signal: AbortSignal.timeout(10000) })
  try {
    if (res.status !== 206 || !res.headers.get('content-range')?.startsWith('bytes 0-')) return null
    const buf = Buffer.alloc(limit)
    let offset = 0
    for await (const chunk of res.body) {
      const n = Math.min(chunk.length, limit - offset)
      buf.set(chunk.subarray(0, n), offset)
      offset += n
      if (offset >= limit) break
    }
    return metadata(buf.subarray(0, offset))
  } finally { if (!res.bodyUsed) await res.body?.cancel() }
}

export function plan(bytes, hw, ctx, meta = null) {
  const budget = Math.max(0, hw.free - Math.max(GiB, hw.total * 0.15))
  const need = n => meta ? bytes + GiB + meta.perToken * n : estimateRam(bytes, n)
  const fits = n => (!meta || n <= meta.max) && need(n) <= budget
  return { need: need(ctx), fits: fits(ctx), max: CONTEXT_SIZES.filter(fits).at(-1) || 0,
    arch: meta?.arch, cap: meta?.max }
}

export function variants(files, hw, ctx, meta) {
  const ladder = ['Q4_K_M','Q4_K_S','Q3_K_M','IQ3_M','Q2_K']
  const rows = files.map(({name,size}) => {
    const q = ladder.findIndex(t => new RegExp('(^|[-. _])' + t + '\\.gguf$', 'i').test(name))
    const disk = hw.disk == null || size + 500e6 < hw.disk
    return { name, size, q, disk, ...plan(size, hw, ctx, meta) }
  })
  const choices = rows.filter(r => r.disk && r.q >= 0 && r.fits)
    .sort((a,b) => a.q - b.q || a.size - b.size)
  if (choices.length) choices[0].recommended = true
  return rows
}
