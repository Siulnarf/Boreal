import path from 'node:path'
import fs from 'node:fs'
import { spawn } from 'node:child_process'

export function platformPaths(root, platform, arch) {
  const win = platform === 'win32'
  if (!(win && arch === 'x64') && !(platform === 'linux' && ['x64', 'arm64'].includes(arch)))
    throw Error('Boreal requiere Windows x64 o Linux x64/ARM64.')
  const id = platform + '-' + arch
  const runtime = win ? path.join(root, 'runtime') : path.join(root, 'runtime', id)
  const engine = path.join(runtime, 'llama')
  const binary = win ? 'llama-server.exe' : 'llama-server'
  return { win, id, runtime, engine, binary, executable: path.join(engine, binary) }
}

export const root = path.dirname(import.meta.dirname)
export const { win, id, runtime, engine, binary, executable } = platformPaths(
  root,
  process.platform,
  process.arch,
)
export const exe = process.env.BOREAL_SERVER ? path.resolve(process.env.BOREAL_SERVER) : executable

export function engineEnv(folder) {
  const lib = path.join(folder, 'lib')
  if (win || !fs.existsSync(path.join(lib, 'libgomp.so.1'))) return process.env
  return {
    ...process.env,
    LD_LIBRARY_PATH: [lib, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':'),
  }
}

export function openDesktop(target) {
  if (!win && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false
  const program = win ? 'explorer.exe' : '/usr/bin/xdg-open'
  if (!win && !fs.existsSync(program)) return false
  const child = spawn(program, [target], { detached: true, windowsHide: true, stdio: 'ignore' })
  child.on('error', () => console.warn('Abre manualmente ' + target))
  child.on('exit', (code) => {
    if (!win && code) console.warn('Abre manualmente ' + target)
  })
  child.unref()
  return true
}
