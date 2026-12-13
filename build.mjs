import {readFileSync, writeFileSync} from 'node:fs'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const manifest = JSON.parse(read('packs/index.json'))
const packs = Object.fromEntries(manifest.packs.map(p => [p.id, JSON.parse(read('packs/' + p.file))]))
const bundleData = JSON.stringify({manifest, packs}).replaceAll('<', '\\u003c')

function stripModule(src) {
  return src
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\r?\n?/gm, '')
    .replace(/^export\s+\{[^}]*\}\s*;?\r?\n?/gm, '')
    .replace(/^export\s+(async\s+function|function|const|let|var)\s/gm, '$1 ')
}

const files = ['schema.mjs', 'engine.mjs', 'journeys.mjs', 'secrets.mjs', 'scenes.mjs', 'episodes.mjs', 'art.mjs', 'studio.mjs', 'app.mjs']
const modules = files.map(f => stripModule(read(f)))
const script = ['"use strict";', 'globalThis.__GRADSIM_PACKS__=' + bundleData + ';', ...modules].join('\n')
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '\n</style>')
  .replace('<script type="module" src="app.mjs"></script>', () => '<script type="module">\n' + script + '\n</script>')

if (process.argv.includes('--check')) {
  const existing = read('GradSim.html')
  if (existing !== html) {
    console.error('GradSim.html 不是最新构建结果，请运行 node build.mjs')
    process.exit(1)
  }
  console.log('GradSim.html 与源码一致 (' + Buffer.byteLength(html) + ' bytes)')
} else {
  writeFileSync(new URL('GradSim.html', import.meta.url), html)
  console.log('已打包 GradSim.html (' + Buffer.byteLength(html) + ' bytes)')
}
