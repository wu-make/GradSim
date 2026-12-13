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

function evalDefense(stats, score) {
  if (score >= 5) {
    return {
      grade: 'excellent',
      title: '毕业答辩 · 优秀毕业',
      badge: '优秀毕业',
      rewardText: '优秀论文奖学金：存款 +1、成果 +1',
      bonus: {cash: 1, work: 1},
      text: '评委翻完你的附录和实验记录，没问刁钻问题，还顺手夸了一句材料扎实。离校前你拿到了奖学金，也该决定怎么迈进职场了。'
    }
  }
  if (score === 3) {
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

function evalPerformance(stats, bonusCount, record) {
  const output = stats.work >= 10 || stats.social >= 11 || bonusCount >= 2
  const sustainable = record.sleep === 0 && stats.energy >= 2 && record.promises === 0
  if (output && sustainable && (bonusCount > 0 || record.interview)) {
    return {
      grade: 'S',
      title: '年终绩效 · S 级超出预期',
      badge: '绩效 S',
      rewardText: '高绩效激励：存款 +1、成果 +1',
      bonus: {cash: 1, work: 1},
      text: '年度复盘会上，你经手的几件事都稳稳落地，老板破天荒给了 S 档。趁离过年还有两周，你打算重点补强哪一块？'
    }
  }
  if ((bonusCount >= 1 || stats.work >= 8 || stats.social >= 9) && record.sleep < 3 && record.promises < 2) {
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

export const memories = [
  {id:'notes', name:'批满红字的初稿', text:'答辩前多 1 点成果', key:'work'},
  {id:'rest', name:'没设闹钟的周末', text:'答辩前补 2 点精力', key:'energy'},
  {id:'mate', name:'同门的备用钥匙', text:'答辩前多 1 点人缘，少欠一次人情', key:'social'},
  {id:'fund', name:'压箱底的餐券', text:'答辩前多 2 点存款', key:'cash'}
]
export function advisor(data,seed,custom=null) {
  const teacher=data.mentors[hash32('mentor:'+seed)%data.mentors.length]
  if(teacher.key!=='tools')return teacher
  const arcs=pickArcs(data,seed,3,custom)
  const possible=data.office.some(o=>o.bonus&&arcs.some(a=>o.bonus.needs.slice(0,-2)===a.id))
  return possible?teacher:{...teacher,key:'team',goal:1,tip:'至少让同门接手一件旧物'}
}
export function memoryOf(g) {
  if (g.ending.kind==='pair'||g.record.team) return memories[2]
  const stat=g.ending.stat||Object.keys(g.items[g.source]?.path.requires||{})[0]
  return memories.find(m=>m.key===stat)||memories[0]
}
export function profile(g) {
  const r=g.record
  const entries=[
    [r.late>=2,'凌晨四点的常驻嘉宾','你见过凌晨四点的校园，也见过保安吃第二顿早饭。','cup'],
    [r.team>=2&&r.promises,'永久售后','你毕业了，群里那句「在吗」还没毕业。','chat'],
    [g.ending.kind==='pair','冷门联想冠军','别人看见两件杂物，你看见一门新专业。','studio'],
    [g.bonusCount>=2,'工位考古学家','你的抽屉，解决了公司预算里最贵的两个问题。','bag'],
    [r.team>=2,'师门路由器','你把每个人都接上了线，顺手给自己松了绑。','openpr'],
    [g.stats.energy>=7,'准点消失的传说','电梯六点准时到。楼里有人怀疑你认识它。','kite'],
    [g.stats.cash>=8,'人间小金库','最大的底气，是开会时心里能算出不上班还能活几个月。','money'],
    [g.stats.social>g.stats.work,'走廊外交官','半小时没开完的会，你在饮水机旁用两句话谈妥了。','chat'],
    [g.stats.work>=10,'附录收藏家','每次你说「简单补充」，打印店老板就开始进纸。','quote'],
    [true,'留白艺术家','你把周末留了下来。现在，轮到生活交作业了。','hair']
  ]
  const [,name,quote,iconId]=entries.find(x=>x[0])
  return {name,quote,iconId,counts:[['熬夜',r.late],['同门接手',r.team],['旧物救场',g.bonusCount],['保留旧物',g.items.filter(i=>i.kept).length]]}
}

function defenseQuestion(step,items,stats,record,mentor) {
  const kept=items.filter(i=>i.kept)
  const sample=kept[0]?.path.item
  const answer=(label,condition,proof,effect,extra={})=>({
    label, effect, points:condition?2:1,
    note:(condition?'有依据 +2':'暂缺依据 +1')+' · '+proof,...extra
  })
  const safe=(label,effect)=>({label,effect,points:1,note:'稳妥作答 +1'})
  if(step===6)return {
    title:'毕业答辩 · 你做了什么？',
    text:'投影仪罢工。主席把遥控器递给你，说：「不用翻页。拿一件东西，说清你的贡献。」',
    choices:[
      answer(sample?'拿出「'+sample+'」，从第一版讲起':'凭记忆还原第一版',kept.length>0&&stats.work>=5,'有旧物且成果 ≥ 5',{energy:-1,work:1}),
      answer('让同门复述接手后改过的地方',record.team>0,'同门接手过旧物',{social:1}),
      safe('用白板画出自己的工作范围',{energy:2})
    ]}
  if(step===7)return {
    title:'追问 · 换个人还能做出来吗？',
    text:record.team?'门口的同门举起了手。评委笑了：「他可以作证，也可以拆台。」':'后排老师翻出你的第一版材料。「如果你明天毕业，谁能接手？」',
    choices:[
      answer('展示同门独立完成的那一页',stats.social>=6,'人缘 ≥ 6',{social:-1,energy:1},{settle:true}),
      answer('不看笔记，现场推演一遍',stats.energy>=3,'精力 ≥ 3',{energy:-2,work:1}),
      safe('坦白还没验证的部分，约一次公开演示',{social:2})
    ]}
  return {
    title:'最后一问 · 还有什么没写？',
    text:'主席合上论文。「如果多给你一个月，你最想删掉哪一句？」'+(record.mentorOK?mentor.name+'朝你点了点头。':'导师低头喝水，把最后一分钟留给了你。'),
    choices:[
      answer('拿导师批注，收窄最冒险的结论',record.mentorOK,'完成导师约定',{energy:1,social:1}),
      answer('圈出证据最少的段落，当场删掉',stats.work>=7&&stats.energy>0,'成果 ≥ 7 且还有精力',{work:-1,energy:2}),
      safe('先保留争议，把不同意见记进致谢',{cash:1,social:1})
    ]}
}

// Keep a stable meaning for each answer even when its keyboard position changes.
function orderChoices(choices,seed,step) {
  const ordered=draw(choices.map((c,i)=>({...c,id:String(i)})),seed+'#position'+step,choices.length)
  return ordered.map(({id,...c})=>({...c,slot:id}))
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
  const stageNames = getStages(mode)
  const finalStep = stageNames.length-1
  if(moves.length>stageNames.length)throw new Error('选择数超过总回合')
  const officeStart=isQuick?4:10
  const mentor=advisor(data,seed,custom)
  const memory=!isQuick&&!custom?memories.find(m=>m.id===opts.memory):null
  const record={late:0,sleep:0,team:0,promises:0,points:0,mentorOK:false,interview:false}
  const reorder=!isQuick&&!custom&&!data.presets?.[seed]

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
      : (step <= 8 ? 1 : step < finalStep ? 2 : 3)

    if (step < arcCount) {
      const arc=arcs[step]
      event={...arc, choices:arc.choices.map((c,index)=>({...c,pathId:arc.id+'-'+index}))}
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
            label: path.follow.keep, keep:true,
            effect: {energy: -1, work: 1},
            note: hasOfficeHook ? '保留旧物 · 有机会触发职场彩蛋' : '保留旧物 · 解锁后续来信资格'
          },
          {
            label: path.follow.drop,
            effect: {energy: 2, cash: 1},
            note: '放下旧物 · 放弃该线来信'
          },
          ...(!isQuick?[{
            label:'和同门一起完成，交给对方接手',effect:{social:1},keep:true,shared:true,
            note:'保留来信 · 欠 1 次人情，面试或入职后可还'
          }]:[])
        ]
      }
    } else if (!isQuick && step>=6 && step<=8) {
      if(step===6){
        if(memory){
          stats=apply(stats,{[memory.key]:['cash','energy'].includes(memory.key)?2:1})
          if(memory.id==='mate') record.promises=Math.max(0,record.promises-1)
          lastEcho+=' · 回忆生效「'+memory.name+'」'
        }
        const criteria={...stats,solo:items.filter(i=>i.kept&&!i.shared).length,team:record.team,tools:items.filter(i=>i.kept&&bonusLookup.has(i.id)).length}
        record.mentorOK=criteria[mentor.key]>=mentor.goal
        if(record.mentorOK) stats=apply(stats,mentor.reward)
      }
      event=defenseQuestion(step,items,stats,record,mentor)
      event.milestone='答辩 '+(step-5)+'/3'
      if(step===6 && record.mentorOK) event.milestoneReward=mentor.name+' · '+mentor.reply+' '+describeDeltas(base,apply(base,mentor.reward))
      const dropped=items.find(i=>!i.kept)
      if(step===6 && hasHamster && dropped)event.choices.push({
        label:'从纸箱翻出「'+dropped.path.item+'」补充说明',effect:{work:1},points:2,recoverId:dropped.id,
        note:'仓鼠症 · 找回旧物，答辩 +2', special:true})
    } else if (!isQuick && step===9){
      defense=evalDefense(stats,record.points)
      stats=apply(stats,defense.bonus)
      const solid=record.points>=5
      const referral=stats.social>=7
      const ready=stats.energy>=3
      const pitch=(label,ok,req,effect,extra={})=>({label,interview:ok,note:req+(ok?' · 面试出彩':' · 正常录用'),effect,...extra})
      event={
        title:'终面 · 明天就能上手吗？',
        text:'答辩拿了 '+record.points+' 分。面试官在你的简历上画了一个圈。「说说看，入职第一周你打算怎么过？」',
        milestone:defense.badge, milestoneReward:defense.rewardText,
        choices:[
          pitch('认领积压最久的项目',solid,'答辩 ≥ 5 分',{work:2,energy:-1}),
          pitch('请老同门带我认人，再帮他做一次交接',referral,'人缘 ≥ 7',{social:1,cash:1},{settle:true}),
          pitch('安排一次试跑，留一天修正',ready,'精力 ≥ 3',{energy:2})
        ]}
    } else if (step >= officeStart && step < finalStep-(isQuick?0:1)) {
      if (!office) office = pickOffice(data, seed, officeCount, items, custom)
      const idx = step-officeStart
      event = office[idx]
      const extra = event.bonus
      if (extra && items.some(i => i.kept && i.id === extra.needs)) {
        event = {...event,choices:[...event.choices,{
          ...extra,note:'★ 用上「'+itemOf(data,extra.needs)+'」',bonusItemId:extra.needs,special:true
        }]}
      }
      if(!isQuick&&record.promises>0&&idx===1){
        event={...event, text:event.text+' 同门也来催你兑现承诺。',choices:[...event.choices,{
          label:'先带同门走完交接，把值班表交出去',note:'还清所有人情 · 这次少做一件本职工作',effect:{work:-1,social:2},settleAll:true,special:true
        }]}
      }
    } else if (!isQuick && step === finalStep-1) {
      perf = evalPerformance(stats, bonusCount, record)
      perf.missed = [
        stats.energy<2?'精力还差 '+(2-stats.energy)+' 点':'',
        record.sleep?'还欠 '+record.sleep+' 晚觉':'',
        record.promises?'有 '+record.promises+' 次人情没还':'',
        stats.work<10&&stats.social<11&&bonusCount<2?'成果未到 10、人缘未到 11，旧物救场也不足两次':'',
        !bonusCount&&!record.interview?'终面和职场彩蛋都没加分':''
      ].filter(Boolean)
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

    if (reorder && step < finalStep && !event._custom && step !== finalStep-1) {
      const normal=event.choices.filter(c=>!c.special)
      event={...event,choices:[...orderChoices(normal,seed,step),...event.choices.filter(c=>c.special)]}
    }
    const activePairs = data.pairs.filter(p => p.needs.every(id => items.some(i => i.kept && i.id === id)))
    const snapshot = {
      step,
      totalSteps: finalStep + 1,
      stageName: stageNames[step], record, mentor, memory,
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
    const key=event.id || (event.from?'follow:'+items[step-arcCount].id:'step:'+step)
    const action=choice.id || choice.pathId || choice.bonusItemId || choice.recoverId || (choice.settleAll?'return':choice.slot??String(moves[step]))
    history.push({stage: stageNames[step], title: event.title, label: choice.label,points:choice.points,key,action})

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
        id: choice.pathId,
        kept: null,
        pack: event._pack || 'core',
        custom: !!event._custom,
        author: event.author || ''
      })
    } else if (step < arcCount * 2) {
      items[step - arcCount].kept = !!choice.keep
      items[step - arcCount].shared = !!choice.shared
      if(choice.shared){record.team++;record.promises++}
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
    if(choice.points) {
      record.points+=choice.points
      echoParts.push('答辩 +'+choice.points+' · 累计 '+record.points+'/6')
    }
    if(choice.interview!==undefined){
      record.interview=choice.interview
      echoParts.push(choice.interview?'终面出彩':'正常录用')
    }
    if(choice.shared)echoParts.push('同门接手 · 人情 +1')
    if((choice.settle||choice.settleAll)&&record.promises){
      record.promises=choice.settleAll?0:record.promises-1
      echoParts.push('兑现承诺')
    }
    if(overwork){
      record.late++
      record.sleep++
    }else if(choice.effect?.energy>0&&record.sleep>0){
      record.sleep--
      echoParts.push('补回一晚睡眠')
    }
    if (choice.item) echoParts.push(`获得旧物「${choice.item}」`)
    else if (choice.recoverId) echoParts.push(`找回旧物「${items.find(i => i.id === choice.recoverId)?.path.item}」`)
    else if (choice.bonusItemId) echoParts.push(`触发旧物回馈「${itemOf(data, choice.bonusItemId)}」`)

    if (overwork) echoParts.push('透支一晚')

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
