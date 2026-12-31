import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { binary, runtime, win, id, engineEnv } from './plataforma.mjs'

const run = promisify(execFile)
const release = 'b13368'
const packages = {
  'win32-x64': {
    vulkan: ['win-vulkan-x64.zip', 31, '77549767d85ad0fa04d8c5823394baad7b24ee032e2f444b065c65d51e125a07'],
    cuda: ['win-cuda-12.4-x64.zip', 781, '3295675782a69300436556f588fc56c3bd09200c6c9a259aca1114c0bcd56654',
      '8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6'],
  },
  'linux-x64': {
    vulkan: ['ubuntu-vulkan-x64.tar.gz', 30, 'cf3808175fe69d93f2b5283a9585638603cb61a7b4e6bb7e03fc2f8994ebddd5'],
    cuda: ['ubuntu-cuda-12.8-x64.tar.gz', 838, 'ded84158a9ea5af84349398dee449a17ab266584a2aa77ddfd1cf8dd7729cf82',
      'c9bd3c9415eecbd5295e160845264d153e6715977be83b3469130d2900f5bc22'],
  },
  'linux-arm64': {
    vulkan: ['ubuntu-vulkan-arm64.tar.gz', 25, 'fc115b1915440b027e787cbeb323afca71c79f461ac3e264f0df744b0c4f31be'],
    cuda: ['ubuntu-cuda-13.5-arm64.tar.gz', 783, '0fbf1afb636afa30ec80a8b9c2befd03c2a1e73d4fa9ebd3778fa2d69ff2242e',
      '256a0f9dd41147b7d6cee13a6f949b3d6a3500123a3b187695cec4566cb3257d'],
  },
}
const binDir = win ? path.join(process.env.SystemRoot, 'System32') : '/usr/bin'
const program = name => path.join(binDir, win ? name + '.exe' : name)
export const kinds = ['cuda', 'vulkan']
const folder = kind => path.join(runtime, 'llama-' + release + '-' + kind)
export const executableFor = kind => path.join(folder(kind), binary)
export const installed = kind => fs.existsSync(executableFor(kind))
export const available = () => kinds.map(kind => ({kind, mb:packages[id][kind][1], installed:installed(kind)}))

export function gpuEnv(dir) {
  const env = engineEnv(dir)
  if (win) return env
  return { ...env, LD_LIBRARY_PATH: [dir, path.join(dir,'lib'), path.join(runtime,'llama','lib'), env.LD_LIBRARY_PATH].filter(Boolean).join(':') }
}

export async function install(kind, report = () => {}) {
  if (!kinds.includes(kind)) throw Error('Motor desconocido.')
  if (installed(kind)) return
  const [suffix, , hash, libraries] = packages[id][kind]
  const archive = 'llama-' + release + '-bin-' + suffix
  const files = [[archive, hash]]
  if (libraries) files.push(['cudart-' + (win ? 'llama-bin-' + suffix : archive), libraries])
  fs.mkdirSync(runtime, {recursive:true})
  const temp = fs.mkdtempSync(path.join(runtime,'gpu-'))
  try {
    const out = path.join(temp,'out')
    fs.mkdirSync(out)
    for (const [name, expected] of files) {
      const target = path.join(temp,name)
      report('Descargando ' + name)
      await run(program('curl'), ['--proto','=https','--proto-redir','=https','-fsSL','--retry','2',
        '--connect-timeout','20','--max-time','900','-o',target,
        'https://github.com/ggml-org/llama.cpp/releases/download/' + release + '/' + name],
        { windowsHide:true, timeout: 1800000 })
      report('Verificando ' + name)
      const digest = createHash('sha256')
      for await (const block of fs.createReadStream(target)) digest.update(block)
      if (digest.digest('hex') !== expected) throw Error('SHA-256 incorrecto. Descarga descartada.')
      report('Extrayendo ' + name)
      const args = ['-xf',target,'-C',out]
      if (!win) {
        const {stdout} = await run(program('tar'),['-tf',target])
        const entries = stdout.trim().split('\n').filter(x => !x.endsWith('/'))
        if (entries.length && entries.every(x => x.startsWith(entries[0].split('/')[0] + '/')))
          args.push('--strip-components=1')
      }
      await run(program('tar'),args,{windowsHide:true,timeout:180000})
    }
    if (!fs.existsSync(path.join(out,binary))) throw Error('No se encontró llama-server en el paquete.')
    fs.renameSync(out,folder(kind))
  } finally { fs.rmSync(temp,{recursive:true,force:true}) }
}

export function devices(text, kind) {
  const rows = []
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*((?:CUDA|Vulkan)\d+):\s*(.+?)\s*\((\d+) MiB,\s*(\d+) MiB free\)/i)
    if (match && match[1].toLowerCase().startsWith(kind) && !/llvmpipe|lavapipe|swiftshader/i.test(match[2]))
      rows.push({ id:match[1], name:match[2], total:Number(match[3]), free:Number(match[4]) })
  }
  return rows.sort((a,b) => b.free - a.free)
}

export async function probe(kind) {
  if (!kinds.includes(kind) || !installed(kind)) return []
  const {stdout, stderr} = await run(executableFor(kind),['--list-devices'],{
    windowsHide:true, timeout:20000, env:gpuEnv(folder(kind)), cwd:folder(kind),
  })
  return devices(stdout + '\n' + stderr, kind)
}

export function preference(mode, layers = 'auto', device = '') {
  if (!['auto','cpu',...kinds].includes(mode)) throw Error('Motor inválido.')
  if (layers !== 'auto' && (!/^[1-9]\d{0,2}$/.test(String(layers)) || Number(layers) > 256))
    throw Error('Usa entre 1 y 256 capas o deja el campo vacío.')
  const format = { cuda: /^CUDA\d+$/, vulkan: /^Vulkan\d+$/ }[mode]
  if (device && !format?.test(device))
    throw Error('Dispositivo inválido.')
  return { mode, layers: mode === 'cpu' ? 'auto' : String(layers), device }
}

export function readPreference(file) {
  try {
    const p = JSON.parse(fs.readFileSync(file,'utf8'))
    return preference(p.mode, p.layers, p.device)
  } catch { return preference('cpu') }
}

export function gpuArgs(device, layers) {
  return ['--device', device.id, '--gpu-layers', layers,
    ...(layers === 'auto' ? ['--fit','on','--fit-target','768'] : ['--fit','off'])]
}

export function chooseDevice(list, requested) {
  if (requested) return list.find(d => d.id === requested)
  const discrete = d => /NVIDIA|Radeon (RX|PRO)|Intel.*Arc.*[AB]\d{3}/i.test(d.name)
  return list.find(discrete) ?? list[0]
}

export async function runPreferred(pref, detect, launch) {
  const reasons = []
  const order = pref.mode === 'cpu' ? [] : pref.mode === 'auto' ? kinds : [pref.mode]
  for (const kind of order) {
    try {
      const device = chooseDevice(await detect(kind), pref.device)
      if (!device) {
        reasons.push(kind.toUpperCase() + ' sin dispositivo disponible')
        continue
      }
      await launch(kind, device, gpuArgs(device, pref.layers))
      return { kind, device, warning: '' }
    } catch {
      reasons.push('Falló la carga con ' + kind.toUpperCase())
    }
  }
  await launch('cpu', null, ['--gpu-layers', '0'])
  return { kind:'cpu', device:null, warning: reasons.length ? reasons.join('. ') + '. Se usó CPU.' : '' }
}
