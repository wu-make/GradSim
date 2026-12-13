import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {labels, RARE_TALENTS, mergeCatalog, validateCustomEvent, encodeCustom, decodeCustom} from './schema.mjs'
import {draw, run, book, huntSeed, pickArcs, reqOf} from './engine.mjs'
import {STUDIO_EXAMPLES} from './studio.mjs'
import {plays,episode} from './episodes.mjs'
import {earnedStamps,secrets} from './secrets.mjs'
import {chats,chatScene,chatReply} from './scenes.mjs'
import {chooseStart,opening,markFinished,readRelay,turningPoint} from './journeys.mjs'

const manifest = JSON.parse(readFileSync(new URL('packs/index.json', import.meta.url), 'utf8'))
const packsMap = {}
for (const entry of manifest.packs) {
  assert.match(entry.id, /^[a-z][a-z0-9_-]*$/, '无效包 ID: ' + entry.id)
  packsMap[entry.id] = JSON.parse(readFileSync(new URL('packs/' + entry.file, import.meta.url), 'utf8'))
  assert.equal(packsMap[entry.id].id, entry.id, '包文件 ID 不一致: ' + entry.file)
}
assert(packsMap.core, '缺少基础包 packs/core.json')

const ids = new Set()
const stamped = new Set()
function unique(id) {
  assert.match(id, /^[a-z][a-z0-9_-]*$/, '非法 ID ' + id)
  assert(!ids.has(id), '重复 ID ' + id)
  ids.add(id)
}
function checkText(...values) {
  for (const s of values) assert(typeof s === 'string' && s.trim(), '缺少文案')
}
function checkAuthor(obj) {
  if (obj.author !== undefined) {
    assert(typeof obj.author === 'string' && obj.author.trim() && obj.author.trim().length <= 24, 'author 字段无效: ' + obj.id)
  }
}
function stats(effect, min = -3, max = 3) {
  assert(effect && Object.keys(effect).length, '缺少属性变化')
  for (const [k, v] of Object.entries(effect)) {
    assert(Object.hasOwn(labels, k) && Number.isInteger(v) && v !== 0 && v >= min && v <= max, '属性错误 ' + k + ' ' + v)
  }
}

const optionalIds = manifest.packs.filter(p => !p.required).map(p => p.id)
const fullData = mergeCatalog(manifest, packsMap, optionalIds)
const fullWithRare = mergeCatalog(manifest, packsMap, optionalIds, RARE_TALENTS.map(t => t.id))

const sideTitles=new Set()
for(const key of Object.keys(plays)){
  const outcomes=new Set()
  for(let i=0;i<81;i++){
    const choices=Array.from(i.toString(3).padStart(4,'0'),Number)
    const g=episode(key,choices)
    assert.equal(g.log.length,4)
    checkText(...g.ending)
    assert(episode(key,choices.slice(0,1),'测试旧物').question.includes('测试旧物'))
    outcomes.add(g.index)
    sideTitles.add(g.ending[0])
  }
  assert.equal(outcomes.size,4)
}
assert.equal(sideTitles.size,Object.keys(plays).length*4)
assert.throws(()=>episode('tutor',[3]))
assert.throws(()=>episode('missing',[]))
for(const mentor of fullData.mentors){
  checkText(mentor.name,mentor.style,mentor.tip,mentor.quote,mentor.reply)
  stats(mentor.reward)
  assert(['tools','solo','team','work','social','energy'].includes(mentor.key))
}
assert.equal(new Set(fullData.mentors.map(m=>m.id)).size,fullData.mentors.length)

for (const t of fullData.talents) {
  unique(t.id)
  checkText(t.name, t.text)
  stats(t.effect)
}
for (const e of [...fullData.arcs, ...fullData.office]) {
  unique(e.id)
  checkAuthor(e)
  checkText(e.title, e.text)
  const isArc = fullData.arcs.includes(e)
  assert.equal(e.choices.length, isArc ? 2 : 3, e.id)
  for (const c of e.choices) {
    checkText(c.label)
    stats(c.effect)
    if (!isArc) continue
    const {item, follow, letter, requires, ending} = c
    checkText(item, follow.title, follow.text, follow.keep, follow.drop, letter, ending.name, ending.story)
    stats(requires, 1, 12)
    assert.equal(Object.keys(requires).length, 1, e.id + ' requires 仅允许一项属性')
  }
}
assert.equal(fullData.ordinary.filter(c => c.stat === null).length, 1, '日常兜底结局必须恰好 1 个')
for (const c of fullData.ordinary) {
  checkText(c.name, c.story)
  if (c.stat !== null) stats({[c.stat]: c.min}, 1, 12)
}

const paths = new Set(fullData.arcs.flatMap(a => [a.id + '-0', a.id + '-1']))
for (const o of fullData.office) {
  if (!o.bonus) continue
  assert(paths.has(o.bonus.needs), '无效 bonus 依赖 ' + o.id + ' -> ' + o.bonus.needs)
  checkText(o.bonus.label)
  stats(o.bonus.effect)
}
for (const pair of fullData.pairs) {
  unique(pair.id)
  checkAuthor(pair)
  assert.equal(pair.needs.length, 2, pair.id)
  assert(pair.needs.every(id => paths.has(id)), '无效 pair 依赖 ' + pair.id)
  assert.notEqual(pair.needs[0].slice(0, -2), pair.needs[1].slice(0, -2), pair.id + ' 不能依赖同一条主线')
  checkText(pair.letter, pair.name, pair.story)
}

// Validate presets in both quick (7-step) and full (15-step) modes
for (const [code, preset] of Object.entries(manifest.presets || {})) {
  assert.match(code, /^[A-Z0-9]{1,12}$/, '无效预设局号 ' + code)
  const sub = mergeCatalog(manifest, packsMap, preset.packs.filter(p => p !== 'core'))
  assert.equal(preset.arcs.length, 2, code)
  assert.deepEqual(pickArcs(sub, code, 2).map(a => a.id), preset.arcs, '速通预设局号未命中 ' + code)
  assert.deepEqual(pickArcs(sub, code, 3).slice(0, 2).map(a => a.id), preset.arcs, '完整预设局号未命中 ' + code)
}

// Verify signature curated seeds in both modes
{
  const csData = mergeCatalog(manifest, packsMap, ['cs'])
  const gradTalent = draw(csData.talents, 'GRADt0', 3)[1]
  assert.equal(run(csData, 'GRAD', gradTalent, [0, 0, 0, 0, 0, 0, 0], {mode: 'quick'}).ending.id, 'review-0')
  assert.equal(run(csData, 'GRAD', gradTalent, [0, 0, 0, 0, 0, 0, 1], {mode: 'quick'}).ending.id, 'gpu-0')
  assert.equal(run(csData, 'GRAD', gradTalent, Array(15).fill(0), {mode: 'full'}).ending.id, 'review-0')

  const labTalent = draw(csData.talents, 'LABt0', 3)[0]
  assert.equal(run(csData, 'LAB', labTalent, [0, 0, 0, 0, 0, 0, 3], {mode: 'quick'}).ending.id, 'lost-cat')
  const labFull = run(csData, 'LAB', labTalent, Array(14).fill(0), {mode: 'full'})
  const pairIdx = labFull.event.choices.findIndex(c => c.id === 'lost-cat')
  assert(pairIdx >= 0, 'LAB 完整模式未出现双线来信')
  assert.equal(run(csData, 'LAB', labTalent, [...Array(14).fill(0), pairIdx], {mode: 'full'}).ending.id, 'lost-cat')

  const bioData = mergeCatalog(manifest, packsMap, ['biochem'])
  const cellTalent = draw(bioData.talents, 'CELLt0', 3)[0]
  assert.equal(run(bioData, 'CELL', cellTalent, [0, 0, 0, 0, 0, 0, 3], {mode: 'quick'}).ending.id, 'smart-cage')
  const cellFull = run(bioData, 'CELL', cellTalent, Array(14).fill(0), {mode: 'full'})
  assert(cellFull.event.choices.some(c => c.id === 'smart-cage'), 'CELL 完整模式未出现双线来信')

  const humData = mergeCatalog(manifest, packsMap, ['humanities'])
  const citeTalent = draw(humData.talents, 'CITEt0', 3)[0]
  assert.equal(run(humData, 'CITE', citeTalent, [0, 0, 0, 0, 0, 0, 3], {mode: 'quick'}).ending.id, 'truth-filter')
}

// Verify rare mechanic talents (espresso, hamster, tailor) & double-talent opening
{
  const espresso = RARE_TALENTS.find(t => t.id === 'espresso')
  const hamster = RARE_TALENTS.find(t => t.id === 'hamster')
  const tailor = RARE_TALENTS.find(t => t.id === 'tailor')

  // Espresso auto-revive when energy drops to 0
  const csData = mergeCatalog(manifest, packsMap, ['cs'], ['espresso', 'hamster', 'tailor'])
  let espressoSeen = false
  for (let i = 0; i < 7; i++) {
    const prefix = Array(i).fill(0)
    const snap = run(csData, 'GRAD', [espresso], prefix, {mode: 'full'})
    if (snap.espressoUsed) {
      espressoSeen = true
      assert(snap.stats.energy >= 2, '咖啡续命应拉回精力')
      break
    }
  }
  assert.equal(espressoSeen, true, '咖啡续命应在精力首次归零时触发')

  // Hamster recover dropped item at Graduation Defense (Step 6)
  const hamStep6 = run(csData, 'GRAD', [hamster], [0, 0, 0, 1, 0, 0], {mode: 'full'})
  assert.equal(hamStep6.event.choices.length, 4, '仓鼠症应在毕业答辩提供捡回旧物选项')
  const hamStep7 = run(csData, 'GRAD', [hamster], [0, 0, 0, 1, 0, 0, 3], {mode: 'full'})
  assert.equal(hamStep7.items[0].kept, true, '仓鼠症应成功恢复已放下的旧物')

  // Tailor lowers item requirement by 1 + double talent works
  const samplePath = csData.arcs[0].choices[0]
  assert.equal(reqOf(samplePath, 'full', true).min, reqOf(samplePath, 'full', false).min - 1)
  const dblSnap = run(csData, 'GRAD', [espresso, tailor], [], {mode: 'full'})
  assert.equal(dblSnap.hasTailor, true)
  assert.equal(dblSnap.stats.work, 2)
}

// Verify Story Studio custom event validation, codec round-trip, and run injection in both modes
for (const sample of [...STUDIO_EXAMPLES.office, ...STUDIO_EXAMPLES.arc]) {
  const checked = validateCustomEvent(sample)
  assert(checked.ok, '内置范例未通过校验: ' + sample.title)
  const token = await encodeCustom(checked.event)
  assert(token.length < 1800, '整活链接过长: ' + token.length)
  const decoded = await decodeCustom(token)
  assert.equal(decoded.title, sample.title)
  const t0 = draw(fullData.talents, 'STUDIOt0', 3)[0]
  if (decoded.kind === 'office') {
    const snapFull = run(fullData, 'STUDIO', t0, Array(10).fill(0), {mode: 'full', custom: decoded})
    assert.equal(snapFull.event.title, sample.title)
    const snapQuick = run(fullData, 'STUDIO', t0, [0, 0, 0, 0], {mode: 'quick', custom: decoded})
    assert.equal(snapQuick.event.title, sample.title)
  } else {
    const snapFull = run(fullData, 'STUDIO', t0, [], {mode: 'full', custom: decoded})
    assert.equal(snapFull.event.title, sample.title)
    const fin = run(fullData, 'STUDIO', t0, Array(15).fill(0), {mode: 'full', custom: decoded})
    assert.equal(fin.ending.name, sample.choices[0].ending.name)
    assert.equal(fin.ending.custom, true)
  }
}

const album = book(fullData)
assert.equal(new Set(album.map(c => c.id)).size, album.length, '存在重名结局 ID')
assert.equal(new Set(album.map(c => c.name)).size, album.length, '存在重名结局标题')

const seen = new Map(), hits = {}, drawn = new Set()
const statHits = {full: {}, quick: {}}
const bonusTriggered = {full: 0, quick: 0}
const defenseGrades = {excellent: 0, pass: 0, tight: 0}
const perfGrades = {S: 0, A: 0, B: 0}

for (const pair of fullData.pairs) {
  const pairPacks = [...new Set(pair.needs.map(id => fullData.arcs.find(a => a.id === id.slice(0, -2))._pack).filter(p => p !== 'core'))]
  const sub = mergeCatalog(manifest, packsMap, pairPacks)
  const seed = huntSeed(sub, pair, 'quick')
  const talent = draw(sub.talents, seed + 't0', 3)[0]
  const route = pickArcs(sub, seed, 2).map(a => pair.needs.includes(a.id + '-0') ? 0 : 1)
  const moves = [...route, 0, 0, 0, 0, 3]
  const outcome=run(sub, seed, talent, moves, {mode:'quick'})
  assert.equal(outcome.ending.id, pair.id)
  witness(outcome,[talent])
  drawn.add(pair.id)
  seen.set(pair.id, [seed, pairPacks.join('+') || 'core', talent.name, moves.map(x => 'ABCD'[x]).join('')])
}

for (const ending of album) {
  if (ending.kind === 'ordinary') continue
  assert(huntSeed(fullData, ending, 'full'), 'full huntSeed 失败 ' + ending.id)
  assert(huntSeed(fullData, ending, 'quick'), 'quick huntSeed 失败 ' + ending.id)
}

let randomState = 714901
function random(n) {
  randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0
  return Math.floor(n * randomState / 4294967296)
}

const combos = [
  {name: 'all-full', mode: 'full', data: fullData, count: 8000},
  {name: 'all-quick', mode: 'quick', data: fullData, count: 4000},
  {name: 'core-full', mode: 'full', data: mergeCatalog(manifest, packsMap, []), count: 1500},
  ...optionalIds.map(id => ({name: id + '-full', mode: 'full', data: mergeCatalog(manifest, packsMap, [id]), count: 1500}))
]

function witness(game,cards) {
  for(const s of earnedStamps(game,cards.map(c=>c.id))) stamped.add(s.id)
}
let totalRuns = 0
for (const combo of combos) {
  const finalStep = combo.mode === 'quick' ? 6 : 14
  for (let i = 0; i < combo.count; i++) {
    totalRuns++
    const seed = (combo.name.slice(0, 2).toUpperCase() + i.toString(36).toUpperCase()).slice(0, 12)
    const talent = draw(combo.data.talents, seed + 't0', 3)[random(3)]
    drawn.add(talent.id)
    const moves = []
    for (let step = 0; step < finalStep; step++) {
      const snap = run(combo.data, seed, talent, moves, {mode: combo.mode})
      if (snap.event.id) drawn.add(snap.event.id)
      const isOffice = combo.mode === 'quick' ? step >= 4 : (step >= 10 && step <= 12)
      if (isOffice && snap.event.choices.some(c => c.bonusItemId)) bonusTriggered[combo.mode]++
      moves.push(random(snap.event.choices.length))
    }
    const g = run(combo.data, seed, talent, moves, {mode: combo.mode})
    if (combo.mode === 'full') {
      assert.equal(g.record.points,g.history.reduce((a,h)=>a+(h.points||0),0))
      assert.equal(g.perf.grade==='S',g.perf.missed.length===0)
      assert(g.record.promises>=0 && g.record.promises<=g.record.team)
      assert(g.record.sleep>=0 && g.record.sleep<=g.record.late)
      if (g.defense) defenseGrades[g.defense.grade]++
      if (g.perf) perfGrades[g.perf.grade]++
    }
    const options = g.event.choices.map((c, j) => c.reason ? -1 : j).filter(j => j >= 0)
    const ordIdx = g.items.length
    assert(options.includes(ordIdx))
    for (const [j, item] of g.items.entries()) if (item.kept) {
      const key = Object.keys(item.path.requires)[0]
      const counts = statHits[combo.mode][key] ??= [0, 0]
      counts[1]++
      if (options.includes(j)) counts[0]++
    }
    const picked = options[random(options.length)]
    const final = run(combo.data, seed, talent, [...moves, picked], {mode: combo.mode})
    witness(final,[talent])
    for(let k=0;k<final.history.length;k++){
      const h=final.history[k]
      if(!Object.hasOwn(chats,h.key)) continue
      const reply=chatReply({...final,history:final.history.slice(0,k+1)})
      assert(reply&&!reply.includes('undefined'))
    }
    assert.equal(final.ending.id, g.event.choices[picked].id)
    hits[final.ending.id] = (hits[final.ending.id] || 0) + 1
    if (!seen.has(final.ending.id)) {
      seen.set(final.ending.id, [seed, combo.name, talent.name, [...moves, picked].map(x => 'ABCDEF'[x]).join('')])
    }
    if (i < 15) assert.deepEqual(g, run(combo.data, seed, talent, moves, {mode: combo.mode}))
  }
}

// Cover rare cards, memories and dual talents with legal three-card draws.
for(let i=0;i<600;i++){
  const seed='EXTRA'+i
  const cards=draw(fullWithRare.talents,seed+'t0',3).slice(0,2)
  const replay=path=>run(fullWithRare,seed,cards,path,{mode:'full',memory:'mate'})
  const path=[]
  for(let k=0;k<15;k++){
    const state=replay(path)
    const opts=state.event.choices.flatMap((c,j)=>c.reason?[]:[j])
    path.push(opts[random(opts.length)])
  }
  const g=replay(path)
  witness(g,cards)
  if(i<25){
    const tip=turningPoint(g,path,0,replay,[])
    if(tip){
      assert.equal(tip.test.filter((v,j)=>v!==path[j]).length,1)
      assert(replay(tip.test).event.choices.some(c=>!c.reason&&c.label===tip.letter))
    }
  }
}
assert.equal(secrets.length,100)
for (const key of Object.keys(chats)) {
  const event=[...fullData.arcs,...fullData.office].find(e=>e.id===key)
  assert.equal(chatScene({event}).lines.length,2)
  assert.equal(chats[key][5].length,event.choices.length)
}
assert.equal(new Set(secrets.map(s=>s.id)).size,100)
assert.equal(new Set(secrets.map(s=>s.name)).size,100)
assert.deepEqual(secrets.filter(s=>!stamped.has(s.id)).map(s=>s.id),[])
for(const combo of combos){
  const log={dry:3,seen:[],recent:[]}
  const first=chooseStart(combo.data,combo.mode,log,()=>random(1e8).toString(36).toUpperCase())
  const start=opening(combo.data,first,combo.mode)
  assert(start.pair)
  markFinished(log,start)
  assert.equal(log.dry,0)
  assert.deepEqual(log.seen,start.arcs)
}
const baton='#relay=v~espresso,hair~mate~0000~1,4'
assert.equal(readRelay(baton,'v',fullWithRare,'GRAD','full').game.step,4)
for(const bad of [baton+'0',baton.replace('1,4','4,4'),baton.replace('0000','0060'),baton.replace('hair','espresso'),baton.replace('mate','fake'),baton.replace('v~','old~')]){
  assert.equal(readRelay(bad,'v',fullWithRare,'GRAD','full'),null)
}
for (const id of ids) {
  assert(drawn.has(id), '存在未抽到的事件、天赋或双线结局: ' + id)
}
const missingEndings = album.filter(e => !seen.has(e.id)).map(e => e.name)
assert.deepEqual(missingEndings, [], '抽样中未触发下列结局: ' + missingEndings.join(', '))
assert(perfGrades.S > 0 && perfGrades.A > 0 && perfGrades.S < 7000, '年终绩效评级分布异常')
assert(perfGrades.B > 0, '年终绩效评级缺少 B 级路线')

const reportMode = process.argv.includes('--report')
if (reportMode) {
  const baseIdx = process.argv.indexOf('--base-ref')
  const baseRef = baseIdx >= 0 ? process.argv[baseIdx + 1] : ''
  const added = []
  if (baseRef) {
    try {
      const oldIds = new Set()
      for (const entry of manifest.packs) {
        try {
          const raw = execFileSync('git', ['show', `${baseRef}:packs/${entry.file}`], {encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore']})
          const oldPack = JSON.parse(raw)
          for (const list of [oldPack.talents, oldPack.arcs, oldPack.office, oldPack.pairs]) {
            for (const item of list || []) oldIds.add(item.id)
          }
        } catch {}
      }
      for (const a of fullData.arcs) if (!oldIds.has(a.id)) added.push({kind: '校园主线', pack: a._pack, id: a.id, title: a.title, endings: [a.id + '-0', a.id + '-1']})
      for (const o of fullData.office) if (!oldIds.has(o.id)) added.push({kind: '职场事件', pack: o._pack, id: o.id, title: o.title, endings: []})
      for (const p of fullData.pairs) if (!oldIds.has(p.id)) added.push({kind: '双线隐藏', pack: p._pack, id: p.id, title: p.name, endings: [p.id]})
      for (const t of fullData.talents) if (!oldIds.has(t.id)) added.push({kind: '开局天赋', pack: t._pack, id: t.id, title: t.name, endings: []})
    } catch {}
  }

  const fmtRate = (bag, k) => {
    const [ok, tot] = bag[k] || [0, 1]
    return `${ok} / ${tot} (${(ok * 100 / tot).toFixed(1)}%)`
  }

  const lines = [
    '<!-- gradsim-check-report -->',
    '### GradSim 自动验题报告',
    '',
    '- 100 项隐藏成就均有可复现的达成路线，接力校验和命运树改写检查通过。',
    `- 番外剧场已遍历全部 ${Object.keys(plays).length*81} 条路线，覆盖 ${sideTitles.size} 个结局。`,
    `- **校验结果**：全部通过（${manifest.packs.length} 个扩展包，${fullData.talents.length} 基础天赋 + ${RARE_TALENTS.length} 稀有机制天赋，${fullData.arcs.length} 主线，${fullData.office.length} 职场题，${album.length} 结局）`,
    `- **双模式模拟**：共 ${totalRuns.toLocaleString()} 局（15 步完整生涯 + 7 步速通），全部 ${seen.size} 种结局均已触发`,
    `- **可选旧物彩蛋**　完整生涯出现 ${bonusTriggered.full.toLocaleString()} 次 · 速通出现 ${bonusTriggered.quick.toLocaleString()} 次`,
    `- **毕业答辩评级分布（完整生涯）**：优秀 ${defenseGrades.excellent} / 顺利 ${defenseGrades.pass} / 压线 ${defenseGrades.tight}`,
    `- **年终绩效评级分布（完整生涯）**：S 级 ${perfGrades.S} / A 级 ${perfGrades.A} / B 级 ${perfGrades.B}`,
    '',
    '| 保留物件属性门槛 | 15 步完整生涯达标率 | 7 步速通达标率 |',
    '|---|---:|---:|',
    ...Object.keys(labels).map(k => `| ${labels[k]} | ${fmtRate(statHits.full, k)} | ${fmtRate(statHits.quick, k)} |`)
  ]
  if (added.length) {
    lines.push('', '#### 本次新增内容与复现路线', '', '| 类型 | 方向 | 标题 | 复现参考（局号 / 模式 / 天赋 / 按键） |', '|---|---|---|---|')
    for (const item of added) {
      const routes = item.endings.length
        ? item.endings.map(eid => {
            const r = seen.get(eid)
            return r ? `\`${r[0]}\` (${r[1]} · ${r[2]} · \`${r[3]}\`)` : eid
          }).join('<br>')
        : `ID \`${item.id}\``
      lines.push(`| ${item.kind} | \`${item.pack}\` | ${item.title} | ${routes} |`)
    }
  }
  console.log(lines.join('\n'))
} else {
  console.log('扩展包', manifest.packs.length, '基础天赋', fullData.talents.length, '稀有天赋', RARE_TALENTS.length, '主线', fullData.arcs.length, '职场', fullData.office.length, '结局', album.length)
  console.log('隐藏成就',stamped.size,'/ 100 · 接力、命运树与防重复选局通过')
  console.log('模拟局数', totalRuns, '旧物彩蛋触发', bonusTriggered, '答辩评级', defenseGrades, '绩效评级', perfGrades)
  console.log('15步完整生涯达标率', Object.fromEntries(Object.entries(statHits.full).map(([k, [ok, tot]]) => [k, `${(ok * 100 / tot).toFixed(1)}%`])))
  console.log('7步速通达标率', Object.fromEntries(Object.entries(statHits.quick).map(([k, [ok, tot]]) => [k, `${(ok * 100 / tot).toFixed(1)}%`])))
  if (process.argv.includes('--examples')) console.table(Object.fromEntries(seen))
  console.log('已覆盖全部', seen.size, '种结局，稀有机制天赋、整活编解码与双模式预设局全部通过')
}
