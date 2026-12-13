// Run with Playwright installed. Optional first argument: base URL or "offline".
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {pathToFileURL} = require('node:url')
const {resolve} = require('node:path')
const {createServer} = require('node:http')
let playwright
try { playwright = require('playwright') } catch { playwright = require('playwright-core') }

const root = resolve(__dirname, '..')
const mode = process.argv[2]
const kind = process.env.BROWSER || 'chromium'

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
  const types = {mjs: 'text/javascript', json: 'application/json', css: 'text/css', html: 'text/html'}
  if (!/^(index\.html|style\.css|(art|engine|schema|studio|app|episodes)\.mjs|packs\/[a-z0-9_-]+\.json)$/.test(path)) {
    res.writeHead(404)
    return res.end()
  }
  res.setHeader('Content-Type', types[path.split('.').pop()] + '; charset=utf-8')
  res.end(readFileSync(resolve(root, path)))
})

async function test(browser, base, width) {
  const errors = []
  const ctx = await browser.newContext({viewport: {width, height: 900}, reducedMotion: 'reduce'})
  if (kind === 'chromium' && mode !== 'offline') await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const p = await ctx.newPage()
  p.on('pageerror', e => errors.push(e.message))
  p.on('response', r => { if (r.status() >= 400) errors.push(r.url() + ' ' + r.status()) })
  p.setDefaultTimeout(9000)

  const click = selector => p.locator(selector).click()
  const check = async name => {
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}-${name} overflow`)
    if (process.env.SHOTS) {
      await p.screenshot({path: resolve(process.env.SHOTS, width + '-' + name + '.png'), fullPage: true, animations: 'disabled'})
    }
  }
  const openSeed = async seed => {
    await click('#guide')
    await p.fill('dialog form input', seed)
    await click('dialog form button')
  }

  // 1. Home: 15-step default mode, mode switch, pack toggle, talent reroll, daily toggle
  await p.goto(base+'?seed=STORY', {timeout: 40000})
  await p.waitForSelector('.start')
  await check('home')
  assert.match(await p.textContent('.start'), /完整生涯/)
  assert.equal(await p.locator('.pack-chip').count(), 3)
  assert.equal(await p.locator('.talent').count(), 3)

  await click('[data-act="allpacks"]')
  assert.equal(await p.locator('.pack-chip.on').count(), 0)
  await click('[data-pack="biochem"]')
  assert.equal(await p.locator('.pack-chip.on').count(), 1)
  await click('[data-act="allpacks"]')
  assert.equal(await p.locator('.pack-chip.on').count(), 3)

  const batch = await p.locator('.talent').allTextContents()
  await click('.reroll:has-text("换一批")')
  assert.notDeepEqual(await p.locator('.talent').allTextContents(), batch)
  await click('[data-pick="2"]')
  assert.equal(await p.getAttribute('[data-pick="2"]', 'aria-pressed'), 'true')
  await click('.daily')
  assert.match(await p.textContent('.start'), /今日挑战/)
  await click('.daily')

  // 2. Story Studio: office jump in 15-step mode + arc #custom= share round-trip
  await click('#submit')
  await p.waitForSelector('.studio-form')
  await check('studio')
  await click('[data-studio="blank"]')
  assert.equal(await p.locator('[data-studio="play"]').isDisabled(), true)
  await click('[data-studio="sample"]')
  assert.equal(await p.locator('[data-studio="play"]').isDisabled(), false)
  await p.fill('[data-field="author"]', '测试同门')
  await click('[data-step="choices.0.effect.work"][data-delta="1"]')
  await click('[data-studio="play"]')
  await p.waitForSelector('.custom-banner')
  await click('[data-act="jumpcustom"]')
  assert.match(await p.textContent('.game .badge'), /整活特供/)
  await click('[data-act="remix"]')
  await p.waitForSelector('.studio-form')
  await click('[data-kind="arc"]')
  await p.fill('[data-field="author"]', '室友A')
  if (kind === 'chromium' && mode !== 'offline') {
    await click('[data-studio="link"]')
    const sharedText = await p.evaluate(() => navigator.clipboard.readText())
    const match = sharedText.match(/#custom=[A-Za-z0-9._-]+/)
    assert(match, '剪贴板未包含 #custom= 链接: ' + sharedText)
    await click('#close')
    await click('[data-act="exitcustom"]')
    await p.goto(base + match[0], {timeout: 40000})
    await p.waitForSelector('.custom-banner')
    assert.match(await p.textContent('.custom-banner'), /仙人掌/)
    await click('.start')
    assert.match(await p.textContent('.game h2'), /仙人掌/)
    for (let i = 0; i < 14; i++) await click('[data-move="0"]')
    await click('[data-move="0"]')
    assert.equal(await p.textContent('.game h2'), '玄学护法')
    assert.match(await p.textContent('#album'), /0\/50/)
    await click('[data-act="exitcustom"]')
  } else {
    await click('[data-studio="play"]')
    assert.match(await p.textContent('.game h2'), /仙人掌/)
    await click('[data-act="exitcustom"]')
  }

  // Malformed custom hash should degrade gracefully without errors
  await p.goto(base + '#custom=z1.broken_payload', {timeout: 40000})
  await p.waitForSelector('.start')
  await p.goto(base, {timeout: 40000})
  await p.waitForSelector('.start')

  // 3. Full 15-step career run on GRAD: verify defense milestone, echo, inv cards, perf milestone, achievements & skin equip
  await openSeed('grad')
  await click('[data-pick="1"]')
  await click('.start')
  await p.keyboard.press('a')
  await p.keyboard.press('1')
  await p.reload()
  await p.waitForSelector('.game')
  assert.match(await p.textContent('.echo'), /获得旧物/)
  for (let i = 2; i < 6; i++) await click('[data-move="0"]')
  // Step 6: Graduation Defense milestone
  assert.match(await p.textContent('.game h2'), /毕业答辩/)
  await check('mid')
  await click('[data-act="mentor"]')
  await click('#close')
  for (let i=0;i<3;i++) await click('[data-move="0"]')
  assert.match(await p.textContent('.game h2'), /终面/)
  assert.match(await p.textContent('.mile-reward'), /阶段奖励已发放/)
  for (let i = 9; i < 13; i++) await click('[data-move="0"]')
  // Step 13: Year-End Performance milestone
  assert.match(await p.textContent('.game h2'), /年终绩效/)
  assert.match(await p.textContent('.mile-reward'), /阶段奖励已发放/)
  await click('[data-move="0"]')
  // Step 11: Final Letters
  await check('letters')
  await click('[data-move="0"]')
  assert.equal(await p.textContent('.game h2'), '正文见附件')
  assert(await p.locator('.unlock-box').count() === 1, '首局通关应弹出新解锁奖励盒')
  assert.equal(await p.locator('.identity .counters b').count(),4)
  await check('result')

  // Poster preview & download
  if (kind === 'chromium') {
    const [dl] = await Promise.all([p.waitForEvent('download'), click('[data-act="card"]')])
    assert.equal(dl.suggestedFilename(), 'GradSim-GRAD-review-0.png')
    if (process.env.SHOTS) await dl.saveAs(resolve(process.env.SHOTS, 'card.png'))
    await p.waitForSelector('.card-preview')
    await click('#close')
    if (mode !== 'offline') {
      await click('[data-act="share"]')
      assert.match(await p.evaluate(() => navigator.clipboard.readText()), /正文见附件/)
      await click('[data-act="challenge"]')
      assert.match(await p.evaluate(() => navigator.clipboard.readText()), /\?seed=GRAD/)
      await click('[data-act="compare"]')
      const link = new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1))
      assert.match(link.hash,/^#duel=/)
      assert.equal(link.searchParams.get('mode'),'full')
      assert.equal(link.searchParams.get('packs'),'cs')
      if(width===390){
        const other=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'})
        const friend=await other.newPage()
        friend.on('pageerror',e=>errors.push(e.message))
        friend.setDefaultTimeout(9000)
        await friend.goto(base+link.search+link.hash)
        await friend.waitForSelector('.duel-banner')
        assert.equal(await friend.locator('.versus').count(),0)
        await friend.click('.start')
        for(let j=0;j<14;j++)await friend.click('[data-move="0"]')
        await friend.click('[data-move="1"]')
        await friend.waitForSelector('.versus')
        const vs=await friend.textContent('.versus')
        assert.match(vs,/正文见附件/)
        assert.match(vs,/口袋里的超算/)
        assert.match(vs,/第一次选得不同/)
        if(process.env.SHOTS)await friend.screenshot({path:resolve(process.env.SHOTS,'compare.png'),fullPage:true,animations:'disabled'})
        await friend.reload()
        await friend.waitForSelector('.versus')
        assert.equal(await friend.textContent('.versus'),vs)
        await friend.click('[data-act="inherit"]')
        assert(await friend.inputValue('#memory'))
        await friend.click('.start')
        for(let j=0;j<6;j++)await friend.click('[data-move="0"]')
        assert.match(await friend.textContent('.echo'),/回忆生效/)
        await other.close()
      }
    }
  }

  // Open Rewards modal, switch to Cat Skins tab, equip unlocked grad cap cat!
  await click('#rewards')
  await p.waitForSelector('.reward-list')
  await check('rewards')
  await click('[data-rtab="skins"]')
  await p.waitForSelector('.skin-grid')
  await click('[data-skin="grad"]')
  assert(await p.locator('[data-skin="grad"].on').count() === 1)
  await click('#close')

  // 4. Night mode + 7-step quick mode on CELL & CITE dual-item resonance
  await click('.journey summary')
  await click('[data-back="14"]')
  await click('[data-move="1"]')
  assert.equal(await p.textContent('.game h2'),'口袋里的超算')
  await click('[data-act="inherit"]')
  assert(await p.inputValue('#memory'))
  await click('[data-act="credits"]')
  await click('#close')
  await click('#settings')
  for (const key of ['motion', 'night', 'sound']) await click('[data-pref="' + key + '"]')
  await click('#close')
  await click('#home')
  await check('night')
  await click('[data-mode="quick"]')

  await openSeed('CELL')
  await click('.start')
  for (let i = 0; i < 4; i++) await click('[data-move="0"]')
  assert(await p.locator('.resonance').count() === 1, 'CELL 保留双旧物后应显示双线共鸣提示')
  await click('[data-move="0"]')
  await click('[data-move="0"]')
  await click('[data-move="3"]')
  assert.equal(await p.textContent('.game h2'), '全楼唯一讲规律的同事')

  await openSeed('CITE')
  await click('.start')
  for (let i = 0; i < 6; i++) await click('[data-move="0"]')
  await click('[data-move="3"]')
  assert.equal(await p.textContent('.game h2'), '全行业最薄的报告')

  // Restore day mode & full mode
  await click('#settings')
  await click('[data-pref="night"]')
  await click('#close')

  // 5. Album filter tabs & auto-pack huntSeed
  await click('#home')
  await click('[data-mode="full"]')
  await click('[data-act="allpacks"]')
  if (await p.locator('.pack-chip.on').count() > 0) await click('[data-act="allpacks"]')
  await click('#album')
  await click('[data-filter="biochem"]')
  await p.locator('[data-hunt]').first().click()
  assert(await p.locator('[data-pack="biochem"].on').count() === 1, '找线索应自动开启对应学科包')

  await click('[data-act="theatre"]')
  for(const key of ['tutor','desk']){
    await click('[data-side="'+key+'"]')
    await check(key)
    for(let j=0;j<4;j++)await click('[data-actside="0"]')
    await p.waitForSelector('.side-title')
    await click('#undoSide')
    await click('[data-actside="1"]')
    await click('#sideList')
  }
  await click('#close')
  // 6. Clear local progress
  await click('#settings')
  await click('#clear')
  await click('#cancel')
  await click('#settings')
  await click('#clear')
  await click('#confirm')
  assert.equal(await p.locator('#memory').count(),0)
  assert.match(await p.textContent('.show-side'),/0\/8/)
  await click('#album')
  assert.equal(await p.locator('article b').count(), 0)
  if(width===390){
    await p.evaluate(()=>{
      localStorage.setItem('gradsim.v1.run',JSON.stringify({version:'v1.2.2',mode:'full',seed:'OLD',roll:0,picked:[0],packs:['cs'],moves:[0,1,0,0,1,0,1,0]}))
    })
    await p.goto(base+'?seed=OLD')
    await click('[data-act="continue"]')
    assert.match(await p.textContent('.game h2'),/毕业答辩/)
    assert.equal(await p.locator('.inv-card.dropped').count(),1)
    await p.goto(base+'?seed=LAB&mode=full#duel=broken')
    await p.waitForSelector('.start')
    assert.equal(await p.locator('.duel-banner').count(),0)
    await p.goto(base+'?play=tutor')
    await p.waitForSelector('.episodeBanner')
    assert.match(await p.textContent('#modalTitle'),/重生之我是导师/)
    await click('#close')
  }

  assert.deepEqual(errors, [])
  console.log(kind, width, 'passed')
  await ctx.close()
}

async function main() {
  if (!mode) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = mode === 'offline'
    ? pathToFileURL(resolve(root, 'GradSim.html')).href
    : mode || 'http://127.0.0.1:' + server.address().port + '/'
  const browser = await playwright[kind].launch({executablePath: process.env.PW_EXE})
  try {
    for (const w of (process.env.WIDTHS || '320,390,768,1280').split(',')) {
      await test(browser, base, Number(w))
    }
  } finally {
    await browser.close()
  }
}

main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => server.close())
