import assert from 'node:assert/strict'
import test from 'node:test'
import { devices, chooseDevice, preference, gpuArgs, runPreferred, readPreference } from '../src/motores.mjs'

const vulkan = devices([
  'Available devices:',
  '  Vulkan0: Intel(R) UHD Graphics 630 (7448 MiB, 7448 MiB free)',
  '  Vulkan1: NVIDIA GeForce GTX 1650 (4149 MiB, 3558 MiB free)',
  '  Vulkan2: llvmpipe (LLVM 20) (16384 MiB, 12000 MiB free)',
  '  CUDA0: NVIDIA GeForce GTX 1650 (4095 MiB, 3294 MiB free)',
].join('\r\n'), 'vulkan')

test('Vulkan prioriza la dedicada, admite elección explícita y omite renderizado por software', () => {
  assert.equal(vulkan.length,2)
  assert.equal(chooseDevice(vulkan).id,'Vulkan1')
  assert.equal(chooseDevice(vulkan,'Vulkan0').free,7448)
  assert.equal(chooseDevice(vulkan,'Vulkan9'),undefined)
  assert.deepEqual(devices('Available devices:\n  (none)','cuda'), [])
})

test('Las preferencias solo admiten motores, capas y dispositivos válidos', () => {
  assert.deepEqual(readPreference('missing-test.json'),preference('cpu'))
  for (const args of [['foo'],['cuda','0'],['cuda','-1'],['vulkan','257'],['auto','1.5'],
    ['cuda','auto','Vulkan1'],['auto','auto','CUDA0'],['cpu','auto','--help']])
    assert.throws(()=>preference(...args))
  assert.deepEqual(gpuArgs(vulkan[0], '8'), ['--device','Vulkan0','--gpu-layers','8','--fit','off'])
  assert.ok(gpuArgs(vulkan[0], 'auto').includes('--fit-target'))
})

test('CPU no consulta los controladores y desactiva las capas GPU', async () => {
  const used = await runPreferred(preference('cpu'), assert.fail, async (kind, device, args) => {
    assert.equal(device,null)
    assert.deepEqual(args,['--gpu-layers','0'])
  })
  assert.equal(used.kind,'cpu')
})

test('Automático prueba Vulkan si falla la carga CUDA', async () => {
  const attempts = []
  const result = await runPreferred(preference('auto'), async kind =>
    kind === 'cuda' ? [{id:'CUDA0',name:'NVIDIA'}] : vulkan,
    async kind => {
      attempts.push(kind)
      if (kind === 'cuda') throw Error('Sin VRAM')
    })
  assert.deepEqual(attempts,['cuda','vulkan'])
  assert.equal(result.device.id,'Vulkan1')
})

test('Un dispositivo ausente vuelve a CPU y un error de CPU se propaga', async () => {
  const result = await runPreferred(preference('vulkan','auto','Vulkan9'), async()=>vulkan,
    async kind => assert.equal(kind,'cpu'))
  assert.match(result.warning,/CPU/)
  await assert.rejects(runPreferred(preference('auto'),async()=>[],async()=>{throw Error('Sin RAM')}),/Sin RAM/)
})
