import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {draw, run, book, labels, huntSeed} from './engine.mjs'
const data=JSON.parse(readFileSync(new URL('events.json',import.meta.url)))
const ids=new Set()
function unique(id){
  assert.match(id,/^[a-z][a-z0-9_-]*$/)
  assert(!ids.has(id),'重复 ID '+id)
  ids.add(id)
}
function checkText(...values){
  for(const s of values) assert(typeof s==='string'&&s.trim(),'缺少文案')
}
function stats(effect,min=-3,max=3){
  assert(Object.keys(effect).length)
  for(const [k,v] of Object.entries(effect)){
    assert(Object.hasOwn(labels,k)&&Number.isInteger(v)&&v!==0&&v>=min&&v<=max,'属性错误 '+k+' '+v)
  }
}
for(const t of data.talents){unique(t.id);checkText(t.name,t.text);stats(t.effect)}
for(const e of [...data.arcs,...data.office]){
  unique(e.id)
  checkText(e.title,e.text)
  const isArc=data.arcs.includes(e)
  assert.equal(e.choices.length,isArc?2:3,e.id)
  for(const c of e.choices){
    checkText(c.label)
    stats(c.effect)
    if(!isArc)continue
    const {item,follow,letter,requires,ending}=c
    checkText(item,follow.title,follow.text,follow.keep,follow.drop,letter,ending.name,ending.story)
    stats(requires,1,12)
    assert.equal(Object.keys(requires).length,1)
  }
}
assert.equal(data.ordinary.filter(c=>c.stat===null).length,1)
for(const c of data.ordinary){
  checkText(c.name,c.story)
  if(c.stat!==null)stats({[c.stat]:c.min},1,12)
}
const paths=new Set(data.arcs.flatMap(a=>[a.id+'-0',a.id+'-1']))
for(const {bonus} of data.office){
  if(!bonus)continue
  assert(paths.has(bonus.needs))
  checkText(bonus.label)
  stats(bonus.effect)
}
for(const pair of data.pairs){
  unique(pair.id)
  assert.equal(pair.needs.length,2)
  assert(pair.needs.every(id=>paths.has(id)))
  checkText(pair.letter,pair.name,pair.story)
}
const album=book(data)
assert.equal(new Set(album.map(c=>c.id)).size,album.length)
assert.equal(new Set(album.map(c=>c.name)).size,album.length)
assert(data.arcs.length>=2&&data.office.length>=2&&data.talents.length>=3)
const seen=new Map(),available=[0,0,0],hits={},statHits={},drawn=new Set()
for(const pair of data.pairs){
  const seed=huntSeed(data,pair)
  const talent=draw(data.talents,seed+'t0',3)[0]
  const route=draw(data.arcs,seed+'a',2).map(a=>pair.needs.includes(a.id+'-0')?0:1)
  const moves=[...route,0,0,0,0,3]
  assert.equal(run(data,seed,talent,moves).ending.id,pair.id)
  assert.throws(()=>run(data,seed,talent,[...route,1,0,0,0,3]))
  drawn.add(pair.id)
  seen.set(pair.id,[seed,talent.name,moves.map(x=>'ABCD'[x]).join('')])
}
let randomState=714901
function random(n){
  randomState=Math.imul(1664525,randomState)+1013904223>>>0
  return Math.floor(n*randomState/4294967296)
}
const N=12000
for(let i=0;i<N;i++){
  const seed=i.toString(36).toUpperCase()
  const talent=draw(data.talents,seed+'t0',3)[random(3)]
  drawn.add(talent.id)
  const moves=[2,2,2,2,3,3].map(random)
  const g=run(data,seed,talent,moves)
  for(const e of [...draw(data.arcs,seed+'a',2),...draw(data.office,seed+'b',2)])drawn.add(e.id)
  const options=g.event.choices.map((c,j)=>c.reason?-1:j).filter(j=>j>=0)
  assert(options.includes(2))
  available[options.filter(j=>j<2).length]++
  for(const [j,item] of g.items.entries())if(item.kept){
    const key=Object.keys(item.path.requires)[0]
    const counts=statHits[key]??=[0,0]
    counts[1]++
    if(options.includes(j))counts[0]++
  }
  const picked=options[random(options.length)]
  const final=run(data,seed,talent,[...moves,picked])
  assert.equal(final.ending.id,g.event.choices[picked].id)
  hits[final.ending.id]=(hits[final.ending.id]||0)+1
  if(!seen.has(final.ending.id))seen.set(final.ending.id,[seed,talent.name,[...moves,picked].map(x=>'ABCD'[x]).join('')])
  if(i<50)assert.deepEqual(g,run(data,seed,talent,moves))
}
console.log('模拟局数',N,'可选来信 0/1/2 封',available,'已保留物件达标/总数',statHits)
console.log('结局分布',hits)
if(process.argv.includes('--examples'))console.table(Object.fromEntries(seen))
assert.deepEqual(drawn,ids,'存在未抽到的事件或天赋')
assert.deepEqual(album.filter(e=>!seen.has(e.id)).map(e=>e.name),[],'抽样中未触发下列结局，请检查条件或增加定向用例')
console.log('已覆盖全部',seen.size,'种结局')
