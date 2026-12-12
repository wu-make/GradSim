export const labels = {energy: '精力', cash: '存款', social: '人缘', work: '成果'}
export const statKeys = ['energy', 'cash', 'social', 'work']
export const stages = ['研一 · 上学期', '研一 · 下学期', '研二 · 组会季', '研三 · 毕业季', '入职 · 第一天', '入职 · 试用期', '一年后']
export const base = {energy: 5, cash: 3, social: 3, work: 0}

export function normalizePackIds(manifest, selected) {
  const valid = new Set(manifest.packs.filter(p => !p.required).map(p => p.id))
  const list = Array.isArray(selected) ? selected.filter(id => valid.has(id)) : []
  return [...new Set(list)]
}

export function mergeCatalog(manifest, packsMap, optionalIds) {
  const active = ['core', ...normalizePackIds(manifest, optionalIds)]
  const activeSet = new Set(active)
  const talents = [], arcs = [], office = [], ordinary = [], rawPairs = []
  for (const id of active) {
    const pack = packsMap[id]
    if (!pack) continue
    for (const t of pack.talents || []) talents.push({...t, _pack: id})
    for (const a of pack.arcs || []) arcs.push({...a, _pack: id})
    for (const o of pack.office || []) office.push({...o, _pack: id})
    for (const r of pack.ordinary || []) ordinary.push({...r, _pack: id})
    for (const p of pack.pairs || []) rawPairs.push({...p, _pack: id})
  }
  const arcIds = new Set(arcs.map(a => a.id))
  const pairs = rawPairs.filter(p => p.needs.every(nid => arcIds.has(nid.slice(0, -2))))
  return {
    manifest,
    activePacks: active,
    activeSet,
    presets: manifest.presets || {},
    talents,
    arcs,
    office,
    pairs,
    ordinary
  }
}

export function cleanEffect(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const k of statKeys) {
    const n = Number(raw[k])
    if (Number.isInteger(n) && n !== 0) out[k] = n
  }
  return out
}

function checkStr(val, name, max, errors) {
  const s = typeof val === 'string' ? val.trim() : ''
  if (!s) errors.push(`请填写「${name}」`)
  else if (s.length > max) errors.push(`「${name}」请控制在 ${max} 字以内`)
  return s
}

function checkEff(raw, name, errors, min = -3, max = 3) {
  const eff = cleanEffect(raw)
  const entries = Object.entries(eff)
  if (!entries.length) {
    errors.push(`「${name}」至少设置一项属性变化`)
    return eff
  }
  for (const [k, v] of entries) {
    if (!Number.isInteger(v) || v < min || v > max || v === 0) {
      errors.push(`「${name}」的${labels[k] || k}变化需在 ${min} 到 ${max} 之间`)
    }
  }
  return eff
}

export function slugId(title, fallback = 'custom_event') {
  const ascii = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 18)
  if (ascii && /^[a-z]/.test(ascii)) return ascii
  let h = 2166136261
  for (const ch of String(title || fallback)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return 'diy_' + (h >>> 0).toString(36).slice(0, 6)
}

export function validateCustomEvent(input) {
  const errors = []
  if (!input || typeof input !== 'object') return {ok: false, errors: ['内容格式无效']}
  const kind = input.kind === 'arc' ? 'arc' : 'office'
  const pack = ['core', 'cs', 'biochem', 'humanities'].includes(input.pack) ? input.pack : 'core'
  const author = typeof input.author === 'string' ? input.author.trim().replace(/^@+/, '').slice(0, 24) : ''
  const title = checkStr(input.title, '事件标题', 26, errors)
  const text = checkStr(input.text, '情境描述', 160, errors)

  if (kind === 'office') {
    const src = Array.isArray(input.choices) ? input.choices : []
    if (src.length !== 3) errors.push('单幕事件需要 3 个选项')
    const choices = [0, 1, 2].map(i => {
      const c = src[i] || {}
      const tag = '选项 ' + 'ABC'[i]
      return {
        label: checkStr(c.label, tag + ' 文案', 38, errors),
        effect: checkEff(c.effect, tag, errors)
      }
    })
    if (errors.length) return {ok: false, errors}
    return {
      ok: true,
      event: {
        kind: 'office',
        pack,
        id: 'custom_office',
        ...(author ? {author} : {}),
        title,
        text,
        choices,
        _custom: true
      }
    }
  }

  const src = Array.isArray(input.choices) ? input.choices : []
  if (src.length !== 2) errors.push('完整反转线需要 2 条分支')
  const choices = [0, 1].map(i => {
    const c = src[i] || {}
    const tag = '分支 ' + 'AB'[i]
    const f = c.follow || {}
    const end = c.ending || {}
    const reqEntries = Object.entries(c.requires || {}).filter(([k]) => statKeys.includes(k))
    const reqKey = reqEntries[0]?.[0] || 'work'
    const reqVal = Number(reqEntries[0]?.[1])
    if (!Number.isInteger(reqVal) || reqVal < 1 || reqVal > 9) {
      errors.push(`${tag} 来信门槛需在 1 到 9 之间`)
    }
    return {
      label: checkStr(c.label, tag + ' 研一选项', 38, errors),
      effect: checkEff(c.effect, tag + ' 研一选项', errors),
      item: checkStr(c.item, tag + ' 旧物名称', 14, errors),
      follow: {
        title: checkStr(f.title, tag + ' 研二标题', 26, errors),
        text: checkStr(f.text, tag + ' 研二情境', 150, errors),
        keep: checkStr(f.keep, tag + ' 保留选项', 34, errors),
        drop: checkStr(f.drop, tag + ' 放下选项', 34, errors)
      },
      letter: checkStr(c.letter, tag + ' 一年后标题', 26, errors),
      requires: {[reqKey]: Number.isInteger(reqVal) ? reqVal : 5},
      ending: {
        name: checkStr(end.name, tag + ' 结局标题', 16, errors),
        story: checkStr(end.story, tag + ' 结局故事', 150, errors)
      }
    }
  })
  if (errors.length) return {ok: false, errors}
  return {
    ok: true,
    event: {
      kind: 'arc',
      pack,
      id: 'custom_arc',
      ...(author ? {author} : {}),
      title,
      text,
      choices,
      _custom: true
    }
  }
}

export function formatCustomJson(event) {
  const id = slugId(event.title, event.kind === 'arc' ? 'my_arc' : 'my_office')
  const baseObj = {
    id,
    ...(event.author ? {author: event.author} : {}),
    title: event.title,
    text: event.text,
    choices: event.choices
  }
  return JSON.stringify(baseObj, null, 2)
}

function bytesToB64Url(bytes) {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function b64UrlToBytes(str) {
  const padLen = (4 - (str.length % 4)) % 4
  const b64 = str.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat(padLen)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function packCompact(event) {
  const eff = e => statKeys.map(k => e[k] || 0)
  if (event.kind === 'office') {
    return [1, event.pack, event.author || '', event.title, event.text,
      event.choices.map(c => [c.label, eff(c.effect)])]
  }
  return [2, event.pack, event.author || '', event.title, event.text,
    event.choices.map(c => {
      const [rk, rv] = Object.entries(c.requires)[0]
      return [
        c.label, eff(c.effect), c.item,
        [c.follow.title, c.follow.text, c.follow.keep, c.follow.drop],
        c.letter, statKeys.indexOf(rk), rv,
        [c.ending.name, c.ending.story]
      ]
    })]
}

function unpackCompact(arr) {
  if (!Array.isArray(arr) || arr.length < 6) throw new Error('格式无效')
  const toEff = list => {
    const out = {}
    if (Array.isArray(list)) statKeys.forEach((k, i) => { if (list[i]) out[k] = Number(list[i]) })
    return out
  }
  if (arr[0] === 1) {
    return {
      kind: 'office',
      pack: arr[1],
      author: arr[2],
      title: arr[3],
      text: arr[4],
      choices: (arr[5] || []).map(c => ({label: c[0], effect: toEff(c[1])}))
    }
  }
  if (arr[0] === 2) {
    return {
      kind: 'arc',
      pack: arr[1],
      author: arr[2],
      title: arr[3],
      text: arr[4],
      choices: (arr[5] || []).map(c => ({
        label: c[0],
        effect: toEff(c[1]),
        item: c[2],
        follow: {title: c[3]?.[0], text: c[3]?.[1], keep: c[3]?.[2], drop: c[3]?.[3]},
        letter: c[4],
        requires: {[statKeys[c[5]] || 'work']: c[6]},
        ending: {name: c[7]?.[0], story: c[7]?.[1]}
      }))
    }
  }
  throw new Error('未知类型')
}

async function runStream(bytes, stream) {
  const writer = stream.writable.getWriter()
  const writeDone = writer.write(bytes).then(() => writer.close()).catch(() => {})
  const reader = stream.readable.getReader()
  const chunks = []
  let total = 0
  try {
    while (true) {
      const {value, done} = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > 16384) throw new Error('内容过长')
      chunks.push(value)
    }
  } finally {
    await writeDone
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) { out.set(c, offset); offset += c.byteLength }
  return out
}

export async function encodeCustom(event) {
  const check = validateCustomEvent(event)
  if (!check.ok) throw new Error(check.errors[0])
  const raw = new TextEncoder().encode(JSON.stringify(packCompact(check.event)))
  if (typeof CompressionStream === 'function') {
    const zipped = await runStream(raw, new CompressionStream('deflate-raw'))
    if (zipped.byteLength < raw.byteLength) return 'z1.' + bytesToB64Url(zipped)
  }
  return 'u1.' + bytesToB64Url(raw)
}

export async function decodeCustom(token) {
  if (typeof token !== 'string' || token.length < 4 || token.length > 4200) {
    throw new Error('链接参数无效')
  }
  const dot = token.indexOf('.')
  if (dot < 2) throw new Error('链接版本无效')
  const prefix = token.slice(0, dot)
  const payload = token.slice(dot + 1)
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) throw new Error('链接字符无效')
  const bytes = b64UrlToBytes(payload)
  let rawBytes
  if (prefix === 'z1') {
    if (typeof DecompressionStream !== 'function') throw new Error('当前浏览器不支持解压')
    rawBytes = await runStream(bytes, new DecompressionStream('deflate-raw'))
  } else if (prefix === 'u1') {
    rawBytes = bytes
  } else {
    throw new Error('不支持的链接格式')
  }
  const parsed = JSON.parse(new TextDecoder().decode(rawBytes))
  const unpacked = unpackCompact(parsed)
  const check = validateCustomEvent(unpacked)
  if (!check.ok) throw new Error(check.errors[0])
  return check.event
}
