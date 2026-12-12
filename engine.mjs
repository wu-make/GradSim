export const labels = {energy:'精力', cash:'存款', social:'人缘', work:'成果'}
export const stages = ['研一 · 上学期','研一 · 下学期','研二 · 组会季','研三 · 毕业季','入职 · 第一天','入职 · 试用期','一年后']
export const base = {energy:5,cash:3,social:3,work:0}
export function apply(stats, effect){
  return Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,Math.max(0,v+(effect[k]||0))]))
}

// Separate streams keep the two stories fixed when re-rolling talents.
export function draw(items,seed,count){
  let x = 2166136261
  for(const ch of seed) x = Math.imul(x ^ ch.charCodeAt(0),16777619)
  const pool = [...items]
  return Array.from({length:count},()=>{
    x = (Math.imul(1664525,x)+1013904223)>>>0
    return pool.splice(Math.floor(x/4294967296*pool.length),1)[0]
  })
}
export function book(data){
  return [...data.arcs.flatMap(a=>a.choices.map((c,i)=>({
    id:a.id+'-'+i,hint:c.item,...c.ending
  }))), ...data.ordinary.map(c=>({...c,id:c.stat||'simple',hint:c.stat?'留意'+labels[c.stat]:'留点余地'})),
  ...data.pairs.map(c=>({...c,hint:c.needs.map(id=>itemOf(data,id)).join(' ＋ ')}))]
}
function itemOf(data,id){
  const arc=data.arcs.find(a=>a.id===id.slice(0,-2))
  return arc.choices[Number(id.at(-1))].item
}
export function huntSeed(data,ending){
  const wanted=(ending.needs||[ending.id]).map(id=>id.slice(0,-2))
  for(let i=0;i<2000;i++){
    const candidate='FIND'+i.toString(36).toUpperCase()
    const arcs=draw(data.arcs,candidate+'a',2)
    if(wanted.every(id=>arcs.some(a=>a.id===id)))return candidate
  }
  throw new Error('未找到对应故事')
}
export function normal(data, stats){
  return data.ordinary.filter(o=>!o.stat||stats[o.stat]>=o.min)
    .sort((a,b)=>(stats[b.stat]||0)-(stats[a.stat]||0))[0]
}
export function run(data, seed, talent, moves){
  const arcs=draw(data.arcs,seed+'a',2)
  const office=draw(data.office,seed+'b',2)
  const album=book(data)
  let stats=apply(base,talent.effect)
  const history=[],items=[]
  for(let step=0;step<=6;step++){
    let event
    if(step<2) event=arcs[step]
    else if(step<4){
      const path=items[step-2].path
      event={...path.follow,from:path.item,choices:[
        {label:path.follow.keep,effect:{energy:-1,work:1},note:'保留物件'},
        {label:path.follow.drop,effect:{energy:2,cash:1},note:'放下这条线'}]}
    }else if(step<6){
      event=office[step-4]
      const extra=event.bonus
      if(extra&&items.some(i=>i.kept&&i.id===extra.needs)){
        event={...event,choices:[...event.choices,{...extra,note:'用上了'+itemOf(data,extra.needs)}]}
      }
    }
    else {
      const fallback=normal(data,stats)
      const choices=items.map(({path,id,kept})=>{
        const [stat,min]=Object.entries(path.requires)[0]
        return {id,label:path.letter,note:path.item+' · '+labels[stat]+' ≥ '+min,
          reason:!kept?'已放下':stats[stat]<min?'还差 '+(min-stats[stat]):''}
      })
      choices.push({id:fallback.stat||'simple',label:'关掉消息，过自己的日子',note:'按当前属性结算'})
      const pair=data.pairs.find(p=>p.needs.every(id=>items.some(i=>i.kept&&i.id===id)))
      if(pair)choices.push({id:pair.id,label:pair.letter,note:'★ 两件旧物，拼成了一封新来信'})
      const blocked=choices.length===3&&choices[0].reason&&choices[1].reason
      event={title:'旧物来信',text:blocked?'旧群亮了两次。你暂时无法赴约，可以选择自己的生活，也可以回到前几步改写经历。':'毕业一年，旧群又亮了。你只有一个空闲的周末，打算回应哪件事？',choices}
    }
    const snapshot={step,stats,items,event,history}
    if(step===moves.length) return snapshot
    const choice=event.choices[moves[step]]
    if(!choice||choice.reason) throw new Error('无效选项')
    history.push({title:event.title,label:choice.label})
    if(step===6) return {...snapshot,ending:album.find(c=>c.id===choice.id),source:moves[6]}
    if(step<2) items.push({path:choice,id:event.id+'-'+moves[step],kept:null})
    if(step===2||step===3) items[step-2].kept=moves[step]===0
    stats=apply(stats,choice.effect)
  }
}
