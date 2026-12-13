import {advisor, huntSeed, pickArcs, run} from './engine.mjs'
import {getStages} from './schema.mjs'

export function opening(data, seed, mode) {
  const arcs = pickArcs(data, seed, mode === 'quick' ? 2 : 3).map(a => a.id)
  const pair = data.pairs.some(p => p.needs.every(id => arcs.includes(id.slice(0, -2))))
  return {seed, arcs, pair, teacher: mode === 'quick' ? '' : advisor(data, seed).id}
}

// History only chooses a seed. The game itself never consults local progress.
export function chooseStart(data, mode, log, fresh) {
  const guarantee = data.pairs.length && log.dry >= 3
  const candidates = []
  for (let i = 0; i < (guarantee ? 240 : 5) && candidates.length < 5; i++) {
    const start = opening(data, fresh(), mode)
    if (guarantee && !start.pair) continue
    const score = start.arcs.reduce((sum, id) => sum + (!log.seen.includes(id) ? 20 : 0)
      - log.recent.reduce((n, list, j) => n + (list.includes(id) ? 3 - j : 0), 0), 0)
      - (start.teacher && start.teacher === log.teacher ? 1 : 0)
    candidates.push({...start, score})
  }
  return candidates.sort((a,b) => b.score - a.score)[0]?.seed ?? huntSeed(data, data.pairs[0], mode)
}

export function markFinished(log, start) {
  log.seen = [...new Set([...log.seen, ...start.arcs])]
  log.recent = [start.arcs, ...log.recent].slice(0, 3)
  if (start.teacher) log.teacher = start.teacher
  log.dry = start.pair ? 0 : Math.min(3, log.dry + 1)
}

// Reconstruct from decisions, never trust transmitted stats or rewards.
export function readRelay(hash, version, data, seed, mode) {
  if (!hash.startsWith('#relay=') || hash.length > 200) return null
  const [v, ids, token, path, cuts, ...tail] = hash.slice(7).split('~')
  if (tail.length || v !== version || !ids || !path || !/^[0-6]+$/.test(path)
      || path.length >= getStages(mode).length || !cuts || !/^[1-9]\d?(,[1-9]\d?)*$/.test(cuts)) return null
  const cards = ids.split(',').map(id => data.talents.find(t => t.id === id))
  if (!cards.every(Boolean) || cards.length > 2 || new Set(cards).size !== cards.length) return null
  const turns = cuts.split(',').map(Number)
  if (turns.at(-1) !== path.length || turns.some((n,i) => i && n <= turns[i-1])) return null
  try {
    const moves = Array.from(path, Number)
    const game = run(data, seed, cards, moves, {mode, memory:token})
    if (game.ending || (game.memory?.id || '-') !== token) return null
    return {cards, moves, turns, game}
  } catch { return null }
}

// A tip must survive a real replay. A different office question or a shuffled
// button with a different meaning does not count as "one change".
export function turningPoint(g, moves, lower, replay, found) {
  const available = g.event.choices.filter(c => !c.reason).map(c => c.id)
  let best = null
  for (let i = moves.length - 2; i >= lower; i--) {
    const before = replay(moves.slice(0, i))
    for (const [j, choice] of before.event.choices.entries()) {
      if (j === moves[i] || choice.reason) continue
      const test = moves.slice(0, -1)
      test[i] = j
      let next
      try { next = replay(test) } catch { continue }
      if (next.history.slice(i+1).some((h,k) => {
        const old = g.history[i+1+k]
        return old.action !== h.action || old.key !== h.key
      })) continue
      for (const c of next.event.choices) {
        if (c.reason || (!c.isPair && !next.items.some(item=>item.id===c.id)) ||
            available.includes(c.id) || found.includes(c.id)) continue
        if (c.isPair || !best) best = {i, j, test, label:choice.label, pair:!!c.isPair, letter:c.label}
        if (best.pair) return best
      }
    }
  }
  return best
}
