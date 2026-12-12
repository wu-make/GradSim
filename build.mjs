import { readFileSync,writeFileSync } from 'node:fs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const modules=['engine.mjs','art.mjs'].map(file=>read(file).replaceAll('export function','function').replaceAll('export const','const'))
const data=JSON.stringify(JSON.parse(read('events.json'))).replaceAll('<','\\u003c')
const code=read('app.mjs').slice(read('app.mjs').indexOf('const $='))
const script=['"use strict";',...modules,'const data='+data,code].join('\n')
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
  .replace('<script type="module" src="app.mjs"></script>',()=>'<script type="module">\n'+script+'\n</script>')
writeFileSync(new URL('GradSim.html',import.meta.url),html)
