import {
  labels, statKeys, statHints, base, getStages,
  RARE_TALENTS, DOUBLE_TALENT_UNLOCK, CAT_SKINS, ACHIEVEMENTS,
  normalizePackIds, mergeCatalog, decodeCustom, encodeCustom
} from './schema.mjs'
import {apply, draw, run, book, huntSeed, reqOf} from './engine.mjs'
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
const fullData = mergeCatalog(manifest, catalog.packs, optionalPacks.map(p => p.id), RARE_TALENTS.map(t => t.id))
const all = book(fullData)

const fresh = () => Math.random().toString(36).slice(2, 8).toUpperCase()
const pad = n => String(n).padStart(2, '0')
const query = new URLSearchParams(location.search)
const safeSeed = s => typeof s === 'string' && /^[A-Z0-9]{1,12}$/.test(s)
const incoming = query.get('seed')?.toUpperCase()
const incomingMode = query.get('mode')
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10).replaceAll('-', '')
const url = 'https://github.com/wu-make/GradSim'
const site = 'https://wu-make.github.io/GradSim/'
const version = 'v1.2.2'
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

const savedMeta = read(storageKey + '.meta', {})
const meta = {
  ach: Array.isArray(savedMeta.ach) ? savedMeta.ach.filter(id => ACHIEVEMENTS.some(a => a.id === id)) : [],
  skin: CAT_SKINS.some(s => s.id === savedMeta.skin) ? savedMeta.skin : 'default',
  runs: Number.isInteger(savedMeta.runs) ? savedMeta.runs : 0
}

function unlockedRareIds() {
  return RARE_TALENTS.filter(t => found.length >= t.unlockAt).map(t => t.id)
}
function hasDoubleTalent() {
  return found.length >= DOUBLE_TALENT_UNLOCK
}
function isSkinUnlocked(skin) {
  return !skin.unlockBy || meta.ach.includes(skin.unlockBy)
}
function grantAch(id, newly) {
  if (!ACHIEVEMENTS.some(a => a.id === id) || meta.ach.includes(id)) return false
  meta.ach.push(id)
  if (newly) newly.push(ACHIEVEMENTS.find(a => a.id === id))
  save(storageKey + '.meta', meta)
  return true
}
function syncPassiveMeta(newly = null) {
  if (found.length >= 1) grantAch('first_run', newly)
  if (found.length >= 10) grantAch('collector_10', newly)
  const packsHit = new Set(found.map(id => all.find(e => e.id === id)?.pack).filter(p => p && p !== 'core'))
  if (['cs', 'biochem', 'humanities'].every(p => packsHit.has(p))) grantAch('all_packs', newly)
  if (!isSkinUnlocked(CAT_SKINS.find(s => s.id === meta.skin) || CAT_SKINS[0])) meta.skin = 'default'
}
syncPassiveMeta()

const savedPrefs = read(storageKey + '.prefs', {})
const prefs = {
  sound: false,
  night: false,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  packs: defaultPackIds,
  mode: 'full',
  ...savedPrefs
}
prefs.packs = Array.isArray(savedPrefs.packs) ? normalizePackIds(manifest, savedPrefs.packs) : [...defaultPackIds]
prefs.mode = prefs.mode === 'quick' ? 'quick' : 'full'

let mode = incomingMode === 'quick' || incomingMode === 'full' ? incomingMode : prefs.mode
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
let roll = 0, picked = [0], moves = [], playing = false
let data = mergeCatalog(manifest, catalog.packs, activePacks, unlockedRareIds())
let studioDraft = read(storageKey + '.studio', null) || defaultStudioDraft('office')
const studioState = {branch: 0, sampleIdx: 0}
let albumFilter = 'all'
let rewardTab = 'talents'
let recentUnlocks = []
let lastRunEndingKey = ''

function rebuildData() {
  data = mergeCatalog(manifest, catalog.packs, activePacks, unlockedRareIds())
}

const deck = () => draw(data.talents, seed + 't' + roll, 3)
const selectedTalents = () => {
  const d = deck()
  const maxPick = hasDoubleTalent() ? 2 : 1
  const clean = picked.filter(i => i >= 0 && i < d.length).slice(0, maxPick)
  if (!clean.length) clean.push(0)
  return clean.map(i => d[i])
}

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
  if (mode === 'quick') params.set('mode', 'quick')
  return site + '?' + params.toString()
}

let saved = read(storageKey + '.run', null)
function valid(r) {
  if (!r || r.version !== version || !safeSeed(r.seed) || !Number.isInteger(r.roll) || r.roll < 0 || r.roll > 10000 ||
      !Array.isArray(r.picked) || !r.picked.length || r.picked.length > 2 || !r.picked.every(n => [0, 1, 2].includes(n)) ||
      !Array.isArray(r.moves) || r.moves.length > 12 || !r.moves.every(n => Number.isInteger(n) && n >= 0 && n <= 6)) return false
  try {
    const pks = Array.isArray(r.packs) ? normalizePackIds(manifest, r.packs) : defaultPackIds
    const m = r.mode === 'quick' ? 'quick' : 'full'
    const d = mergeCatalog(manifest, catalog.packs, pks, unlockedRareIds())
    const dk = draw(d.talents, r.seed + 't' + r.roll, 3)
    run(d, r.seed, r.picked.map(i => dk[i]), r.moves, {mode: m})
    return true
  } catch { return false }
}
if (!valid(saved)) saved = null

function resume() {
  ;({seed, roll, picked, moves} = saved)
  mode = saved.mode === 'quick' ? 'quick' : 'full'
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
  picked = [0]
  moves = []
  target = goal
  recentUnlocks = []
  lastRunEndingKey = ''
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
  <p>${persistent ? '自动保留最近一局、题库偏好、成就与猫猫装扮。点左上角的猫可以回首页。' : '浏览器存储不可用。关闭此页后进度将丢失。'}</p>
  <button class="plain" id="clear">清除本机进度</button>`)
  for (const el of dialog.querySelectorAll('[data-pref]')) el.onchange = () => {
    prefs[el.dataset.pref] = el.checked
    appearance()
    if (el.dataset.pref === 'sound') beep([523, 659])
    save(storageKey + '.prefs', prefs)
  }
  $('#clear').onclick = () => {
    popup(`<h2>清空图鉴、成就和存档？</h2><p>已收集的 ${found.length} 个结局、${meta.ach.length} 个成就、最近一局和造梗草稿都会删除。此操作无法撤销。</p><div class="actions"><button class="plain" id="cancel">取消</button><button class="cta" id="confirm">确认清空</button></div>`)
    $('#cancel').onclick = () => dialog.close()
    $('#confirm').onclick = () => {
      found.length = 0
      meta.ach.length = 0
      meta.skin = 'default'
      meta.runs = 0
      saved = null
      studioDraft = defaultStudioDraft('office')
      save(storageKey, [])
      save(storageKey + '.meta', meta)
      save(storageKey + '.run', null)
      save(storageKey + '.studio', null)
      rebuildData()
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
  <p><b>完整生涯（12 步三幕，推荐）</b>：研途收集 3 件旧物并决定去留 → 参加「毕业答辩」拿评级奖励 → 入职闯过 3 道职场关（带对口旧物触发金色选项 D）→ 凭「年终绩效」冲刺补齐门槛 → 三年后选来信结局。</p>
  <p><b>经典速通（7 步）</b>：2 件旧物 + 2 道职场题，适合一两分钟快速刷图鉴。</p>
  <p><b>奖励机制</b>：精力归 0 再耗精力会因熬夜买外卖扣 1 点存款；收集满 3 / 6 / 10 / 15 个结局会逐步解锁稀有金色机制天赋和「双天赋开局」；完成成就还能给首页和海报的像素猫换装。</p>
  <details><summary>日常巅峰结局怎么算？</summary><p>完整生涯门槛：成果 8、精力 7、存款 6、人缘 7（速通模式分别为 6、6、5、6）。取达标属性中最高一项，均未达标也有普通生活结局。</p></details>
  <h3>同题挑战</h3><p>输入相同局号就能抽到相同的题。每日一局按北京时间零点更新。</p>
  <div class="preset-row">${presetLinks}</div>
  <form><input aria-label="局号" maxlength="12" pattern="[A-Za-z0-9]{1,12}" required value="${seed}"><button class="plain">按局号开局</button></form>`)
  for (const btn of dialog.querySelectorAll('[data-preset]')) {
    btn.onclick = () => { dialog.close(); reset(btn.dataset.preset) }
  }
  $('form').onsubmit = e => { e.preventDefault(); const s = $('form input').value.toUpperCase(); dialog.close(); reset(s) }
}

function renderRewardsModal() {
  const nextMilestone = [3, 6, 10, 15].find(n => found.length < n)
  const pct = Math.min(100, Math.round(found.length / DOUBLE_TALENT_UNLOCK * 100))

  const talentCards = [
    ...RARE_TALENTS.map(t => {
      const ok = found.length >= t.unlockAt
      return `<div class="reward-card ${ok ? 'unlocked' : 'locked'}">
        <div class="rc-icon">${icon(t.id)}</div>
        <div class="rc-body">
          <div class="rc-top"><b>${esc(t.name)}</b><span class="rbadge ${ok ? 'ok' : ''}">${ok ? '✓ 已加入开局抽卡池' : '收集 ' + t.unlockAt + ' 个结局解锁（还差 ' + (t.unlockAt - found.length) + '）'}</span></div>
          <p>${esc(t.text)}</p>
        </div>
      </div>`
    }),
    `<div class="reward-card ${hasDoubleTalent() ? 'unlocked' : 'locked'}">
      <div class="rc-icon">${icon('studio')}</div>
      <div class="rc-body">
        <div class="rc-top"><b>双天赋开局特权</b><span class="rbadge ${hasDoubleTalent() ? 'ok' : ''}">${hasDoubleTalent() ? '✓ 已生效（大厅三选二）' : '收集 ' + DOUBLE_TALENT_UNLOCK + ' 个结局解锁（还差 ' + (DOUBLE_TALENT_UNLOCK - found.length) + '）'}</span></div>
        <p>开局抽到三张天赋卡时，可以同时带上两张进入生涯，组合更多隐藏套路。</p>
      </div>
    </div>`
  ].join('')

  const skinCards = CAT_SKINS.map(s => {
    const ok = isSkinUnlocked(s)
    const active = meta.skin === s.id
    return `<button type="button" class="skin-card ${active ? 'on' : ''} ${ok ? '' : 'locked'}" data-skin="${s.id}" ${ok ? '' : 'disabled'}>
      <div class="skin-art">${catScene('idle', s.id)}</div>
      <b>${esc(s.name)}</b>
      <small>${active ? '当前穿戴' : ok ? '点击换装' : esc(s.desc)}</small>
    </button>`
  }).join('')

  const achCards = ACHIEVEMENTS.map(a => {
    const ok = meta.ach.includes(a.id)
    return `<div class="ach-row ${ok ? 'ok' : ''}">
      <span class="ach-dot">${ok ? '✓' : '○'}</span>
      <div><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>
      <span class="ach-rew">${esc(a.reward)}</span>
    </div>`
  }).join('')

  popup(`<h2>成长奖励与成就</h2>
  <div class="tabs">
    <button type="button" class="tab ${rewardTab === 'talents' ? 'on' : ''}" data-rtab="talents">稀有天赋路线 <small>${unlockedRareIds().length + (hasDoubleTalent() ? 1 : 0)}/4</small></button>
    <button type="button" class="tab ${rewardTab === 'skins' ? 'on' : ''}" data-rtab="skins">猫猫装扮与成就 <small>${meta.ach.length}/${ACHIEVEMENTS.length}</small></button>
  </div>
  ${rewardTab === 'talents' ? `
    <div class="mile-bar">
      <div class="row"><b>图鉴收录进度：${found.length} / ${DOUBLE_TALENT_UNLOCK}</b><small>${nextMilestone ? '再收 ' + (nextMilestone - found.length) + ' 个结局解锁下一项奖励' : '已解锁全部机制奖励！'}</small></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
    </div>
    <div class="reward-list">${talentCards}</div>
  ` : `
    <h3>选择像素猫装扮（首页与海报同步生效）</h3>
    <div class="skin-grid">${skinCards}</div>
    <h3>里程碑成就</h3>
    <div class="ach-list">${achCards}</div>
  `}`, true)

  for (const t of dialog.querySelectorAll('[data-rtab]')) {
    t.onclick = () => { rewardTab = t.dataset.rtab; renderRewardsModal() }
  }
  for (const btn of dialog.querySelectorAll('[data-skin]')) {
    btn.onclick = () => {
      meta.skin = btn.dataset.skin
      save(storageKey + '.meta', meta)
      beep([523, 659])
      render()
      renderRewardsModal()
      notify('已换上「' + CAT_SKINS.find(s => s.id === meta.skin).name + '」')
    }
  }
}

$('#rewards').onclick = () => renderRewardsModal()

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
  <p>收集结局会自动解锁稀有金色天赋与双天赋开局。点「找线索」会自动开启所需方向并抽到对应故事。</p>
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
    reset(huntSeed(data, goal, mode), goal)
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
    onCopy: async value => {
      if (value.includes('#custom=')) grantAch('studio_maker')
      await copy(value)
      renderNavBadges()
    },
    onPlay: ev => {
      grantAch('studio_maker')
      customEvent = ev
      if (ev.pack && ev.pack !== 'core' && !activePacks.includes(ev.pack)) {
        activePacks = normalizePackIds(manifest, [...activePacks, ev.pack])
        rebuildData()
      }
      dialog.close()
      seed = fresh()
      roll = 0
      picked = [0]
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
  const overwork = stats.energy === 0 && (effect.energy || 0) < 0
  const combined = overwork ? {...effect, cash: (effect.cash || 0) - 1} : effect
  const next = apply(stats, combined)
  const pills = Object.keys(effect).map(k => {
    const diff = next[k] - stats[k]
    return diff ? '<span class="' + (diff > 0 ? 'plus' : 'minus') + '">' + labels[k] + ' ' + (diff > 0 ? '+' : '−') + Math.abs(diff) + '</span>' : ''
  }).filter(Boolean)
  if (overwork) pills.push('<span class="minus">过劳 存款 −1</span>')
  return pills.join('') || '属性不变'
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
  art.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(catScene(mood, meta.skin).replace('<svg ', '<svg width="604" height="352" '))
  await art.decode()
  ctx.drawImage(art, 238, 42, 604, 352)

  rect(66, 434, 962, 850, ink)
  rect(54, 422, 962, 850, ink)
  rect(61, 429, 948, 836, '#fffef8')

  const idx = all.findIndex(e => e.id === g.ending.id)
  const modeLabel = g.mode === 'full' ? '完整生涯' : '经典速通'
  const tagText = g.ending.custom
    ? 'GradSim    /    ★ 整活特供结局'
    : g.ending.kind === 'pair'
      ? 'GradSim    /    ★ 双线隐藏 #' + pad(idx + 1)
      : 'GradSim    /    结局 #' + pad(idx + 1) + ' · ' + modeLabel
  line(tagText, 106, 510, 32, violet)
  if (isSpecial || g.defense?.grade === 'excellent' || g.perf?.grade === 'S') {
    const stamp = g.ending.custom ? '好友整活' : g.ending.kind === 'pair' ? 'SSR 隐藏' : g.perf?.grade === 'S' ? '绩效 S' : '优秀毕业'
    rect(822, 474, 136, 44, gold)
    line(stamp, 840, 505, 24, ink, 114)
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

  const statBarY = Math.min(Math.max(y + 56, 954), 1014)
  const statText = Object.entries(g.stats).map(([k, v]) => labels[k] + ' ' + v).join('   ·   ')
  rect(106, statBarY - 34, 850, 48, '#f2ecff')
  line(statText, 130, statBarY + 1, 27, ink, 800)

  const keptNames = g.items.filter(i => i.kept).map(i => i.path.item)
  if (keptNames.length) {
    line('随身旧物：' + keptNames.join('  ＋  '), 106, statBarY + 48, 24, '#5c5474')
  }

  rect(106, 1094, 850, 4, ink)
  const talentNames = selectedTalents().map(t => t.name).join(' + ')
  const footerMeta = g.ending.author
    ? '天赋 · ' + talentNames + '   /   编剧 ' + g.ending.author
    : '天赋 · ' + talentNames + '   /   局号 ' + seed
  line(footerMeta, 106, 1158, 30, violet)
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
  const targetStep = mode === 'quick' ? 4 : 7
  const when = customEvent.kind === 'arc' ? '开局第一幕触发' : `入职第一天（第 ${targetStep + 1} 步）触发`
  const jump = inGame && customEvent.kind === 'office' && moves.length < targetStep
    ? '<button type="button" class="mini" data-act="jumpcustom">直达本题 →</button>' : ''
  return `<div class="custom-banner">
    <span><b>★ 整活局</b> 《${esc(customEvent.title)}》${by} <small>${when}</small></span>
    <span class="custom-btns">${jump}<button type="button" class="mini" data-act="remix">改一改</button><button type="button" class="mini" data-act="exitcustom">退出</button></span>
  </div>`
}

function nextRewardHint() {
  const nextRare = RARE_TALENTS.find(t => found.length < t.unlockAt)
  if (nextRare) {
    return `🎁 再收录 ${nextRare.unlockAt - found.length} 个结局解锁稀有金色天赋「${nextRare.name}」 · 查看奖励 →`
  }
  if (!hasDoubleTalent()) {
    return `🎁 再收录 ${DOUBLE_TALENT_UNLOCK - found.length} 个结局解锁「双天赋开局」特权 · 查看奖励 →`
  }
  return `★ 已解锁全部稀有机制天赋与双天赋开局 · 已达成 ${meta.ach.length}/${ACHIEVEMENTS.length} 成就 · 换装 →`
}

function home() {
  const allOn = activePacks.length === optionalPacks.length
  const totalEndings = book(data).length
  const packChips = optionalPacks.map(p => {
    const on = activePacks.includes(p.id)
    return `<button type="button" class="pack-chip ${on ? 'on' : ''}" data-pack="${p.id}" aria-pressed="${on}">
      <span class="check">${on ? '✓' : ''}</span><b>${esc(p.short)}</b><small>${catalog.packs[p.id].arcs.length} 主线</small></button>`
  }).join('')
  const doubleOn = hasDoubleTalent()
  const currentDeck = deck()
  const activePicks = picked.filter(i => i >= 0 && i < currentDeck.length)

  return `<section class="hero">
  <div class="intro"><span class="badge">★　三幕生涯 · 多学科共创</span>
  <h1>研究生<span class="slash"> / </span>打工人<br><em>求生模拟器</em></h1>
  <p>从研一、毕业答辩到职场年终，带走旧物，收一封迟到的来信。</p></div>
  <div class="scene">${catScene('idle', meta.skin)}</div></section>
  <section class="panel lobby">
  ${customBanner(false)}
  ${!customEvent && saved && saved.moves.length < getStages(saved.mode).length ? '<button data-act="continue" class="continue">↳ 继续上次的模拟 · ' + getStages(saved.mode)[saved.moves.length] + '　' + saved.seed + ' →</button>' : ''}
  ${target ? '<div class="focus">图鉴线索　' + esc(target.hint) + '</div>' : ''}
  <div class="mode-bar">
    <div class="seg mode-seg">
      <button type="button" class="${mode === 'full' ? 'on' : ''}" data-mode="full">完整生涯 · 12 步 <small>含答辩与年终奖</small></button>
      <button type="button" class="${mode === 'quick' ? 'on' : ''}" data-mode="quick">经典速通 · 7 步</button>
    </div>
    <button type="button" class="reward-teaser" data-act="openrewards">${esc(nextRewardHint())}</button>
  </div>
  <div class="row pack-head"><h2><i>01</i> 选学科题库 <small>含通用研途 · ${data.arcs.length} 主线 / ${totalEndings} 结局</small></h2>
  <button data-act="allpacks" class="reroll">${allOn ? '仅玩通用' : '全选方向'}</button></div>
  <div class="packs">${packChips}</div>
  <div class="row"><h2><i>02</i> 选择开局天赋 <small>${doubleOn ? '三选二 · 已解锁双天赋' : '三选一'}</small></h2>
  <button data-act="roll" class="reroll"><b>⟳</b> 换一批</button></div>
  <div class="cards">${currentDeck.map((t, i) => `<button data-pick="${i}" aria-pressed="${activePicks.includes(i)}" class="talent ${t.rare ? 'rare' : ''}">
  ${icon(t.id)}<strong>${esc(t.name)}${t.rare ? '<span class="rtag">★ 稀有</span>' : ''}</strong><span class="radio"></span><span class="desc">${esc(t.text)}</span><span class="effects">${changes(t.effect, base)}${t.perk ? '<span class="perk-pill">' + esc(t.perk) + '</span>' : ''}</span></button>`).join('')}</div>
  <div class="launch">
  <button class="cta start" data-act="start">${customEvent ? '开始整活局' : seed === today() ? '开始今日挑战' : mode === 'full' ? '开始完整生涯' : '开始速通模拟'} ${arrow}</button>
  <button class="plain daily" data-act="daily">${seed === today() ? '切换随机局' : '每日一局'} <small>${seed === today() ? '↻' : today().slice(4, 6) + '/' + today().slice(-2)}</small></button>
  </div>
  </section>`
}

function handleEndingProgress(g) {
  const key = seed + ':' + g.mode + ':' + moves.join(',') + ':' + g.ending.id
  if (key === lastRunEndingKey) return
  lastRunEndingKey = key
  recentUnlocks = []

  if (g.ending.custom) {
    beep([523, 659, 784, 1047])
    return
  }
  const prevRare = new Set(unlockedRareIds())
  const beforeDouble = hasDoubleTalent()
  let newEnding = false
  if (!found.includes(g.ending.id)) {
    found.push(g.ending.id)
    save(storageKey, found)
    newEnding = true
  }
  meta.runs = (meta.runs || 0) + 1
  const newAchs = []
  grantAch('first_run', newAchs)
  if (g.mode === 'full') grantAch('full_clear', newAchs)
  if (g.defense?.grade === 'excellent') grantAch('excellent_grad', newAchs)
  if (g.bonusCount >= 2) grantAch('bonus_twice', newAchs)
  if (g.ending.kind === 'pair') grantAch('first_pair', newAchs)
  syncPassiveMeta(newAchs)
  save(storageKey + '.meta', meta)

  const afterRare = unlockedRareIds()
  if (afterRare.length > prevRare.size) {
    rebuildData()
    for (const rt of RARE_TALENTS) {
      if (found.length >= rt.unlockAt && !prevRare.has(rt.id)) {
        recentUnlocks.push(`★ 解锁稀有机制天赋「${rt.name}」：${rt.perk}`)
      }
    }
  }
  if (!beforeDouble && hasDoubleTalent()) {
    recentUnlocks.push('★ 解锁「双天赋开局」特权：开局可同时携带 2 个天赋！')
  }
  for (const a of newAchs) {
    recentUnlocks.push(`🏆 达成成就「${a.name}」→ ${a.reward}`)
  }

  if (newEnding || recentUnlocks.length) {
    beep([523, 659, 784, 1047])
    notify(recentUnlocks.length ? '解锁了新奖励！' : ('新结局已收录' + (persistent ? '' : ' · 仅本次有效')))
  } else if (g.ending.custom) {
    beep([523, 659, 784, 1047])
  }
}

function game(g) {
  const {step, totalSteps, stageName, act, stats, prevStats, lastEcho, items, bonusLookup, usedBonusIds, activePairs, defense, perf, event, ending, history, ordinaryTarget} = g
  let trace = []
  if (ending) {
    handleEndingProgress(g)
    trace = history.map((_, i) => i)
  }

  const actTitle = act === 1 ? '第一幕 · 研途岁月' : act === 2 ? '第二幕 · 职场闯关' : '第三幕 · 命运回响'
  const milestoneSteps = g.mode === 'full' ? new Set([6, 10]) : new Set()
  const timeline = `<div class="progress">${Array.from({length: totalSteps}, (_, i) =>
    `<span class="${i <= step ? 'on' : ''} ${milestoneSteps.has(i) ? 'mile' : ''}"></span>`).join('')}</div>`

  const statBoxes = statKeys.map(k => {
    const v = stats[k]
    const diff = step > 0 && !ending ? v - prevStats[k] : 0
    const goal = ordinaryTarget[k] || 6
    const pct = Math.min(100, Math.round(v / goal * 100))
    const warn = k === 'energy' && v <= 1
    const peaked = v >= goal
    const sub = k === 'energy' && v === 0
      ? '过劳 · 再耗扣存款'
      : peaked ? '✓ 已达巅峰线' : `巅峰 ≥ ${goal}`
    return `<div class="stat-card ${warn ? 'warn' : peaked ? 'peaked' : ''}">
      <div class="stat-top"><span>${labels[k]}</span><b>${v}</b>${diff ? `<em class="delta ${diff > 0 ? 'plus' : 'minus'}">${diff > 0 ? '+' : '−'}${Math.abs(diff)}</em>` : ''}</div>
      <div class="stat-bar"><i style="width:${pct}%"></i></div>
      <small title="${esc(statHints[k])}">${sub}</small>
    </div>`
  }).join('')

  const earned = items.filter(i => {
    if (!i.kept) return false
    const {stat, min} = reqOf(i.path, g.mode, g.hasTailor)
    return stats[stat] >= min
  })
  const tip = target && !ending ? '<div class="focus">图鉴线索　' + esc(target.hint) + '</div>' : ''
  const echoStrip = !ending && lastEcho ? `<div class="echo">↳ ${esc(lastEcho)}</div>` : ''
  const finalStepIdx = totalSteps - 1
  const arcCount = g.mode === 'quick' ? 2 : 3
  const progressText = ending
    ? (ending.custom ? '好友整活结局' : '已收集 ' + found.length + ' / ' + all.length)
    : step === finalStepIdx ? '选择你的结局'
      : event.milestone ? event.milestone
        : step < arcCount ? '收集旧物'
          : step < arcCount * 2 ? '决定去留'
            : `已达标 ${earned.length} / ${items.filter(i => i.kept).length || items.length}`

  const packTag = !ending && event._pack && event._pack !== 'core' && !event._custom
    ? `<span class="etag">${esc(packMeta[event._pack]?.short || event._pack)}</span>` : ''
  const authorTag = !ending && event.author
    ? `<span class="etag">${event._custom ? '编剧 · ' : '梗源 @'}${esc(event.author)}</span>` : ''
  const endingIdx = ending && !ending.custom ? all.findIndex(c => c.id === ending.id) : -1
  const endingBadge = ending
    ? (ending.custom ? '★　整活特供结局' : ending.kind === 'pair' ? '★　双线隐藏 #' + pad(endingIdx + 1) : '★　结局 #' + pad(endingIdx + 1))
    : ''

  const runBadges = ending ? [
    defense ? `<span class="etag">答辩：${esc(defense.badge)}</span>` : '',
    perf ? `<span class="etag">${esc(perf.badge)}</span>` : '',
    g.bonusCount ? `<span class="etag">触发 ${g.bonusCount} 次旧物彩蛋</span>` : ''
  ].filter(Boolean).join('') : ''

  const unlockBox = ending && recentUnlocks.length
    ? `<div class="unlock-box"><b>🎉 本局新解锁奖励</b><ul>${recentUnlocks.map(x => `<li>${esc(x)}</li>`).join('')}</ul><button type="button" class="mini" data-act="openrewards">去换装 / 查看奖励 →</button></div>` : ''

  const inventoryHtml = !ending && items.length ? `<aside class="inv-wrap">
    <div class="inv-head"><b>随身旧物与来信进度</b><small>保留并达标后，三年后解锁专属来信</small></div>
    <div class="inv-grid">${items.map(item => {
      const {path: p, id, kept} = item
      const {stat, min} = reqOf(p, g.mode, g.hasTailor)
      const cur = stats[stat]
      const ok = kept !== false && cur >= min
      const pct = Math.min(100, Math.round(cur / min * 100))
      const hasHook = bonusLookup.has(id)
      const hookUsed = usedBonusIds.has(id)
      return `<div class="inv-card ${kept === false ? 'dropped' : ok ? 'earned' : ''}">
        <div class="inv-top"><b>${esc(p.item)}</b><span>${kept === false ? '已放下' : ok ? '✓ 已达标' : `${labels[stat]} ${cur}/${min}`}</span></div>
        ${kept !== false ? `<div class="inv-bar"><i style="width:${pct}%"></i></div>` : ''}
        <small>${kept === false ? '不再触发来信' : ok ? '三年后可回信' : `还差 ${min - cur} 点${labels[stat]}`}${kept !== false && hasHook ? (hookUsed ? ' · ✓ 职场已派上用场' : ' · 职场有彩蛋') : ''}</small>
      </div>`
    }).join('')}</div>
    ${activePairs.length ? `<div class="resonance">★ 双线共鸣！手上的两件旧物对上了暗号，保留到底将解锁隐藏来信</div>` : ''}
  </aside>` : ''

  const stepBadge = event._custom
    ? '★ 整活特供'
    : event.milestone
      ? '★ 阶段大考 · ' + esc(event.milestone)
      : event.from
        ? '旧物 · ' + esc(event.from)
        : step === finalStepIdx
          ? '最终抉择'
          : step < arcCount ? '校园事件' : '职场事件'

  const choiceLetters = 'ABCDEF'

  return `<div class="play">${customBanner(true)}${tip}
  <div class="row"><h2>${ending ? '人生结算' : stageName}</h2><small>${ending ? (g.mode === 'full' ? '完整生涯 FIN' : '速通 FIN') : `${actTitle} · ${pad(step + 1)} / ${pad(totalSteps)}`}</small></div>
  ${timeline}
  <div class="stats">${statBoxes}</div>
  ${echoStrip}
  <section class="panel game ${ending ? 'result' : ''}">
  <div class="mascot">${esc(progressText)} ${icon(ending ? 'hair' : event.milestone ? 'money' : step < arcCount * 2 ? 'bag' : step < finalStepIdx ? 'cup' : 'chat')}</div>
  ${ending ? `
  <span class="badge">${endingBadge}</span>${ending.author ? `<span class="etag">${ending.custom ? '编剧 · ' : '梗源 @'}${esc(ending.author)}</span>` : ''}${runBadges}
  <h2>${esc(ending.name)}</h2><p>${esc(ending.story)}</p>
  ${unlockBox}
  <div class="actions"><button class="plain" data-act="card">保存结局图</button><button class="plain" data-act="share">复制战报</button><button class="plain" data-act="retry">同局重玩</button><button class="cta" data-act="new">新开一局 ${arrow}</button></div>
  <div class="after"><button data-act="collection">还有 ${all.length - found.length} 个结局待发现 ↗</button><button data-act="openrewards">奖励与装扮 (${meta.ach.length}/${ACHIEVEMENTS.length}) ↗</button><button data-act="openstudio">我也写个梗 ↗</button><a href="${url}" target="_blank" rel="noopener">★ GitHub Star</a></div>
  <h3>这一路你做了什么？</h3>
  ${trace.map(i => `<button class="history" data-back="${i}"><small>${esc(history[i].stage)}</small> ${esc(history[i].label)} <b>↶ 改写</b></button>`).join('')}
  ` : `
  <span class="badge">${stepBadge}</span>${packTag}${authorTag}
  <h2>${esc(event.title)}</h2><p>${esc(event.text)}</p>
  ${event.milestoneReward ? `<div class="mile-reward">🎁 阶段奖励已发放：${esc(event.milestoneReward)}</div>` : ''}
  ${event.choices.map((c, i) => `<button class="choice ${c.special || i === 3 && step < finalStepIdx && !event.milestone ? 'special' : ''}" data-move="${i}" ${c.reason ? 'disabled' : ''}><i>${choiceLetters[i]}</i><span>${esc(c.label)}<small>${esc(c.item ? '获得旧物「' + c.item + '」· 留到毕业解锁职场彩蛋与来信' : c.note || '')}</small></span>
    <span class="effects">${c.effect ? changes(c.effect, stats) : esc(c.reason || (c.custom ? '整活结局' : found.includes(c.id) ? '已收录' : '未收录'))}</span></button>`).join('')}
  `}</section>
  ${inventoryHtml}
  ${!ending && step ? '<button class="back" data-back="' + (step - 1) + '">↶ 回到上一步</button>' : ''}
  </div>`
}

function renderNavBadges() {
  $('#album').innerHTML = '<span>结局</span>图鉴 <small>' + found.length + '/' + all.length + '</small>'
  $('#rewards').innerHTML = '奖励 <small>' + meta.ach.length + '/' + ACHIEVEMENTS.length + '</small>'
}

function render() {
  const g = playing ? run(data, seed, selectedTalents(), moves, {mode, custom: customEvent}) : null
  if (playing && !customEvent) {
    saved = {version, mode, seed, roll, picked: [...picked], packs: [...activePacks], moves: [...moves], target: target?.id}
    save(storageKey + '.run', saved)
  }
  try { sessionStorage.setItem(storageKey + '.open', playing && !customEvent ? seed : '') } catch {}
  $('#app').innerHTML = (g ? game(g) : home()) + `<footer><button data-act="challenge" title="复制同题链接">${customEvent ? '复制整活链接 ↗' : '局号 <b>' + seed + '</b> · 邀请同玩 ↗'}</button>
    <a href="${url}" target="_blank" rel="noopener">★ GitHub　${version}</a></footer>`
  renderNavBadges()

  $('#app').onclick = async e => {
    const btn = e.target.closest('button')
    if (!btn || btn.disabled) return
    const d = btn.dataset
    beep([d.back !== undefined ? 392 : 523])
    if (d.act === 'collection') return $('#album').click()
    if (d.act === 'openrewards') return renderRewardsModal()
    if (d.act === 'openstudio') return openStudio()
    if (d.act === 'remix') return openStudio(customEvent)
    if (d.act === 'exitcustom') return reset(fresh(), null, false)
    if (d.act === 'jumpcustom') {
      const targetStep = mode === 'quick' ? 4 : 7
      if (customEvent?.kind === 'office' && moves.length < targetStep) {
        while (moves.length < targetStep) moves.push(0)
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
      const tNames = selectedTalents().map(t => t.name).join(' + ')
      if (customEvent) {
        const token = await encodeCustom(customEvent)
        return copy(`GradSim 整活局 ｜${tNames} →「${g.ending.name}」\n${g.ending.story}\n点开玩同一条整活剧情：\n${shareBase()}#custom=${token}`)
      }
      return copy(`GradSim ｜${tNames} →「${g.ending.name}」\n${g.ending.story}\n同题挑战 · ${version} 局号 ${seed}，你会怎么选？\n${challengeUrl()}`)
    }
    if (d.mode) {
      mode = d.mode === 'quick' ? 'quick' : 'full'
      prefs.mode = mode
      save(storageKey + '.prefs', prefs)
      render()
      return
    }
    if (d.act === 'allpacks') {
      activePacks = activePacks.length === optionalPacks.length ? [] : optionalPacks.map(p => p.id)
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
      picked = [0]
      render()
      return
    }
    if (d.pack) {
      const id = d.pack
      activePacks = activePacks.includes(id) ? activePacks.filter(x => x !== id) : normalizePackIds(manifest, [...activePacks, id])
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
      picked = [0]
      render()
      return
    }
    if (d.act === 'roll') {
      const previous = deck()
      do { roll = (roll + 1) % 10001 } while (data.talents.length > 3 && deck().every(t => previous.includes(t)))
      picked = [0]
    }
    if (d.act === 'continue') resume()
    if (d.pick !== undefined) {
      const idx = Number(d.pick)
      if (hasDoubleTalent()) {
        if (picked.includes(idx)) {
          if (picked.length > 1) picked = picked.filter(x => x !== idx)
        } else {
          picked = picked.length >= 2 ? [picked[1], idx] : [...picked, idx]
        }
      } else {
        picked = [idx]
      }
    }
    if (d.act === 'start') playing = true
    if (d.move !== undefined) moves = [...moves, Number(d.move)]
    if (d.back !== undefined) {
      moves = moves.slice(0, Number(d.back))
      recentUnlocks = []
      lastRunEndingKey = ''
    }
    render()
    if (d.pick !== undefined || d.act === 'roll') $(d.act === 'roll' ? '.reroll' : `[data-pick="${picked.at(-1)}"]`)?.focus({preventScroll: true})
    else {
      window.scrollTo(0, 0)
      const h = $('.game h2') || $('h1')
      if (h) { h.tabIndex = -1; h.focus({preventScroll: true}) }
    }
  }
}

document.addEventListener('keydown', e => {
  if (dialog.open || e.repeat || e.isComposing || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return
  const letters = ['a', 'b', 'c', 'd', 'e', 'f']
  const nums = ['1', '2', '3', '4', '5', '6']
  let idx = letters.indexOf(e.key.toLowerCase())
  if (idx < 0) idx = nums.indexOf(e.key)
  if (idx < 0) return
  if (!playing && idx > 2) return
  const btn = $('[data-' + (playing ? 'move' : 'pick') + '="' + idx + '"]')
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
