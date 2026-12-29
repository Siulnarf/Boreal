import fs from 'node:fs'

export const CONTEXT_SIZES = [4096, 8192, 16384, 32768]
export const DEFAULT_CONTEXT = 8192
const GiB = 2 ** 30

export function parseContext(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!/^\d+$/.test(trimmed)) return null
    value = Number(trimmed)
  }
  return Number.isInteger(value) && CONTEXT_SIZES.includes(value) ? value : null
}

export function readContext(file, env = process.env.BOREAL_CTX) {
  if (env !== undefined && String(env).trim() !== '') {
    const parsed = parseContext(env)
    if (!parsed) {
      throw Error('BOREAL_CTX debe ser uno de: ' + CONTEXT_SIZES.join(', ') + '.')
    }
    return parsed
  }
  try {
    const parsed = parseContext(fs.readFileSync(file, 'utf8'))
    if (parsed) return parsed
  } catch {}
  return DEFAULT_CONTEXT
}

// Conservative extra KV cache budget above the 4096-token baseline.
export function contextOverhead(ctx = 4096) {
  const valid = parseContext(ctx) ?? 4096
  return Math.max(0, (valid - 4096) / 4096) * 0.25 * GiB
}
