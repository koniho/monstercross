import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

await mkdir('playtest', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5227, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const errors = []
let browser
const viewport = { width: 844, height: 390 }
const upright = { width: 390, height: 844 }

async function iphone(standalone) {
  const page = await browser.newPage({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.2 Mobile/15E148 Safari/604.1',
    viewport: upright,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 250))
  })
  await page.addInitScript((standalone) => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: false })
    Object.defineProperty(navigator, 'standalone', { value: standalone })
  }, standalone)
  await page.goto(server.resolvedUrls.local[0])
  assert.match(await page.locator('#rotation-help').textContent(), /Portrait Orientation Lock/)
  assert.ok(await page.locator('#landscape').isHidden())
  await page.waitForFunction(() => window.game?.input.blocked)
  await page.addStyleTag({ content: ':root { --safe-left: 47px; --safe-right: 47px; --safe-bottom: 21px }' })
  await page.setViewportSize(viewport)
  await page.waitForFunction(() => hud.hits.some((h) => h.action === 'play'))
  const hits = await page.evaluate(() =>
    hud.hits.map((h) => ({
      action: h.action,
      x: (h.x + h.w / 2) * hud.unit,
      y: (h.y + h.h / 2) * hud.unit,
      left: h.x * hud.unit,
      right: (h.x + h.w) * hud.unit,
      bottom: (h.y + h.h) * hud.unit,
    })),
  )
  const icon = hits.find((h) => h.action === 'fullscreen')
  assert.equal(!!icon, !standalone)
  assert.ok(hits.find((h) => h.action === 'album').left >= 47)
  assert.ok(hits.find((h) => h.action === 'toggleMute').right <= 844 - 47)
  assert.ok(hits.find((h) => h.action === 'play').bottom <= 390 - 21)
  const guide = page.locator('#fullscreen-help')
  assert.ok(await guide.isHidden())
  if (icon) {
    assert.ok(icon.right <= 844 - 47)
    await page.touchscreen.tap(icon.x, icon.y)
    await guide.waitFor({ state: 'visible' })
    assert.match(await guide.innerText(), /Open as Web App/)
    const bounds = await guide.boundingBox()
    assert.ok(bounds.x >= 47 && bounds.y >= 0 && bounds.y + bounds.height <= 390 - 21)
    await page.screenshot({ path: 'playtest/iphone-fullscreen-guide.png', scale: 'css' })
    await page.keyboard.press('j')
    await guide.locator('button').tap()
    await guide.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => game.screen), 'title')
    await page.touchscreen.tap(icon.x, icon.y)
    await guide.waitFor({ state: 'visible' })
    await page.setViewportSize(upright)
    await page.waitForFunction(() => !document.querySelector('dialog').open && game.input.blocked)
  } else {
    await page.evaluate(() => game.act('training'))
    await page.locator('.touch-pad').waitFor({ state: 'visible' })
    const controls = await page
      .locator('.touch-pad button')
      .evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON()))
    assert.equal(controls.length, 4)
    for (const b of controls)
      assert.ok(b.left >= 47 && b.right <= 844 - 47 && b.bottom <= 390 - 21, JSON.stringify(b))
    await page.screenshot({ path: 'playtest/iphone-standalone-training.png', scale: 'css' })
    await page.setViewportSize(upright)
    await page.waitForFunction(() => game.input.blocked && game.screen === 'pause')
    await page.setViewportSize(viewport)
    await page.waitForFunction(() => !game.input.blocked && hud.hits.some((h) => h.action === 'resume'))
  }
  await page.close()
}

// Drive the real resize and render path with fixed frame intervals. The unit
// tests cover recovery and retry timing independently of browser speed.
async function quality() {
  const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 250))
  })
  await page.clock.install()
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.hud?.hits.length > 0)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
  await page.evaluate(() => {
    game.profile.muted = true
    game.single = 0
    game.begin(false)
    game.show('race')
  })
  const check = async (count, expected) => {
    for (let i = 0; i < count; ++i) await page.clock.fastForward(33)
    const current = await page.evaluate(() => [
      stage.quality,
      stage.renderer.domElement.width,
      stage.print.target.samples,
      stage.print.uniforms.softenRiders.value,
      stage.venue.compact,
      stage.peloton.compact,
      stage.renderer.domElement.getBoundingClientRect().width,
      hud.surface.width,
    ])
    assert.deepEqual(current, expected)
    await page.screenshot({ path: 'playtest/mobile-' + expected[0] + '.png', scale: 'css' })
  }
  const high = ['high', 1392, 4, false, false, false, 844, 1900]
  const balanced = ['balanced', 1097, 0, true, true, false, 844, 1393]
  const fast = ['performance', 928, 0, true, true, true, 844, 1393]
  await check(1, high)
  await check(29, balanced)
  await check(30, fast)
  await page.evaluate(() => game.act('pause'))
  await check(1, high)
  await page.evaluate(() => game.act('resume'))
  await check(1, fast)
  await page.clock.runFor(8300)
  await check(0, balanced)
  await page.clock.runFor(8300)
  await check(0, high)
  await page.close()
}
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
  })
  await iphone(false)
  await iphone(true)
  await quality()
  assert.deepEqual(errors, [])
  console.log('Passed iPhone tab, standalone, safe area, rotation and mobile quality transitions.')
} finally {
  await browser?.close()
  await server.close()
}
