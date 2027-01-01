import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'

const server = await createServer({ server: { host: '127.0.0.1', watch: null, hmr: false }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  ...(!process.env.CHROME_PATH ? { channel: 'chrome' } : {}),
  args: ['--enable-unsafe-swiftshader'],
})
try {
  await mkdir('playtest', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 1000, height: 620 },
    reducedMotion: 'reduce',
    locale: 'en-US',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const dialog = page.locator('dialog.mc-ticket')
  const start = async (suffix) => {
    await page.goto(url + suffix)
    await page.waitForFunction(() => window.game !== undefined, null, { timeout: 45000 })
  }
  const finish = async (rank) =>
    page.evaluate((rank) => {
      game.act('riders')
      game.act('stages')
      game.act('selectStage', 0)
      game.act('confirmStage')
      game.update(0.8)
      const { race } = game
      race.results.push(...race.riders.map((r) => r.id))
      race.results.splice(rank, 0, race.results.shift())
      for (const r of race.riders) {
        r.finish = 61.25 + r.id
        r.splits = [20, 20, r.finish - 40]
      }
      race.phase = 'done'
      game.update(0.01)
      game.update(1.3)
      return [game.screen, game.result.rank, !!document.querySelector('.mc-ticket')]
    }, rank)
  await start('')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', {
      value: async (data) => {
        window.payload = data
        throw new DOMException('cancel', 'AbortError')
      },
      configurable: true,
    })
  })
  assert.deepEqual(await finish(2), ['podium', 2, true])
  await dialog.waitFor()
  assert.equal(await page.evaluate(() => window.payload), undefined)
  assert.match(await dialog.innerText(), /3RD.*1:01.25/)
  await page.screenshot({ path: 'playtest/web-share.png' })
  await dialog.getByText('Share result', { exact: true }).click()
  assert.match(await page.evaluate(() => payload.text), /Cowbell County/)
  assert.equal(await page.evaluate(() => payload.url), 'https://koniho.github.io/monstercross/')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => game.screen), 'podium')
  await start('')
  assert.deepEqual(await finish(0), ['podium', 0, false])
  await page.evaluate(async () => {
    const { afterSeason } = await import('/tests/finished-season.ts')
    game.profile.seasons = afterSeason().seasons
    game.openSheet('archive')
    game.update(3)
  })
  assert.equal(await dialog.count(), 0)
  await page.evaluate(() => {
    game.openSheet('final')
    game.update(2.1)
  })
  await dialog.locator('img').waitFor()
  await dialog.locator('img').evaluate((e) => e.decode())
  await page.screenshot({ path: 'playtest/web-mobile.png' })
  await dialog.locator('img').screenshot({ path: 'playtest/web-qr.png' })
  assert.deepEqual(await dialog.locator('a').evaluateAll((a) => a.map((l) => l.href)), [
    'https://apps.apple.com/app/id6849331971',
    'https://play.google.com/store/apps/details?id=com.koniho.monstercross',
  ])
  await dialog.getByText('Continue', { exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.evaluate(() => {
    game.openSheet('final')
    game.update(2.1)
  })
  assert.equal(await dialog.count(), 0)
  // A browser with no share sheet should still allow the player to copy the full challenge.
  await page.evaluate(() => localStorage.removeItem('monstercross.web.podium'))
  await start('')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  })
  assert.deepEqual(await finish(1), ['podium', 1, true])
  await dialog.getByText('Copy result').click()
  await dialog.getByText('Copied!').waitFor()
  assert.match(await page.evaluate(() => window.copied), /Cowbell County.*2ND.*1:01.25.*https:.*monstercross\//s)
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('denied')
    }
  })
  await dialog.getByText('Copied!').click()
  assert.match(await dialog.locator('textarea').inputValue(), /Can you beat my time/)
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 390, height: 844 })
  await start('?mobile=1')
  assert.equal(await dialog.locator('img').count(), 0)
  await dialog.waitFor({ state: 'visible' })
  await page.screenshot({ path: 'playtest/web-landing.png' })
  await dialog.getByText('Play in browser').click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => game.screen), 'title')
  assert.ok(await page.locator('#turn').isVisible())
  assert.deepEqual(errors, [])
  console.log(
    'Share, cancellation, copy fallback, repeat suppression, season results, QR landing and return to play passed',
  )
} finally {
  await browser.close()
  await server.close()
}
