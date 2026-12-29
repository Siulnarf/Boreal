import path from 'node:path'
import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { id, runtime, win } from './plataforma.mjs'
import { estimateRam } from './recomendador.mjs'
import { parseContext } from './contexto.mjs'

const exec = promisify(execFile)
const packages = {
  'win32-x64': ['x86_64-pc-windows-msvc.zip', '8508e657af49f7eb5ea22aeee1df5ea83fffabb3a9dfe9b9410ef7c72e837768'],
  'linux-x64': ['x86_64-unknown-linux-musl.tar.gz', '5ce71afbbfba06007a5186f7e069ee6633349b2b5095c48f6cdce2a5033ae1d0'],
  'linux-arm64': ['aarch64-unknown-linux-musl.tar.gz', '5e398580053fbeaed5b3c107496a758bb096ccdca572fb6c1120d18cce8305f4'],
}
const [target, digest] = packages[id]
const version = 'v1.1.28'
const asset = 'llmfit-' + version + '-' + target
const folder = path.join(runtime, 'llmfit-' + version)
const binary = win ? 'llmfit.exe' : 'llmfit'
const system = win ? path.join(process.env.SystemRoot, 'System32') : '/usr/bin'
const options = { windowsHide: true, timeout: 60000, maxBuffer: 2 ** 21 }

async function executable() {
  const file = path.join(folder, binary)
  try {
    await fs.access(file)
    return file
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  await fs.mkdir(runtime, { recursive: true })
  const tmp = await fs.mkdtemp(path.join(runtime, 'fit-'))
  try {
    const archive = path.join(tmp, asset)
    const url = 'https://github.com/AlexsJones/llmfit/releases/download/' + version + '/' + asset
    await exec(path.join(system, win ? 'curl.exe' : 'curl'), [
      '--proto', '=https', '--proto-redir', '=https', '-fsSL', '--max-time', '55', '-o', archive, url,
    ], options)
    if (createHash('sha256').update(await fs.readFile(archive)).digest('hex') !== digest)
      throw Error('integrity')
    await exec(path.join(system, win ? 'tar.exe' : 'tar'), ['-xf', archive, '-C', tmp], options)
    const unpacked = path.join(tmp, asset.replace(/\.(zip|tar\.gz)$/, ''))
    await fs.access(path.join(unpacked, binary))
    await fs.rename(unpacked, folder)
    return file
  } catch (error) {
    if (error.message === 'integrity') throw Error('Paquete de llmfit descartado por SHA-256 incorrecto.')
    throw Error('No se pudo instalar llmfit. Comprueba internet, curl, tar y los permisos de runtime.')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
}

export function fitArgs(goal, ctx) {
  if (!['general', 'chat', 'coding', 'reasoning'].includes(goal) || !parseContext(ctx))
    throw Error('Uso o contexto inválido.')
  return ['recommend', '--json', '--no-dashboard', '--no-cluster', '--runtime', 'llamacpp',
    '--max-context', String(ctx), '--use-case', goal, '-n', '5']
}

export function fitReport({ system, models }, ctx) {
  if (!system || !Array.isArray(models)) throw Error('Respuesta inválida')
  const num = n => Number.isFinite(n) && n >= 0 ? n : null
  return {
    ctx, cpu: system.cpu_name, ram: num(system.total_ram_gb),
    gpu: system.gpu_name, vram: num(system.gpu_vram_gb), backend: system.backend,
    models: models.filter(m => m.format === 'gguf' && m.runnable && typeof m.name === 'string')
      .slice(0, 5).map(m => ({
        cpuBytes: num(m.disk_size_gb) ? estimateRam(m.disk_size_gb * 2 ** 30, ctx) : null,
        name: m.name, quant: m.best_quant, fit: m.fit_label, mode: m.run_mode_label,
        memory: num(m.memory_required_gb ?? m.total_memory_gb), disk: num(m.disk_size_gb),
        speed: num(m.estimated_tps), context: num(m.effective_context_length),
      })),
  }
}

let busy = false
export async function advisor(goal, ctx) {
  const args = fitArgs(goal, ctx)
  if (busy) throw Error('Ya hay un análisis de llmfit en curso.')
  busy = true
  try {
    const file = await executable()
    try {
      const { stdout } = await exec(file, args, options)
      return fitReport(JSON.parse(stdout), ctx)
    } catch {
      throw Error('llmfit no completó el análisis. Puedes usar el recomendador local.')
    }
  } finally {
    busy = false
  }
}
