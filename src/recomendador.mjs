import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { hardware, dir } from './biblioteca.mjs'
import { profileFile, readProfile, select } from './optimizador.mjs'
import { contextOverhead } from './contexto.mjs'

const GiB = 2 ** 30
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

export function recommend(hw, models, active, goal, ctx = 4096) {
  const current = models.find((m) => m.id === active)
  const reclaim = current ? Math.min(current.size, hw.resident || 0) * 0.8 : 0
  const available = Math.min(hw.total, hw.free + reclaim)
  const reserve = Math.max(GiB, hw.total * 0.15)
  const budget = Math.max(0, available - reserve)
  const info = { available, reserve, budget, reclaim }
  const estimate = (bytes) => estimateRam(bytes, ctx)
  const usable = models.filter((m) => !m.issue && (m.id === active || estimate(m.size) <= budget))
  const rates = usable.filter((m) => m.rate > 0).sort((a, b) => b.rate - a.rate)
  const summarize = (m) => ({ ...m, installed: true, need: estimate(m.size) })
  if (goal === 'speed' && rates.length) {
    return { ...info, pick: summarize(rates[0]), reason: rates.length > 1 ? 'fastest' : 'onlyMeasured' }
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
    const need = estimate(local?.size ?? c.size)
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

export async function analyze(models, active, pid, data, exe, ctx = 4096) {
  const resident = await processMemory(pid)
  const hw = { ...hardware(), resident, disk: null }
  try {
    const disk = fs.statfsSync(dir)
    hw.disk = disk.bavail * disk.bsize
  } catch {}
  const list = models.map(({ id, name, size, issue, file }) => {
    let rate = null
    try {
      const profile = readProfile(profileFile(data, { id, file }, exe))
      if (profile) rate = select(profile.results).rate
    } catch {}
    return { id, name, size, issue, rate }
  })
  const choices = {}
  for (const goal of ['chat', 'code', 'speed']) choices[goal] = recommend(hw, list, active, goal, ctx)
  return { choices, hw, active, ctx }
}
