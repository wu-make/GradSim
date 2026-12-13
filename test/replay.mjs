// Compare against the first candidate from the exact same batch of seeds.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mergeCatalog} from '../schema.mjs'
import {opening,markFinished,chooseStart} from '../journeys.mjs'

const load=file=>JSON.parse(readFileSync(new URL('../packs/'+file,import.meta.url),'utf8'))
const manifest=load('index.json')
const data=mergeCatalog(manifest,Object.fromEntries(manifest.packs.map(x=>[x.id,load(x.file)])),manifest.packs.map(p=>p.id))
const trials=3000
function measure(mode,smart) {
  const repeats=Array(6).fill(0), allSeen=Array(6).fill(0)
  let sameTeacher=0
  for(let i=0;i<trials;i++){
    const log={seen:[],recent:[],teacher:'',dry:0}
    for(let j=0;j<6;j++){
      let index=0
      const fresh=()=>['R',i.toString(36),'X',j,'Z',(index++).toString(36)].join('').toUpperCase()
      const seed=smart?chooseStart(data,mode,log,fresh):fresh()
      const start=opening(data,seed,mode)
      if(smart&&log.dry===3)assert(start.pair)
      const n=start.arcs.filter(a=>log.seen.includes(a)).length
      if(n)repeats[j]++
      if(n===start.arcs.length)allSeen[j]++
      if(start.teacher&&start.teacher===log.teacher)sameTeacher++
      markFinished(log,start)
    }
  }
  return [repeats[1],repeats[2],allSeen[5],sameTeacher/5]
}
for(const mode of ['full','quick']){
  const normal=measure(mode,false)
  const smart=measure(mode,true)
  const pct=n=>(100*n/trials).toFixed(1)+'%'
  for(const [i,key] of ['第二局有重复','第三局有重复','第六局全是旧故事','连续撞导师'].entries()){
    if(i===3&&mode==='quick')continue
    console.log(mode,key,pct(normal[i]),'→',pct(smart[i]))
    assert(smart[i]<normal[i])
  }
}
