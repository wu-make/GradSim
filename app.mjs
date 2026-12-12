import {labels, base, stages, normalizePackIds, mergeCatalog, decodeCustom, encodeCustom} from './schema.mjs'
import {apply, draw, run, book, huntSeed} from './engine.mjs'
import {icon, catScene} from './art.mjs'
import {defaultStudioDraft, wireStudio} from './studio.mjs'

async function loadCatalog() {
  if (globalThis.__GRADSIM_PACKS__) return globalThis.__GRADSIM_PACKS__
  const manifest = await fetch('./packs/index.json').then(r => {
    if (!r.ok) throw new Error('manifest')
    return r.json()
  })
  const entries = await Promise.all(manifest.packs.map(async p => {
    const res = await fetch('./packs/' + p.file)
    if (!res.ok) throw new Error(p.file)
    return [p.id, await res.json()]
  }))
  return {manifest, packs: Object.fromEntries(entries)}
}

const catalog = await loadCatalog().catch(() => {
  document.querySelector('#app').textContent = '请双击打开 GradSim.html，或通过静态网站服务访问此页。'
  throw new Error('未能加载题库')
})

const $ = s => document.querySelector(s)
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const manifest = catalog.manifest
const optionalPacks = manifest.packs.filter(p => !p.required)
const defaultPackIds = optionalPacks.filter(p => p.default).map(p => p.id)
const packMeta = Object.fromEntries(manifest.packs.map(p => [p.id, p]))
const fullData = mergeCatalog(manifest, catalog.packs, optionalPacks.map(p => p.id))
const all = book(fullData)

const fresh = () => Math.random().toString(36).slice(2, 8).toUpperCase()
const pad = n => String(n).padStart(2, '0')
const query = new URLSearchParams(location.search)
const safeSeed = s => typeof s === 'string' && /^[A-Z0-9]{1,12}$/.test(s)
const incoming = query.get('seed')?.toUpperCase()
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10).replaceAll('-', '')
const url = 'https://github.com/wu-make/GradSim'
const site = 'https://wu-make.github.io/GradSim/'
const version = 'v1.1.0'
const dialog = $('dialog')
const storageKey = 'gradsim.v1'

let persistent = true, timer, sound, target = null, customEvent = null
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback }
  catch { persistent = false; return fallback }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) }
  catch { persistent = false }
}

const progress = read(storageKey, [])
const found = all.filter(e => Array.isArray(progress) && progress.includes(e.id)).map(e => e.id)
const savedPrefs = read(storageKey + '.prefs', {})
const prefs = {
  sound: false,
  night: false,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  packs: defaultPackIds,
  ...savedPrefs
}
prefs.packs = Array.isArray(savedPrefs.packs) ? normalizePackIds(manifest, savedPrefs.packs) : [...defaultPackIds]

let activePacks = [...prefs.packs]
const incomingPacks = query.get('packs')
if (incomingPacks !== null) {
  activePacks = incomingPacks === 'core' || incomingPacks === ''
    ? []
    : normalizePackIds(manifest, incomingPacks.split(',').map(s => s.trim().toLowerCase()))
} else if (safeSeed(incoming) && manifest.presets?.[incoming]?.packs) {
  activePacks = normalizePackIds(manifest, manifest.presets[incoming].packs)
}

let seed = safeSeed(incoming) ? incoming : fresh()
let roll = 0, selected = 0, moves = [], playing = false
let data = mergeCatalog(manifest, catalog.packs, activePacks)
let studioDraft = read(storageKey + '.studio', null) || defaultStudioDraft('office')
const studioState = {branch: 0, sampleIdx: 0}
let albumFilter = 'all'

function rebuildData() {
  data = mergeCatalog(manifest, catalog.packs, activePacks)
}

const deck = () => draw(data.talents, seed + 't' + roll, 3)

function packQuery() {
  const sorted = [...activePacks].sort()
  const def = [...defaultPackIds].sort()
  if (sorted.length === def.length && sorted.every((v, i) => v === def[i])) return ''
  return sorted.length ? sorted.join(',') : 'core'
}

function shareBase() {
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    return location.origin + location.pathname
  }
  return site
}

function challengeUrl() {
  const params = new URLSearchParams({seed})
  const pq = packQuery()
  if (pq) params.set('packs', pq)
  return site + '?' + params.toString()
}

let saved = read(storageKey + '.run', null)
function valid(r) {
  if (!r || r.version !== version || !safeSeed(r.seed) || !Number.isInteger(r.roll) || r.roll < 0 || r.roll > 10000 ||
      ![0, 1, 2].includes(r.selected) || !Array.isArray(r.moves) || r.moves.length > 7 ||
      !r.moves.every(n => [0, 1, 2, 3].includes(n))) return false
  try {
    const pks = Array.isArray(r.packs) ? normalizePackIds(manifest, r.packs) : defaultPackIds
    const d = mergeCatalog(manifest, catalog.packs, pks)
    run(d, r.seed, draw(d.talents, r.seed + 't' + r.roll, 3)[r.selected], r.moves)
    return true
  } catch { return false }
}
if (!valid(saved)) saved = null

function resume() {
  ;({seed, roll, selected, moves} = saved)
  activePacks = Array.isArray(saved.packs) ? normalizePackIds(manifest, saved.packs) : [...defaultPackIds]
  rebuildData()
  target = all.find(e => e.id === saved.target) || null
  customEvent = null
  playing = true
}

function appearance() {
  document.documentElement.classList.toggle('night', !!prefs.night)
  document.documentElement.classList.toggle('still', !prefs.motion)
  $('meta[name="theme-color"]').content = prefs.night ? '#211e32' : '#faf8ee'
}
appearance()
$('link[rel="icon"]').href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(icon('hair'))

function beep(notes = [523]) {
  if (!prefs.sound) return
  try {
    sound ??= new AudioContext()
    if (sound.state === 'suspended') sound.resume()
    notes.forEach((frequency, i) => {
      const osc = sound.createOscillator(), gain = sound.createGain(), t = sound.currentTime + i * .09
      osc.frequency.value = frequency
      osc.type = 'triangle'
      gain.gain.setValueAtTime(.075, t)
      gain.gain.exponentialRampToValueAtTime(.0001, t + .14)
      osc.connect(gain).connect(sound.destination)
      osc.start(t)
      osc.stop(t + .15)
    })
  } catch { prefs.sound = false }
}

function notify(msg) {
  $('#toast').textContent = msg
  clearTimeout(timer)
  timer = setTimeout(() => $('#toast').textContent = '', 2600)
}

function popup(html, wide = false) {
  dialog.classList.toggle('wide', wide)
  $('#modal').innerHTML = html
  const heading = $('#modal h2')
  if (heading) heading.id = 'modalTitle'
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

$('#close').onclick = () => dialog.close()
dialog.onclick = e => {
  const box = dialog.getBoundingClientRect()
  if (e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) dialog.close()
}
$('#home').innerHTML = icon('hair') + 'GradSim'

function reset(s = fresh(), goal = null, keepCustom = false) {
  playing = false
  seed = s
  roll = 0
  selected = 0
  moves = []
  target = goal
  if (!keepCustom) {
    customEvent = null
    if (location.hash.startsWith('#custom=')) {
      try { history.replaceState(null, '', location.pathname + location.search) } catch {}
    }
  }
  if (!keepCustom && manifest.presets?.[s]?.packs && !goal) {
    activePacks = normalizePackIds(manifest, manifest.presets[s].packs)
    rebuildData()
  }
  render()
  window.scrollTo(0, 0)
}

$('#home').onclick = () => { if (playing) reset(seed, target, !!customEvent) }

$('#settings').onclick = () => {
  const toggle = (key, title) => `<label class="switch">${title}<input type="checkbox" data-pref="${key}" ${prefs[key] ? 'checked' : ''}></label>`
  popup(`<h2>游戏设置</h2>
  ${toggle('night', '夜间模式')}${toggle('sound', '按键和结局音效')}${toggle('motion', '界面动效')}
  <p>${persistent ? '自动保留最近一局和题库偏好，点左上角的猫可以回首页。开始另一局会覆盖进度，已收集的结局会保留。' : '浏览器存储不可用。关闭此页后进度将丢失。'}</p>
  <button class="plain" id="clear">清除本机进度</button>`)
  for (const el of dialog.querySelectorAll('[data-pref]')) el.onchange = () => {
    prefs[el.dataset.pref] = el.checked
    appearance()
    if (el.dataset.pref === 'sound') beep([523, 659])
    save(storageKey + '.prefs', prefs)
  }
  $('#clear').onclick = () => {
    popup(`<h2>清空图鉴和存档？</h2><p>已收集的 ${found.length} 个结局、最近一局和造梗草稿都会删除。此操作无法撤销。</p><div class="actions"><button class="plain" id="cancel">取消</button><button class="cta" id="confirm">确认清空</button></div>`)
    $('#cancel').onclick = () => dialog.close()
    $('#confirm').onclick = () => {
      found.length = 0
      saved = null
      studioDraft = defaultStudioDraft('office')
      save(storageKey, [])
      save(storageKey + '.run', null)
      save(storageKey + '.studio', null)
      dialog.close()
      reset()
      notify(persistent ? '已清空本机进度' : '已清空当前页面进度，存储不可用')
    }
  }
}

$('#guide').onclick = () => {
  const presetLinks = Object.entries(manifest.presets || {}).map(([code, p]) =>
    `<button type="button" class="chip" data-preset="${code}"><b>${code}</b> ${esc(p.label)}</button>`).join('')
  popup(`<h2>怎么玩？</h2>
  <p>先勾选想玩的学科题库，再挑一个天赋。研一捡到两件旧物，毕业前决定去留。入职后有两次机会调整属性，带着对口的旧物还能触发隐藏选项。最后一回合，选一封来信或去过自己的生活。</p>
  <p>保留物件且达到标注属性才能回信。特定的两件旧物会拼出双线来信。键盘按 A 至 D 或数字 1 至 4 选择，点「改写」可回到任意一步。</p>
  <details><summary>日常结局怎么算？</summary><p>属性最低为 0。成果 6、精力 6、存款 5、人缘 6 各有一条路线，取达标属性中最高的一项（平分按上述顺序）。均未达标也有结局。</p></details>
  <h3>同题挑战</h3><p>输入相同局号就能抽到相同的题。每日一局按北京时间零点更新。</p>
  <div class="preset-row">${presetLinks}</div>
  <form><input aria-label="局号" maxlength="12" pattern="[A-Za-z0-9]{1,12}" required value="${seed}"><button class="plain">按局号开局</button></form>`)
  for (const btn of dialog.querySelectorAll('[data-preset]')) {
    btn.onclick = () => { dialog.close(); reset(btn.dataset.preset) }
  }
  $('form').onsubmit = e => { e.preventDefault(); const s = $('form input').value.toUpperCase(); dialog.close(); reset(s) }
}

function renderAlbumModal() {
  const filterTabs = [{id: 'all', short: '全部'}, ...manifest.packs].map(p => {
    const count = p.id === 'all' ? all.length : all.filter(e => e.pack === p.id).length
    const unlocked = p.id === 'all' ? found.length : all.filter(e => e.pack === p.id && found.includes(e.id)).length
    return `<button type="button" class="tab ${albumFilter === p.id ? 'on' : ''}" data-filter="${p.id}">${esc(p.short)} <small>${unlocked}/${count}</small></button>`
  }).join('')

  const visible = all
    .map((e, idx) => ({e, idx}))
    .filter(({e}) => albumFilter === 'all' || e.pack === albumFilter)

  const groups = [
    ['item', '旧物来信'],
    ['ordinary', '日常生活'],
    ['pair', '双线隐藏结局']
  ]
  const sections = groups.map(([kind, title]) => {
    const rows = visible.filter(({e}) => e.kind === kind)
    if (!rows.length) return ''
    return `<h3>${title}</h3>` + rows.map(({e, idx}) => {
      const canHunt = e.kind !== 'ordinary'
      const tag = albumFilter === 'all' && e.pack !== 'core' ? `<span class="ptag">${esc(packMeta[e.pack]?.short || e.pack)}</span>` : ''
      const by = e.author ? `<span class="ptag">@${esc(e.author)}</span>` : ''
      return `<article><small>#${pad(idx + 1)}</small> ${found.includes(e.id)
        ? `<div><b>${esc(e.name)}</b> ${tag}${by}<p>${esc(e.story)}</p></div>`
        : `<span>${esc(e.hint)} ${tag}</span>${canHunt ? `<button class="hunt" data-hunt="${idx}">找线索 ↗</button>` : ''}`}</article>`
    }).join('')
  }).join('')

  popup(`<h2>结局图鉴　${found.length} / ${all.length}</h2>
  <p>点「找线索」抽到对应故事，会自动开启所需方向题库。试着保留提示里的旧物，看看一年后谁会找你。</p>
  <div class="tabs">${filterTabs}</div>
  ${sections}`, true)

  for (const tab of dialog.querySelectorAll('[data-filter]')) {
    tab.onclick = () => { albumFilter = tab.dataset.filter; renderAlbumModal() }
  }
  for (const btn of dialog.querySelectorAll('[data-hunt]')) btn.onclick = () => {
    const goal = all[Number(btn.dataset.hunt)]
    if (goal.pack !== 'core' && !activePacks.includes(goal.pack)) {
      activePacks = normalizePackIds(manifest, [...activePacks, goal.pack])
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
    }
    if (goal.needs) {
      const neededPacks = goal.needs.map(id => fullData.arcs.find(a => a.id === id.slice(0, -2))?._pack).filter(p => p && p !== 'core')
      if (neededPacks.some(p => !activePacks.includes(p))) {
        activePacks = normalizePackIds(manifest, [...activePacks, ...neededPacks])
        prefs.packs = [...activePacks]
        save(storageKey + '.prefs', prefs)
        rebuildData()
      }
    }
    dialog.close()
    reset(huntSeed(data, goal), goal)
  }
}

$('#album').onclick = () => renderAlbumModal()

function openStudio(preload = null) {
  if (preload) {
    studioDraft = structuredClone(preload)
    delete studioDraft._custom
    delete studioDraft.id
    save(storageKey + '.studio', studioDraft)
  }
  dialog.classList.add('wide')
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  wireStudio($('#modal'), {
    draft: studioDraft,
    state: studioState,
    packsList: manifest.packs,
    saveDraft: d => save(storageKey + '.studio', d),
    repoUrl: url,
    shareBase,
    onNotify: notify,
    onCopy: copy,
    onPlay: ev => {
      customEvent = ev
      if (ev.pack && ev.pack !== 'core' && !activePacks.includes(ev.pack)) {
        activePacks = normalizePackIds(manifest, [...activePacks, ev.pack])
        rebuildData()
      }
      dialog.close()
      seed = fresh()
      roll = 0
      selected = 0
      moves = []
      target = null
      playing = true
      render()
      window.scrollTo(0, 0)
      notify(ev.kind === 'arc' ? '已载入整活主线，开局第一幕即触发' : '已载入整活单幕，入职第一天就会遇到')
    }
  })
  const heading = $('#modal h2')
  if (heading) heading.id = 'modalTitle'
}

$('#submit').onclick = () => openStudio()

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    if (dialog.open && !dialog.classList.contains('wide')) dialog.close()
    notify('已复制到剪贴板')
  } catch {
    popup('<h2>请手动复制</h2><textarea rows="7">' + esc(value) + '</textarea>')
    $('dialog textarea').select()
  }
}

function changes(effect, stats) {
  const next = apply(stats, effect)
  return Object.keys(effect).map(k => {
    const diff = next[k] - stats[k]
    return diff ? '<span class="' + (diff > 0 ? 'plus' : 'minus') + '">' + labels[k] + ' ' + (diff > 0 ? '+' : '−') + Math.abs(diff) + '</span>' : ''
  }).join('') || '属性不变'
}

const arrow = '<span aria-hidden="true">→</span>'

async function makeCardUrl(g) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')
  const ink = '#29243f', violet = '#7041da', gold = '#ffda55'
  const isSpecial = g.ending.kind === 'pair' || g.ending.custom
  const mood = isSpecial ? 'star' : g.stats.energy === 0 ? 'tired' : 'idle'

  function rect(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h) }
  function line(text, x, y, size, color = ink, maxW = 860) {
    ctx.fillStyle = color
    ctx.font = 'bold ' + size + 'px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.fillText(text, x, y, maxW)
  }

  rect(0, 0, 1080, 1350, isSpecial ? '#fff6dd' : '#fff9eb')
  for (let i = 0; i < 1350; i += 40) {
    rect(i, 0, 1, 1350, '#e4daef')
    rect(0, i, 1080, 1, '#e4daef')
  }
  const art = new Image()
  art.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(catScene(mood).replace('<svg ', '<svg width="604" height="352" '))
  await art.decode()
  ctx.drawImage(art, 238, 42, 604, 352)

  rect(66, 434, 962, 850, ink)
  rect(54, 422, 962, 850, ink)
  rect(61, 429, 948, 836, '#fffef8')

  const idx = all.findIndex(e => e.id === g.ending.id)
  const tagText = g.ending.custom
    ? 'GradSim    /    ★ 整活特供结局'
    : g.ending.kind === 'pair'
      ? 'GradSim    /    ★ 双线隐藏 #' + pad(idx + 1)
      : 'GradSim    /    结局 #' + pad(idx + 1) + (g.ending.pack && g.ending.pack !== 'core' ? ' · ' + (packMeta[g.ending.pack]?.short || '') : '')
  line(tagText, 106, 510, 34, violet)
  if (isSpecial) {
    rect(828, 474, 128, 44, gold)
    line(g.ending.custom ? '好友整活' : 'SSR 隐藏', 844, 505, 24, ink, 110)
  }

  line(g.ending.name, 106, 616, Math.min(72, 840 / Math.max(1, g.ending.name.length)))

  const bodySize = g.ending.story.length > 105 ? 31 : 35
  const lineStep = g.ending.story.length > 105 ? 46 : 54
  let y = 702, row = ''
  ctx.font = 'bold ' + bodySize + 'px "Microsoft YaHei","PingFang SC",sans-serif'
  for (const ch of g.ending.story) {
    if (ctx.measureText(row + ch).width > 840 && !'。，！？、」'.includes(ch)) {
      line(row, 106, y, bodySize)
      row = ''
      y += lineStep
    }
    row += ch
  }
  line(row, 106, y, bodySize)

  // Stat badges & kept items strip
  const statBarY = Math.min(Math.max(y + 56, 954), 1014)
  const statText = Object.entries(g.stats).map(([k, v]) => labels[k] + ' ' + v).join('   ·   ')
  rect(106, statBarY - 34, 850, 48, '#f2ecff')
  line(statText, 130, statBarY + 1, 27, ink, 800)

  const keptNames = g.items.filter(i => i.kept).map(i => i.path.item)
  if (keptNames.length) {
    line('随身旧物：' + keptNames.join('  ＋  '), 106, statBarY + 48, 25, '#5c5474')
  }

  rect(106, 1094, 850, 4, ink)
  const footerMeta = g.ending.author
    ? '开局天赋 · ' + deck()[selected].name + '   /   编剧 ' + g.ending.author
    : '开局天赋 · ' + deck()[selected].name + '   /   局号 ' + seed
  line(footerMeta, 106, 1158, 32, violet)
  line('换你会怎么选？   wu-make.github.io/GradSim/', 106, 1222, 30)
  return canvas.toDataURL('image/png')
}

async function saveCard(g) {
  const dataUrl = await makeCardUrl(g)
  const filename = 'GradSim-' + seed + '-' + g.ending.id + '.png'
  const a = document.createElement('a')
  a.download = filename
  a.href = dataUrl
  a.click()
  popup(`<h2>结局海报已生成</h2>
  <p>电脑端会自动下载；手机或微信里可<strong>长按下方图片</strong>保存或直接发给同门。</p>
  <img class="card-preview" src="${dataUrl}" alt="${esc(g.ending.name)}">
  <div class="actions"><a class="cta" download="${esc(filename)}" href="${dataUrl}">再次下载 PNG</a></div>`)
}

function customBanner(inGame = false) {
  if (!customEvent) return ''
  const by = customEvent.author ? ` · 编剧 ${esc(customEvent.author)}` : ''
  const when = customEvent.kind === 'arc' ? '开局第一幕触发' : '入职第一天触发'
  const jump = inGame && customEvent.kind === 'office' && moves.length < 4
    ? '<button type="button" class="mini" data-act="jumpcustom">直达本题 →</button>' : ''
  return `<div class="custom-banner">
    <span><b>★ 整活局</b> 《${esc(customEvent.title)}》${by} <small>${when}</small></span>
    <span class="custom-btns">${jump}<button type="button" class="mini" data-act="remix">改一改</button><button type="button" class="mini" data-act="exitcustom">退出</button></span>
  </div>`
}

function home() {
  const allOn = activePacks.length === optionalPacks.length
  const totalEndings = book(data).length
  const packChips = optionalPacks.map(p => {
    const on = activePacks.includes(p.id)
    return `<button type="button" class="pack-chip ${on ? 'on' : ''}" data-pack="${p.id}" aria-pressed="${on}">
      <span class="check">${on ? '✓' : ''}</span><b>${esc(p.short)}</b><small>${catalog.packs[p.id].arcs.length} 主线</small></button>`
  }).join('')

  return `<section class="hero">
  <div class="intro"><span class="badge">★　多学科开源共创</span>
  <h1>研究生<span class="slash"> / </span>打工人<br><em>求生模拟器</em></h1>
  <p>从研一到工位，六次选择，一封迟到的来信。</p></div>
  <div class="scene">${catScene()}</div></section>
  <section class="panel lobby">
  ${customBanner(false)}
  ${!customEvent && saved && saved.moves.length < 7 ? '<button data-act="continue" class="continue">↳ 继续上次的模拟 · ' + stages[saved.moves.length] + '　' + saved.seed + ' →</button>' : ''}
  ${target ? '<div class="focus">图鉴线索　' + esc(target.hint) + '</div>' : ''}
  <div class="row pack-head"><h2><i>01</i> 选学科题库 <small>含通用研途 · ${data.arcs.length} 主线 / ${totalEndings} 结局</small></h2>
  <button data-act="allpacks" class="reroll">${allOn ? '仅玩通用' : '全选方向'}</button></div>
  <div class="packs">${packChips}</div>
  <div class="row"><h2><i>02</i> 选择开局天赋 <small>三选一</small></h2>
  <button data-act="roll" class="reroll"><b>⟳</b> 换一批</button></div>
  <div class="cards">${deck().map((t, i) => `<button data-pick="${i}" aria-pressed="${i === selected}" class="talent">
  ${icon(t.id)}<strong>${esc(t.name)}</strong><span class="radio"></span><span class="desc">${esc(t.text)}</span><span class="effects">${changes(t.effect, base)}</span></button>`).join('')}</div>
  <div class="launch">
  <button class="cta start" data-act="start">${customEvent ? '开始整活局' : seed === today() ? '开始今日挑战' : '开始模拟'} ${arrow}</button>
  <button class="plain daily" data-act="daily">${seed === today() ? '切换随机局' : '每日一局'} <small>${seed === today() ? '↻' : today().slice(4, 6) + '/' + today().slice(-2)}</small></button>
  </div>
  </section>`
}

const req = p => Object.entries(p.requires).map(([k, v]) => labels[k] + ' ≥ ' + v).join('')

function game(g) {
  const {step, stats, items, event, ending, history} = g
  let trace = ''
  if (ending) {
    if (!ending.custom && !found.includes(ending.id)) {
      found.push(ending.id)
      save(storageKey, found)
      beep([523, 659, 784, 1047])
      notify('新结局已收录' + (persistent ? '' : ' · 仅本次有效'))
    } else if (ending.custom) {
      beep([523, 659, 784, 1047])
    }
    trace = [0, 1, 2, 3, 4, 5, 6]
  }
  const timeline = `<div class="progress">${stages.map((s, i) => '<span class="' + (i <= step ? 'on' : '') + '"></span>').join('')}</div>`
  const earned = items.filter(i => i.kept && Object.entries(i.path.requires).every(([k, v]) => stats[k] >= v))
  const tip = target && !ending ? '<div class="focus">图鉴线索　' + esc(target.hint) + '</div>' : ''
  const progressText = ending
    ? (ending.custom ? '好友整活结局' : '已收集 ' + found.length + ' / ' + all.length)
    : step === 6 ? '选择你的结局' : step < 2 ? '收集旧物' : step < 4 ? '决定去留' : '达标 ' + earned.length + ' / 2'

  const packTag = !ending && event._pack && event._pack !== 'core' && !event._custom
    ? `<span class="etag">${esc(packMeta[event._pack]?.short || event._pack)}</span>` : ''
  const authorTag = !ending && event.author
    ? `<span class="etag">${event._custom ? '编剧 · ' : '梗源 @'}${esc(event.author)}</span>` : ''
  const endingIdx = ending && !ending.custom ? all.findIndex(c => c.id === ending.id) : -1
  const endingBadge = ending
    ? (ending.custom ? '★　整活特供结局' : ending.kind === 'pair' ? '★　双线隐藏 #' + pad(endingIdx + 1) : '★　结局 #' + pad(endingIdx + 1))
    : ''

  return `<div class="play">${customBanner(true)}${tip}<div class="row"><h2>${ending ? '人生结算' : stages[step]}</h2><small>${ending ? 'FIN' : pad(step + 1) + ' / 07'}</small></div>${timeline}
  <div class="stats">${Object.entries(stats).map(([k, v]) => '<div>' + labels[k] + ' <b>' + v + '</b></div>').join('')}</div>
  <section class="panel game ${ending ? 'result' : ''}">
  <div class="mascot">${esc(progressText)} ${icon(ending ? 'hair' : step < 4 ? 'bag' : step < 6 ? 'cup' : 'chat')}</div>
  ${ending ? `
  <span class="badge">${endingBadge}</span>${ending.author ? `<span class="etag">${ending.custom ? '编剧 · ' : '梗源 @'}${esc(ending.author)}</span>` : ''}
  <h2>${esc(ending.name)}</h2><p>${esc(ending.story)}</p>
  <div class="actions"><button class="plain" data-act="card">保存结局图</button><button class="plain" data-act="share">复制战报</button><button class="plain" data-act="retry">同局重玩</button><button class="cta" data-act="new">新开一局 ${arrow}</button></div>
  <div class="after"><button data-act="collection">还有 ${all.length - found.length} 个结局待发现 ↗</button><button data-act="openstudio">我也写个梗 ↗</button><a href="${url}" target="_blank" rel="noopener">★ GitHub Star</a></div>
  <h3>那时你做了什么？</h3>
  ${trace.map(i => `<button class="history ${g.source === 3 && i < 4 || g.source < 2 && (i === g.source || i === g.source + 2) ? 'related' : ''}" data-back="${i}"><small>${stages[i]}</small> ${esc(history[i].label)} <b>↶ 改写</b></button>`).join('')}
  ` : `
  <span class="badge">${event._custom ? '★ 整活特供' : event.from ? '旧物 · ' + esc(event.from) : step === 6 ? '最终抉择' : step < 2 ? '校园事件' : '职场事件'}</span>${packTag}${authorTag}
  <h2>${esc(event.title)}</h2><p>${esc(event.text)}</p>
  ${event.choices.map((c, i) => `<button class="choice ${i === 3 ? 'special' : ''}" data-move="${i}" ${c.reason ? 'disabled' : ''}><i>${'ABCD'[i]}</i><span>${esc(c.label)}<small>${esc(c.item ? '获得「' + c.item + '」' : c.note || '')}</small></span>
    <span class="effects">${c.effect ? changes(c.effect, stats) : esc(c.reason || (c.custom ? '整活结局' : found.includes(c.id) ? '已收录' : '未收录'))}</span></button>`).join('')}
  `}</section>
  ${!ending && items.length ? '<aside><b>随身物件</b>' + items.map(({path: p, kept}) => '<span class="' + (kept === false ? 'dropped' : earned.some(i => i.path === p) ? 'earned' : '') + '">' + esc(p.item) + ' · ' + (kept === false ? '已放下' : req(p)) + '</span>').join('') + '</aside>' : ''}
  ${!ending && step ? '<button class="back" data-back="' + (step - 1) + '">↶ 回到上一步</button>' : ''}
  </div>`
}

function render() {
  const g = playing ? run(data, seed, deck()[selected], moves, customEvent) : null
  if (playing && !customEvent) {
    saved = {version, seed, roll, selected, packs: [...activePacks], moves: [...moves], target: target?.id}
    save(storageKey + '.run', saved)
  }
  try { sessionStorage.setItem(storageKey + '.open', playing && !customEvent ? seed : '') } catch {}
  $('#app').innerHTML = (g ? game(g) : home()) + `<footer><button data-act="challenge" title="复制同题链接">${customEvent ? '复制整活链接 ↗' : '局号 <b>' + seed + '</b> · 邀请同玩 ↗'}</button>
    <a href="${url}" target="_blank" rel="noopener">★ GitHub　${version}</a></footer>`
  $('#album').innerHTML = '<span>结局</span>图鉴 <small>' + found.length + '/' + all.length + '</small>'
  $('#app').onclick = async e => {
    const btn = e.target.closest('button')
    if (!btn || btn.disabled) return
    const d = btn.dataset
    beep([d.back !== undefined ? 392 : 523])
    if (d.act === 'collection') return $('#album').click()
    if (d.act === 'openstudio') return openStudio()
    if (d.act === 'remix') return openStudio(customEvent)
    if (d.act === 'exitcustom') return reset(fresh(), null, false)
    if (d.act === 'jumpcustom') {
      if (customEvent?.kind === 'office' && moves.length < 4) {
        while (moves.length < 4) moves.push(0)
        render()
        window.scrollTo(0, 0)
      }
      return
    }
    if (d.act === 'challenge') {
      if (customEvent) {
        const token = await encodeCustom(customEvent)
        return copy(`我在 GradSim 写了条剧情《${customEvent.title}》，点开试试你会怎么选：\n${shareBase()}#custom=${token}`)
      }
      return copy('GradSim · 局号 ' + seed + '，来试试同一局能走出几种结局？\n' + challengeUrl())
    }
    if (d.act === 'daily') return reset(seed === today() ? fresh() : today())
    if (d.act === 'new') return reset(fresh(), null, false)
    if (d.act === 'retry') return reset(seed, target, !!customEvent)
    if (d.act === 'card') return saveCard(g).catch(() => notify('未能保存，请复制战报'))
    if (d.act === 'share') {
      if (customEvent) {
        const token = await encodeCustom(customEvent)
        return copy(`GradSim 整活局 ｜${deck()[selected].name} →「${g.ending.name}」\n${g.ending.story}\n点开玩同一条整活剧情：\n${shareBase()}#custom=${token}`)
      }
      return copy('GradSim ｜' + deck()[selected].name + ' →「' + g.ending.name + '」\n' + g.ending.story + '\n同题挑战 · ' + version + ' 局号 ' + seed + '，你会怎么选？\n' + challengeUrl())
    }
    if (d.act === 'allpacks') {
      activePacks = activePacks.length === optionalPacks.length ? [] : optionalPacks.map(p => p.id)
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
      selected = 0
      render()
      return
    }
    if (d.pack) {
      const id = d.pack
      activePacks = activePacks.includes(id) ? activePacks.filter(x => x !== id) : normalizePackIds(manifest, [...activePacks, id])
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
      selected = 0
      render()
      return
    }
    if (d.act === 'roll') {
      const previous = deck()
      do { roll = (roll + 1) % 10001 } while (data.talents.length > 3 && deck().every(t => previous.includes(t)))
      selected = 0
    }
    if (d.act === 'continue') resume()
    if (d.pick !== undefined) selected = Number(d.pick)
    if (d.act === 'start') playing = true
    if (d.move !== undefined) moves = [...moves, Number(d.move)]
    if (d.back !== undefined) moves = moves.slice(0, Number(d.back))
    render()
    if (d.pick !== undefined || d.act === 'roll') $(d.act === 'roll' ? '.reroll' : '[aria-pressed="true"]').focus({preventScroll: true})
    else {
      window.scrollTo(0, 0)
      const h = $('.game h2') || $('h1')
      if (h) { h.tabIndex = -1; h.focus({preventScroll: true}) }
    }
  }
}

document.addEventListener('keydown', e => {
  if (dialog.open || e.repeat || e.isComposing || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return
  const index = ['a', 'b', 'c', 'd', '1', '2', '3', '4'].indexOf(e.key.toLowerCase())
  if (index < 0) return
  const btn = $('[data-' + (playing ? 'move' : 'pick') + '="' + index % 4 + '"]')
  if (btn && !btn.disabled) { e.preventDefault(); btn.click() }
})

async function loadHashCustom() {
  if (!location.hash.startsWith('#custom=')) return false
  const token = location.hash.slice(8)
  try {
    const ev = await decodeCustom(token)
    customEvent = ev
    if (ev.pack && ev.pack !== 'core' && !activePacks.includes(ev.pack)) {
      activePacks = normalizePackIds(manifest, [...activePacks, ev.pack])
      rebuildData()
    }
    playing = false
    moves = []
    target = null
    render()
    notify('已载入好友的整活剧情《' + ev.title + '》')
    return true
  } catch {
    notify('整活链接不完整或已损坏，已切回正常题库')
    return false
  }
}

window.addEventListener('hashchange', () => { loadHashCustom() })

const loadedCustom = await loadHashCustom()
if (!loadedCustom) {
  try {
    if (saved && sessionStorage.getItem(storageKey + '.open') === saved.seed &&
        performance.getEntriesByType('navigation')[0]?.type === 'reload') resume()
  } catch {}
  render()
}
