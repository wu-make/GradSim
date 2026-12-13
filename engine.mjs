import {labels, base, getStages} from './schema.mjs'

export {labels, base, getStages}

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

export function reqOf(path, mode = 'full', hasTailor = false) {
  const [stat, rawMin] = Object.entries(path.requires)[0]
  const modeBump = mode === 'full' ? (stat === 'work' ? 3 : stat === 'energy' ? 1 : 2) : 0
  const min = Math.max(1, rawMin + modeBump - (hasTailor ? 1 : 0))
  return {stat, min}
}

export function ordinaryTargets(data, mode = 'full') {
  const out = {}
  for (const o of data.ordinary) {
    if (!o.stat) continue
    out[o.stat] = o.min + (mode === 'full' ? (o.stat === 'work' ? 2 : 1) : 0)
  }
  return out
}

export function normal(data, stats, mode = 'full') {
  const bump = stat => (mode === 'full' ? (stat === 'work' ? 2 : 1) : 0)
  return data.ordinary
    .filter(o => !o.stat || stats[o.stat] >= o.min + bump(o.stat))
    .sort((a, b) => (stats[b.stat] || 0) - (stats[a.stat] || 0))[0]
}

export function pickArcs(data, seed, count = 2, custom = null) {
  const picked = []
  const used = new Set()
  if (custom?.kind === 'arc') {
    picked.push(custom)
    used.add(custom.id)
  } else {
    const preset = data.presets?.[seed]
    if (preset?.arcs?.length) {
      for (const id of preset.arcs) {
        const a = data.arcs.find(x => x.id === id)
        if (a && !used.has(a.id) && picked.length < count) {
          picked.push(a)
          used.add(a.id)
        }
      }
    }
  }
  if (picked.length < count) {
    const rest = draw(data.arcs.filter(a => !used.has(a.id)), seed + 'a', count - picked.length)
    picked.push(...rest)
  }
  return picked
}

export function pickOffice(data, seed, count = 2, items = [], custom = null) {
  const picked = []
  const used = new Set()
  const keptIds = new Set(items.filter(i => i.kept).map(i => i.id))

  if (custom?.kind === 'office') {
    picked.push(custom)
    used.add(custom.id)
  } else {
    const preset = data.presets?.[seed]
    if (preset?.office?.length) {
      for (const id of preset.office) {
        const o = data.office.find(x => x.id === id)
        if (o && !used.has(o.id) && picked.length < count) {
          picked.push(o)
          used.add(o.id)
        }
      }
    }
  }

  if (picked.length < count) {
    const matched = data.office.filter(o => !used.has(o.id) && o.bonus && keptIds.has(o.bonus.needs))
    const takeBonus = Math.min(matched.length, count - picked.length, count >= 3 ? 2 : 1)
    if (takeBonus > 0) {
      for (const o of draw(matched, seed + 'bm', takeBonus)) {
        picked.push(o)
        used.add(o.id)
      }
    }
  }
  if (picked.length < count) {
    const rest = draw(data.office.filter(o => !used.has(o.id)), seed + 'b', count - picked.length)
    picked.push(...rest)
  }
  return picked
}

export function huntSeed(data, ending, mode = 'full') {
  const arcCount = mode === 'quick' ? 2 : 3
  const wanted = (ending.needs || [ending.id]).map(id => id.slice(0, -2))
  for (const [code, preset] of Object.entries(data.presets || {})) {
    if (preset.arcs && wanted.every(id => preset.arcs.includes(id))) {
      const picked = pickArcs(data, code, arcCount)
      if (wanted.every(id => picked.some(a => a.id === id))) return code
    }
  }
  for (let i = 0; i < 6000; i++) {
    const candidate = 'FIND' + i.toString(36).toUpperCase()
    const arcs = draw(data.arcs, candidate + 'a', arcCount)
    if (wanted.every(id => arcs.some(a => a.id === id))) return candidate
  }
  throw new Error('未找到对应故事')
}

function evalDefense(stats, items) {
  const keptCount = items.filter(i => i.kept).length
  if (stats.work >= 4 && keptCount >= 2) {
    return {
      grade: 'excellent',
      title: '毕业答辩 · 优秀毕业',
      badge: '优秀毕业',
      rewardText: '优秀论文奖学金：存款 +1、成果 +1',
      bonus: {cash: 1, work: 1},
      text: '评委翻完你的附录和实验记录，没问刁钻问题，还顺手夸了一句材料扎实。离校前你拿到了奖学金，也该决定怎么迈进职场了。'
    }
  }
  if (stats.energy === 0 || stats.work <= 1) {
    return {
      grade: 'tight',
      title: '毕业答辩 · 惊险压线',
      badge: '惊险压线',
      rewardText: '劫后余生回血：精力 +2',
      bonus: {energy: 2},
      text: '答辩主席盯着你的目录沉默了十秒，最后说「格式挺工整的」。走出教室那一刻你长舒一口气，连睡两天把元气补回来不少。'
    }
  }
  return {
    grade: 'pass',
    title: '毕业答辩 · 顺利过关',
    badge: '顺利过关',
    rewardText: '顺利拿证回血：精力 +1',
    bonus: {energy: 1},
    text: '修改意见写满一页，但没有硬伤。交完终稿那天太阳很好，你收拾好工位准备去下一站。'
  }
}

function evalPerformance(stats, bonusCount) {
  if (bonusCount >= 2 || stats.work >= 10) {
    return {
      grade: 'S',
      title: '年终绩效 · S 级超出预期',
      badge: '绩效 S',
      rewardText: '高绩效激励：存款 +1、成果 +1',
      bonus: {cash: 1, work: 1},
      text: '年度复盘会上，你经手的几件事都稳稳落地，老板破天荒给了 S 档。趁离过年还有两周，你打算重点补强哪一块？'
    }
  }
  if (bonusCount >= 1 || stats.work >= 7 || stats.social >= 8) {
    return {
      grade: 'A',
      title: '年终绩效 · A 级稳步推进',
      badge: '绩效 A',
      rewardText: '年终奖金到账：存款 +1',
      bonus: {cash: 1},
      text: '一年下来不算惊天动地，但该兜底的都兜住了，年终奖准时到账。年底还有最后一次发力机会，你想往哪个方向靠？'
    }
  }
  return {
    grade: 'B',
    title: '年终绩效 · B 级准点下班',
    badge: '绩效 B',
    rewardText: '准点下班红利：精力 +1',
    bonus: {energy: 1},
    text: '没卷进加班榜，但也没出过岔子，下班后的时间全归你自己。趁着年底收尾，你打算给自己加点什么筹码？'
  }
}

function stepEffect(stats, effect) {
  const overwork = stats.energy === 0 && (effect.energy || 0) < 0
  const combined = {...effect}
  if (overwork) combined.cash = (combined.cash || 0) - 1
  return {combined, overwork}
}

export function run(data, seed, talentOrList, moves, options = {}) {
  const opts = options && options.kind ? {mode: 'quick', custom: options} : (options || {})
  const mode = opts.mode === 'quick' ? 'quick' : 'full'
  const custom = opts.custom || null
  const isQuick = mode === 'quick'

  const talentList = Array.isArray(talentOrList) ? talentOrList.filter(Boolean) : [talentOrList].filter(Boolean)
  const talentIds = new Set(talentList.map(t => t.id))
  const hasEspresso = talentIds.has('espresso')
  const hasHamster = talentIds.has('hamster')
  const hasTailor = talentIds.has('tailor')

  const arcCount = isQuick ? 2 : 3
  const officeCount = isQuick ? 2 : 3
  const finalStep = isQuick ? 6 : 11
  const stageNames = getStages(mode)

  const arcs = pickArcs(data, seed, arcCount, custom)
  const album = book(data)
  const bonusLookup = new Set(data.office.filter(o => o.bonus).map(o => o.bonus.needs))

  let stats = {...base}
  for (const t of talentList) stats = apply(stats, t.effect)
  let prevStats = {...stats}
  let lastEcho = ''
  let espressoUsed = false
  let bonusCount = 0
  let defense = null
  let perf = null
  const usedBonusIds = new Set()
  const history = [], items = []
  let office = null

  function describeDeltas(before, after) {
    return Object.keys(labels)
      .map(k => {
        const d = after[k] - before[k]
        return d ? `${labels[k]} ${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''
      })
      .filter(Boolean)
      .join(' · ')
  }

  for (let step = 0; step <= finalStep; step++) {
    let event
    const act = isQuick
      ? (step < 4 ? 1 : step < 6 ? 2 : 3)
      : (step <= 6 ? 1 : step <= 10 ? 2 : 3)

    if (step < arcCount) {
      event = arcs[step]
    } else if (step < arcCount * 2) {
      const item = items[step - arcCount]
      const path = item.path
      const hasOfficeHook = bonusLookup.has(item.id)
      event = {
        ...path.follow,
        from: path.item,
        _pack: item.pack,
        _custom: item.custom,
        author: item.author,
        choices: [
          {
            label: path.follow.keep,
            effect: {energy: -1, work: 1},
            note: hasOfficeHook ? '保留旧物 · 解锁职场彩蛋与后续来信' : '保留旧物 · 解锁后续来信资格'
          },
          {
            label: path.follow.drop,
            effect: {energy: 2, cash: 1},
            note: '放下旧物 · 立刻回血赚钱，放弃该线来信'
          }
        ]
      }
    } else if (!isQuick && step === 6) {
      defense = evalDefense(stats, items)
      const before = {...stats}
      stats = apply(stats, defense.bonus)
      const dropped = items.find(i => i.kept === false)
      const choices = [
        {label: '冲刺校招核心岗，带着答辩底气入职', effect: {work: 1, cash: 1}, note: '同时拉升成果与存款，适合冲成果/存款线'},
        {label: '拿师门内推，提前结识职场前辈', effect: {social: 2}, note: '人缘大幅提升，助力高门槛人缘来信'},
        {label: '去毕业旅行一周，把缺的觉全补回来', effect: {energy: 3}, note: '满血入职，避免职场连环过劳'}
      ]
      if (hasHamster && dropped) {
        choices.push({
          label: `收拾工位时，把「${dropped.path.item}」偷偷塞回包里`,
          effect: {work: 1},
          note: '★ 稀有天赋「仓鼠症」· 重新找回该旧物与来信资格',
          recoverId: dropped.id,
          special: true
        })
      }
      event = {
        title: defense.title,
        text: defense.text,
        milestone: defense.badge,
        milestoneReward: defense.rewardText,
        choices
      }
      if (!lastEcho) lastEcho = `毕业答辩：${defense.badge}（${describeDeltas(before, stats)}）`
    } else if ((isQuick && step < 6) || (!isQuick && step >= 7 && step <= 9)) {
      if (!office) office = pickOffice(data, seed, officeCount, items, custom)
      const idx = isQuick ? step - 4 : step - 7
      event = office[idx]
      const extra = event.bonus
      if (extra && items.some(i => i.kept && i.id === extra.needs)) {
        event = {
          ...event,
          choices: [
            ...event.choices,
            {
              ...extra,
              note: '★ 旧物回馈 · 用上了「' + itemOf(data, extra.needs) + '」（无负收益高回报）',
              bonusItemId: extra.needs,
              special: true
            }
          ]
        }
      }
    } else if (!isQuick && step === 10) {
      perf = evalPerformance(stats, bonusCount)
      const before = {...stats}
      stats = apply(stats, perf.bonus)
      const rawSprint = [
        {label: '接下年终攻坚单，把成果做扎实', effect: {work: 2}, fallbackNote: '冲刺成果来信与成果巅峰结局'},
        {label: '把年终奖存进定期，留足冷静金', effect: {cash: 2}, fallbackNote: '冲刺存款来信与离职冷静金结局'},
        {label: '请合作团队喝一轮下午茶，打通关系', effect: {social: 2}, fallbackNote: '冲刺人缘来信与人脉巅峰结局'},
        {label: '把积攒的年假一口气休完，满血过年', effect: {energy: 3}, fallbackNote: '冲刺精力来信与下班自由结局'}
      ]
      const choices = rawSprint.map(c => {
        const after = apply(stats, c.effect)
        const unlockedNow = items
          .filter(i => i.kept)
          .filter(i => {
            const {stat, min} = reqOf(i.path, mode, hasTailor)
            return stats[stat] < min && after[stat] >= min
          })
          .map(i => i.path.item)
        return {
          label: c.label,
          effect: c.effect,
          note: unlockedNow.length ? `★ 选后立刻达标「${unlockedNow.join(' / ')}」来信！` : c.fallbackNote,
          special: unlockedNow.length > 0
        }
      })
      event = {
        title: perf.title,
        text: perf.text,
        milestone: perf.badge,
        milestoneReward: perf.rewardText,
        choices
      }
      if (!lastEcho) lastEcho = `年终绩效：${perf.badge}（${describeDeltas(before, stats)}）`
    } else {
      const fallback = normal(data, stats, mode)
      const choices = items.map(({path, id, kept, custom: isCustom}) => {
        const {stat, min} = reqOf(path, mode, hasTailor)
        return {
          id,
          label: path.letter,
          note: (isCustom ? '★ 整活 · ' : '') + path.item + ' · ' + labels[stat] + ' ≥ ' + min,
          reason: !kept ? '已放下' : stats[stat] < min ? '还差 ' + (min - stats[stat]) : '',
          custom: isCustom
        }
      })
      const ordTag = fallback.stat ? `${labels[fallback.stat]}巅峰结局` : '普通生活结局'
      choices.push({
        id: fallback.stat || 'simple',
        label: '关掉消息，过自己的日子',
        note: '当前属性触发：' + ordTag
      })
      const pairsHit = data.pairs.filter(p => p.needs.every(id => items.some(i => i.kept && i.id === id)))
      for (const pair of pairsHit) {
        choices.push({
          id: pair.id,
          label: pair.letter,
          note: '★ 双线共鸣 · 两件旧物拼成了隐藏来信',
          special: true,
          isPair: true
        })
      }
      const blocked = !pairsHit.length && choices.slice(0, items.length).every(c => c.reason)
      event = {
        title: '旧物来信',
        text: blocked
          ? '旧群亮了好几次。你暂时无法赴约，可以选择自己的生活，也可以回到前几步改写经历。'
          : (isQuick ? '毕业一年，旧群又亮了。' : '毕业三年，旧群又亮了。') + '你只有一个空闲的周末，打算回应哪件事？',
        choices
      }
    }

    const activePairs = data.pairs.filter(p => p.needs.every(id => items.some(i => i.kept && i.id === id)))
    const snapshot = {
      step,
      totalSteps: finalStep + 1,
      stageName: stageNames[step],
      mode,
      act,
      stats,
      prevStats,
      lastEcho,
      items,
      bonusLookup,
      usedBonusIds,
      activePairs,
      defense,
      perf,
      bonusCount,
      espressoUsed,
      hasTailor,
      ordinaryTarget: ordinaryTargets(data, mode),
      event,
      history
    }
    if (step === moves.length) return snapshot

    const choice = event.choices[moves[step]]
    if (!choice || choice.reason) throw new Error('无效选项')
    history.push({stage: stageNames[step], title: event.title, label: choice.label})

    if (step === finalStep) {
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
      return {...snapshot, ending, source: moves[step], sourceChoice: choice}
    }

    if (step < arcCount) {
      items.push({
        path: choice,
        id: event.id + '-' + moves[step],
        kept: null,
        pack: event._pack || 'core',
        custom: !!event._custom,
        author: event.author || ''
      })
    } else if (step < arcCount * 2) {
      items[step - arcCount].kept = moves[step] === 0
    } else if (choice.recoverId) {
      const recovered = items.find(i => i.id === choice.recoverId)
      if (recovered) recovered.kept = true
    }

    if (choice.bonusItemId) {
      bonusCount++
      usedBonusIds.add(choice.bonusItemId)
    }

    const beforeChoice = {...stats}
    const {combined, overwork} = stepEffect(stats, choice.effect || {})
    stats = apply(stats, combined)
    const echoParts = []
    if (choice.item) echoParts.push(`获得旧物「${choice.item}」`)
    else if (choice.recoverId) echoParts.push(`找回旧物「${items.find(i => i.id === choice.recoverId)?.path.item}」`)
    else if (choice.bonusItemId) echoParts.push(`触发旧物回馈「${itemOf(data, choice.bonusItemId)}」`)

    if (overwork) echoParts.push('过劳透支：买夜宵咖啡 存款 −1')

    if (stats.energy === 0 && hasEspresso && !espressoUsed) {
      espressoUsed = true
      stats = {...stats, energy: 3, cash: Math.max(0, stats.cash - 1)}
      echoParts.push('触发「咖啡续命」：精力拉回 3（存款 −1）')
    }

    const deltaStr = describeDeltas(beforeChoice, stats)
    if (deltaStr) echoParts.push(deltaStr)
    prevStats = beforeChoice
    lastEcho = echoParts.join(' · ')
  }
}
