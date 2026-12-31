// Only read the bounded metadata prefix. Never allocate based on a length in a GGUF.
export function fields(buf, architectureOnly = false) {
  try {
    if (buf.toString('utf8', 0, 4) !== 'GGUF' || ![2, 3].includes(buf.readUInt32LE(4))) return null
    let offset = 16
    function take(n) {
      if (!Number.isSafeInteger(n) || n < 0 || n > buf.length - offset) throw RangeError()
      offset += n
      return offset - n
    }
    const u32 = () => buf.readUInt32LE(take(4))
    const u64 = () => Number(buf.readBigUInt64LE(take(8)))
    const string = () => {
      const i = take(u64())
      return buf.toString('utf8', i, offset)
    }
    const values = new Map()
    const count = Math.min(u64(), 1024)
    const widths = [1,1,2,2,4,4,4,1,0,0,8,8,8]
    for (let i = 0; i < count; i++) {
      const key = string(), type = u32()
      if (key.startsWith('tokenizer.')) break
      if (type === 8) {
        values.set(key, string())
        if (architectureOnly && key === 'general.architecture') return values
      }
      else if (type === 4) values.set(key, u32())
      else if (type === 9) {
        const sub = u32(), n = u64()
        if (sub === 8 && n <= 256) {
          for (let j = 0; j < n; j++) take(u64())
        } else if (widths[sub]) take(n * widths[sub])
        else return null
      } else if (widths[type]) take(widths[type])
      else return null
    }
    return values
  } catch { return null }
}

export function auxiliaryName(name) {
  return /^mtp[-_.]/i.test(name)
}

export function auxiliaryIssue(name, buf) {
  const arch = fields(buf, true)?.get('general.architecture')
  if (arch === 'gemma4-assistant' || auxiliaryName(name))
    return 'Archivo auxiliar MTP. Necesitas el GGUF principal para conversar.'
  return ''
}
