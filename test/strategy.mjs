import fs from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../', import.meta.url)
const {mergeCatalog} = await import(new URL('schema.mjs',root))
const {draw,run} = await import(new URL('engine.mjs',root))
const read = file=>JSON.parse(fs.readFileSync(new URL('packs/'+file,root),'utf8'))
const manifest=read('index.json')
const packs=Object.fromEntries(manifest.packs.map(p=>[p.id,read(p.file)]))
const data=mergeCatalog(manifest,packs,manifest.packs.filter(p=>p.default).map(p=>p.id))
const total = 3000
const rows=[]
for(const key of [0,1]){
  let excellent=0, S=0, options=0
  const last=run(data,'RE0',data.talents[0],[],{mode:'full'}).totalSteps-1
  for(let i=0;i<total;i++){
    const seed='RE'+i.toString(36).toUpperCase()
    const t=draw(data.talents,seed+'t0',3)[0]
    const g=run(data,seed,t,Array(last).fill(key),{mode:'full'})
    excellent+=Number(g.defense.grade==='excellent')
    S+=Number(g.perf.grade==='S')
    options+=g.event.choices.filter((c,j)=>j!==g.items.length&&!c.reason).length
  }
  rows.push({choice:'AB'[key],total,excellent,S,options})
}
console.table(rows)
{
  for(const field of ['excellent','S']){
    for(const row of rows) assert(row[field]>0 && row[field]<total*.6,field)
    assert(Math.abs(rows[0][field]-rows[1][field])<total*.12,field+' 选项位置偏差过大')
  }
}
let good=0,top=0
const seen=new Set()
for(let i=0;i<total;i++){
  const seed='RE'+i.toString(36).toUpperCase()
  const t=draw(data.talents,seed+'t0',3)[0]
  const actions=[]
  for(let step=0;step<14;step++){
    const g=run(data,seed,t,actions,{mode:'full'})
    const options=g.event.choices
    const score=c=>{
      const e=c.effect||{}
      if(step<3)return (e.work||0)*2+(e.social||0)
      if(step<6)return c.shared?(g.record.team?0:6):c.keep?(g.stats.energy>=2?5:0):2
      if(step<9)return c.points*8+(e.energy||0)+(c.settle?2:0)
      if(step===9)return (c.interview?5:0)+(e.energy||0)+(c.settle&&g.record.promises?4:0)
      if(c.settleAll)return 20
      if(c.bonusItemId)return 10
      return (e.work||0)*2+(e.energy||0)*(g.stats.energy<3?3:1)
    }
    actions.push(options.indexOf(options.reduce((a,b)=>score(a)>=score(b)?a:b)))
  }
  const g=run(data,seed,t,actions,{mode:'full'})
  seen.add(g.mentor.id)
  good+=Number(g.defense.grade==='excellent')
  top+=Number(g.perf.grade==='S')
}
console.log('依据题面选证据、还人情、优先触发职场彩蛋', {total,excellent:good,S:top})
assert.equal(seen.size, data.mentors.length)
assert(good>Math.max(...rows.map(r=>r.excellent)), '有依据的答辩应优于固定按键')
assert(top>Math.max(...rows.map(r=>r.S)), '策略选择应优于固定按键')
