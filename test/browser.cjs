// Run with Playwright installed. Optional first argument: base URL or "offline".
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')
const { createServer } = require('node:http')
const playwright = require('playwright')
const root = resolve(__dirname, '..')
const mode = process.argv[2]
const kind = process.env.BROWSER || 'chromium'
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
  const types = {mjs:'text/javascript', json:'application/json', css:'text/css', html:'text/html'}
  if (!/^(index\.html|style\.css|events\.json|(art|engine|app)\.mjs)$/.test(path)) {
    res.writeHead(404)
    return res.end()
  }
  res.setHeader('Content-Type', types[path.split('.').pop()] + '; charset=utf-8')
  res.end(readFileSync(resolve(root, path)))
})

async function test(browser, base, width) {
  const errors = []
  const ctx = await browser.newContext({viewport:{width, height:900}, reducedMotion:'reduce'})
  if (kind==='chromium' && mode!=='offline') await ctx.grantPermissions(['clipboard-read','clipboard-write'])
  const p = await ctx.newPage()
  p.on('pageerror', e=>errors.push(e.message))
  p.on('response', r=>{if (r.status()>=400) errors.push(r.url()+' '+r.status())})
  p.setDefaultTimeout(7000)
  const click = selector=>p.locator(selector).click()
  const check = async name=>{
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow')
    if (process.env.SHOTS) await p.screenshot({path:resolve(process.env.SHOTS, width+'-'+name+'.png'),fullPage:true,animations:'disabled'})
  }
  const openSeed = async seed=>{
    await click('#guide')
    await p.fill('form input',seed)
    await click('form button')
  }
  await p.goto(base+'?seed=LAB',{timeout:40000})
  await p.waitForSelector('.start')
  await check('home')
  assert.equal(await p.locator('.talent').count(),3)
  const batch = await p.locator('.talent').allTextContents()
  await click('.reroll')
  assert.notDeepEqual(await p.locator('.talent').allTextContents(),batch)
  await click('[data-pick="2"]')
  assert.equal(await p.getAttribute('[data-pick="2"]','aria-pressed'),'true')
  await click('.daily')
  assert.match(await p.textContent('.start'),/今日挑战/)
  await click('.daily')
  await click('#submit')
  await p.fill('textarea','一个测试 & 第二种选择')
  assert.equal(new URL(await p.getAttribute('#issue','href')).searchParams.get('story'),'一个测试 & 第二种选择')
  await click('#close')
  await click('#settings')
  for(const key of ['motion','night','sound']) await click('[data-pref="'+key+'"]')
  await click('#close')
  await check('night')
  await openSeed('grad')
  await click('[data-pick="1"]')
  await click('.start')
  await p.keyboard.press('a')
  await p.keyboard.press('1')
  await p.reload()
  await p.waitForSelector('.game')
  assert(await p.locator('html').evaluate(el=>el.classList.contains('night')))
  assert.match(await p.textContent('.game h2'),/附录/)
  await click('#home')
  await click('[data-act="continue"]')
  await check('mid')
  await click('.back')
  await click('#settings')
  await click('[data-pref="night"]')
  await click('#close')
  for(let i=1;i<6;i++) await click('[data-move="0"]')
  await check('letters')
  await click('[data-move="0"]')
  assert.equal(await p.textContent('.game h2'),'正文见附件')
  await check('result')
  if(kind==='chromium'){
    const [dl]=await Promise.all([p.waitForEvent('download'),click('[data-act="card"]')])
    assert.equal(dl.suggestedFilename(),'GradSim-GRAD-review-0.png')
    if(process.env.SHOTS) await dl.saveAs(resolve(process.env.SHOTS,'card.png'))
    if(mode!=='offline'){
      await click('[data-act="share"]')
      assert.match(await p.evaluate(()=>navigator.clipboard.readText()),/正文见附件/)
      await click('[data-act="challenge"]')
      assert.match(await p.evaluate(()=>navigator.clipboard.readText()),/\?seed=GRAD/)
    }
  }
  await click('[data-back="6"]')
  await click('[data-move="1"]')
  assert.equal(await p.textContent('.game h2'),'口袋里的超算')
  await click('[data-act="retry"]')
  await click('.start')
  await click('#album')
  assert.equal(await p.locator('article b').count(),2)
  await click('[data-hunt="21"]')
  await click('.start')
  for(let i=0;i<6;i++) await click('[data-move="0"]')
  await click('[data-move="3"]')
  assert.equal(await p.textContent('.game h2'),'替我打卡的同事')
  await click('[data-act="new"]')
  await click('#settings')
  await click('#clear')
  await click('#cancel')
  await click('#settings')
  await click('#clear')
  await click('#confirm')
  await click('#album')
  assert.equal(await p.locator('article b').count(),0)
  assert.deepEqual(errors,[])
  console.log(kind,width,'passed')
  await ctx.close()
}
async function main(){
  if(!mode)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base=mode==='offline'?pathToFileURL(resolve(root,'GradSim.html')).href:mode||'http://127.0.0.1:'+server.address().port+'/'
  const browser=await playwright[kind].launch({executablePath:process.env.PW_EXE})
  try{
    await Promise.all((process.env.WIDTHS||'320,390,768,1280').split(',').map(w=>test(browser,base,Number(w))))
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
