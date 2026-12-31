import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { analyze, contextAdvice, quantization, quantAlternatives, recommend } from '../src/recomendador.mjs'
import { measurementFile, recordMeasurement, readMeasurements } from '../src/mediciones.mjs'

const G = 2 ** 30
test('Advisor limita contexto por memoria y máximo nativo', () => {
  const meta = { perToken: 65536, max: 8192 }
  const a = contextAdvice(2 * G, 8 * G, 32768, meta)
  assert.equal(a.recommended, 8192)
  assert.equal(a.max, 8192)
  assert.equal(contextAdvice(10 * G, 4 * G, 4096, meta).recommended, null)
})

test('Advisor prefiere un instruct local y detecta cuantizaciones hermanas', () => {
  const models = [
    { id: 'Demo-Instruct-Q8_0.gguf', size: 4 * G },
    { id: 'Demo-Instruct-Q4_K_M.gguf', size: 2 * G },
    { id: 'Other-Coder-Instruct-Q4_K_M.gguf', size: 2 * G },
  ]
  const pick = recommend({ total: 16 * G, free: 12 * G, threads: 8 }, models, '', 'chat').pick
  assert.equal(pick.installed, true)
  assert.equal(quantization(pick.id), 'Q4_K_M')
  assert.deepEqual(quantAlternatives(pick, models, 10 * G, 4096),
    [{ id: 'Demo-Instruct-Q8_0.gguf', quant: 'Q8_0' }])
})

test('Las mediciones se separan por contexto y motor y guardan la mediana', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boreal-advisor-'))
  try {
    const file = path.join(dir, 'model.gguf')
    fs.writeFileSync(file, 'test')
    const model = { id: 'model', file }
    const a = measurementFile(dir, model, 4096, 'cpu')
    assert.notEqual(a, measurementFile(dir, model, 8192, 'cpu'))
    assert.notEqual(a, measurementFile(dir, model, 4096, 'cuda'))
    assert.equal(readMeasurements(a), null)
    for (const rate of [10, 30, 20]) recordMeasurement(a, rate)
    assert.equal(readMeasurements(a).rate, 20)
    assert.equal(readMeasurements(a).count, 3)
    assert.throws(() => recordMeasurement(a, NaN))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('El análisis funciona con una biblioteca vacía', async () => {
  const report = await analyze([], '', 0, os.tmpdir(), 'missing-engine', 4096, 'cpu')
  assert.equal(report.ctx, 4096)
  assert.ok(report.choices.chat)
  assert.ok(report.hw.total > 0)
})
