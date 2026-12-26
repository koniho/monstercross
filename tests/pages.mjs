import { strict as assert } from 'node:assert'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { dark, paper, teal, gold, pink } from '../src/palette.ts'
import { checkLettering } from './typeface.mjs'
import { afterSeason } from './finished-season.ts'

// Exercise the production files without access to the development game objects.
const live = process.argv.includes('--live')
const site = 'https://koniho.github.io/monstercross/'
const training = site + '?stage=training'
const retired = site + '?stage=montrose-cross'
const swamp = site + '?stage=blackwater'
const vegas = site + '?stage=crossvegas'
const brabant = site + '?stage=hoogerheide'
const citadel = site + '?stage=citadel-grind'
const iowa = site + '?stage=jingle-cross'
const files = new Map([
  [site, 'index.html'],
  [training, 'index.html'],
  [retired, 'index.html'],
  [swamp, 'index.html'],
  [brabant, 'index.html'],
  [citadel, 'index.html'],
  [iowa, 'index.html'],
  [vegas, 'index.html'],
])
for (const file of ['manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'])
  files.set(site + file, file)
for (const file of await readdir('dist/assets')) files.set(site + 'assets/' + file, 'assets/' + file)
await mkdir('playtest', { recursive: true })
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
try {
  for (const mobile of [false, true]) {
    const device = mobile ? 'phone' : 'desktop'
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
    })
    const issues = []
    const loaded = new Set()
    page.on('pageerror', (error) => issues.push(String(error)))
    page.on('requestfailed', (request) => {
      // Chrome cancels its own icon lookup when switching courses. The
      // separate image request below must still load and decode at 180px.
      if (
        request.url() === site + 'apple-touch-icon.png' &&
        request.resourceType() === 'other' &&
        request.failure()?.errorText === 'net::ERR_ABORTED'
      )
        return
      issues.push([request.url(), request.failure()?.errorText])
    })
    page.on('response', (res) => {
      if (!res.ok() || !files.has(res.url())) issues.push([res.status(), res.url()])
      loaded.add(res.url())
    })
    if (!live) {
      // No server fallback for missing files or root-relative URLs.
      await page.route('**/*', (route) => {
        const file = files.get(route.request().url())
        return file ? route.fulfill({ path: 'dist/' + file }) : route.fulfill({ status: 404 })
      })
    }
    const shot = (stage) =>
      page.screenshot({
        path: 'playtest/pages-' + (live ? 'live-' : '') + device + '-' + stage + '.jpg',
        quality: 90,
      })
    const status = (s) =>
      page.waitForFunction((s) => document.querySelector('#status').textContent.startsWith(s), s, { timeout: 9000 })
    const entry = await page.goto(site, { timeout: 45000 })
    assert.equal(entry.status(), 200)
    assert.equal(await entry.text(), await readFile('dist/index.html', 'utf8'), 'Unexpected Pages build')
    // Chrome doesn't always request install metadata in headless mode.
    // Resolve it the same way an iPhone launched under /monstercross/ would.
    const app = await page.evaluate(async () => {
      const url = document.querySelector('[rel="manifest"]').href
      const manifest = await (await fetch(url)).json()
      const icons = [
        document.querySelector('[rel="apple-touch-icon"]').href,
        ...manifest.icons.map((icon) => new URL(icon.src, url).href),
      ]
      const sizes = await Promise.all(
        icons.map(async (src) => {
          const image = new Image()
          image.src = src
          await image.decode()
          return [image.naturalWidth, image.naturalHeight]
        }),
      )
      const paths = [manifest.id, manifest.start_url, manifest.scope].map((path) => new URL(path, url).href)
      return { display: manifest.display, orientation: manifest.orientation, paths, sizes }
    })
    assert.deepEqual(app, {
      display: 'standalone',
      orientation: 'landscape',
      paths: [site, site, site],
      sizes: [
        [180, 180],
        [192, 192],
        [512, 512],
      ],
    })
    if (mobile) {
      await page.locator('#turn').waitFor({ state: 'visible' })
      await page.locator('canvas[tabindex]').waitFor({ state: 'attached', timeout: 25000 })
      assert.equal(await page.locator('canvas:visible').count(), 0)
      await page.touchscreen.tap(190, 400)
      await page.keyboard.press('j')
      await shot('rotate')
      await page.setViewportSize({ width: 844, height: 390 })
    }
    await page.locator('canvas[tabindex]').waitFor({ timeout: 25000 })
    assert.equal(await page.locator('#turn').isVisible(), false)
    const pick = async (x, y, key) => (mobile ? page.touchscreen.tap(x, y) : page.keyboard.press(key))
    const openStages = async () => {
      await status('Choose a rider')
      await pick(589, 311, 'k')
    }
    const startRace = async () => {
      await pick(650, 345, 'j')
      await status('Wait for the whistle')
      await status('Go! Pedal now.')
    }
    await checkLettering(page)
    await page.waitForTimeout(440)
    // Check what the compiled game actually paints. Sampling the draw calls
    // avoids matching screenshots with animated riders or random paper grain.
    const printed = async (screen, fullPalette = true) => {
      const frame = await page.evaluate(async () => {
        const labels = new Set(),
          colors = new Set()
        const proto = CanvasRenderingContext2D.prototype
        const { fillText, fill } = proto
        try {
          proto.fillText = function (text, ...args) {
            labels.add(text)
            colors.add(this.fillStyle)
            return fillText.call(this, text, ...args)
          }
          proto.fill = function (...args) {
            if (typeof this.fillStyle === 'string') colors.add(this.fillStyle)
            return fill.apply(this, args)
          }
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          return { text: [...labels].join(' '), colors: [...colors] }
        } finally {
          proto.fillText = fillText
          proto.fill = fill
        }
      })
      for (const ink of fullPalette ? [dark, paper, teal, gold, pink] : [dark, paper])
        assert.ok(frame.colors.includes(ink), device + ' ' + screen + ' missing ' + ink)
      return frame.text
    }
    const title = await printed('title')
    for (const label of ['START GAME', 'RECORDS', 'PALMARÈS', 'PHOTO ALBUM'])
      assert.ok(title.includes(label), device + ' ' + label)
    assert.doesNotMatch(
      title,
      /Click for sound|\bStages\b|Training|Pick Rider|Monster Cup|Stage 1|Cowbell County|Wisconsin|Clear|Forward|Reverse|\d+ (laps|riders)|Big Tires/i,
    )
    await shot('title')
    if (mobile) await page.touchscreen.tap(59, 27)
    else {
      await page.keyboard.press('h')
      await status('controls')
      const help = await printed('keyboard')
      assert.match(help, /TAP TO HOP \/ HOLD TO SPRINT/)
      assert.match(help, /J\+K \/ SHIFT/)
      assert.match(help, /tap J or Space per plank/i)
      assert.match(help, /RESET ALL/)
      assert.doesNotMatch(help, /EXTRA MOTION|CAMERA/i)
      assert.match(help, /\bSPACE\s+HOP\b/i)
      assert.doesNotMatch(help, /\bR\s+(?:RESTART|RESET)\b/i)
      assert.doesNotMatch(help, /\bL\b/)
      await shot('controls')
      await page.keyboard.press('Escape')
      await page.keyboard.press('l')
    }
    await status('Season finishes')
    assert.match(await page.locator('#status').textContent(), /No completed seasons yet\. Album empty\./)
    // Let the cover settle before tapping Back on the paper.
    await page.waitForTimeout(1200)
    await shot('album')
    if (mobile) await page.touchscreen.tap(264, 324)
    else await page.keyboard.press('Escape')
    await status('title')
    if (!mobile) for (const key of ['Space', 'c', 't']) await page.keyboard.press(key)
    await status('title')
    await pick(422, 356, 'j')
    if (mobile) {
      await status('MonsterCross.')
      await page.waitForTimeout(550)
      assert.doesNotMatch(await printed('title transition', false), /SKIP/i)
      await page.touchscreen.tap(422, 195)
    }
    await status('Choose a rider')
    const picker = await printed('rider selection')
    assert.match(picker, /PICK YOUR RIDER/)
    assert.doesNotMatch(picker, /Forward|Reverse/i)
    assert.match(picker, /CAT 4.5/i)
    assert.match(picker, /CAT 2.3/i)
    assert.match(picker, /WORLD CUP/i)
    assert.doesNotMatch(picker, /\bCAT [23](?![-0-9])/i)
    assert.match(picker, /80 PTS TO CAT UP/i)
    assert.doesNotMatch(picker, /\b(SPACE|ENTER|ARROW KEYS|LAPS|ALLEY CAT)\b|Cowbell County/i)
    await pick(585, 145, 'ArrowRight')
    await status('Jett')
    await pick(650, 331, 'j')
    await status('Coach Mika. Hey, Jett!')
    assert.match(await printed('first choice'), /Ready to race/i)
    await shot('first-choice')
    await pick(482, 309, 'j')
    await status('Coach Mika. Take it for a spin!')
    const intro = await printed('first training', false)
    assert.match(intro, /START SEASON/i)
    if (!mobile) for (const key of 'WASDJK') assert.ok(intro.split(' ').includes(key), key)
    await shot('first-training')
    await page.reload()
    await page.locator('canvas[tabindex]').waitFor({ timeout: 25000 })
    await page.locator('#boot').waitFor({ state: 'detached' })
    await pick(422, 356, 'j')
    await status('MonsterCross.')
    await pick(422, 195, 'k')
    await status('Choose a rider. Jett')
    await pick(493, 331, 't')
    await status('Cowbell County')
    const menu = await printed('stage menu')
    assert.match(menu, /CHOOSE A STAGE/)
    assert.match(menu, /GET TRAINED/)
    assert.match(menu, /ALL STAGES.*STANDARD ROUTE.*REVERSE ROUTE/is)
    assert.match(menu, /FINISH A SEASON/i)
    assert.match(menu, /HOOGERHEIDE.*CROSSVEGAS.*ALLEY CAT/is)
    assert.match(menu, /1 LAP  *\/  *3071 M/)
    assert.match(menu, /366 M \/ LAP/)
    assert.match(menu, /529 M \/ LAP/)
    assert.doesNotMatch(menu, /Montrose|Coach Mika|Next Cup stage|\b(Clear|Rain|Sunset|Wind|Mist|Night)\b/i)
    assert.doesNotMatch(menu, /\b(SPACE|ENTER|J|K)\b/i)
    await pick(422, 118, 'ArrowRight')
    await status('Citadel Grind forward')
    assert.match(await page.locator('#status').textContent(), /529 metres per lap\. Peak 32 metres/)
    await shot('peaks')
    await pick(622, 23, 'Tab')
    await status(mobile ? 'Citadel Grind forward' : 'Finish a season to unlock Reverse')
    await pick(578, 118, 'ArrowRight')
    await status('Jingle Cross locked')
    await pick(650, 345, 'j')
    await status('Jingle Cross locked')
    const locked = await printed('locked')
    assert.match(locked, /LOCKED/i)
    assert.doesNotMatch(locked, /START RACE|Top 3 on a new course/i)
    await shot('locked')
    await pick(753, 23, 'Escape')
    await status('Choose a rider')
    await pick(493, 331, 't')
    await status('Cowbell County')
    await startRace()
    const raceText = await printed('HUD')
    assert.doesNotMatch(raceText, /\$\d+/, 'Cash belongs on the results and shop screens')
    const oldFooter = /KM\/H|AT THE WHISTLE|TO START|RELEASE THEN TAP TO HOP|TURN (LEFT|RIGHT) OFF THE TAPE/i
    assert.doesNotMatch(raceText, oldFooter)
    if (!mobile) {
      assert.match(raceText, /J\+K/)
      for (const key of ['Space', 'c', 'l']) await page.keyboard.press(key)
      await page.waitForTimeout(325)
      const still = await printed('grid shortcuts')
      assert.match(still, /\bLAP\b/)
      assert.doesNotMatch(still, oldFooter)
      assert.doesNotMatch(still, /BUNNY HOP|HOP QUEUED|SPRINT!|PHOTO ALBUM/)
    }
    if (mobile) {
      await page.locator('[data-control="brake"]').waitFor({ state: 'visible' })
      const hop = page.locator('[data-control="hop"]')
      assert.match(await hop.getAttribute('aria-label'), /Tap to hop\. Hold to sprint\./i)
      assert.match(await hop.locator('.action-label').innerText(), /Hop\s*Hold to sprint/i)
      assert.ok(await hop.locator('.rack img:visible').evaluate((icon) => icon.naturalWidth > 0))
      const inks = await page.locator('.touch-pad').evaluate((node) => {
        const style = getComputedStyle(node)
        return ['ink', 'paper', 'teal', 'gold', 'pink'].map((name) => style.getPropertyValue('--' + name).trim())
      })
      assert.deepEqual(inks, [dark, paper, teal, gold, pink])
      const client = await page.context().newCDPSession(page)
      const touchPoints = []
      for (const [id, key] of ['stick', 'hop'].entries()) {
        const box = await page.locator('[data-control=' + key + ']').boundingBox()
        assert.ok(box && box.width >= 40 && box.height >= 40)
        touchPoints.push({ id: id + 1, x: box.x + box.width / 2, y: box.y + box.height / 2 })
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
        if (key === 'stick') {
          touchPoints[0].x -= 22
          await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
        }
        await page.waitForTimeout(330)
      }
      assert.equal(await page.locator('.touch-pad .held').count(), 2)
      assert.doesNotMatch(await printed('in motion'), oldFooter)
      await shot('race')
      // Rotate in the middle of a sprint. Returning to landscape must
      // leave the game paused with both thumbs released.
      await page.setViewportSize({ width: 390, height: 844 })
      await page.locator('#turn').waitFor({ state: 'visible' })
      assert.equal(await page.locator('canvas:visible, .touch-pad:visible').count(), 0)
      await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      await page.touchscreen.tap(190, 400)
      await page.keyboard.press('j')
      await page.setViewportSize({ width: 844, height: 390 })
      await status('pause')
      assert.match(await printed('rotation pause', false), /RESUME/i)
      await shot('resume')
      await page.touchscreen.tap(422, 144)
      await page.locator('.touch-pad').waitFor({ state: 'visible' })
      assert.equal(await page.locator('.touch-pad .held').count(), 0)
      await page.goBack()
    } else {
      await page.keyboard.down('w')
      await page.waitForTimeout(620)
      await page.keyboard.down('a')
      await page.waitForTimeout(280)
      assert.doesNotMatch(await printed('in motion'), oldFooter)
      await shot('race')
      await page.keyboard.press('Escape')
    }
    await status('pause')
    if (mobile) {
      await page.touchscreen.tap(422, 255)
      await status('controls')
      const menu = await printed('phone controls', false)
      assert.match(menu, /Point Pedal/i)
      assert.doesNotMatch(menu, /STEERING|RIDER|EXTRA MOTION|CAMERA/i)
      assert.match(menu, /Hold to slow down/i)
      assert.match(menu, /Hold Hop to sprint/i)
      assert.match(menu, /Swipe up on Hop/i)
      assert.doesNotMatch(menu, /Pink slash/i)
      assert.match(menu, /Reset All/i)
      assert.match(menu, /Sound effects/i)
      assert.match(menu, /Music/i)
      await shot('screen-controls')
      await page.touchscreen.tap(681, 47)
      await status('pause')
      await page.touchscreen.tap(422, 144)
      await page.locator('[data-control="brake"]').waitFor({ state: 'visible' })
    }
    // Old bookmarks must not launch the venue that inherited the slot.
    await page.goto(retired, { timeout: 45000 })
    await page.locator('#boot').waitFor({ state: 'detached', timeout: 25000 })
    assert.match(await printed('retired stage link'), /PALMARÈS PHOTO ALBUM.*START SEASON/)
    await page.goto(citadel, { timeout: 45000 })
    await openStages()
    await status('Citadel Grind forward')
    await startRace()
    if (mobile) await page.locator('[data-control="brake"]').waitFor({ state: 'visible' })
    await shot('citadel')
    await page.goto(vegas, { timeout: 45000 })
    await openStages()
    await status('CrossVegas locked')
    await pick(650, 345, 'k')
    await status('CrossVegas locked')
    // This isolated browser context now represents a returning rider.
    await page.evaluate((book) => {
      const key = 'monstercross.cowbell.v1'
      const profile = JSON.parse(localStorage.getItem(key))
      profile.unlocked = 9
      profile.seasons = book
      localStorage.setItem(key, JSON.stringify(profile))
    }, afterSeason().seasons)
    for (const [url, name, city, peak] of [
      [iowa, 'Jingle Cross', 'iowa-city', 30],
      [vegas, 'CrossVegas', 'vegas', 14.5],
      [brabant, 'Hoogerheide', 'hoogerheide', 14.4],
      [swamp, 'Blackwater', 'blackwater'],
    ]) {
      const entry = await page.goto(url, { timeout: 45000 })
      assert.equal(await entry.text(), await readFile('dist/index.html', 'utf8'), 'Unexpected ' + city + ' build')
      await openStages()
      await status(name + ' forward')
      const selected = await page.locator('#status').textContent()
      assert.ok(selected.includes('single race'))
      if (peak) assert.ok(selected.includes('Peak ' + peak + ' metres'))
      await shot('pick-' + city)
      if (url === iowa) {
        assert.match(selected, /627 metres per lap/)
        await pick(622, 23, 'Tab')
        await status('All stages run in reverse.')
        assert.match(await printed('reverse route'), /SAME START LINE\. RACE THE OTHER WAY\./i)
        await shot('reverse')
        await pick(487, 23, 'Tab')
        await status('All stages run in the standard direction.')
      }
      await startRace()
      await shot(city)
    }
    if (!mobile) {
      await page.keyboard.press('v')
      assert.doesNotMatch(await printed('single camera', false), /Fixed course view|Camera.*Fixed/i)
    }
    const field = await page.goto(training, { timeout: 45000 })
    assert.equal(await field.text(), await readFile('dist/index.html', 'utf8'), 'Unexpected training build')
    await status('Coach Mika. Take it for a spin!')
    assert.match(await page.locator('#status').textContent(), mobile ? /Hold Pedal/ : /Hold W /)
    const practice = await printed('training', false)
    assert.doesNotMatch(practice, /KM\/H|\bSTEERING\b/i)
    if (mobile) assert.ok(await page.locator('.touch-pad .rack').isVisible())
    else {
      assert.match(practice, /CROSSED HEART/i)
      assert.match(practice, /J\+K/)
    }
    await shot('training')
    if (mobile) {
      // The same saved layout follows a direct link into Training.
      assert.ok(await page.locator('.touch-pad').isVisible())
      await page.locator('[data-control="brake"]').waitFor({ state: 'visible' })
      await shot('point')
    }
    // The old keyboard shortcut and progress counter leave the field live.
    await pick(49, 26, 't')
    const freeRide = await printed('free training', false)
    assert.match(freeRide, /DRILLS/i)
    assert.doesNotMatch(freeRide, /RETRY|RESTART|PICK A DRILL|TAP A DRILL|CHOOSE A DRILL|\bT\s+DRILLS/i)
    if (mobile) {
      await page.locator('[data-control="brake"]').waitFor({ state: 'visible' })
    } else {
      // Check both boost chords from the normal free-ride start. Use a
      // fresh visit for each because a completed drill stays checked.
      for (const [hold, tap] of [
        ['k', 'j'],
        ['j', 'k'],
      ]) {
        if (hold === 'j') {
          await page.goto(training)
          await status('Coach Mika. Take it for a spin!')
        }
        await page.keyboard.down(hold)
        await page.waitForTimeout(300)
        await page.keyboard.press(tap)
        await status('Coach Mika. See you at the fence! Crossed Heart complete')
        await page.waitForTimeout(645)
        await shot(hold === 'k' ? 'carry-boost' : 'sprint-boost')
        await page.keyboard.up(hold)
      }
    }
    // This disposable profile has all stages unlocked and an active ride.
    // Reset from Controls, then verify the new career after a full reload.
    if (mobile) {
      await page.goBack()
      await status('pause')
      const trainingPause = await printed('training pause', false)
      assert.match(trainingPause, /CONTROLS/i)
      assert.doesNotMatch(trainingPause, /TRY AGAIN|RESTART/i)
      await page.touchscreen.tap(422, 230)
    } else await page.keyboard.press('h')
    await status('controls')
    if (!mobile) await page.keyboard.press('ArrowUp')
    await pick(255, 332, 'j')
    await status('Reset all?')
    const warning = await printed('reset all')
    assert.match(warning, /Palmarès photo/)
    assert.match(warning, /All records and categories reset/)
    await shot('reset-all')
    if (!mobile) await page.keyboard.press('ArrowRight')
    await pick(545, 282, 'k')
    await status('Progress reset')
    await shot('reset-title')
    await page.goto(vegas, { timeout: 45000 })
    await openStages()
    await status('CrossVegas locked')
    const fresh = await page.evaluate(() => JSON.parse(localStorage.getItem('monstercross.cowbell.v1')))
    assert.equal(fresh.unlocked, 2)
    for (const option of ['steering', 'autoCamera', 'motion']) assert.ok(!(option in fresh))
    // Resume disposable checkpoints on either side of CrossVegas.
    const resume = async (rounds) => {
      await page.evaluate((rounds) => {
        const key = 'monstercross.cowbell.v1'
        const profile = JSON.parse(localStorage.getItem(key))
        profile.seasons.active = {
          avatar: 0,
          category: 0,
          reverse: false,
          shop: true,
          bike: { cash: 0, levels: [0, 0, 0, 0], cans: 0 },
          results: Array.from({ length: rounds }, () => ({
            order: [0, 1, 2, 3, 4, 5, 6, 7],
            times: [90, 91, 92, 93, 94, 95, 96, 97],
            bestLap: 29,
            cash: 0,
          })),
        }
        localStorage.setItem(key, JSON.stringify(profile))
      }, rounds)
      await page.goto(site, { timeout: 45000 })
      await page.locator('canvas[tabindex]').waitFor({ timeout: 25000 })
      await page.locator('#boot').waitFor({ state: 'detached' })
      assert.match(await printed('resume'), /RESUME SEASON/)
      await pick(275, 356, 'j')
    }
    await resume(7)
    await status('Bike shop.')
    const shop = await printed('bike shop', false)
    assert.match(shop, /CrossVegas/i)
    if (mobile) assert.doesNotMatch(shop, /TAP TO BUY/i)
    await resume(8)
    await status('Season celebration at ')
    await pick(764, 358, 'k')
    await status('Alley Cat. NEEKO says')
    assert.match(await printed('NEEKO'), /NEEKO/)
    await pick(578, 338, 'k')
    await status('Wait for the whistle')
    await status('Go! Pedal now.')
    assert.match(await printed('Alley Cat'), /DROPS/)
    await shot('alley-cat')
    for (const url of files.keys()) {
      // The default English page must not download the other five dubs.
      if (url.endsWith('.mp3')) assert.ok(!loaded.has(url), 'Unrequested language pack ' + url)
      else if (!url.endsWith('.woff')) assert.ok(loaded.has(url), 'Missing ' + url)
    }
    assert.deepEqual(issues, [])
    console.log(
      live ? 'Live' : 'Local',
      device,
      'passed title, training with Mika, stage profiles, reverse selection, rider selection, start, controls, pause, NEEKO’s invitation, Alley Cat and the Citadel, Jingle Cross, CrossVegas, Hoogerheide and Blackwater race links.',
      loaded.size,
      'requests.',
    )
    await page.close()
  }
} finally {
  await browser.close()
}
