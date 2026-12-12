import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {labels, mergeCatalog, validateCustomEvent, encodeCustom, decodeCustom} from './schema.mjs'
import {draw, run, book, huntSeed, pickArcs} from './engine.mjs'
import {STUDIO_EXAMPLES} from './studio.mjs'

const manifest = JSON.parse(readFileSync(new URL('packs/index.json', import.meta.url), 'utf8'))
const packsMap = {}
for (const entry of manifest.packs) {
  assert.match(entry.id, /^[a-z][a-z0-9_-]*$/, '无效包 ID: ' + entry.id)
  packsMap[entry.id] = JSON.parse(readFileSync(new URL('packs/' + entry.file, import.meta.url), 'utf8'))
  assert.equal(packsMap[entry.id].id, entry.id, '包文件 ID 不一致: ' + entry.file)
}
assert(packsMap.core, '缺少基础包 packs/core.json')

const ids = new Set()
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

// Validate presets
for (const [code, preset] of Object.entries(manifest.presets || {})) {
  assert.match(code, /^[A-Z0-9]{1,12}$/, '无效预设局号 ' + code)
  const sub = mergeCatalog(manifest, packsMap, preset.packs.filter(p => p !== 'core'))
  assert.equal(preset.arcs.length, 2, code)
  const picked = pickArcs(sub, code)
  assert.deepEqual(picked.map(a => a.id), preset.arcs, '预设局号未命中指定主线 ' + code)
}

// Verify signature curated seeds
{
  const csData = mergeCatalog(manifest, packsMap, ['cs'])
  const gradTalent = draw(csData.talents, 'GRADt0', 3)[1]
  assert.equal(run(csData, 'GRAD', gradTalent, [0, 0, 0, 0, 0, 0, 0]).ending.id, 'review-0')
  assert.equal(run(csData, 'GRAD', gradTalent, [0, 0, 0, 0, 0, 0, 1]).ending.id, 'gpu-0')
  const labTalent = draw(csData.talents, 'LABt0', 3)[0]
  assert.equal(run(csData, 'LAB', labTalent, [0, 0, 0, 0, 0, 0, 3]).ending.id, 'lost-cat')

  const bioData = mergeCatalog(manifest, packsMap, ['biochem'])
  const cellTalent = draw(bioData.talents, 'CELLt0', 3)[0]
  assert.equal(run(bioData, 'CELL', cellTalent, [0, 0, 0, 0, 0, 0, 3]).ending.id, 'smart-cage')

  const humData = mergeCatalog(manifest, packsMap, ['humanities'])
  const citeTalent = draw(humData.talents, 'CITEt0', 3)[0]
  assert.equal(run(humData, 'CITE', citeTalent, [0, 0, 0, 0, 0, 0, 3]).ending.id, 'truth-filter')
}

// Verify Story Studio custom event validation, codec round-trip, and run injection
for (const sample of [...STUDIO_EXAMPLES.office, ...STUDIO_EXAMPLES.arc]) {
  const checked = validateCustomEvent(sample)
  assert(checked.ok, '内置范例未通过校验: ' + sample.title)
  const token = await encodeCustom(checked.event)
  assert(token.length < 1800, '整活链接过长: ' + token.length)
  const decoded = await decodeCustom(token)
  assert.equal(decoded.title, sample.title)
  const t0 = draw(fullData.talents, 'STUDIOt0', 3)[0]
  if (decoded.kind === 'office') {
    const snap = run(fullData, 'STUDIO', t0, [0, 0, 0, 0], decoded)
    assert.equal(snap.event.title, sample.title)
    const fin = run(fullData, 'STUDIO', t0, [0, 0, 0, 0, 0, 0, 2], decoded)
    assert(fin.ending)
  } else {
    const snap = run(fullData, 'STUDIO', t0, [], decoded)
    assert.equal(snap.event.title, sample.title)
    const fin = run(fullData, 'STUDIO', t0, [0, 0, 0, 0, 0, 0, 0], decoded)
    assert.equal(fin.ending.name, sample.choices[0].ending.name)
    assert.equal(fin.ending.custom, true)
  }
}

const album = book(fullData)
assert.equal(new Set(album.map(c => c.id)).size, album.length, '存在重名结局 ID')
assert.equal(new Set(album.map(c => c.name)).size, album.length, '存在重名结局标题')
assert(fullData.arcs.length >= 2 && fullData.office.length >= 2 && fullData.talents.length >= 3)

const seen = new Map(), available = [0, 0, 0], hits = {}, statHits = {}, drawn = new Set()

// Direct reachability check for every pair across its required packs
for (const pair of fullData.pairs) {
  const pairPacks = [...new Set(pair.needs.map(id => fullData.arcs.find(a => a.id === id.slice(0, -2))._pack).filter(p => p !== 'core'))]
  const sub = mergeCatalog(manifest, packsMap, pairPacks)
  const seed = huntSeed(sub, pair)
  const talent = draw(sub.talents, seed + 't0', 3)[0]
  const route = pickArcs(sub, seed).map(a => pair.needs.includes(a.id + '-0') ? 0 : 1)
  const moves = [...route, 0, 0, 0, 0, 3]
  assert.equal(run(sub, seed, talent, moves).ending.id, pair.id)
  assert.throws(() => run(sub, seed, talent, [...route, 1, 0, 0, 0, 3]))
  drawn.add(pair.id)
  seen.set(pair.id, [seed, pairPacks.join('+') || 'core', talent.name, moves.map(x => 'ABCD'[x]).join('')])
}

// Verify huntSeed works for every non-ordinary ending
for (const ending of album) {
  if (ending.kind === 'ordinary') continue
  const seed = huntSeed(fullData, ending)
  assert(seed, 'huntSeed 失败 ' + ending.id)
}

let randomState = 714901
function random(n) {
  randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0
  return Math.floor(n * randomState / 4294967296)
}

const combos = [
  {name: 'all', data: fullData, count: 10000},
  {name: 'core', data: mergeCatalog(manifest, packsMap, []), count: 2000},
  ...optionalIds.map(id => ({name: 'core+' + id, data: mergeCatalog(manifest, packsMap, [id]), count: 2000}))
]

let totalRuns = 0
let bonusTriggered = 0
for (const combo of combos) {
  for (let i = 0; i < combo.count; i++) {
    totalRuns++
    const seed = (combo.name.slice(0, 2).toUpperCase() + i.toString(36).toUpperCase()).slice(0, 12)
    const talent = draw(combo.data.talents, seed + 't0', 3)[random(3)]
    drawn.add(talent.id)
    const moves = []
    for (let step = 0; step < 6; step++) {
      const snap = run(combo.data, seed, talent, moves)
      drawn.add(snap.event.id || '')
      if (step >= 4 && snap.event.choices.length === 4) bonusTriggered++
      moves.push(random(snap.event.choices.length))
    }
    const g = run(combo.data, seed, talent, moves)
    const options = g.event.choices.map((c, j) => c.reason ? -1 : j).filter(j => j >= 0)
    assert(options.includes(2))
    available[options.filter(j => j < 2).length]++
    for (const [j, item] of g.items.entries()) if (item.kept) {
      const key = Object.keys(item.path.requires)[0]
      const counts = statHits[key] ??= [0, 0]
      counts[1]++
      if (options.includes(j)) counts[0]++
    }
    const picked = options[random(options.length)]
    const final = run(combo.data, seed, talent, [...moves, picked])
    assert.equal(final.ending.id, g.event.choices[picked].id)
    hits[final.ending.id] = (hits[final.ending.id] || 0) + 1
    if (!seen.has(final.ending.id)) {
      seen.set(final.ending.id, [seed, combo.name, talent.name, [...moves, picked].map(x => 'ABCD'[x]).join('')])
    }
    if (i < 20) assert.deepEqual(g, run(combo.data, seed, talent, moves))
  }
}
drawn.delete('')

// Ensure every id in packs was drawn
for (const id of ids) {
  assert(drawn.has(id), '存在未抽到的事件、天赋或双线结局: ' + id)
}
const missingEndings = album.filter(e => !seen.has(e.id)).map(e => e.name)
assert.deepEqual(missingEndings, [], '抽样中未触发下列结局: ' + missingEndings.join(', '))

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

  const lines = [
    '<!-- gradsim-check-report -->',
    '### GradSim 自动验题报告',
    '',
    `- **校验结果**：全部通过（共 ${manifest.packs.length} 个扩展包，${fullData.talents.length} 个天赋，${fullData.arcs.length} 条主线，${fullData.office.length} 道职场题，${album.length} 个结局）`,
    `- **模拟局数**：${totalRuns.toLocaleString()} 局，全部 ${seen.size} 种结局均已触发`,
    `- **职场旧物彩蛋（选项 D）**：触发 ${bonusTriggered.toLocaleString()} 次`,
    `- **整活链接编解码 & 预设局号（${Object.keys(manifest.presets).join(' / ')}）**：全部通过`,
    '',
    '| 保留物件属性门槛 | 达标 / 保留总数 | 达标率 |',
    '|---|---:|---:|',
    ...Object.entries(statHits).map(([k, [ok, tot]]) => `| ${labels[k]} | ${ok} / ${tot} | ${(ok * 100 / tot).toFixed(1)}% |`)
  ]
  if (added.length) {
    lines.push('', '#### 本次新增内容与复现路线', '', '| 类型 | 方向 | 标题 | 复现参考（局号 / 题库 / 天赋 / 按键） |', '|---|---|---|---|')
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
  console.log('扩展包数量', manifest.packs.length, '天赋', fullData.talents.length, '主线', fullData.arcs.length, '职场', fullData.office.length, '结局', album.length)
  console.log('模拟局数', totalRuns, '可选来信 0/1/2 封', available, '职场彩蛋触发', bonusTriggered)
  console.log('已保留物件达标/总数', Object.fromEntries(Object.entries(statHits).map(([k, [ok, tot]]) => [k, `${ok}/${tot} (${(ok * 100 / tot).toFixed(1)}%)`])))
  if (process.argv.includes('--examples')) console.table(Object.fromEntries(seen))
  console.log('已覆盖全部', seen.size, '种结局，整活编解码与预设局号全部通过')
}
