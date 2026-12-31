import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { runtime, win, binary } from './plataforma.mjs'

const exec = promisify(execFile)
export const loyalBase = '1f1e6cb26a478c772d8d1c1d456f62ecd1a3be6c'
const patchHash = 'ca5c760cb0879a83279f9d0675892b1b8b9e0f7b62a736bb960a87f8784c39b6'
const folder = path.join(runtime, 'llama-loyal')
export const loyalExecutable = path.join(folder, binary)
const marker = path.join(folder, 'loyal-patch.json')
let building = false, message = ''

export function loyalStatus() {
  let ready = false
  try {
    const stamp = JSON.parse(fs.readFileSync(marker, 'utf8'))
    ready = stamp.base === loyalBase && stamp.patch === patchHash && fs.existsSync(loyalExecutable)
  } catch {}
  return { ready, building, message }
}

// Copy only the server and its runtime libraries from a completed build.
export async function adoptLoyal(bin) {
  const server = path.join(bin, binary)
  await exec(server, ['--version'], { windowsHide: true, timeout: 15000 })
  if (fs.existsSync(folder)) throw Error('Ya existe llama-loyal. Conserva o renombra esa carpeta antes de reconstruir.')
  const staging = fs.mkdtempSync(path.join(runtime, 'loyal-stage-'))
  try {
    for (const entry of fs.readdirSync(bin, { withFileTypes: true })) {
      if (entry.isFile() && (entry.name === binary || /\.(dll|dylib|so)(\.[\d.]+)?$/i.test(entry.name)))
        fs.copyFileSync(path.join(bin, entry.name), path.join(staging, entry.name))
      else if (entry.isSymbolicLink() && /\.so(\.[\d.]+)?$/.test(entry.name))
        fs.copyFileSync(path.join(bin, entry.name), path.join(staging, entry.name))
    }
    fs.writeFileSync(path.join(staging, 'loyal-patch.json'), JSON.stringify({ base: loyalBase, patch: patchHash }))
    await exec(path.join(staging, binary), ['--version'], { windowsHide: true, timeout: 15000 })
    fs.renameSync(staging, folder)
  } finally {
    if (path.dirname(staging) === runtime && fs.existsSync(staging)) fs.rmSync(staging, { recursive: true, force: true })
  }
}

export async function prepareLoyal() {
  if (building || loyalStatus().ready) return
  building = true
  let work
  try {
    fs.mkdirSync(runtime, { recursive: true })
    message = 'Comprobando Git, CMake y el compilador C++…'
    await exec('git', ['--version'], { windowsHide: true, timeout: 15000 })
    await exec('cmake', ['--version'], { windowsHide: true, timeout: 15000 })
    work = fs.mkdtempSync(path.join(runtime, 'loyal-build-'))
    const log = path.join(runtime, 'loyal-build.log')
    const run = (cmd, args) => new Promise((resolve, reject) => {
      const output = fs.openSync(log, 'a')
      const child = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', output, output] })
      child.once('error', reject)
      child.once('close', code => { fs.closeSync(output); code === 0 ? resolve() : reject(Error('Consulta ' + log)) })
    })
    const response = await fetch('https://huggingface.co/LoyalAI/loyal-6gb/resolve/main/runtime/llama-cpp-explicit-post.patch',
      { signal: AbortSignal.timeout(60000) })
    if (!response.ok) throw Error('No se pudo descargar el parche oficial.')
    const patch = Buffer.from(await response.arrayBuffer())
    if (createHash('sha256').update(patch).digest('hex') !== patchHash) throw Error('El parche oficial cambió. Revisa la versión de Boreal.')
    const patchFile = path.join(work, 'loyal.patch'), src = path.join(work, 'source'), build = path.join(work, 'build')
    fs.writeFileSync(patchFile, patch)
    message = 'Descargando llama.cpp y aplicando el parche oficial…'
    await run('git', ['init', src])
    await run('git', ['-C', src, 'remote', 'add', 'origin', 'https://github.com/ggml-org/llama.cpp.git'])
    await run('git', ['-C', src, 'fetch', '--depth', '1', 'origin', loyalBase])
    await run('git', ['-C', src, 'checkout', '--detach', 'FETCH_HEAD'])
    await run('git', ['-C', src, 'apply', '--check', patchFile])
    await run('git', ['-C', src, 'apply', patchFile])
    message = 'Configurando el motor CPU…'
    await run('cmake', ['-S', src, '-B', build, ...(win ? ['-A', 'x64'] : []),
      '-DCMAKE_BUILD_TYPE=Release', '-DBUILD_SHARED_LIBS=OFF', '-DLLAMA_BUILD_HTML=OFF',
      '-DGGML_CUDA=OFF', '-DGGML_VULKAN=OFF', '-DLLAMA_BUILD_TESTS=OFF', '-DLLAMA_BUILD_EXAMPLES=OFF'])
    message = 'Compilando el motor Loyal para CPU. Puede tardar varios minutos…'
    await run('cmake', ['--build', build, '--config', 'Release', '--target', 'llama-server', '--parallel', '4'])
    await adoptLoyal(path.join(build, 'bin', ...(win ? ['Release'] : [])))
    message = 'Motor Loyal preparado. Ya puedes activarlo.'
  } catch (e) {
    message = 'No se pudo preparar Loyal. Se requieren Git, CMake y un compilador C++ (Visual Studio Build Tools en Windows). ' + e.message
  } finally {
    building = false
    if (work && path.dirname(work) === runtime) {
      try { fs.rmSync(work, { recursive: true, force: true }) } catch {}
    }
  }
}
