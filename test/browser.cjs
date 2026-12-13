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
  if (!/^(index\.html|style\.css|(art|engine|schema|studio|app)\.mjs|packs\/[a-z0-9_-]+\.json)$/.test(path)) {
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
  p.setDefaultTimeout(8000)

  const click = selector => {
    const options = selector.includes('data-move') ? {force: true} : undefined
    return p.locator(selector).click(options)
  }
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

  // 1. Home, discipline packs toggle, talent reroll, daily toggle
  await p.goto(base, {timeout: 40000})
  await p.waitForSelector('.start')
  await check('home')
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

  // 2. Story Studio: office mode, validation, stepper, live play + jump, arc mode + URL share
  await click('[data-mode="quick"]')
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
    for (let i = 0; i < 6; i++) await click('[data-move="0"]')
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

  // 3. Settings & Night mode
  await click('#settings')
  for (const key of ['motion', 'night', 'sound']) await click('[data-pref="' + key + '"]')
  await click('#close')
  await check('night')

  // 4. Curated GRAD run: quick replay, reload resume, backtrack, poster preview + download, share
  await click('[data-mode="quick"]')
  await openSeed('grad')
  await click('[data-pick="1"]')
  await click('.start')
  await p.keyboard.press('a')
  await p.keyboard.press('1')
  await p.reload()
  await p.waitForSelector('.game')
  assert(await p.locator('html').evaluate(el => el.classList.contains('night')))
  assert.match(await p.textContent('.game h2'), /附录/)
  await click('#home')
  await click('[data-act="continue"]')
  await check('mid')
  await click('.back')
  await click('#settings')
  await click('[data-pref="night"]')
  await click('#close')
  for (let i = 1; i < 6; i++) await click('[data-move="0"]')
  await check('letters')
  await click('[data-move="0"]')
  assert.equal(await p.textContent('.game h2'), '正文见附件')
  await check('result')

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
    }
  }
  await click('[data-back="6"]')
  assert.match(await p.textContent('.game h2'), /一年后|旧物来信/)
  await click('[data-move="1"]')
  assert.match(await p.textContent('.game h2'), /口袋里的超算/)

  // Full mode smoke test. The longer route keeps the same cause-and-effect.
  await click('#home')
  await click('[data-mode="full"]')
  await openSeed('GRAD')
  await click('.start')
  for (let i = 0; i < 11; i++) await click('[data-move="0"]')
  await click('[data-move="0"]')
  assert.equal(await p.textContent('.game h2'), '正文见附件')

  // 5. Curated biochem (CELL) and humanities (CITE) dual-item hidden endings
  await click('#home')
  await click('[data-mode="quick"]')
  await openSeed('CELL')
  await click('.start')
  for (let i = 0; i < 6; i++) await click('[data-move="0"]')
  await click('[data-move="3"]')
  assert.equal(await p.textContent('.game h2'), '全楼唯一讲规律的同事')

  await openSeed('CITE')
  await click('.start')
  for (let i = 0; i < 6; i++) await click('[data-move="0"]')
  await click('[data-move="3"]')
  assert.equal(await p.textContent('.game h2'), '全行业最薄的报告')

  // 6. Album filter tabs & auto-pack huntSeed
  await click('#home')
  await click('[data-act="allpacks"]')
  if (await p.locator('.pack-chip.on').count() > 0) await click('[data-act="allpacks"]')
  await click('#album')
  await click('[data-filter="biochem"]')
  await p.locator('[data-hunt]').first().click()
  assert(await p.locator('[data-pack="biochem"].on').count() === 1, '找线索应自动开启对应学科包')

  // 7. Clear local data
  await click('#settings')
  await click('#clear')
  await click('#cancel')
  await click('#settings')
  await click('#clear')
  await click('#confirm')
  await click('#album')
  assert.equal(await p.locator('article b').count(), 0)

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
    await Promise.all((process.env.WIDTHS || '320,390,768,1280').split(',').map(w => test(browser, base, Number(w))))
  } finally {
    await browser.close()
  }
}

main().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => server.close())
