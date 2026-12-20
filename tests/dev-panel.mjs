import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const folder = 'playtest/season'
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
// Run the actual bundles with the two values injected by the Capacitor
// bridges. A flag supplied to a plain website must not enable this UI.
try {
  for (const [dir, debug, enabled] of [
    ['dist', true, false],
    ['dist-native', false, false],
    ['dist-debug', false, true],
    ['dist-native', true, true],
  ]) {
    const mobile = dir === 'dist-native'
    const viewport = mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 }
    const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (err) => errors.push(String(err)))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname !== '127.0.0.1') return route.abort()
      return route.fulfill({ path: dir + (url.pathname === '/' ? '/index.html' : url.pathname) })
    })
    await page.addInitScript(
      ({ mobile, debug }) => {
        window.Capacitor = { DEBUG: debug, Plugins: {} }
        if (mobile) {
          window.androidBridge = {}
          window.Capacitor.PluginHeaders = [{ name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }] }]
          window.Capacitor.nativeCallback = (plugin, method, { eventName }, callback) => {
            if (eventName === 'backButton') window.androidBack = callback
            return eventName
          }
        }
        localStorage.setItem('monstercross.dev.access', 'unlocked')
        window.printed = new Set()
        const proto = CanvasRenderingContext2D.prototype
        const draw = proto.fillText
        proto.fillText = function (label, ...args) {
          window.printed.add(label)
          return draw.call(this, label, ...args)
        }
      },
      { mobile, debug },
    )
    const wait = (label) => page.waitForFunction((label) => printed.has(label), label, { timeout: 8500 })
    const device = mobile ? 'phone' : 'desktop'
    const snap = async (name) => {
      await page.waitForTimeout(240)
      await page.screenshot({ path: folder + '/' + device + '-' + name + '.png', scale: 'css' })
    }
    const unit = Math.min(viewport.width / 1440, viewport.height / 810)
    const tap = (x, y) => page.touchscreen.tap(viewport.width / 2 + x * unit, viewport.height / 2 + y * unit)
    const key = (key) => page.keyboard.press(key)
    const clear = () => page.evaluate(() => printed.clear())
    const open = async () => {
      if (mobile) {
        const scale = Math.max(1.48, 44 / (68 * unit)) * unit
        await page.touchscreen.tap(viewport.width - 119 * scale, 40 * scale)
      } else await key('h')
      await wait('HOW TO RACE')
    }
    await page.goto('http://127.0.0.1/?debug=1')
    await wait(mobile || enabled ? 'START SEASON' : 'START GAME')
    await snap('dev-title-' + Number(enabled))
    assert.equal(await page.evaluate(() => printed.has('DEV  /  UNLOCKED')), enabled)
    await open()
    await snap('dev-help-' + Number(enabled))
    assert.equal(await page.evaluate(() => printed.has('Dev panel')), enabled)
    if (mobile) {
      await wait('Privacy Policy')
      const dialog = page.getByRole('dialog', { name: 'Privacy Policy' })
      await tap(-111, 284)
      await dialog.frameLocator('iframe').getByRole('heading', { name: 'Privacy Policy' }).waitFor({ timeout: 4000 })
      await snap('privacy-' + Number(enabled))
      if (debug) await dialog.getByRole('button', { name: 'Back to How to Race' }).tap()
      else await page.evaluate(() => window.androidBack())
      await dialog.waitFor({ state: 'detached', timeout: 3000 })
      await clear()
      await wait('HOW TO RACE')
    }
    if (enabled) {
      if (mobile) await tap(219, -307)
      else {
        await key('ArrowUp')
        await key('j')
      }
      await wait('Unlock all')
      await snap('dev-panel')
      await clear()
      if (mobile) await tap(0, -48)
      else {
        await key('ArrowLeft')
        await key('j')
      }
      await wait(mobile ? 'START SEASON' : 'START GAME')
      assert.equal(await page.evaluate(() => localStorage.getItem('monstercross.dev.access')), 'locked')
      await clear()
      await open()
      if (mobile) await tap(219, -307)
      else {
        await key('ArrowUp')
        await key('j')
      }
      await wait('Ride Alley Cat')
      for (const label of ['PRACTICE LAP', 'FORWARD', 'REVERSE']) {
        assert.ok(await page.evaluate((label) => printed.has(label), label), label)
      }
      await snap('dev-panel-locked')
      if (mobile) await tap(310, 228)
      else {
        for (let i = 0; i < 3; i++) await key('ArrowRight')
        await key('j')
      }
      await page.waitForFunction(
        () => /whistle|Pedal now/.test(document.getElementById('status').textContent),
        null,
        { timeout: 8000 },
      )
      await snap('dev-ride')
    }
    console.log(dir, debug, 'panel', enabled, errors)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
