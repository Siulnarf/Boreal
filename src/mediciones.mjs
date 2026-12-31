import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { parseContext } from './contexto.mjs'

// Separate measurements when the model, hardware, context or backend changes.
export function measurementFile(folder, model, ctx, backend) {
  if (!parseContext(ctx) || !model?.file) return null
  try {
    const stat = fs.statSync(model.file)
    const identity = [model.id, stat.size, stat.mtimeMs, ctx, backend,
      os.cpus()[0]?.model, os.availableParallelism(), os.totalmem(), 1]
    return path.join(folder, 'uso-' + createHash('sha256').update(JSON.stringify(identity)).digest('hex') + '.json')
  } catch { return null }
}

export function readMeasurements(file) {
  if (!file) return null
  try {
    const samples = JSON.parse(fs.readFileSync(file, 'utf8')).filter(
      s => Number.isFinite(s.rate) && s.rate > 0 && s.rate < 100000 && Number.isFinite(s.at))
    if (!samples.length) return null
    const rates = samples.map(s => s.rate).sort((a,b) => a-b)
    const mid = Math.floor(rates.length / 2)
    const rate = rates.length % 2 ? rates[mid] : (rates[mid-1] + rates[mid]) / 2
    return { rate, count: samples.length, at: Math.max(...samples.map(s => s.at)) }
  } catch { return null }
}

export function recordMeasurement(file, rate) {
  if (!file || !Number.isFinite(rate) || rate <= 0 || rate >= 100000)
    throw Error('Medición inválida.')
  let samples = []
  try {
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (Array.isArray(stored)) samples = stored.filter(s => Number.isFinite(s.rate) &&
      s.rate > 0 && s.rate < 100000 && Number.isFinite(s.at))
  } catch {}
  samples.push({ rate, at: Date.now() })
  fs.writeFileSync(file + '.tmp', JSON.stringify(samples.slice(-9)))
  fs.renameSync(file + '.tmp', file)
  return readMeasurements(file)
}
