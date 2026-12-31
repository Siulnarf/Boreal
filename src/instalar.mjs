import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { scan, dir } from './biblioteca.mjs'

import { root, win, id, runtime, engine, binary, exe, engineEnv } from './plataforma.mjs'
const system = win ? path.join(process.env.SystemRoot, 'System32') : ''
const powershell = path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const data = path.join(root, 'datos')
const ready = path.join(data, win ? 'instalado-v1' : 'instalado-' + id + '-v1')
const example = 'SmolLM2-135M-Instruct-Q4_K_M.gguf'
const packages = {
  'win32-x64': ['win-cpu-x64.zip', '6ddc1b22f4d41c191097cb1474e6ccc64d76f006c2b178cb04c61e64cddc103f'],
  'linux-x64': ['ubuntu-x64.tar.gz', '20bc773e5520fd593df1cd7f51d9845f4b7e565296fbda940db739727358ba83'],
  'linux-arm64': [
    'ubuntu-arm64.tar.gz',
    'd8d87879ea308f4f3e6bfcd2ed2b913e39da20d1da890958607be6aa51494580',
  ],
}
const [suffix, digest] = packages[id]
const archive =
  'https://github.com/ggml-org/llama.cpp/releases/download/b13368/llama-b13368-bin-' + suffix
const model =
  'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/09816acd5d99df7be770d85ea30822623dab342c/' +
  example

function run(program, args, env = {}, cwd = root) {
  const result = spawnSync(program, args, {
    stdio: 'inherit',
    cwd,
    env: { ...process.env, ...env },
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(path.basename(program) + ' terminó con código ' + result.status)
}

function ps(source, env) {
  run(
    powershell,
    ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop'; " + source],
    { ...env, PSModulePath: path.join(system, 'WindowsPowerShell/v1.0/Modules') },
  )
}

async function download(url, target, expected) {
  run(win ? path.join(system, 'curl.exe') : 'curl', [
    '--proto',
    '=https',
    '--proto-redir',
    '=https',
    '-fSL',
    '--retry',
    '2',
    '--connect-timeout',
    '20',
    '-o',
    target,
    url,
  ])
  const hash = createHash('sha256')
  for await (const block of fs.createReadStream(target)) hash.update(block)
  if (hash.digest('hex') !== expected) throw Error('SHA-256 incorrecto. Se descartó la descarga.')
}

function linuxDependencies(tmp, expanded) {
  const server = path.join(expanded, binary)
  const result = spawnSync(server, ['--version'], { encoding: 'utf8' })
  if (!result.stderr?.includes('libgomp.so.1')) return
  console.log('Preparando libgomp1 para uso local…')
  try {
    run('apt-get', ['download', 'libgomp1'], {}, tmp)
    const deb = fs.readdirSync(tmp).find((f) => f.startsWith('libgomp1_') && f.endsWith('.deb'))
    if (!deb) throw Error('No se encontró libgomp1.')
    const extracted = path.join(tmp, 'gomp')
    run('dpkg-deb', ['-x', path.join(tmp, deb), extracted])
    const triple = process.arch === 'x64' ? 'x86_64-linux-gnu' : 'aarch64-linux-gnu'
    const lib = path.join(expanded, 'lib')
    fs.mkdirSync(lib, { recursive: true })
    fs.copyFileSync(
      path.join(extracted, 'usr/lib', triple, 'libgomp.so.1'),
      path.join(lib, 'libgomp.so.1'),
    )
  } catch {
    throw Error(
      'Falta libgomp.so.1. Instala libgomp1 en Ubuntu/Debian o libgomp en Fedora y vuelve a iniciar Boreal.',
    )
  }
}
async function install(tmp) {
  const dlls = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll']
  if (
    win &&
    dlls.some(
      (name) =>
        !fs.existsSync(path.join(system, name)) && !fs.existsSync(path.join(path.dirname(exe), name)),
    )
  ) {
    console.log('Falta Visual C++ x64. Windows puede pedir autorización para instalarlo.')
    const redist = path.join(tmp, 'vc_redist.x64.exe')
    run(path.join(system, 'curl.exe'), [
      '-fSL',
      '--proto',
      '=https',
      '--proto-redir',
      '=https',
      '--retry',
      '2',
      '-o',
      redist,
      'https://aka.ms/vs/17/release/vc_redist.x64.exe',
    ])
    ps(
      `
      $sig=Get-AuthenticodeSignature -LiteralPath $env:BOREAL_REDIST
      if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.GetNameInfo('SimpleName',$false) -ne 'Microsoft Corporation'){throw 'Firma de Microsoft no valida'}
      $p=Start-Process -FilePath $env:BOREAL_REDIST -ArgumentList '/install','/passive','/norestart' -Verb RunAs -WindowStyle Hidden -Wait -PassThru
      if($p.ExitCode -eq 3010){throw 'Reinicia Windows y abre Boreal de nuevo.'}
      if($p.ExitCode -ne 0){throw "Error de Visual C++: $($p.ExitCode)"}
    `,
      { BOREAL_REDIST: redist },
    )
  }
  if (!fs.existsSync(exe)) {
    if (process.env.BOREAL_SERVER) throw Error('BOREAL_SERVER apunta a un archivo inexistente.')
    if (fs.existsSync(engine) && fs.readdirSync(engine).length)
      throw Error('Motor incompleto. Renombra ' + engine + ' y vuelve a abrir Boreal.')
    console.log('Descargando llama.cpp para CPU · ' + id + '…')
    const bundle = path.join(tmp, suffix)
    await download(archive, bundle, digest)
    const expanded = path.join(tmp, 'llama')
    if (win) {
      ps(
        'Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:BOREAL_ZIP, $env:BOREAL_FOLDER)',
        { BOREAL_ZIP: bundle, BOREAL_FOLDER: expanded },
      )
    } else {
      fs.mkdirSync(expanded)
      run('tar', ['-xzf', bundle, '--strip-components=1', '--no-same-owner', '-C', expanded])
      linuxDependencies(tmp, expanded)
    }
    run(path.join(expanded, binary), ['--version'], engineEnv(expanded))
    fs.writeFileSync(path.join(expanded, 'boreal-stock.txt'), 'b13368')
    if (fs.existsSync(engine)) fs.rmdirSync(engine)
    fs.renameSync(expanded, engine)
  }
  if (!fs.existsSync(ready)) {
    run(exe, ['--version'], engineEnv(path.dirname(exe)))
    if (!scan().some(m => !m.issue || m.issue.startsWith('Comprobando')) && !fs.existsSync(path.join(dir, example)) && !process.argv.includes('--sin-modelo')) {
      console.log('Descargando SmolLM2 de demostración (105 MB)…')
      const file = path.join(tmp, 'demo.gguf')
      await download(model, file, '2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d')
      const dest = path.join(dir, example)
      fs.utimesSync(file, new Date(), new Date(Date.now() - 5000))
      if (fs.existsSync(dest)) throw Error('Ya existe un modelo con ese nombre.')
      fs.renameSync(file, dest)
    }
    fs.writeFileSync(ready, '1')
    console.log('Boreal está listo.')
  }
}

fs.mkdirSync(runtime, { recursive: true })
fs.mkdirSync(data, { recursive: true })
const tmp = fs.mkdtempSync(path.join(runtime, 'setup-'))
try {
  await install(tmp)
} catch (err) {
  console.error('Instalación interrumpida:', err.message)
  process.exitCode = 1
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
