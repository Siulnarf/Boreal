import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'

export function candidates(count) {
  const n = Math.max(1, Math.min(32, count))
  return [0, ...new Set([Math.ceil(n / 2), Math.ceil(n / 4), n])]
}

// Favor the default when small differences could be measurement noise.
export function select(results) {
  const best = results.reduce((a, b) => (a.rate >= b.rate ? a : b))
  return best.rate > results[0].rate * 1.05 ? best : results[0]
}

export function profileFile(folder, model, exe) {
  const stamp = (file) => {
    const s = fs.statSync(file)
    return [s.size, s.mtimeMs]
  }
  const identity = [
    model.id,
    stamp(model.file),
    stamp(exe),
    os.cpus()[0]?.model,
    os.availableParallelism(),
    os.totalmem(),
    1,
  ]
  return path.join(folder, createHash('sha256').update(JSON.stringify(identity)).digest('hex') + '.json')
}

export function readProfile(file) {
  try {
    const p = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (
      candidates(os.availableParallelism()).includes(p.threads) &&
      Array.isArray(p.results) &&
      p.results.length > 0 &&
      p.results[0].threads === 0 &&
      p.results.every(
        (r) =>
          candidates(os.availableParallelism()).includes(r.threads) &&
          Number.isFinite(r.rate) &&
          r.rate > 0,
      ) &&
      select(p.results).threads === p.threads
    )
      return p
  } catch {}
  return null
}

export async function measure(endpoint, key, signal) {
  const rates = []
  for (const length of [3, 16, 16, 16]) {
    const res = await fetch(endpoint + '/completion', {
      method: 'POST',
      signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        prompt: 'The numbers from one to one hundred are: 1, 2, 3,',
        n_predict: length,
        temperature: 0,
        seed: 42,
        ignore_eos: true,
        cache_prompt: false,
        stream: false,
      }),
    })
    const body = await res.json()
    const rate = body.timings?.predicted_per_second
    if (!res.ok || body.timings?.predicted_n !== length || !Number.isFinite(rate) || rate <= 0)
      throw Error('El motor no devolvió una medición completa.')
    if (length === 16) rates.push(rate)
  }
  return rates.sort((a, b) => a - b)[1]
}
