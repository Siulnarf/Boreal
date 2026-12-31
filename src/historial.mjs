import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

export function openHistory(file) {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, model TEXT, title TEXT, saved INTEGER, messages TEXT)')
  return {
    list(model) {
      return db.prepare('SELECT id, title, saved FROM chats WHERE model = ? ORDER BY saved DESC').all(model)
    },
    save(model, messages) {
      if (typeof model !== 'string' || !model.trim() || model.length > 512 ||
          !Array.isArray(messages) || !messages.length || messages.length % 2 ||
          !messages.every((m,i) => m?.role === (i % 2 ? 'assistant' : 'user') &&
            typeof m.content === 'string' && m.content.trim()))
        throw Error('Conversación incompleta.')
      const clean = messages.map(({ role, content }) => ({ role, content }))
      const id = randomUUID()
      db.prepare('INSERT INTO chats VALUES (?, ?, ?, ?, ?)').run(
        id, model, clean[0].content.slice(0, 70), Date.now(), JSON.stringify(clean))
      return { id }
    },
    read(model, id) {
      const row = db.prepare('SELECT messages FROM chats WHERE model = ? AND id = ?').get(model, id)
      if (!row) throw Error('No se encontró la conversación para este modelo.')
      return JSON.parse(row.messages)
    },
    remove(model, id) {
      return { deleted: db.prepare('DELETE FROM chats WHERE model = ? AND id = ?').run(model, id).changes }
    },
    close() { db.close() },
  }
}

export async function historyRequest(store, req, query) {
  const model = query.get('model'), id = query.get('id')
  if (!model) throw Error('Falta el modelo.')
  if (req.method === 'GET') return id ? store.read(model, id) : store.list(model)
  if (req.method === 'DELETE' && id) return store.remove(model, id)
  if (req.method !== 'POST') throw Error('Método inválido.')
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > 1024 * 1024) throw Error('La conversación supera 1 MiB. Puedes exportarla.')
    chunks.push(chunk)
  }
  return store.save(model, JSON.parse(Buffer.concat(chunks).toString()))
}
