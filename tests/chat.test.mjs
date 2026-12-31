import test from 'node:test'
import assert from 'node:assert/strict'
import { setupChat } from '../web/chat.mjs'

class Element {
  constructor() { this.children = []; this.value = ''; this.textContent = ''; this.scrollHeight = 0 }
  append(...items) {
    for (const item of items) {
      this.children.push(item)
      if (typeof item === 'object') item.parent = this
    }
  }
  replaceChildren(...items) { this.children = []; this.append(...items) }
  get lastElementChild() { return this.children.filter(x => typeof x === 'object').at(-1) }
  remove() { this.parent.children = this.parent.children.filter(x => x !== this) }
}

test('Una respuesta limitada se continúa sin duplicar la pregunta', async () => {
  const oldDocument = globalThis.document, oldFetch = globalThis.fetch, oldOption = globalThis.Option
  const elements = new Map()
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Element())
    return elements.get(id)
  }
  const requests = []
  globalThis.document = { createElement: () => new Element() }
  globalThis.Option = class { constructor(text, value) { this.text = text; this.value = value } }
  globalThis.fetch = async (_, options) => {
    requests.push(JSON.parse(options.body))
    const text = requests.length === 1 ? 'Inicio' : ' final'
    const reason = requests.length === 1 ? 'length' : 'stop'
    return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: reason }] }) +
      '\n\ndata: [DONE]\n\n')
  }
  try {
    const sync = setupChat(get, () => ({ temperature: 0.3 }))
    sync({ active: 'modelo.gguf' })
    get('localDraft').value = 'Pregunta'
    await get('localSend').onclick()
    assert.equal(get('continueChat').hidden, false)
    assert.equal(get('saveChat').disabled, true)
    await get('continueChat').onclick()
    assert.equal(get('continueChat').hidden, true)
    assert.equal(get('saveChat').disabled, false)
    assert.deepEqual(requests[1].messages.slice(-2), [
      { role: 'assistant', content: 'Inicio' },
      { role: 'user', content: 'Continúa desde donde te quedaste, sin repetir el texto anterior.' },
    ])
    assert.equal(get('localLog').children.length, 2)
  } finally {
    globalThis.document = oldDocument
    globalThis.fetch = oldFetch
    globalThis.Option = oldOption
  }
})
