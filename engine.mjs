import {labels, stages, base} from './schema.mjs'

export {labels, stages, base}

export function apply(stats, effect) {
  return Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, Math.max(0, v + (effect[k] || 0))]))
}

export function hash32(text) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

// Consistent-hash draw keeps existing seeds stable as community packs grow.
export function draw(items, seed, count) {
  return [...items]
    .sort((a, b) => {
      const ha = hash32(seed + '\0' + a.id)
      const hb = hash32(seed + '\0' + b.id)
      return ha !== hb ? ha - hb : String(a.id).localeCompare(String(b.id))
    })
    .slice(0, count)
}

export function itemOf(data, id) {
  const arc = data.arcs.find(a => a.id === id.slice(0, -2))
  return arc ? arc.choices[Number(id.at(-1))].item : id
}

export function book(data) {
  return [
    ...data.arcs.flatMap(a => a.choices.map((c, i) => ({
      id: a.id + '-' + i,
      hint: c.item,
      pack: a._pack || 'core',
      kind: 'item',
      ...(a.author ? {author: a.author} : {}),
      ...c.ending
    }))),
    ...data.ordinary.map(c => ({
      ...c,
      id: c.stat || 'simple',
      hint: c.stat ? '留意' + labels[c.stat] : '留点余地',
      pack: c._pack || 'core',
      kind: 'ordinary'
    })),
    ...data.pairs.map(c => ({
      ...c,
      hint: c.needs.map(id => itemOf(data, id)).join(' ＋ '),
      pack: c._pack || 'core',
      kind: 'pair'
    }))
  ]
}

export function pickArcs(data, seed, custom = null) {
  if (custom?.kind === 'arc') {
    const rest = draw(data.arcs.filter(a => a.id !== custom.id), seed + 'a', 1)
    return [custom, ...rest]
  }
  const preset = data.presets?.[seed]
  if (preset?.arcs?.length === 2) {
    const found = preset.arcs.map(id => data.arcs.find(a => a.id === id))
    if (found.every(Boolean)) return found
  }
  return draw(data.arcs, seed + 'a', 2)
}

export function pickOffice(data, seed, items, custom = null) {
  if (custom?.kind === 'office') {
    const keptIds = new Set(items.filter(i => i.kept).map(i => i.id))
    const pool = data.office.filter(o => o.id !== custom.id)
    const matched = pool.filter(o => o.bonus && keptIds.has(o.bonus.needs))
    const second = matched.length ? draw(matched, seed + 'bm', 1)[0] : draw(pool, seed + 'b', 1)[0]
    return [custom, second]
  }
  const preset = data.presets?.[seed]
  if (preset?.office?.length === 2) {
    const found = preset.office.map(id => data.office.find(o => o.id === id))
    if (found.every(Boolean)) return found
  }
  const keptIds = new Set(items.filter(i => i.kept).map(i => i.id))
  const matched = data.office.filter(o => o.bonus && keptIds.has(o.bonus.needs))
  if (matched.length) {
    const first = draw(matched, seed + 'bm', 1)[0]
    const rest = draw(data.office.filter(o => o.id !== first.id), seed + 'b', 1)
    return [first, ...rest]
  }
  return draw(data.office, seed + 'b', 2)
}

export function huntSeed(data, ending) {
  const wanted = (ending.needs || [ending.id]).map(id => id.slice(0, -2))
  for (const [code, preset] of Object.entries(data.presets || {})) {
    if (preset.arcs && wanted.every(id => preset.arcs.includes(id))) {
      const picked = pickArcs(data, code)
      if (wanted.every(id => picked.some(a => a.id === id))) return code
    }
  }
  for (let i = 0; i < 6000; i++) {
    const candidate = 'FIND' + i.toString(36).toUpperCase()
    const arcs = draw(data.arcs, candidate + 'a', 2)
    if (wanted.every(id => arcs.some(a => a.id === id))) return candidate
  }
  throw new Error('未找到对应故事')
}

export function normal(data, stats) {
  return data.ordinary
    .filter(o => !o.stat || stats[o.stat] >= o.min)
    .sort((a, b) => (stats[b.stat] || 0) - (stats[a.stat] || 0))[0]
}

export function run(data, seed, talent, moves, custom = null) {
  const arcs = pickArcs(data, seed, custom)
  const album = book(data)
  let stats = apply(base, talent.effect)
  const history = [], items = []
  let office = null
  for (let step = 0; step <= 6; step++) {
    let event
    if (step < 2) {
      event = arcs[step]
    } else if (step < 4) {
      const item = items[step - 2]
      const path = item.path
      event = {
        ...path.follow,
        from: path.item,
        _pack: item.pack,
        _custom: item.custom,
        author: item.author,
        choices: [
          {label: path.follow.keep, effect: {energy: -1, work: 1}, note: '保留物件'},
          {label: path.follow.drop, effect: {energy: 2, cash: 1}, note: '放下这条线'}
        ]
      }
    } else if (step < 6) {
      if (!office) office = pickOffice(data, seed, items, custom)
      event = office[step - 4]
      const extra = event.bonus
      if (extra && items.some(i => i.kept && i.id === extra.needs)) {
        event = {...event, choices: [...event.choices, {...extra, note: '用上了' + itemOf(data, extra.needs)}]}
      }
    } else {
      const fallback = normal(data, stats)
      const choices = items.map(({path, id, kept, custom: isCustom}) => {
        const [stat, min] = Object.entries(path.requires)[0]
        return {
          id,
          label: path.letter,
          note: (isCustom ? '★ 整活 · ' : '') + path.item + ' · ' + labels[stat] + ' ≥ ' + min,
          reason: !kept ? '已放下' : stats[stat] < min ? '还差 ' + (min - stats[stat]) : '',
          custom: isCustom
        }
      })
      choices.push({id: fallback.stat || 'simple', label: '关掉消息，过自己的日子', note: '按当前属性结算'})
      const pair = data.pairs.find(p => p.needs.every(id => items.some(i => i.kept && i.id === id)))
      if (pair) choices.push({id: pair.id, label: pair.letter, note: '★ 两件旧物，拼成了一封新来信'})
      const blocked = choices.length === 3 && choices[0].reason && choices[1].reason
      event = {
        title: '旧物来信',
        text: blocked
          ? '旧群亮了两次。你暂时无法赴约，可以选择自己的生活，也可以回到前几步改写经历。'
          : '毕业一年，旧群又亮了。你只有一个空闲的周末，打算回应哪件事？',
        choices
      }
    }
    const snapshot = {step, stats, items, event, history}
    if (step === moves.length) return snapshot
    const choice = event.choices[moves[step]]
    if (!choice || choice.reason) throw new Error('无效选项')
    history.push({title: event.title, label: choice.label})
    if (step === 6) {
      let ending = album.find(c => c.id === choice.id)
      if (!ending && choice.custom) {
        const matched = items.find(i => i.id === choice.id)
        if (matched) {
          ending = {
            id: matched.id,
            hint: matched.path.item,
            pack: matched.pack || 'core',
            kind: 'custom',
            custom: true,
            ...(matched.author ? {author: matched.author} : {}),
            ...matched.path.ending
          }
        }
      }
      return {...snapshot, ending, source: moves[6]}
    }
    if (step < 2) {
      items.push({
        path: choice,
        id: event.id + '-' + moves[step],
        kept: null,
        pack: event._pack || 'core',
        custom: !!event._custom,
        author: event.author || ''
      })
    }
    if (step === 2 || step === 3) items[step - 2].kept = moves[step] === 0
    stats = apply(stats, choice.effect)
  }
}
