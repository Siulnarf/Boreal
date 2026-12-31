import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { hardware, dir } from './biblioteca.mjs'
import { profileFile, readProfile, select } from './optimizador.mjs'
import { contextOverhead, CONTEXT_SIZES } from './contexto.mjs'
import { measurementFile, readMeasurements } from './mediciones.mjs'

const GiB = 2 ** 30
const metadataCache = new Map()
// Individual public GGUFs. The downloader rechecks upstream size and SHA-256.
const catalog = [
  [0.5, 491400032, 491400064],
  [1.5, 1117320736, 1117320768],
  [3, 2104932768, 2104932800],
  [7, null, 4683073536],
]

function candidate([params, chat, coder], coding) {
  const family = 'Qwen2.5-' + (coding ? 'Coder-' : '') + params + 'B-Instruct'
  return {
    id: family.toLowerCase() + '-q4_k_m.gguf',
    repo: 'Qwen/' + family + '-GGUF',
    name: family.replaceAll('-', ' ') + ' · Q4_K_M',
    size: coding ? coder : chat,
    params,
  }
}

export function estimateRam(bytes, ctx) {
  return Math.ceil(bytes * 1.25 + 0.75 * GiB + contextOverhead(ctx))
}

export function quantization(name = '') {
  return name.match(/(?:^|[-_. ])((?:IQ|Q)\d(?:_[A-Z0-9]+)*|F16|BF16|F32)(?=[-. _]|$)/i)?.[1].toUpperCase() || null
}

function quantBase(name) {
  return name.toLowerCase().replace(/\.gguf$/, '').replace(/[-_. ](?:iq|q)\d(?:_[a-z0-9]+)*$/i, '')
}

export function quantAlternatives(pick, models, budget, ctx) {
  const key = quantBase(pick.id)
  const order = ['Q4_K_M', 'Q5_K_M', 'Q4_K_S', 'Q6_K', 'Q3_K_M', 'IQ3_M', 'Q2_K']
  return models.filter(m => m.id !== pick.id && !m.issue && quantization(m.id) &&
    quantBase(m.id) === key && contextAdvice(m.size, budget, ctx, m.meta).need <= budget)
    .map(m => ({ id: m.id, quant: quantization(m.id) }))
    .sort((a,b) => (order.indexOf(a.quant) + 1 || 99) - (order.indexOf(b.quant) + 1 || 99))
    .slice(0, 3)
}

export function contextAdvice(size, budget, ctx, meta) {
  const need = n => meta ? size + 2 ** 30 + meta.perToken * n : estimateRam(size, n)
  const allowed = CONTEXT_SIZES.filter(n => (!meta || n <= meta.max) && need(n) <= budget)
  return {
    recommended: allowed.filter(n => n <= ctx).at(-1) || null,
    max: allowed.at(-1) || null,
    need: need(ctx),
    nativeMax: meta?.max || null,
    exactMetadata: !!meta,
  }
}

export function recommend(hw, models, active, goal, ctx = 4096) {
  const current = models.find((m) => m.id === active)
  const reclaim = current ? Math.min(current.size, hw.resident || 0) * 0.8 : 0
  const available = Math.min(hw.total, hw.free + reclaim)
  const reserve = Math.max(GiB, hw.total * 0.15)
  const budget = Math.max(0, available - reserve)
  const info = { available, reserve, budget, reclaim }
  const modelNeed = m => {
    const advice = contextAdvice(m.size, budget, ctx, m.meta)
    return advice.recommended
      ? contextAdvice(m.size, budget, advice.recommended, m.meta).need
      : Infinity
  }
  const usable = models.filter((m) => !m.issue && (m.id === active || modelNeed(m) <= budget))
  const rates = usable.filter((m) => m.rate > 0).sort((a, b) => b.rate - a.rate)
  const summarize = (m) => ({ ...m, installed: true,
    need: Number.isFinite(modelNeed(m)) ? modelNeed(m) : contextAdvice(m.size, budget, ctx, m.meta).need })
  if (goal === 'speed' && rates.length) {
    return { ...info, pick: summarize(rates[0]), reason: rates.length > 1 ? 'fastest' : 'onlyMeasured' }
  }
  // Prefer a suitable installed instruct model over another download.
  if (goal === 'chat' || goal === 'code') {
    const matching = usable.filter(m => {
      const code = /coder|starcoder|code[-_. ]/i.test(m.name || m.id)
      const instruct = /instruct|chat|(?:^|[-_. ])it(?:[-_. ]|$)/i.test(m.name || m.id)
      return instruct && (goal === 'code' ? code : !code) && modelNeed(m) <= budget
    }).sort((a,b) => {
      if (quantBase(a.id) === quantBase(b.id)) {
        const balanced = m => quantization(m.id) === 'Q4_K_M' ? 1 : 0
        return balanced(b) - balanced(a) || b.size - a.size
      }
      return b.size - a.size || (b.rate || 0) - (a.rate || 0)
    })
    if (matching.length) return { ...info, pick: summarize(matching[0]), reason: 'installed' }
  }
  const max =
    goal === 'speed' ? 0.5 : hw.threads < 4 ? 0.5 : hw.threads < 8 ? 1.5 : hw.threads < 12 ? 3 : 7
  const candidates = catalog
    .map((row) => candidate(row, goal === 'code'))
    .filter((m) => m.size && m.params <= max)
    .reverse()
  let shortDisk = false
  for (const c of candidates) {
    const local = models.find((m) => m.id.toLowerCase() === c.id)
    if (local?.issue) continue
    const need = contextAdvice(local?.size ?? c.size, budget, ctx, local?.meta).need
    if (need > budget && local?.id !== active) continue
    if (!local && hw.disk != null && hw.disk <= c.size + 500e6) {
      shortDisk = true
      continue
    }
    return { ...info, pick: local ? summarize(local) : { ...c, need, installed: false }, reason: goal }
  }
  if (goal === 'speed' && usable.length) {
    return { ...info, pick: summarize(usable.sort((a, b) => a.size - b.size)[0]), reason: 'smallest' }
  }
  return { ...info, pick: null, reason: shortDisk ? 'disk' : 'memory' }
}

export async function processMemory(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return 0
  if (process.platform === 'linux') {
    try {
      const status = await fs.promises.readFile('/proc/' + pid + '/status', 'utf8')
      return Number(status.match(/^VmRSS:\s+(\d+)\s+kB/m)?.[1] || 0) * 1024
    } catch {
      return 0
    }
  }
  if (process.platform !== 'win32') return 0
  try {
    const exe = path.join(
      process.env.SystemRoot,
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    )
    const { stdout } = await promisify(execFile)(
      exe,
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[System.Diagnostics.Process]::GetProcessById(' + pid + ').WorkingSet64',
      ],
      { windowsHide: true, timeout: 6000 },
    )
    return Math.max(0, Number(stdout.trim()) || 0)
  } catch {
    return 0
  }
}

export async function analyze(models, active, pid, data, exe, ctx = 4096, backend = 'cpu') {
  const resident = await processMemory(pid)
  const hw = { ...hardware(), resident, disk: null }
  try {
    const disk = fs.statfsSync(dir)
    hw.disk = disk.bavail * disk.bsize
  } catch {}
  const { localMetadata } = await import('./ajuste.mjs')
  const list = models.map(({ id, name, size, issue, file }) => {
    let rate = null, rateSource = null, meta = null, measurementCount = 0
    try {
      const backendKey = typeof backend === 'function' ? backend({ id, file }) : backend
      const measured = readMeasurements(measurementFile(data, { id, file }, ctx, backendKey))
      if (measured) {
        rate = measured.rate
        rateSource = 'chat'
        measurementCount = measured.count
      } else {
        const profile = readProfile(profileFile(data, { id, file }, exe))
        if (profile && backendKey.startsWith('cpu')) {
          rate = select(profile.results).rate; rateSource = 'cpu-benchmark'
        }
      }
    } catch {}
    if (!issue) {
      try {
        const stat = fs.statSync(file), stamp = stat.size + ':' + stat.mtimeMs
        const cached = metadataCache.get(file)
        if (cached?.stamp === stamp) meta = cached.meta
        else {
          meta = localMetadata(file)
          metadataCache.set(file, { stamp, meta })
        }
      } catch {}
    }
    return { id, name, size, issue, rate, rateSource, measurementCount, meta }
  })
  const choices = {}
  for (const goal of ['chat', 'code', 'speed']) {
    const choice = recommend(hw, list, active, goal, ctx)
    if (choice.pick) {
      const { meta, ...pick } = choice.pick
      choice.pick = { ...pick, quant: quantization(pick.id || pick.name),
        context: contextAdvice(pick.size, choice.budget, ctx, meta),
        alternatives: quantAlternatives(pick, list, choice.budget, ctx) }
    }
    choices[goal] = choice
  }
  return { choices, hw, active, ctx }
}
