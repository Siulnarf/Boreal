import { DatabaseSync } from 'node:sqlite'

function field(value,limit) {
  if(typeof value!=='string' || !value.trim() || value.includes('\0') || value.length>limit)
    throw Error('Nombre o texto vacío o demasiado largo.')
  return value.trim()
}

const stop = new Set('para por con como que del las los una unos unas donde cual quien cuando cuanto sobre entre sin desde este esta hay son tiene'.split(' '))
export function searchTerms(input) {
  const words=field(input,600).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\p{N}]+/gu)||[]
  const terms=[...new Set(words.filter(w=>(w.length>2 || /\d/.test(w)) && !stop.has(w)))].slice(0,16)
  if(!terms.length)throw Error('Escribe una consulta con palabras del documento.')
  return terms.map(w=>'"'+w+'"').join(' OR ')
}

export function openKnowledge(file) {
  const db=new DatabaseSync(file)
  db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(library UNINDEXED, name UNINDEXED, page UNINDEXED, part UNINDEXED, text, tokenize='unicode61 remove_diacritics 2')")
  const remove=db.prepare('DELETE FROM chunks WHERE library=? AND name=?')
  const insert=db.prepare('INSERT INTO chunks VALUES(?,?,?,?,?)')
  return {
    run({action,library,name,text,question,replace}) {
      if(action==='list')return db.prepare('SELECT library,name,count(*) AS parts FROM chunks GROUP BY library,name ORDER BY library,name').all()
      library=field(library,60)
      if(action==='search')return db.prepare('SELECT name,page,part,text FROM chunks WHERE chunks MATCH ? AND library=? ORDER BY rank LIMIT 4').all(searchTerms(question),library)
      name=field(name,320)
      if(action==='remove')return {removed:remove.run(library,name).changes}
      if(action!=='index')throw Error('Operación desconocida.')
      text=field(text,320000)
      const pages=/\.pdf$/i.test(name) ? text.split(/(?=^\[Página \d+\]\r?$)/m) : [text]
      if(pages.length>300)throw Error('Demasiadas páginas.')
      let part=0
      db.exec('BEGIN')
      try{
        if(remove.run(library,name).changes && replace!==true)throw Error('Ya existe un archivo con ese nombre.')
        for(const page of pages){
          const match=/\.pdf$/i.test(name) && page.match(/^\[Página (\d+)\]\r?\n/)
          const contents=match ? page.slice(match[0].length) : page
          for(let i=0;i<contents.length;i+=850) {
            const excerpt=contents.slice(i,i+1000).trim()
            if(excerpt)insert.run(library,name,match ? Number(match[1]):null,++part,excerpt)
            if(i+1000>=contents.length)break
          }
        }
        if(!part)throw Error('No se encontró texto.')
        db.exec('COMMIT')
        return {parts:part}
      }catch(e){db.exec('ROLLBACK');throw e}
    },
    close(){db.close()},
  }
}
