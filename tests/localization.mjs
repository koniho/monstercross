import { strict as assert } from 'node:assert'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { choices } from '../src/i18n/index.ts'
import { audioOutput } from './output.mjs'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5223, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const url = server.resolvedUrls.local[0]
const errors = []
const reels = ['banter', 'heckles', 'chatter', 'gestures']
const ready = (page) =>
  page.waitForFunction((keys) => keys.every((k) => window.mixer?.sounds[k]?.duration > 0), ['theme', ...reels])
const screen = (page, name) => page.waitForFunction((name) => window.game?.screen === name && hud.hits.length, name)
const catalog = async (code) =>
  Object.assign(
    {},
    ...(await Promise.all(
      ['ui', 'access', 'dialogue', 'voice'].map(async (part) =>
        JSON.parse(await readFile('src/i18n/' + code + '/' + part + '.json', 'utf8')),
      ),
    )),
  )
await mkdir('playtest/localization', { recursive: true })
let browser
async function open(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 667, height: 375 } : { width: 1366, height: 768 },
    locale: mobile ? 'it-IT' : 'fr-CA',
    isMobile: mobile,
    hasTouch: mobile,
  })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.stack))
  page.on('console', (e) => {
    if (e.type() === 'error' || e.text().includes('Could not load MonsterCross audio')) errors.push(e.text())
  })
  await audioOutput(page)
  const requests = []
  page.on('request', (r) => {
    if (r.resourceType() === 'fetch' && r.url().includes('.mp3') && !r.url().startsWith('data:'))
      requests.push(new URL(r.url()).pathname)
  })
  await page.goto(url)
  await screen(page, 'title')
  await ready(page)
  const tap = async (action, index) => {
    const node = await page.waitForFunction(
      ([a, i]) => {
        const h = hud.hits.find((h) => h.action === a && (i === undefined || h.index === i))
        if (h) return [(h.x + h.w / 2) * hud.unit, (h.y + h.h / 2) * hud.unit]
      },
      [action, index],
    )
    const [x, y] = await node.jsonValue()
    if (mobile) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
  }
  const language = async (code) => {
    await page.waitForFunction(
      (code) => document.documentElement.lang === code && game.languageCursor === undefined,
      code,
    )
    await ready(page)
  }
  const shot = async (name) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.screenshot({ path: 'playtest/localization/' + name + '.png' })
  }
  return { page, tap, requests, language, shot }
}

try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
  })
  {
    const { page, tap, requests, language, shot } = await open(false)
    await language('fr')
    // Importing the URL of every pack must not download them all.
    const speech = () => requests.filter((p) => p.match(/\/assets\/[a-z]{2}\/.*\.mp3$/) && !p.includes('/@fs/'))
    assert.deepEqual([...new Set(speech())].sort(), reels.map((k) => '/src/audio/assets/fr/' + k + '.mp3').sort())
    // Match the words actually painted to the cue the mixer is playing.
    await page.evaluate(() => {
      const draw = CanvasRenderingContext2D.prototype.fillText
      window.painted = new Set()
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        window.painted.add(text)
        return draw.call(this, text, ...args)
      }
    })
    await page.keyboard.press('b')
    const french = await catalog('fr')
    await page.waitForFunction((text) => {
      const cue = window.mixer.caller
      return cue && cue.voice.buffer === mixer.sounds.banter && window.painted.has(text[cue.line[1]].toUpperCase())
    }, french)
    await shot('fr-grid-voices')
    await page.keyboard.press('i')
    await page.waitForFunction(() => game.languageCursor === 0)
    await page.waitForFunction(() => !mixer.caller)
    await shot('fr-language')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('k')
    await language('es')
    await page.reload()
    await screen(page, 'title')
    await language('es')
    await page.evaluate(() => game.input.command('PadLB'))
    await page.waitForFunction(() => game.languageCursor === 3)
    await page.evaluate(() => game.input.command('PadB'))
    await language('es')
    await page.keyboard.press('h')
    await screen(page, 'controls')
    await shot('es-settings')
    // Let a German decode finish after the Dutch pack has already loaded.
    // Switching should keep all music and reject every stale voice buffer.
    await page.evaluate(() => {
      window.music = mixer.sounds.theme
      const decode = OfflineAudioContext.prototype.decodeAudioData
      window.decodes = []
      const hold = new Promise((resolve) => {
        window.release = resolve
      })
      OfflineAudioContext.prototype.decodeAudioData = async function (...args) {
        const result = await decode.apply(this, args)
        window.decodes.push(result)
        if (window.decodes.length === 4) OfflineAudioContext.prototype.decodeAudioData = decode
        await hold
        return result
      }
    })
    await tap('language')
    await tap('chooseLanguage', choices.indexOf('de'))
    await page.waitForFunction(() => window.decodes.length === 4)
    await page.keyboard.press('i')
    await tap('chooseLanguage', choices.indexOf('nl'))
    await language('nl')
    assert.ok(
      await page.evaluate(async (keys) => {
        const current = keys.map((k) => mixer.sounds[k])
        window.release()
        await new Promise((r) => requestAnimationFrame(r))
        return (
          keys.every((k, i) => mixer.sounds[k] === current[i] && !decodes.includes(current[i])) &&
          window.music === mixer.sounds.theme
        )
      }, reels),
    )
    await page.keyboard.press('Escape')
    await screen(page, 'title')
    await tap('language')
    await tap('chooseLanguage', 0)
    await language('fr')
    assert.equal(await page.evaluate(() => localStorage.getItem('monstercross.language')), 'auto')
    await page.close()
    console.log('System language, saved choices, keyboard, gamepad, title, settings and delayed audio passed.')
  }
  {
    for (const code of ['de', 'es', 'fr', 'it', 'nl', 'en']) {
      const { page, tap, language, shot } = await open(true)
      await language('it')
      await tap('language')
      await page.waitForFunction(() => game.languageCursor === 0)
      await page.goBack()
      await language('it')

      const t = await catalog(code)
      await tap('language')
      await tap('chooseLanguage', choices.indexOf(code))
      await language(code)
      await shot(code + '-title')
      assert.equal(await page.evaluate(() => game.race.name(0)), t.You)
      assert.equal(await page.locator('.touch-pad .knob').textContent(), t.Pedal)
      assert.equal(
        await page.locator('[data-control="hop"]').getAttribute('aria-label'),
        t['Tap to hop. Hold to sprint.'],
      )
      await tap('play')
      await tap('riders')
      await tap('pick', 1)
      await tap('startSeason')
      await screen(page, 'welcome')
      await page.waitForFunction(
        (q) => document.getElementById('status').textContent.includes(q),
        t['Ready to race?'],
      )
      await shot(code + '-mika')
      await tap('training')
      await screen(page, 'race')
      await page.waitForFunction(
        (q) => document.getElementById('status').textContent.includes(q),
        t['Take it for a spin!'],
      )
      await shot(code + '-training')
      const fit = await page.locator('.touch-pad button').evaluateAll((nodes) =>
        nodes.every((node) => {
          const rect = node.getBoundingClientRect()
          const labels = node.querySelectorAll('.action-label,.knob')
          return Array.from(labels).every((label) => {
            const box = label.getBoundingClientRect()
            return box.left >= rect.left - 2 && box.right <= rect.right + 2 && box.width > 0
          })
        }),
      )
      assert.ok(fit, code + ' touch labels exceeded the buttons')
      await page.goBack()
      await screen(page, 'pause')
      await tap('help')
      await screen(page, 'controls')
      await shot(code + '-settings')
      await tap('language')
      await tap('chooseLanguage', choices.indexOf(code === 'en' ? 'fr' : 'en'))
      await language(code === 'en' ? 'fr' : 'en')
      await tap('back')
      await screen(page, 'pause')
      await tap('resume')
      await screen(page, 'race')
      assert.ok(await page.evaluate(() => game.introTraining && !!game.race.training))
      await page.goBack()
      await screen(page, 'pause')
      await tap('title')
      await screen(page, 'title')
      console.log('Phone language, first ride with Mika, pause, settings, resume passed for', code)
      await page.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
