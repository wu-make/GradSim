import {base,apply,labels,draw,run,book,stages,huntSeed} from './engine.mjs'
import {icon,catScene} from './art.mjs'

const data=await fetch('./events.json').then(r=>r.json()).catch(()=>{
  document.querySelector('#app').textContent='请双击打开 GradSim.html，或通过静态网站服务访问此页。'
  throw new Error('未能加载 events.json')
})
const $=s=>document.querySelector(s)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const all=book(data)
const fresh=()=>Math.random().toString(36).slice(2,8).toUpperCase()
const pad=n=>String(n).padStart(2,'0')
const query=new URLSearchParams(location.search)
const safeSeed=s=>typeof s==='string'&&/^[A-Z0-9]{1,12}$/.test(s)
const incoming=query.get('seed')?.toUpperCase()
const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10).replaceAll('-','')
const deck=()=>draw(data.talents,seed+'t'+roll,3)
const url='https://github.com/wu-make/GradSim'
const site='https://wu-make.github.io/GradSim/'
const challenge=()=>site+'?seed='+seed
const version='v1.0.0'
const dialog=$('dialog')
const storageKey='gradsim.v1'
let seed=safeSeed(incoming)?incoming:fresh(), roll=0, selected=0, moves=[], playing=false
let persistent=true, timer, sound, target=null
function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}
  catch{persistent=false;return fallback}
}
function save(key,value){
  try{localStorage.setItem(key,JSON.stringify(value))}
  catch{persistent=false}
}
const progress=read(storageKey,[])
const found=all.filter(e=>Array.isArray(progress)&&progress.includes(e.id)).map(e=>e.id)
const prefs={sound:false,night:false,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,...read(storageKey+'.prefs',{})}
let saved=read(storageKey+'.run',null)
function valid(r){
  if(!r||r.version!==version||!safeSeed(r.seed)||!Number.isInteger(r.roll)||r.roll<0||r.roll>10000||
     ![0,1,2].includes(r.selected)||!Array.isArray(r.moves)||r.moves.length>7||
     !r.moves.every(n=>[0,1,2,3].includes(n)))return false
  try{run(data,r.seed,draw(data.talents,r.seed+'t'+r.roll,3)[r.selected],r.moves);return true}
  catch{return false}
}
if(!valid(saved))saved=null
function resume(){
  ;({seed,roll,selected,moves}=saved)
  target=all.find(e=>e.id===saved.target)
  playing=true
}
function appearance(){
  document.documentElement.classList.toggle('night',!!prefs.night)
  document.documentElement.classList.toggle('still',!prefs.motion)
  $('meta[name="theme-color"]').content=prefs.night?'#211e32':'#faf8ee'
}
appearance()
$('link[rel="icon"]').href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(icon('hair'))
function beep(notes=[523]){
  if(!prefs.sound)return
  try{
    sound??=new AudioContext()
    if(sound.state==='suspended')sound.resume()
    notes.forEach((frequency,i)=>{
      const osc=sound.createOscillator(), gain=sound.createGain(), t=sound.currentTime+i*.09
      osc.frequency.value=frequency
      osc.type='triangle'
      gain.gain.setValueAtTime(.075,t)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.14)
      osc.connect(gain).connect(sound.destination)
      osc.start(t)
      osc.stop(t+.15)
    })
  }catch{prefs.sound=false}
}
function notify(msg){
  $('#toast').textContent=msg
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').textContent='',2400)
}
function popup(html){
  $('#modal').innerHTML=html
  $('#modal h2').id='modalTitle'
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
$('#close').onclick=()=>dialog.close()
dialog.onclick=e=>{
  const box=dialog.getBoundingClientRect()
  if(e.target===dialog&&(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom))dialog.close()
}
$('#home').innerHTML=icon('hair')+'GradSim'
function reset(s=fresh(),goal=null){
  playing=false
  seed=s
  roll=0
  selected=0
  moves=[]
  target=goal
  render()
  window.scrollTo(0,0)
}
$('#home').onclick=()=>{if(playing)reset()}
$('#settings').onclick=()=>{
  const toggle=(key,title)=>`<label class="switch">${title}<input type="checkbox" data-pref="${key}" ${prefs[key]?'checked':''}></label>`
  popup(`<h2>游戏设置</h2>
  ${toggle('night','夜间模式')}${toggle('sound','按键和结局音效')}${toggle('motion','界面动效')}
  <p>${persistent?'自动保留最近一局，点左上角的猫可以回首页。开始另一局会覆盖进度，已收集的结局会保留。':'浏览器存储不可用。关闭此页后进度将丢失。'}</p>
  <button class="plain" id="clear">清除本机进度</button>`)
  for(const el of dialog.querySelectorAll('[data-pref]'))el.onchange=()=>{
    prefs[el.dataset.pref]=el.checked
    appearance()
    if(el.dataset.pref==='sound')beep([523,659])
    save(storageKey+'.prefs',prefs)
  }
  $('#clear').onclick=()=>{
    popup(`<h2>清空图鉴和存档？</h2><p>已收集的 ${found.length} 个结局和最近一局都会删除。此操作无法撤销。</p><div class="actions"><button class="plain" id="cancel">取消</button><button class="cta" id="confirm">确认清空</button></div>`)
    $('#cancel').onclick=()=>dialog.close()
    $('#confirm').onclick=()=>{
      found.length=0
      saved=null
      save(storageKey,[])
      save(storageKey+'.run',null)
      dialog.close()
      reset()
      notify(persistent?'已清空本机进度':'已清空当前页面进度，存储不可用')
    }
  }
}
$('#guide').onclick=()=>{
  popup(`<h2>怎么玩？</h2>
  <p>选一个天赋，研一捡到两件旧物，毕业前决定去留。入职后有两次机会调整属性。最后一回合，选一封来信或去过自己的生活。</p>
  <p>保留物件且达到标注的属性才能回信。特定的两件旧物还能拼出隐藏来信。键盘按 A 至 D 或数字 1 至 4 选择，点「改写」可以回到那一步。</p>
  <details><summary>日常结局怎么算？</summary><p>属性最低为 0。成果 6、精力 6、存款 5、人缘 6 各有一条路线。取达标属性中数值最高的，平分按上述顺序。均未达标也有结局。</p></details>
  <h3>同题挑战</h3><p>同版本输入相同局号，就能抽到相同的题。每日一局按北京时间零点更新。</p>
  <form><input aria-label="局号" maxlength="12" pattern="[A-Za-z0-9]{1,12}" required value="${seed}"><button class="plain">按局号开局</button></form>`)
  $('form').onsubmit=e=>{e.preventDefault();const s=$('input').value.toUpperCase();dialog.close();reset(s)}
}
$('#album').onclick=()=>{
  const entries=all.map((e,i)=>{
    const canHunt=e.needs||!Object.hasOwn(e,'stat')
    return `<article><small>#${pad(i+1)}</small> ${found.includes(e.id)?'<b>'+esc(e.name)+'</b><p>'+esc(e.story)+'</p>':'<span>'+esc(e.hint)+'</span>'+(canHunt?'<button class="hunt" data-hunt="'+i+'">找线索 ↗</button>':'')}</article>`
  })
  popup(`<h2>结局图鉴　${found.length} / ${all.length}</h2>
  <p>点「找线索」抽到相关故事。试着保留提示里的旧物，看看一年后谁会找你。</p>
  ${entries.map((text,i)=>(i===0?'<h3>旧物来信</h3>':i===data.arcs.length*2?'<h3>日常生活</h3>':i===all.length-data.pairs.length?'<h3>双线隐藏结局</h3>':'')+text).join('')}`)
  for(const btn of dialog.querySelectorAll('[data-hunt]'))btn.onclick=()=>{
    const goal=all[btn.dataset.hunt]
    dialog.close()
    reset(huntSeed(data,goal),goal)
  }
}
$('#submit').onclick=()=>{
  popup(`<h2>这事我也遇到过</h2><p>把故事写在这里，去掉单位、姓名和联系方式。下一步会打开 GitHub，由你检查后提交。Issue 公开可见。</p>
  <textarea aria-label="投稿草稿" rows="6" maxlength="600" placeholder="当时出了什么事？你纠结过哪两种做法？后来呢？"></textarea>
  <div class="actions"><button class="plain" id="copy">复制草稿</button>
  <a class="cta" id="issue" href="${url}/issues/new?template=story.yml" target="_blank" rel="noopener">去 GitHub 投稿 ↗</a></div>`)
  const field=$('textarea')
  field.value=draft
  field.oninput=()=>{
    draft=field.value
    $('#issue').href=url+'/issues/new?template=story.yml&story='+encodeURIComponent(draft)
  }
  field.oninput()
  $('#copy').onclick=()=>{if(!draft.trim())return field.focus();copy(draft)}
}
let draft=''
async function copy(value){
  try{await navigator.clipboard.writeText(value);if($('dialog').open)$('dialog').close();notify('已复制到剪贴板')}
  catch{popup('<h2>请手动复制</h2><textarea rows="7">'+esc(value)+'</textarea>');$('textarea').select()}
}
function changes(effect,stats){
  const next=apply(stats,effect)
  return Object.keys(effect).map(k=>{
    const diff=next[k]-stats[k]
    return diff?'<span class="'+(diff>0?'plus':'minus')+'">'+labels[k]+' '+(diff>0?'+':'−')+Math.abs(diff)+'</span>':''
  }).join('')||'属性不变'
}
const arrow='<span aria-hidden="true">→</span>'
async function saveCard(g){
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=1350
  const ctx=canvas.getContext('2d')
  const ink='#29243f', violet='#7041da'
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function line(text,x,y,size,color=ink){
    ctx.fillStyle=color
    ctx.font='bold '+size+'px "Microsoft YaHei","PingFang SC",sans-serif'
    ctx.fillText(text,x,y,920)
  }
  rect(0,0,1080,1350,'#fff9eb')
  for(let i=0;i<1350;i+=40){
    rect(i,0,1,1350,'#e4daef')
    rect(0,i,1080,1,'#e4daef')
  }
  const art=new Image()
  art.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(catScene().replace('<svg ','<svg width="604" height="352" '))
  await art.decode()
  ctx.drawImage(art,238,44,604,352)
  rect(66,445,962,838,ink)
  rect(54,433,962,838,ink)
  rect(61,440,948,824,'#fffef8')
  line('GradSim    /    结局 #'+pad(all.findIndex(e=>e.id===g.ending.id)+1),106,525,38,violet)
  line(g.ending.name,106,645,Math.min(76,850/g.ending.name.length))
  let y=748, row=''
  ctx.font='bold 37px "Microsoft YaHei","PingFang SC",sans-serif'
  for(const ch of g.ending.story){
    if(ctx.measureText(row+ch).width>834&&!'。，！？、」'.includes(ch)){
      line(row,106,y,37)
      row=''
      y+=58
    }
    row+=ch
  }
  line(row,106,y,37)
  rect(106,1074,850,4,ink)
  line('开局天赋 · '+deck()[selected].name+'     /     局号 '+seed,106,1149,35,violet)
  line('换你会怎么选？   wu-make.github.io/GradSim/',106,1222,32)
  const a=document.createElement('a')
  a.download='GradSim-'+seed+'-'+g.ending.id+'.png'
  a.href=canvas.toDataURL()
  a.click()
}
function home(){
  return `<section class="hero">
  <div class="intro"><span class="badge">★　开源共创版</span>
  <h1>研究生<span class="slash"> / </span>打工人<br><em>求生模拟器</em></h1>
  <p>从研一到工位，六次选择，一封迟到的来信。</p></div>
  <div class="scene">${catScene()}</div></section>
  <section class="panel lobby">
  ${saved&&saved.moves.length<7?'<button data-act="continue" class="continue">↳ 继续上次的模拟 · '+stages[saved.moves.length]+'　'+saved.seed+' →</button>':''}
  ${target?'<div class="focus">图鉴线索　'+esc(target.hint)+'</div>':''}
  <div class="row"><h2><i>01</i> 选择开局天赋 <small>三选一</small></h2>
  <button data-act="roll" class="reroll"><b>⟳</b> 换一批</button></div>
  <div class="cards">${deck().map((t,i)=>`<button data-pick="${i}" aria-pressed="${i===selected}" class="talent">
  ${icon(t.id)}<strong>${esc(t.name)}</strong><span class="radio"></span><span class="desc">${esc(t.text)}</span><span class="effects">${changes(t.effect,base)}</span></button>`).join('')}</div>
  <div class="launch">
  <button class="cta start" data-act="start">${seed===today()?'开始今日挑战':'开始模拟'} ${arrow}</button>
  <button class="plain daily" data-act="daily">${seed===today()?'切换随机局':'每日一局'} <small>${seed===today()?'↻':today().slice(4,6)+'/'+today().slice(-2)}</small></button>
  </div>
  </section>`
}
const req=p=>Object.entries(p.requires).map(([k,v])=>labels[k]+' ≥ '+v).join('')
function game(g){
  let {step,stats,items,event,ending,history}=g
  let trace=''
  if(ending){
    if(!found.includes(ending.id)){
      found.push(ending.id)
      save(storageKey,found)
      beep([523,659,784,1047])
      notify('新结局已收录'+(persistent?'':' · 仅本次有效'))
    }
    trace=[0,1,2,3,4,5,6]
  }
  const timeline=`<div class="progress">${stages.map((s,i)=>'<span class="'+(i<=step?'on':'')+'"></span>').join('')}</div>`
  const earned=items.filter(i=>i.kept&&Object.entries(i.path.requires).every(([k,v])=>stats[k]>=v))
  const tip=target&&!ending?'<div class="focus">图鉴线索　'+esc(target.hint)+'</div>':''
  const progress=ending?'已收集 '+found.length+' / '+all.length:step===6?'选择你的结局':step<2?'收集旧物':step<4?'决定去留':'达标 '+earned.length+' / 2'
  return `<div class="play">${tip}<div class="row"><h2>${ending?'人生结算':stages[step]}</h2><small>${ending?'FIN':pad(step+1)+' / 07'}</small></div>${timeline}
  <div class="stats">${Object.entries(stats).map(([k,v])=>'<div>'+labels[k]+' <b>'+v+'</b></div>').join('')}</div>
  <section class="panel game ${ending?'result':''}">
  <div class="mascot">${esc(progress)} ${icon(ending?'hair':step<4?'bag':step<6?'cup':'chat')}</div>
  ${ending?`
  <span class="badge">★　结局 #${pad(all.findIndex(c=>c.id===ending.id)+1)}</span>
  <h2>${esc(ending.name)}</h2><p>${esc(ending.story)}</p>
  <div class="actions"><button class="plain" data-act="card">保存结局图</button><button class="plain" data-act="share">复制战报</button><button class="plain" data-act="retry">同局重玩</button><button class="cta" data-act="new">新开一局 ${arrow}</button></div>
  <div class="after"><button data-act="collection">还有 ${all.length-found.length} 个结局待发现 ↗</button><a href="${url}" target="_blank" rel="noopener">★ 去 GitHub 点 Star</a></div>
  <h3>那时你做了什么？</h3>
  ${trace.map(i=>`<button class="history ${g.source===3&&i<4||g.source<2&&(i===g.source||i===g.source+2)?'related':''}" data-back="${i}"><small>${stages[i]}</small> ${esc(history[i].label)} <b>↶ 改写</b></button>`).join('')}
  `:`
  <span class="badge">${event.from?'旧物 · '+esc(event.from):step===6?'最终抉择':step<2?'校园事件':'职场事件'}</span>
  <h2>${esc(event.title)}</h2><p>${esc(event.text)}</p>
  ${event.choices.map((c,i)=>`<button class="choice ${i===3?'special':''}" data-move="${i}" ${c.reason?'disabled':''}><i>${'ABCD'[i]}</i><span>${esc(c.label)}<small>${esc(c.item?'获得「'+c.item+'」':c.note||'')}</small></span>
    <span class="effects">${c.effect?changes(c.effect,stats):esc(c.reason||(found.includes(c.id)?'已收录':'未收录'))}</span></button>`).join('')}
  `}</section>
  ${!ending&&items.length?'<aside><b>随身物件</b>'+items.map(({path:p,kept})=>'<span class="'+(kept===false?'dropped':earned.some(i=>i.path===p)?'earned':'')+'">'+esc(p.item)+' · '+(kept===false?'已放下':req(p))+'</span>').join('')+'</aside>':''}
  ${!ending&&step?'<button class="back" data-back="'+(step-1)+'">↶ 回到上一步</button>':''}
  </div>`
}
function render(){
  const g=playing?run(data,seed,deck()[selected],moves):null
  if(playing){
    saved={version,seed,roll,selected,moves:[...moves],target:target?.id}
    save(storageKey+'.run',saved)
  }
  try{sessionStorage.setItem(storageKey+'.open',playing?seed:'')}catch{}
  $('#app').innerHTML=(g?game(g):home())+`<footer><button data-act="challenge" title="复制同题链接">局号 <b>${seed}</b> · 邀请同玩 ↗</button>
    <a href="${url}" target="_blank" rel="noopener">★ GitHub　${version}</a></footer>`
  $('#album').innerHTML='<span>结局</span>图鉴 <small>'+found.length+'/'+all.length+'</small>'
  $('#app').onclick=e=>{
    const btn=e.target.closest('button')
    if(!btn||btn.disabled)return
    const d=btn.dataset
    beep([d.back!==undefined?392:523])
    if(d.act==='collection')return $('#album').click()
    if(d.act==='challenge')return copy('GradSim · 局号 '+seed+'，来试试同一局能走出几种结局？\n'+challenge())
    if(d.act==='daily')return reset(seed===today()?fresh():today())
    if(d.act==='new')return reset()
    if(d.act==='retry')return reset(seed,target)
    if(d.act==='card')return saveCard(g).catch(()=>notify('未能保存，请复制战报'))
    if(d.act==='share'){
      return copy('GradSim ｜'+deck()[selected].name+' →「'+g.ending.name+'」\n'+g.ending.story+'\n同题挑战 · '+version+' 局号 '+seed+'，你会怎么选？\n'+challenge())
    }
    if(d.act==='roll'){
      const previous=deck()
      do{roll=(roll+1)%10001}while(data.talents.length>3&&deck().every(t=>previous.includes(t)))
      selected=0
    }
    if(d.act==='continue')resume()
    if(d.pick!==undefined)selected=Number(d.pick)
    if(d.act==='start')playing=true
    if(d.move!==undefined)moves=[...moves,Number(d.move)]
    if(d.back!==undefined)moves=moves.slice(0,Number(d.back))
    render()
    if(d.pick!==undefined||d.act==='roll')$(d.act==='roll'?'.reroll':'[aria-pressed="true"]').focus({preventScroll:true})
    else{
      window.scrollTo(0,0)
      const h=$('.game h2')||$('h1')
      h.tabIndex=-1
      h.focus({preventScroll:true})
    }
  }
}
document.addEventListener('keydown',e=>{
  if(dialog.open||e.repeat||e.isComposing||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey)return
  const index=['a','b','c','d','1','2','3','4'].indexOf(e.key.toLowerCase())
  if(index<0)return
  const btn=$('[data-'+(playing?'move':'pick')+'="'+index%4+'"]')
  if(btn&&!btn.disabled){e.preventDefault();btn.click()}
})
try{
  if(saved&&sessionStorage.getItem(storageKey+'.open')===saved.seed&&
    performance.getEntriesByType('navigation')[0]?.type==='reload')resume()
}catch{}
render()
