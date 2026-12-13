import {
  labels, statKeys, statHints, base, getStages,
  RARE_TALENTS, DOUBLE_TALENT_UNLOCK, CAT_SKINS, ACHIEVEMENTS,
  normalizePackIds, mergeCatalog, decodeCustom, encodeCustom
} from './schema.mjs'
import {apply, draw, run, book, huntSeed, reqOf, advisor, profile, memories, memoryOf} from './engine.mjs'
import {chooseStart, opening, markFinished, readRelay, turningPoint} from './journeys.mjs'
import {secrets, earnedStamps} from './secrets.mjs'
import {chatScene, chatReply} from './scenes.mjs'
import {plays, episode} from './episodes.mjs'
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
const version = 'v1.4.0'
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
function newLog(src={}) {
  const ids = values => fullData.arcs.filter(a=>Array.isArray(values)&&values.includes(a.id)).map(a=>a.id)
  return {
    dry:[1,2,3].includes(src?.dry)?src.dry:0,
    seen:ids(src?.seen), recent:Array.isArray(src?.recent)?src.recent.slice(0,3).map(ids):[],
    teacher:fullData.mentors.find(m=>m.id===src?.teacher)?.id||''
  }
}
const meta = {
  log:newLog(savedMeta.log),
  stamps:Array.isArray(savedMeta.stamps)?[...new Set(savedMeta.stamps.filter(id=>secrets.some(s=>s.id===id)))]:[],
  ach: Array.isArray(savedMeta.ach) ? savedMeta.ach.filter(id => ACHIEVEMENTS.some(a => a.id === id)) : [],
  skin: CAT_SKINS.some(s => s.id === savedMeta.skin) ? savedMeta.skin : 'default',
  extras: Array.isArray(savedMeta.extras)?[...new Set(savedMeta.extras.filter(x=>/^(tutor|desk)-[0-3]$/.test(x)))]:[],
  learned: memories.filter(m=>Array.isArray(savedMeta.learned)&&savedMeta.learned.includes(m.id)).map(m=>m.id),
  lastItem: typeof savedMeta.lastItem==='string'?savedMeta.lastItem.slice(0,30):'',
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
let memory='', lockedCards=null
let roll = 0, picked = [0], moves = [], playing = false
let data = mergeCatalog(manifest, catalog.packs, activePacks, unlockedRareIds())
let automatic=!safeSeed(incoming)
function suggestSeed(){
  if(automatic&&!customEvent)seed=chooseStart(data,mode,meta.log,fresh)
}
suggestSeed()
let turns=[], trails=[], counted=false, newStamps=[], stampGroup='最近'
const boundary=()=>turns.at(-1)||0
const replayGame=path=>run(data,seed,selectedTalents(),path,{mode,custom:customEvent,memory})
function clearRoute(){
  turns=[]
  trails=[]
  counted=false
  newStamps=[]
  recentUnlocks=[]
  lastRunEndingKey=''
}
function relayPool(packs){
  return mergeCatalog(manifest,catalog.packs,packs,RARE_TALENTS.map(t=>t.id))
}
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
  if(playing && lockedCards)return lockedCards
  const d = deck()
  const maxPick = hasDoubleTalent() ? 2 : 1
  const clean = picked.filter(i => i >= 0 && i < d.length).slice(0, maxPick)
  if (!clean.length) clean.push(0)
  return clean.map(i => d[i])
}

function packQuery() {
  const sorted = [...activePacks].sort()
  return sorted.length ? sorted.join(',') : 'core'
}

function shareBase() {
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    return location.origin + location.pathname
  }
  return site
}

function challengeUrl(compare=false) {
  const params = new URLSearchParams({seed,mode,packs:packQuery()})
  const hash = compare ? '#duel='+[version,selectedTalents().map(t=>t.id).join(','),memory||'-',moves.join('')].join('~') : ''
  return site+'?'+params.toString()+hash
}

function parseDuel(hash) {
  if(!hash.startsWith('#duel=')||hash.length>180) return null
  const [v,ids,rec,path,...rest]=hash.slice(6).split('~')
  if(![version,'v1.3.0'].includes(v)||rest.length||!ids||!path||!/^[0-6]+$/.test(path)||path.length!==getStages(mode).length)return null
  const cards=ids.split(',').map(id=>fullData.talents.find(t=>t.id===id))
  if(cards.length>2||!cards.every(Boolean)||new Set(cards).size!==cards.length)return null
  if(rec!=='-'&&!memories.some(m=>m.id===rec))return null
  try{
    const g=run(data,seed,cards,Array.from(path,Number),{mode,memory:rec})
    if(!g.ending)return null
    return {hash,game:g,seed,mode,packs:packQuery()}
  }catch{return null}
}
let duel=parseDuel(location.hash)
function sameDuel(){
  return duel&&duel.seed===seed&&duel.mode===mode&&duel.packs===packQuery()&&!customEvent
}
function clearDuel(){
  duel=null
  if(location.hash.startsWith('#duel=')){
    try {history.replaceState(null,'',location.pathname+location.search)} catch{}
  }
}
function reportHtml(g) {
  const p=profile(g)
  const r=g.record
  const other=sameDuel()?duel.game:null
  let vs=''
  if(other){
    const comparable=g.history.map(h=>[h,other.history.find(x=>x.key===h.key)]).filter(([,x])=>x)
    const common=comparable.filter(([h,x])=>h.action===x.action)
    const first=comparable.find(([h,x])=>h.action!==x.action)?.[0]
    const line=(label,x,y)=>'<div><span>'+label+'</span><b>'+esc(x)+'</b><b>'+esc(y)+'</b></div>'
    vs=`<section class="versus"><h3>你们有 ${common.length} / ${comparable.length} 道同题选得一样</h3>
      ${line('同局对照','你','好友')}${line('结局',g.ending.name,other.ending.name)}
      ${statKeys.map(k=>line(labels[k],g.stats[k],other.stats[k])).join('')}
      ${first?'<small>第一次选得不同 · '+esc(first.title)+'</small>':''}</section>`
  }
  const keyMoments=g.history.filter(h=>h.points===2).map(h=>h.stage)
  const reason=g.perf?.missed.length?'<div class="report-note">错过 S 级的原因 · '+esc(g.perf.missed.join('，'))+'</div>':''
  return `<section class="identity">
    <div class="ident-top">${icon(p.iconId)}<div><small>人生鉴定书　/　${esc(seed)}</small><h3>${p.name}</h3></div></div>
    <p>${p.quote}</p>
    <div class="counters">${p.counts.map(([key,n])=>'<div><b>'+n+'</b><small>'+key+'</small></div>').join('')}</div>
    ${g.mode==='full'?'<div class="report-note">'+esc(g.mentor.name)+(r.mentorOK?'兑现了约定':'的约定未完成')+' · 答辩 '+r.points+'/6 · '+(r.interview?'终面出彩':'正常录用')+'<br>'+(keyMoments.length?'拿到加分的环节 · '+keyMoments.join('、'):'三轮答辩均拿到基础分')+'</div>':''}
    ${reason}
  </section>${vs}`
}

function panelForMentor(g){
  const {mentor:m,record:r,step}=g
  if(g.mode==='quick'||g.ending)return ''
  let line=step<6?m.tip+'，可获'+Object.entries(m.reward).map(([k,v])=>labels[k]+' +'+v).join('、'):step<=8?'答辩 '+r.points+' / 6 · 5 分优秀，4 分通过，3 分压线':step<13?'终面'+(r.interview?'出彩':'正常录用')+' · 试用期可以还清人情':'年终评级已定，最后一次调整来信属性'
  if(step===9)line='答辩 '+r.points+' / 6 · '+g.defense.badge
  if(step===12)line='评级前的最后一题，点此查看 S 级条件'
  if(step===14)line='来信已经寄到，选一封，或过自己的日子。'
  const msg=step===0?'「'+m.quote+'」':step<6?'导师约定':step<=8?(r.mentorOK?'约定达成':'未达约定'):step===9?'毕业评语':'职场手记'
  return `<button class="mentor" data-act="mentor">
    <span class="avatar">${icon(({free:'kite',draft:'quote',team:'chat',clock:'cup',maker:'bag',senior:'field'})[m.id])}</span>
    <span><b>${esc(m.name)} · ${esc(m.style)}</b>　${esc(msg)}<small>${esc(line)}</small></span>
    <span class="debt">欠觉 ${r.sleep}　人情 ${r.promises}　ⓘ</span></button>`
}
function explain(g) {
  const m=g.mentor
  popup(`<h2>${esc(m.name)} · ${esc(m.style)}</h2><p>「${esc(m.quote)}」</p>
  <h3>毕业前的约定</h3><p>${esc(m.tip)}。第一问开始时检查，达成后得到${changes(m.reward,base)}，最后一问还能用到导师批注。</p>
  <h3>欠觉与人情</h3><p>精力为 0 时继续消耗，欠一晚觉，存款最多扣 1 点。选增加精力的行动能补一晚。委托同门接手旧物，记一次人情。答辩和面试有机会各还一次，试用期可一次还清。</p>
  <h3>怎样拿到绩效 S？</h3><p>评级前精力至少 2，欠觉和人情都已还清。成果到 10、人缘到 11、或用过两次旧物彩蛋，满足其中一项。同时需要终面出彩或用过职场彩蛋。评级在年终选择前结算。</p>`)
}

let side=null
function episodeModal(){
  const {key,actions,item}=side
  const {play,score,ending,question,log,index}=episode(key,actions,item)
  if(ending){
    const slot=key+'-'+index
    if(!meta.extras.includes(slot)){
      meta.extras.push(slot)
      save(storageKey+'.meta',meta)
      const teaser=$('.show-side')
      if(teaser)teaser.innerHTML=icon('studio')+' 番外剧场　'+meta.extras.length+'/8 ↗'
    }
  }
  popup(`<h2>${play.name}</h2>
  <div class="episodeBanner">${icon(play.icon)}<span>番外　${ending?'终章':(actions.length+1)+' / 4'}</span>
  ${play.labels.map((k,i)=>'<b>'+k+' '+score[i]+'</b>').join('')}</div>
  ${log.length?'<div class="echo">'+esc(log.at(-1).echo)+'</div>':''}
  ${ending?`<h3 class="side-title">${esc(ending[0])}</h3><p>${esc(ending[1])}</p>
    <div class="actions"><button class="plain" id="again">再演一次</button><button class="cta" id="sendSide">邀请好友演 ↗</button></div>`:
    `<p>${esc(question)}</p>${play.scenes[actions.length].map(([label,,a,b],i)=>`<button class="choice" data-actside="${i}"><i>${'ABC'[i]}</i><span>${esc(label)}<small>${[a,b].map((x,j)=>play.labels[j]+(x>0?' +':' ')+x).join(' · ')}</small></span></button>`).join('')}`}
  <div class="after">${log.length?'<button id="undoSide">↶ 改写上一步</button>':''}<button id="sideList">番外剧场 · ${meta.extras.length}/8</button></div>`,true)
  for(const b of dialog.querySelectorAll('[data-actside]'))b.onclick=()=>{actions.push(Number(b.dataset.actside));episodeModal()}
  $('#sideList').onclick=showTheatre
  if(log.length)$('#undoSide').onclick=()=>{actions.pop();episodeModal()}
  if(ending){
    $('#again').onclick=()=>{actions.length=0;episodeModal()}
    $('#sendSide').onclick=()=>copy('来演一次《'+play.name+'》\n'+site+'?play='+key)
  }
}
function startSide(key){
  side={key,actions:[],item:meta.lastItem||'交接笔记'}
  episodeModal()
}
function showTheatre(){
  popup(`<h2>番外剧场　${meta.extras.length}/8</h2><p>每部四次选择。上一局留下的旧物，也会出现在戏里。关掉剧场可回到主线。</p>
  ${Object.entries(plays).map(([key,p])=>`<button class="choice theatre" data-side="${key}">${icon(p.icon)}<span>${p.name}<small>${p.subtitle}</small></span></button>
    ${p.ends.map(([name,story],i)=>meta.extras.includes(key+'-'+i)?'<details><summary>'+esc(name)+'</summary><p>'+esc(story)+'</p></details>':'').join('')}`).join('')}`)
  for(const b of dialog.querySelectorAll('[data-side]'))b.onclick=()=>startSide(b.dataset.side)
}
function contributors(){
  const stories=[...fullData.arcs,...fullData.office,...fullData.pairs].filter(e=>e.author)
  popup(`<h2>投稿纪念墙</h2><p>每一条署名投稿收录后，都会在这里留下故事、作者和试玩入口。</p>
    ${stories.map((e,i)=>`<article><div><b>${esc(e.title||e.name)}</b><small>　@${esc(e.author)}</small></div><button class="hunt" data-credit="${i}">去体验 ↗</button></article>`).join('')||'<div class="focus">首席编剧的座位还空着。你遇到过比双向审稿更离谱的事吗？</div>'}
    <div class="actions"><a href="${url}/issues/new?template=story.yml" class="plain" target="_blank" rel="noopener">去 GitHub 投稿</a><button class="cta" id="authorPlay">写个故事</button></div>`)
  $('#authorPlay').onclick=()=>openStudio()
  for(const b of dialog.querySelectorAll('[data-credit]'))b.onclick=()=>{
    const e=stories[b.dataset.credit]
    dialog.close()
    activePacks=optionalPacks.map(p=>p.id)
    rebuildData()
    if(e.needs||fullData.arcs.includes(e)){
      const goal=all.find(x=>x.id===(e.needs?e.id:e.id+'-0'))
      reset(huntSeed(data,goal,mode),goal)
    }else{
      reset()
      customEvent={...e,kind:'office',pack:e._pack,_custom:true}
      render()
    }
  }
}

let saved = read(storageKey + '.run', null)
// Preserve the choices made before the original single-step defense. The
// three new questions have no equivalents in a 1.2 career.
function migrateRun(old) {
  if(old?.version==='v1.3.0')return {...old,version,turns:[],trails:[]}
  if(!/^v1\.2\.\d+$/.test(old?.version)||!Array.isArray(old.moves)||!Array.isArray(old.picked))return old
  const quick=old.mode==='quick'
  if(old.moves.length>=(quick?7:12))return null
  const d=mergeCatalog(manifest,catalog.packs,old.packs,unlockedRareIds())
  const before=draw(d.talents,old.seed+'t'+old.roll,3)
  const talents=old.picked.map(i=>before[i])
  const updated=[]
  for(const [i,n] of old.moves.slice(0,6).entries()){
    const state=run(d,old.seed,talents,updated,{mode:old.mode})
    const next=state.event.choices.findIndex((c,j)=>(c.slot??String(j))===String(n))
    if(next<0)throw new Error('旧版选择无法匹配')
    updated.push(next)
  }
  return {...old,version,moves:updated,cards:talents.map(t=>t.id),migrated:old.moves.length>6}
}
try{saved=migrateRun(saved)}catch{saved=null}
function valid(r) {
  if (!r || r.version !== version || !safeSeed(r.seed) || !Number.isInteger(r.roll) || r.roll < 0 || r.roll > 10000 ||
      !Array.isArray(r.picked) || !r.picked.length || r.picked.length > 2 || !r.picked.every(n => [0, 1, 2].includes(n)) ||
      !Array.isArray(r.moves) || r.moves.length > getStages(r.mode).length || !r.moves.every(n => Number.isInteger(n) && n >= 0 && n <= 6)) return false
  try {
    const pks = Array.isArray(r.packs) ? normalizePackIds(manifest, r.packs) : defaultPackIds
    const m = r.mode === 'quick' ? 'quick' : 'full'
    const cuts=r.turns??[]
    if(!Array.isArray(cuts)||cuts.some((n,i)=>!Number.isInteger(n)||n<1||n>r.moves.length||n>=getStages(m).length||i&&n<=cuts[i-1]))return false
    const d = cuts.length?relayPool(pks):mergeCatalog(manifest, catalog.packs, pks, unlockedRareIds())
    if(!Array.isArray(r.cards)||r.cards.length!==r.picked.length||new Set(r.cards).size!==r.cards.length||!r.cards.every(id=>d.talents.some(t=>t.id===id)))return false
    if(r.memory&&(!memories.some(a=>a.id===r.memory)||(!cuts.length&&!meta.learned.includes(r.memory))))return false
    run(d,r.seed,r.cards.map(id=>d.talents.find(t=>t.id===id)),r.moves,{mode:m,memory:r.memory})
    return true
  } catch { return false }
}
if (!valid(saved)) saved = null

function resume() {
  clearRoute()
  automatic=false
  ;({seed, roll, picked, moves} = saved)
  turns=saved.turns||[]
  counted=!!saved.completed
  trails=Array.isArray(saved.trails)?saved.trails.filter(p=>typeof p==='string'&&/^[0-6]{1,15}$/.test(p)).slice(-24):[]
  mode = saved.mode === 'quick' ? 'quick' : 'full'
  activePacks = Array.isArray(saved.packs) ? normalizePackIds(manifest, saved.packs) : [...defaultPackIds]
  rebuildData()
  lockedCards=saved.cards.map(id=>fullData.talents.find(t=>t.id===id))
  memory=saved.memory||''
  duel=saved.duel?parseDuel(saved.duel):null
  target = all.find(e => e.id === saved.target) || null
  customEvent = null
  playing = true
  if(saved.migrated)notify('保留校园经历，从新版答辩继续')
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

function reset(s, goal = null, keepCustom = false) {
  automatic=s===undefined
  clearRoute()
  playing = false
  lockedCards=null
  memory=''
  if(s!==seed||goal)clearDuel()
  seed = s
  roll = 0
  picked = [0]
  moves = []
  target = goal
  if (!keepCustom) {
    customEvent = null
    if (location.hash.startsWith('#custom=')) {
      try { history.replaceState(null, '', location.pathname + location.search) } catch {}
    }
  }
  suggestSeed()
  if (!automatic && !keepCustom && manifest.presets?.[s]?.packs && !goal && !duel) {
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
    popup(`<h2>清空图鉴、成就和存档？</h2><p>已收集的 ${found.length} 个结局、${meta.ach.length} 个里程碑、${meta.stamps.length} 个隐藏成就、探索记录、番外、回忆、最近一局和造梗草稿都会删除。此操作无法撤销。</p><div class="actions"><button class="plain" id="cancel">取消</button><button class="cta" id="confirm">确认清空</button></div>`)
    $('#cancel').onclick = () => dialog.close()
    $('#confirm').onclick = () => {
      found.length = 0
      meta.ach.length = 0
      meta.stamps=[]
      meta.log=newLog()
      stampGroup='最近'
      meta.skin = 'default'
      meta.runs = 0
      meta.extras=[]
      meta.learned=[]
      meta.lastItem=''
      side=null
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
  <p><b>完整生涯 · 15 步</b>　先看导师的约定，再决定三件旧物要自己留、放下，还是交同门接手。三轮答辩共 6 分，5 分优秀。终面之后进入职场，三年后回一封信。</p>
  <p>点导师卡查看绩效规则。完成一局会留下一段回忆，下一局可选一段带去答辩。番外剧场的 8 个结局另算。按 A–F 或 1–6 做选择。</p>
  <p><b>经典速通（7 步）</b>：2 件旧物 + 2 道职场题，适合一两分钟快速刷图鉴。</p>
  <p><b>奖励机制</b>：精力归 0 再耗精力会因熬夜买外卖扣 1 点存款；收集满 3 / 6 / 10 / 15 个结局会逐步解锁稀有金色机制天赋和「双天赋开局」；完成成就还能给首页和海报的像素猫换装。</p>
  <details><summary>日常巅峰结局怎么算？</summary><p>完整生涯门槛：成果 8、精力 7、存款 6、人缘 7（速通模式分别为 6、6、5、6）。取达标属性中最高一项，均未达标也有普通生活结局。</p></details>
  <h3>接力与改写</h3><p>做出一次选择后，点「好友接力」把下一题交给朋友。每一棒至少走一步，前棒的决定封存。命运树能回到自己走过的岔口，结局后有机会提示只差一步的来信。</p>
  <p>普通随机局优先挑选没见过的校园故事。连续三局没有双线机会，下一次随机开局会遇到一组可配对的故事。两件旧物还得自己找。去「奖励」翻看 100 个隐藏成就的线索。</p>
  <h3>同题挑战</h3><p>同局号、模式和题库会遇到相同的校园事件。职场题随旧物而变。好友对照链接包含局号、天赋、回忆和选择，双方完成后对比共同题目。每日一局按北京时间零点更新。</p>
  <div class="preset-row">${presetLinks}</div>
  <form><input aria-label="局号" maxlength="12" pattern="[A-Za-z0-9]{1,12}" required value="${seed}"><button class="plain">按局号开局</button></form>`)
  for (const btn of dialog.querySelectorAll('[data-preset]')) {
    btn.onclick = () => { dialog.close(); reset(btn.dataset.preset) }
  }
  $('form').onsubmit = e => { e.preventDefault(); const s = $('form input').value.toUpperCase(); dialog.close(); reset(s) }
}

function storyBody(g) {
  const chat=customEvent?null:chatScene(g)
  if(!chat)return `<p>${esc(g.event.text)}</p>`
  return `<div class="chat"><div class="channel"><b>${esc(chat.name)}</b><span>${esc(chat.time)}</span></div>
    ${chat.lines.map(([from,line],i)=>`<div class="bubble ${from==='我'?'mine':''}">
      ${i&&from===chat.lines[i-1][0]?'<span></span>':'<span class="face">'+icon(from==='我'?'hair':from==='同门'?'bag':'chat')+'</span>'}
      <div>${!i||from!==chat.lines[i-1][0]?'<small>'+esc(from)+'</small>':''}<div>${esc(line)}</div></div></div>`).join('')}
    <details><summary>查看原文</summary><p>${esc(g.event.text)}</p></details></div>`
}

function stampAlbum() {
  const groups=['最近',...new Set(secrets.map(s=>s.group))]
  const opened=s=>meta.stamps.includes(s.id)
  const recent=meta.stamps.map(id=>secrets.find(s=>s.id===id))
  const list=stampGroup==='最近'?recent.slice(0,12):secrets.filter(s=>s.group===stampGroup)
  return `<div class="stamp-header">${icon('bag')}<div><b>我的成就册　${recent.length} / 100</b><small>每次结局盖章。点开问号，偷看一条线索。</small></div></div>
    <div class="stamp-tabs">${groups.map(k=>`<button data-group="${k}" aria-pressed="${k===stampGroup}">${k}${k==='最近'?'':' '+secrets.filter(s=>s.group===k&&opened(s)).length+'/'+secrets.filter(s=>s.group===k).length}</button>`).join('')}</div>
    <div class="stamps">${list.map(s=>`<details class="stamp ${opened(s)?'got':''}">
    <summary><span>${opened(s)?'★':'?'}</span><b>${opened(s)?s.name:'未发现'}</b><small>#${String(secrets.indexOf(s)+1).padStart(3,'0')}</small></summary>
    <div>${s.hint}</div></details>`).join('')}</div>
    ${list.length?'':'<p>第一枚章还在路上。先去「旧物」翻翻线索吧。</p>'}`
}

function openTree(g) {
  const finished=!!g.ending
  const limit=boundary()
  const hint=finished?turningPoint(g,moves,limit,replayGame,found):null
  const count=finished?moves.length:moves.length+1
  const archived=[]
  const inherited=moves.slice(0,limit).join('')
  for(const path of trails.slice().reverse()){
    if(path.length!==g.totalSteps||!path.startsWith(inherited)||path===moves.join(''))continue
    try{
      const prev=replayGame(Array.from(path,Number))
      if(!archived.some(a=>a.name===prev.ending.name))archived.push({path,name:prev.ending.name})
    }catch{ /* Ignore incompatible paths from older saves. */ }
  }
  const rows=Array.from({length:count},(_,i)=>{
    const prefix=moves.slice(0,i)
    const state=replayGame(prefix)
    const locked=i<limit
    const branches=state.event.choices.map((c,j)=>{
      const current=moves[i]===j
      const known=trails.some(p=>p.startsWith(prefix.join('')+j))
      const status=locked?(current?'前棒':'锁定'):current?'本次':c.reason|| (known?'走过':'未走')
      return `<button class="branch ${current?'current':known?'known':''}" data-fork="${i}-${j}" ${locked||c.reason?'disabled':''}>
        <small>${'ABCDEF'[j]} · ${esc(status)}</small>${esc(c.item||c.label)}</button>`
    }).join('')
    return `<section class="knot"><span>${pad(i+1)}</span><b>${esc(state.event.title)}</b>
      <div class="branches">${branches}</div></section>`
  }).join('')
  popup(`<h2>命运树</h2><p class="tree-intro">点选分支，从那里继续。紫色是这次的选择，绿色是走过的岔路。${limit?'前 '+limit+' 步由朋友决定。':''}</p>
    ${hint?`<button id="oneChange"><b>只差一步 · ${hint.pair?'双线隐藏':'未收录的来信'} ↗</b>
      <span>第 ${hint.i+1} 步改选「${esc(hint.label)}」，沿用后面的选择，回到收信时。</span></button>`:''}
    ${archived.length?`<div class="archive"><b>重访这局走过的结局</b>${archived.map((a,n)=>`<button class="chip" data-revisit="${n}">↶ ${esc(a.name)}</button>`).join('')}</div>`:''}
    ${count>4?'<button class="skipTree">跳到最后一步 ↓</button>':''}
    <div class="tree">${rows}</div>`,true)
  if(count>4)$('.skipTree').onclick=()=>dialog.scrollTop=dialog.scrollHeight
  function change(path){
    replayGame(path)
    moves=path
    lastRunEndingKey=''
    newStamps=[]
    recentUnlocks=[]
    dialog.close()
    render()
    window.scrollTo(0,0)
  }
  if(hint)$('#oneChange').onclick=()=>change(hint.test)
  for(const btn of dialog.querySelectorAll('[data-revisit]')){
    btn.onclick=()=>change(Array.from(archived[btn.dataset.revisit].path,Number))
  }
  for(const btn of dialog.querySelectorAll('[data-fork]')) btn.onclick=()=>{
    const [i,j]=btn.dataset.fork.split('-').map(Number)
    if(i>=limit)change([...moves.slice(0,i),j])
  }
}

function offerRelay(g) {
  const code=[version,selectedTalents().map(t=>t.id).join(','),memory||'-',moves.join(''),[...turns,moves.length].join(',')].join('~')
  const invitation='我在 GradSim 卡在了「'+g.event.title+'」。前 '+moves.length+' 步替你走了，下一步你来选！\n'+challengeUrl()+'#relay='+code
  popup(`<h2>把人生交给朋友</h2><div class="ticket"><b>第 ${turns.length+1} 棒 → 第 ${turns.length+2} 棒</b><strong>${esc(g.event.title)}</strong>
    <span>已走 ${moves.length} 步 · 还剩 ${g.totalSteps-moves.length} 步</span></div>
    <p>链接里有局号、题库、天赋、回忆和选择。朋友接着玩，还能再传一棒。你这边的存档照常保留。</p>
    <button class="cta pass" id="copyBaton">复制接力邀请 ↗</button>`)
  $('#copyBaton').onclick=()=>copy(invitation)
}

function receiveRelay() {
  const raw=location.hash
  if(!raw.startsWith('#relay='))return false
  const validQuery=safeSeed(incoming)&&incomingMode===mode&&incomingPacks===packQuery()
  const transfer=validQuery?readRelay(raw,version,relayPool(activePacks),seed,mode):null
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
  if(!transfer){notify('接力链接不完整或版本不匹配，原存档已保留');return true}
  const {game:g,cards}=transfer
  const title='第 '+(transfer.turns.length+1)+' 棒，轮到你了'
  popup(`<h2>${title}</h2><div class="ticket"><b>${mode==='full'?'完整生涯':'速通'} · 第 ${g.step+1} / ${g.totalSteps} 步</b>
    <strong>${esc(g.event.title)}</strong><span>${statKeys.map(k=>labels[k]+' '+g.stats[k]).join('　')}</span></div>
    <p>带着「${esc(cards.map(t=>t.name).join(' + '))}」${g.memory?'和回忆「'+esc(g.memory.name)+'」':''}，上一步选了「${esc(g.history.at(-1).label)}」。</p>
    <p>前 ${g.step} 步已封存。接棒后可以继续往下选。${saved?'接棒会替换本机最近一局，图鉴和成就保留。':''}</p>
    <div class="actions"><button class="plain" id="decline">先不接</button><button class="cta" id="accept">接棒继续 →</button></div>`)
  $('#decline').onclick=()=>dialog.close()
  $('#accept').onclick=()=>{
    clearRoute()
    clearDuel()
    automatic=false
    turns=transfer.turns
    moves=transfer.moves
    lockedCards=cards
    picked=cards.map((_,i)=>i)
    memory=g.memory?.id||''
    target=null
    playing=true
    dialog.close()
    render()
    window.scrollTo(0,0)
  }
  return true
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
    <button class="tab ${rewardTab==='stamps'?'on':''}" data-rtab="stamps">隐藏成就 <small>${meta.stamps.length}/100</small></button>
  </div>
  ${rewardTab==='stamps'?stampAlbum():rewardTab === 'talents' ? `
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

  for(const btn of dialog.querySelectorAll('[data-group]')){
    btn.onclick=()=>{stampGroup=btn.dataset.group;renderRewardsModal()}
  }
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
      clearDuel()
      lockedCards=null
      memory=''
      clearRoute()
      automatic=false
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
  const pills = Object.keys(combined).map(k => {
    const diff = next[k] - stats[k]
    return diff ? '<span class="' + (diff > 0 ? 'plus' : 'minus') + '">' + labels[k] + ' ' + (diff > 0 ? '+' : '−') + Math.abs(diff) + '</span>' : ''
  }).filter(Boolean)
  if (overwork) pills.push('<span class="minus">欠觉 +1</span>')
  return pills.join('') || '属性不变'
}

const arrow = '<span aria-hidden="true">→</span>'

async function makeCardUrl(g) {
  const persona=profile(g)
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
  ctx.drawImage(art, 539, 71, 460, 268)
  line('GRADSIM   /   人生鉴定书',72,120,32,violet,445)
  line(persona.name,70,212,55,ink,440)
  line(persona.counts.slice(0,2).map(([k,n])=>k+' '+n+' 次').join('    '),74,282,29,ink,425)
  rect(68,350,939,52,gold)
  line(persona.quote,85,385,27,ink,900)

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
  if (isSpecial || g.defense?.grade === 'excellent' || g.perf?.grade === 'S' || g.mode==='full') {
    const stamp = g.ending.custom ? '好友整活' : g.ending.kind === 'pair' ? '双线破壁' : g.perf?.grade === 'S' ? '绩效 S' : g.defense?.grade==='excellent'?'优秀毕业':'三幕全勤'
    rect(822, 474, 136, 44, gold)
    line(stamp, 840, 505, 24, ink, 114)
  }

  line(g.ending.name, 106, 616, Math.min(72, 840 / Math.max(1, g.ending.name.length)))

  const bodySize = g.ending.story.length > 105 ? 28 : 35
  const lineStep = g.ending.story.length > 105 ? 40 : 51
  let y = 682, row = ''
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
  const targetStep = mode === 'quick' ? 4 : 10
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
  const coach=advisor(data,seed,customEvent)
  const extra=mode==='full'&&!customEvent&&meta.learned.length?`<label class="memory">带一段回忆<select id="memory"><option value="">这次空手出发</option>${memories.filter(m=>meta.learned.includes(m.id)).map(m=>'<option value="'+m.id+'" '+(memory===m.id?'selected':'')+'>'+m.name+' · '+m.text+'</option>').join('')}</select></label>`:''
  const currentDeck = deck()
  const activePicks = picked.filter(i => i >= 0 && i < currentDeck.length)

  return `<section class="hero">
  <div class="intro"><span class="badge">★　新学期 · 人生接力</span>
  <h1>研究生<span class="slash"> / </span>打工人<br><em>求生模拟器</em></h1>
  <p>师门里欠下的人情，毕业后还得还。</p></div>
  <div class="scene">${catScene('idle', meta.skin)}</div></section>
  <section class="panel lobby">
  ${customBanner(false)}
  ${sameDuel()?'<div class="duel-banner">好友的答卷已封存 · 结局揭晓后对答案<button data-act="leaveDuel">退出对照 ×</button></div>':''}
  ${!customEvent && saved && saved.moves.length < getStages(saved.mode).length ? '<button data-act="continue" class="continue">↳ 继续上次的模拟 · ' + getStages(saved.mode)[saved.moves.length] + '　' + saved.seed + ' →</button>' : ''}
  ${!customEvent && !sameDuel() && saved?.moves.length===getStages(saved?.mode).length?'<button class="continue" data-act="lastTree">↳ 上一局的命运树 · '+saved.seed+'　改个选择试试 →</button>':''}
  ${target ? '<div class="focus">图鉴线索　' + esc(target.hint) + '</div>' : ''}
  <div class="mode-bar">
    <div class="seg mode-seg">
      <button type="button" class="${mode === 'full' ? 'on' : ''}" data-mode="full">完整生涯 · 15 步</button>
      <button type="button" class="${mode === 'quick' ? 'on' : ''}" data-mode="quick">速通 · 7 步</button>
    </div>
    <button type="button" class="show-side" data-act="theatre">${icon('studio')} 番外剧场　${meta.extras.length}/8 ↗</button>
  </div>
  ${mode==='full'?`<div class="dispatch"><div class="avatar">${icon('chat')}</div><div><b>${esc(coach.name)} · ${esc(coach.style)}</b><span>「${esc(coach.quote)}」</span></div><small>${esc(coach.tip)}</small></div>`:''}
  <div class="row pack-head"><h2><i>01</i> 选学科题库 <small>含通用研途 · ${data.arcs.length} 主线 / ${totalEndings} 结局</small></h2>
  <button data-act="allpacks" class="reroll">${allOn ? '仅玩通用' : '全选方向'}</button></div>
  <div class="packs">${packChips}</div>
  ${!customEvent?`<div class="explore"><span>${automatic?(meta.log.dry>=3?'★ 本局藏着一对旧物':'优先遇见新故事'):'指定局号'} · 已探索 ${data.arcs.filter(a=>meta.log.seen.includes(a.id)).length}/${data.arcs.length} 主线</span>
    <button data-act="stamps">隐藏成就 ${meta.stamps.length}/100 ↗</button></div>`:''}
  <div class="row"><h2><i>02</i> 选择开局天赋 <small>${doubleOn ? '三选二 · 已解锁双天赋' : '三选一'}</small></h2>
  <button data-act="roll" class="reroll"><b>⟳</b> 换一批</button></div>
  <div class="cards">${currentDeck.map((t, i) => `<button data-pick="${i}" aria-pressed="${activePicks.includes(i)}" class="talent ${t.rare ? 'rare' : ''}">
  ${icon(t.id)}<strong>${esc(t.name)}${t.rare ? '<span class="rtag">★ 稀有</span>' : ''}</strong><span class="radio"></span><span class="desc">${esc(t.text)}</span><span class="effects">${changes(t.effect, base)}${t.perk ? '<span class="perk-pill">' + esc(t.perk) + '</span>' : ''}</span></button>`).join('')}</div>
  ${extra}
  <div class="launch">
  <button class="cta start" data-act="start">${customEvent ? '开始整活局' : seed === today() ? '开始今日挑战' : mode === 'full' ? '开始完整生涯' : '开始速通模拟'} ${arrow}</button>
  <button class="plain daily" data-act="daily">${seed === today() ? '切换随机局' : '每日一局'} <small>${seed === today() ? '↻' : today().slice(4, 6) + '/' + today().slice(-2)}</small></button>
  </div>
  </section><div class="below"><button data-act="openrewards">${esc(nextRewardHint())}</button><button data-act="credits">投稿纪念墙 ↗</button></div>`
}

function handleEndingProgress(g) {
  const key = seed + ':' + g.mode + ':' + moves.join(',') + ':' + g.ending.id
  if (key === lastRunEndingKey) return
  lastRunEndingKey = key
  recentUnlocks = []

  if (customEvent) {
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
  if(!counted){
    meta.runs++
    markFinished(meta.log,opening(data,seed,mode))
    counted=true
  }
  newStamps=earnedStamps(g,selectedTalents().map(t=>t.id)).filter(s=>!meta.stamps.includes(s.id))
  meta.stamps.unshift(...newStamps.map(s=>s.id))
  stampGroup='最近'
  if(saved){
    saved.completed=true
    save(storageKey+'.run',saved)
  }
  meta.lastItem=g.items.find(item=>item.kept)?.path.item||''
  const token=memoryOf(g)
  if(!meta.learned.includes(token.id)){
    meta.learned.push(token.id)
    recentUnlocks.push('回忆「'+token.name+'」已放进抽屉，下局可带走。')
  }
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

  if (newEnding || recentUnlocks.length || newStamps.length) {
    beep([523, 659, 784, 1047])
    if(!persistent)notify('本机无法保存 · 仅本次有效')
  }
}

function game(g) {
  const {step, totalSteps, stageName, act, stats, prevStats, lastEcho, items, bonusLookup, usedBonusIds, activePairs, defense, perf, event, ending, history, ordinaryTarget} = g
  let trace = []
  if (ending) {
    handleEndingProgress(g)
    trace = history.map((_, i) => i).slice(boundary())
  }

  const actTitle = act === 1 ? '第一幕 · 研途岁月' : act === 2 ? '第二幕 · 职场闯关' : '第三幕 · 命运回响'
  const milestoneSteps = g.mode === 'full' ? new Set([6, 9, 13]) : new Set()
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
      : event.milestone ? (step<=8?'满分 6 分':step===9?'求职现场':'最后冲刺')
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
    ? `<details class="unlock-box"><summary>★ 新解锁 ${recentUnlocks.length} 项 · 展开奖励</summary><ul>${recentUnlocks.map(x => `<li>${esc(x)}</li>`).join('')}</ul><button type="button" class="mini" data-act="openrewards">去换装 / 查看奖励 →</button></details>` : ''

  const inventoryHtml = !ending && items.length ? `<aside class="inv-wrap">
    <div class="inv-head"><b>随身旧物</b><small>留下并达标，${mode==='quick'?'一年':'三年'}后可以回信</small></div>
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
        <small>${kept === false ? '不再触发来信' : ok ? (kept?'已满足条件':'还需保留') : `还差 ${min - cur} 点${labels[stat]}`}${kept !== false && hasHook ? (hookUsed ? ' · ✓ 职场已派上用场' : ' · 职场有彩蛋') : ''}</small>
      </div>`
    }).join('')}</div>
    ${activePairs.length ? `<div class="resonance">★ 双线共鸣！手上的两件旧物对上了暗号，保留到底将解锁隐藏来信</div>` : ''}
  </aside>` : ''

  const stepBadge = event._custom
    ? '★ 整活特供'
    : event.milestone
      ? '★ ' + esc(event.milestone)
      : event.from
        ? '旧物 · ' + esc(event.from)
        : step === finalStepIdx
          ? '最终抉择'
          : step < arcCount ? '校园事件' : '职场事件'

  const choiceLetters = 'ABCDEF'
  const reply=!ending&&!customEvent?chatReply(g):''
  const baton=turns.length?`<div class="runner">第 ${turns.length+1} 棒　前 ${boundary()} 步由朋友决定${ending?' · 接力完成！':''}</div>`:''
  const treeButton='<button data-act="tree">'+icon('field')+' 命运树</button>'
  const treeEntry=ending&&!customEvent?`<button class="tree-entry" data-act="tree">${icon('field')}<span>命运树 · 改写人生<small>回到岔路，看看没走过的选择</small></span><b>↗</b></button>`:''
  const freshStamps=ending&&newStamps.length?`<button class="fresh-stamps" data-act="stamps">★ 新成就 · ${newStamps.slice(0,3).map(s=>s.name).join(' / ')}${newStamps.length>3?' 等 '+newStamps.length+' 项':''} ↗</button>`:''
  const newStory=!ending&&step<arcCount&&!customEvent&&!meta.log.seen.includes(event.id)

  return `<div class="play">${customBanner(true)}${tip}
  <div class="row"><h2>${ending ? '人生结算' : stageName}</h2><small>${ending ? (g.mode === 'full' ? '完整生涯 FIN' : '速通 FIN') : `${actTitle} · ${pad(step + 1)} / ${pad(totalSteps)}`}</small></div>
  ${timeline}
  ${baton}
  <div class="stats">${statBoxes}</div>
  ${panelForMentor(g)}
  ${echoStrip}
  ${reply?`<div class="reply">${icon('chat')}<span>${esc(reply)}</span></div>`:''}
  <section class="panel game ${ending ? 'result' : ''}">
  <div class="mascot">${esc(progressText)} ${icon(ending ? 'hair' : event.milestone ? 'money' : step < arcCount * 2 ? 'bag' : step < finalStepIdx ? 'cup' : 'chat')}</div>
  ${ending ? `
  <span class="badge">${endingBadge}</span>${ending.author ? `<span class="etag">${ending.custom ? '编剧 · ' : '梗源 @'}${esc(ending.author)}</span>` : ''}${runBadges}
  <h2>${esc(ending.name)}</h2><p>${esc(ending.story)}</p>
  ${freshStamps}
  ${reportHtml(g)}
  ${treeEntry}
  ${!customEvent?`<div class="duo"><button data-act="compare">${icon('chat')} ${turns.length?'回传接力战报':'发给好友对答案'} ↗</button><button data-act="inherit">${icon('field')} 带回忆重开 ↗</button></div>`:''}
  <div class="actions"><button class="plain" data-act="card">保存结局图</button><button class="plain" data-act="share">复制战报</button><button class="plain" data-act="retry">同局重玩</button><button class="cta" data-act="new">新开一局 ${arrow}</button></div>
  ${unlockBox}
  <div class="after"><button data-act="collection">还有 ${all.length - found.length} 个结局待发现 ↗</button><button data-act="openrewards">奖励与装扮 (${meta.ach.length}/${ACHIEVEMENTS.length}) ↗</button><button data-act="openstudio">我也写个梗 ↗</button><a href="${url}" target="_blank" rel="noopener">★ GitHub Star</a></div>
  <div class="below"><button data-act="theatre">去演番外 · 换你当导师 →</button><button data-act="credits">投稿纪念墙 ↗</button></div>
  <details class="journey"><summary>回到某一步，改写结局</summary>
  ${trace.map(i => `<button class="history" data-back="${i}"><small>${esc(history[i].stage)}</small> ${esc(history[i].label)} <b>↶ 改写</b></button>`).join('')}
  </details>` : `
  <span class="badge">${stepBadge}</span>${packTag}${authorTag}${newStory?'<span class="etag">初遇</span>':''}
  <h2>${esc(event.title)}</h2>${storyBody(g)}
  ${event.milestoneReward ? `<div class="mile-reward">🎁 阶段奖励已发放：${esc(event.milestoneReward)}</div>` : ''}
  ${event.choices.map((c, i) => `<button class="choice ${c.special || i === 3 && step < finalStepIdx && !event.milestone ? 'special' : ''}" data-move="${i}" ${c.reason ? 'disabled' : ''}><i>${choiceLetters[i]}</i><span>${esc(c.label)}<small>${esc(c.item ? '获得「' + c.item + '」 · '+ labels[reqOf(c,mode,g.hasTailor).stat]+' ≥ '+reqOf(c,mode,g.hasTailor).min+(bonusLookup.has(c.pathId)?' · 职场彩蛋':'') : c.note || '')}</small></span>
    <span class="effects">${c.effect ? changes(c.effect, stats) : esc(c.reason || (c.custom ? '整活结局' : found.includes(c.id) ? '已收录' : '未收录'))}</span></button>`).join('')}
  ${!customEvent?`<div class="play-tools">${treeButton}${step>boundary()?'<button data-act="relay">'+icon('chat')+' 好友接力 ↗</button>':'<small>选一步就能接力</small>'}</div>`:''}
  `}</section>
  ${inventoryHtml}
  ${!ending && step>boundary() ? '<button class="back" data-back="' + (step - 1) + '">↶ 回到上一步</button>' : ''}
  </div>`
}

function renderNavBadges() {
  $('#album').innerHTML = '<span>结局</span>图鉴 <small>' + found.length + '/' + all.length + '</small>'
  $('#rewards').innerHTML = '奖励 <small>' + meta.ach.length + '/' + ACHIEVEMENTS.length + '</small>'
}

function render() {
  if(playing&&!lockedCards)lockedCards=selectedTalents()
  const g = playing ? run(data, seed, selectedTalents(), moves, {mode, custom: customEvent,memory}) : null
  if (playing && !customEvent) {
    const path=moves.join('')
    if(path)trails=[...trails.filter(p=>!path.startsWith(p)),path].slice(-24)
    saved = {version, mode, seed, roll, memory, turns, trails, completed:counted, cards:lockedCards.map(t=>t.id),duel:sameDuel()?duel.hash:null, picked: [...picked], packs: [...activePacks], moves: [...moves], target: target?.id}
    save(storageKey + '.run', saved)
  }
  try { sessionStorage.setItem(storageKey + '.open', playing && !customEvent ? seed : '') } catch {}
  $('#app').innerHTML = (g ? game(g) : home()) + `<footer><button data-act="challenge" title="复制同题链接">${customEvent ? '复制整活链接 ↗' : '局号 <b>' + seed + '</b> · 邀请同玩 ↗'}</button>
    <a href="${url}" target="_blank" rel="noopener">★ GitHub　${version}</a></footer>`
  renderNavBadges()
  if($('#memory'))$('#memory').onchange=e=>{memory=e.target.value}
  $('#app').onclick = async e => {
    const btn = e.target.closest('button')
    if (!btn || btn.disabled) return
    const d = btn.dataset
    beep([d.back !== undefined ? 392 : 523])
    if(d.act==='tree')return openTree(g)
    if(d.act==='lastTree'){
      resume()
      render()
      return openTree(replayGame(moves))
    }
    if(d.act==='relay'&&moves.length>boundary())return offerRelay(g)
    if(d.act==='stamps'){rewardTab='stamps';stampGroup=meta.stamps.length?'最近':'旧物';return renderRewardsModal()}
    if(d.act==='mentor')return explain(g)
    if(d.act==='theatre')return showTheatre()
    if(d.act==='credits')return contributors()
    if(d.act==='leaveDuel'){clearDuel();render();return}
    if(d.act==='compare'&&turns.length)return copy('接力完成！第 '+(turns.length+1)+' 棒把人生带到了「'+g.ending.name+'」。\n'+g.ending.story+'\n轮到你了，玩完一起对答案。\n'+challengeUrl(true))
    if(d.act==='compare')return copy('我在 GradSim 留了一份答卷，玩完再看看我们从哪一步分岔。\n'+challengeUrl(true))
    if(d.act==='inherit'){
      const next=memoryOf(g)
      mode='full'
      reset()
      memory=next.id
      render()
      return
    }
    if (d.act === 'collection') return $('#album').click()
    if (d.act === 'openrewards') return renderRewardsModal()
    if (d.act === 'openstudio') return openStudio()
    if (d.act === 'remix') return openStudio(customEvent)
    if (d.act === 'exitcustom') return reset()
    if (d.act === 'jumpcustom') {
      const targetStep = mode === 'quick' ? 4 : 10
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
    if (d.act === 'daily') return reset(seed === today() ? undefined : today())
    if (d.act === 'new') return reset()
    if (d.act === 'retry') return reset(seed, target, !!customEvent)
    if (d.act === 'card') return saveCard(g).catch(() => notify('未能保存，请复制战报'))
    if (d.act === 'share') {
      const tNames = selectedTalents().map(t => t.name).join(' + ')
      if (customEvent) {
        const token = await encodeCustom(customEvent)
        return copy(`GradSim 整活局 ｜${tNames} →「${g.ending.name}」\n${g.ending.story}\n点开玩同一条整活剧情：\n${shareBase()}#custom=${token}`)
      }
      return copy(`GradSim ｜${profile(g).name} · ${tNames} →「${g.ending.name}」\n${g.ending.story}\n同题挑战 · ${version} 局号 ${seed}，你会怎么选？\n${challengeUrl()}`)
    }
    if (d.mode) {
      clearDuel()
      memory=''
      mode = d.mode === 'quick' ? 'quick' : 'full'
      if(prefs.mode!==mode && automatic){ suggestSeed(); picked=[0];roll=0 }
      prefs.mode = mode
      save(storageKey + '.prefs', prefs)
      render()
      return
    }
    if (d.act === 'allpacks') {
      clearDuel()
      activePacks = activePacks.length === optionalPacks.length ? [] : optionalPacks.map(p => p.id)
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
      suggestSeed()
      picked = [0]
      render()
      return
    }
    if (d.pack) {
      clearDuel()
      const id = d.pack
      activePacks = activePacks.includes(id) ? activePacks.filter(x => x !== id) : normalizePackIds(manifest, [...activePacks, id])
      prefs.packs = [...activePacks]
      save(storageKey + '.prefs', prefs)
      rebuildData()
      suggestSeed()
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
    if (d.act === 'start'){ clearRoute(); playing = true }
    if (d.move !== undefined) moves = [...moves, Number(d.move)]
    if (d.back !== undefined) {
      if(Number(d.back)<boundary())return
      moves = moves.slice(0, Number(d.back))
      newStamps=[]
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
    lockedCards=null
    memory=''
    clearRoute()
    automatic=false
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

window.addEventListener('hashchange', () => {
  if(location.hash.startsWith('#relay='))location.reload()
  else loadHashCustom()
})

const loadedCustom = await loadHashCustom()
if (!loadedCustom) {
  try {
    if (!location.hash.startsWith('#relay=') && saved && sessionStorage.getItem(storageKey + '.open') === saved.seed &&
        performance.getEntriesByType('navigation')[0]?.type === 'reload') resume()
  } catch {}
  render()
  if(!receiveRelay() && !playing && Object.hasOwn(plays,query.get('play')))startSide(query.get('play'))
  if(location.hash.startsWith('#duel=')&&!duel)notify('对照链接已失效，仍可按局号游玩')
}
