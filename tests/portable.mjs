import { audioOutput } from './output.mjs'
import { chromium } from 'playwright-core'
import { checkLettering } from './typeface.mjs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { mkdir, readdir, readFile } from 'node:fs/promises'

// Verify the hosted and offline editions contain the original recordings
// once each, even when individual MP3 and WAV files aren't deployed.
const assets = await readdir('dist/assets')
const entry = assets.find((name) => name.endsWith('.js'))
assert.ok(entry, 'Missing production bundle. Run npm run build first.')
const bundle = await readFile('dist/assets/' + entry, 'utf8')
const standalone = await readFile('dist/MonsterCross.html', 'utf8')
for (const face of ['MonsterCrossCut', 'MonsterCrossBallpoint']) {
  const lettering = await readFile('src/art/fonts/' + face + '.woff2', 'base64')
  assert.ok(standalone.includes('data:font/woff2;base64,' + lettering), 'Missing embedded ' + face)
}
for (const name of await readdir('src/audio/assets')) {
  if (!/\.(mp3|wav)$/.test(name)) continue
  const original = await readFile('src/audio/assets/' + name, 'base64')
  for (const output of [bundle, standalone]) {
    const first = output.indexOf(original)
    assert.ok(first >= 0, 'Missing embedded recording ' + name)
    assert.equal(first, output.lastIndexOf(original), 'Duplicate embedded recording ' + name)
  }
}
// The hosted build loads only the selected voice pack. Downloadable
// builds must contain every reel so that switching also works offline.
const dubs = new Map(
  await Promise.all(
    assets
      .filter((name) => name.endsWith('.mp3'))
      .map(async (path) => [await readFile('dist/assets/' + path, 'base64'), path]),
  ),
)
for (const locale of ['de', 'fr', 'es', 'it', 'nl']) {
  for (const name of ['banter', 'heckles', 'chatter', 'gestures']) {
    const original = await readFile('src/audio/assets/' + locale + '/' + name + '.mp3', 'base64')
    assert.ok(!bundle.includes(original), 'Unexpected eager download of ' + locale + '/' + name)
    assert.ok(standalone.includes(original), 'Missing offline voice ' + locale + '/' + name)
    const found = dubs.get(original)
    assert.ok(found && bundle.includes(found), 'No hosted reel for ' + locale + '/' + name)
  }
}
console.log('Browser and offline games both include the original music and effects.')

await mkdir('playtest', { recursive: true })
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, offline: true })
  await audioOutput(page)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (e) => {
    if (e.type() === 'error' || e.text().includes('Could not load MonsterCross audio')) errors.push(e.text())
  })
  page.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push('external URL ' + r.url())
  })
  await page.addInitScript(() => {
    const play = AudioBufferSourceNode.prototype.start
    window.playbacks = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) playbacks.push({ duration: this.buffer.duration, loop: this.loop })
      return play.apply(this, args)
    }
  })
  await page.goto(pathToFileURL(resolve('dist/MonsterCross.html')).href)
  await page.waitForSelector('canvas', { timeout: 7000 })
  await checkLettering(page)
  // Give restricted file:// audio a gesture without skipping the title.
  await page.keyboard.press('b')
  await page.waitForFunction(
    () => playbacks.some((p) => !p.loop && Math.abs(p.duration - 32.42) < 0.015),
    undefined,
    { timeout: 6500 },
  )
  await page.waitForTimeout(450)
  await page.screenshot({ path: 'playtest/offline-menu.png' })
  await page.keyboard.press('Tab')
  await page.keyboard.press('r')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(250)
  await page.screenshot({ path: 'playtest/offline-pick.png' })
  await page.keyboard.press('j')
  await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Cowbell County'))
  await page.keyboard.press('k')
  await page.waitForFunction(() => document.getElementById('status').textContent === 'Go! Pedal now.', undefined, {
    timeout: 6500,
  })
  await page.keyboard.down('w')
  const clips = await page.evaluate(() => playbacks)
  assert.ok(
    clips.some((clip) => clip.loop && clip.duration > 70),
    'offline title music',
  )
  assert.ok(
    clips.some((clip) => clip.loop && clip.duration > 66 && clip.duration < 67),
    'offline race music',
  )
  assert.ok(
    clips.some((clip) => !clip.loop && Math.abs(clip.duration - 1.03) < 0.01),
    'offline whistle',
  )
  for (const [name, length, loop] of [
    ['wind and birds', 25.1, true],
    ['conversation', 32.86, true],
    ['cheering', 9.9, true],
    ['booing', 9.23, true],
    ['cowbell', 1.64, false],
    ['bike and paper effects', 6.23, false],
    ['heckler', 106.11, false],
    ['starting grid banter', 32.42, false],
  ]) {
    assert.ok(
      clips.some((clip) => clip.loop === loop && Math.abs(clip.duration - length) < 0.015),
      'offline ' + name,
    )
  }
  await page.keyboard.down('j')
  await page.keyboard.down('a')
  await page.waitForTimeout(820)
  await page.keyboard.up('a')
  await page.waitForTimeout(680)
  await page.keyboard.up('j')
  await page.keyboard.press('Shift')
  await page.waitForTimeout(420)
  await page.screenshot({ path: 'playtest/offline-ride.png' })
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#status').textContent(), 'pause')
  assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
  assert.deepEqual(errors, [])
  console.log('Portable build loaded offline, started, raced, and paused without external requests.')

  // The Mac shell injects this flag at document start. The policy's own
  // HTML must survive packaging alongside the credits and work offline.
  await page.addInitScript(() => {
    window.monsterCrossMac = true
    window.webkit = {
      messageHandlers: {
        recoveryLabels: {
          postMessage: (labels) => {
            window.recovery = labels
          },
        },
      },
    }
  })
  await page.reload()
  await page.waitForSelector('canvas', { timeout: 7000 })
  await page.keyboard.press('h')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('j')
  // Wait for the close handler to restore game input and remove the node.
  // The dialog drops out of the accessibility tree one frame earlier.
  const policy = page.locator('dialog[aria-label="Privacy Policy"]')
  await policy.waitFor({ timeout: 3500 })
  assert.match(await policy.locator('main').innerText(), /Support and privacy requests/)
  assert.equal(await policy.locator('a').count(), 0)
  await page.keyboard.press('Escape')
  await policy.waitFor({ state: 'detached', timeout: 3500 })
  await page.keyboard.press('j')
  await policy.waitFor({ timeout: 3500 })
  await policy.getByRole('button', { name: 'Back to controls' }).click()
  await policy.waitFor({ state: 'detached', timeout: 3500 })
  assert.deepEqual(errors, [])
  console.log('Mac privacy policy opened and closed offline with keyboard and mouse.')

  // Exercise a real switch without network access or the development globals.
  assert.equal(await page.evaluate(() => window.recovery.close), 'Close')
  await page.keyboard.press('i')
  await page.keyboard.press('ArrowDown')
  await page.evaluate(() => {
    const decode = OfflineAudioContext.prototype.decodeAudioData
    window.decodedVoices = []
    OfflineAudioContext.prototype.decodeAudioData = async function (data) {
      // Cues have identical timing and bitrate. Compare a section of the
      // recording itself because the same reel has the same size in each dub.
      const sample = btoa(String.fromCharCode(...new Uint8Array(data.slice(2048, 2112))))
      const buffer = await decode.call(this, data)
      if (buffer.duration > 0) window.decodedVoices.push(sample)
      return buffer
    }
  })
  await page.keyboard.press('Enter')
  const germanSamples = await Promise.all(
    ['banter', 'heckles', 'gestures', 'chatter'].map(async (name) =>
      (await readFile('src/audio/assets/de/' + name + '.mp3')).subarray(2048, 2112).toString('base64'),
    ),
  )
  await page.waitForFunction(
    (samples) => samples.every((sample) => window.decodedVoices.includes(sample)),
    germanSamples,
  )
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'de')
  assert.equal(await page.evaluate(() => window.recovery.close), 'Schließen')
  await page.screenshot({ path: 'playtest/offline-german.png' })
  assert.deepEqual(errors, [])
  console.log('The offline Mac game switched text, host labels and all four German voice reels.')
} finally {
  await browser.close()
}
