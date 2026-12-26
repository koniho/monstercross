import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5281, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(String(e))
    console.error(e)
  })
  page.setDefaultTimeout(9000)
  // Hold the entry module so the first paint cannot depend on JS, the
  // game's fonts or artwork loading quickly on the test machine.
  const { promise, resolve } = Promise.withResolvers()
  await page.route('**/src/main.ts', async (route) => {
    await promise
    await route.continue()
  })
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'commit' })
  const wheel = page.locator('#boot .wheel')
  await wheel.waitFor()
  const animation = () => wheel.evaluate((e) => getComputedStyle(e).animationName)
  assert.equal(await animation(), 'roll')
  await mkdir('playtest', { recursive: true })
  await page.screenshot({ path: 'playtest/boot.png', scale: 'css' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await animation(), 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  resolve()
  const title = () => page.waitForFunction(() => window.game?.screen === 'title' && !document.querySelector('#boot'))
  await title()
  await page.evaluate(() => {
    // Enter World Cup on the same tick as leaving the dev panel. The
    // panel's pending browser Back must not pause the new grid.
    game.act('help')
    game.act('devPanel')
    game.act('devChoose', 2)
    game.act('toggleMute')
    game.act('play')
    if (game.screen === 'opening') game.act('riders')
    game.act('startSeason')
    if (!game.season) throw new Error('Could not start World Cup from ' + game.screen)
  })

  const ready = () => page.waitForFunction(() => game.screen === 'race' && stage.course === game.race.course)
  const warmed = () => page.waitForFunction(() => stage.course && stage.course === game.prepared && !stage.assembling)
  for (const [slot, expected] of [1, 2, 3, 4, 5, 6, 7, 8, null].entries()) {
    await ready()
    assert.deepEqual(await page.evaluate(() => [game.season.category, stage.course.laps]), [2, slot === 8 ? 1 : 4])
    if (slot === 0) {
      // Keep a real fourth-lap print open while dismantling its venue.
      await page.evaluate(() => {
        const race = game.race
        race.phase = 'running'
        race.time = 60
        Object.assign(race.player, {
          lap: 3,
          position: 3 * race.course.length + race.photographer.site.mark,
          side: 0,
          launched: true,
          speed: 10,
        })
      })
      await page.waitForFunction(() => game.film.current?.lap === 4)
      await page.evaluate(() => {
        window.lastShot = game.film.current
      })
    }
    // Synthesize the finish times. Let Session settle the race, update
    // the checkpoint and draw the real podium before doing work.
    await page.evaluate((slot) => {
      window.previousRace = game.race
      game.profile.motion = slot !== 5
      const r = previousRace
      for (const rider of r.riders) {
        rider.finish = 90 + rider.id
        for (let lap = 0; lap < r.course.laps; lap++) rider.splits.push(rider.finish / r.course.laps)
        r.results.push(rider.id)
      }
      r.phase = 'done'
      game.update(0)
      game.act('holdPrint')
      if (slot === 6) game.act('shop')
      // Sample after each real frame, before even the next Course is created.
      // The last unloaded frame must show the fully raised hands.
      window.unloaded = []
      const observe = () => {
        if (game.prepared || game.seasonOver) return
        unloaded.push(game.elapsed)
        requestAnimationFrame(observe)
      }
      requestAnimationFrame(observe)
    }, slot)
    if (expected === null) {
      await page.evaluate(() => game.act('shop'))
      await page.waitForFunction(() => game.screen === 'records' && game.elapsed > 0.25)
      assert.ok(await page.evaluate(() => stage.course === previousRace.course && !stage.assembling))
      break
    }
    if (slot === 1 || slot === 4) {
      // Leave during the build. The first grid frame must finish the
      // same venue rather than starting a second build from scratch.
      await page.waitForFunction(() => stage.assembling && stage.course !== previousRace.course)
    } else await warmed()
    if (slot === 0) {
      assert.ok(
        await page.evaluate(() => {
          const shot = game.film.current
          return (
            shot === lastShot &&
            new Set(new Uint32Array(shot.image.getContext('2d').getImageData(323, 323, 160, 160).data.buffer)).size >
              75
          )
        }),
      )
    }
    const frames = await page.evaluate(() => window.unloaded)
    if (slot === 5 || slot === 6) assert.equal(frames.length, 1)
    else assert.ok(frames.at(-1) >= 1.09 && frames.at(-1) < 1.25, 'Unexpected preload after ' + frames.at(-1))
    assert.deepEqual(
      await page.evaluate(() => [game.screen, game.race === previousRace, stage.course.stage, stage.course.reverse]),
      [slot === 6 ? 'shop' : 'podium', true, expected, false],
    )
    if (slot !== 6) await page.evaluate(() => game.act(game.podiumAction))
    if (slot === 4) {
      // Leave during preparation, then ride a different practice lap.
      // A stale job must never replace it or consume the saved shop.
      const leave = async () => {
        await page.evaluate(() => game.act('title'))
        await page.waitForFunction(() => !history.state?.monsterCrossRide)
      }
      await leave()
      await page.evaluate(() => {
        game.act('help')
        game.act('devPanel')
        game.act('devChoose', 3)
      })
      await ready()
      assert.deepEqual(await page.evaluate(() => [stage.course.alley, stage.course.reverse]), [true, false])
      await page.goBack()
      await page.waitForFunction(() => game.screen === 'pause')
      await leave()
      await page.evaluate(() => game.act('continueSeason'))
      await warmed()
      assert.equal(await page.evaluate(() => stage.course.stage), expected)
    }
    if (slot === 2) {
      await page.reload()
      await title()
      await page.evaluate(() => game.act('continueSeason'))
      await warmed()
      assert.equal(await page.evaluate(() => stage.course.stage), expected)
    }
    if (slot === 7) {
      await page.waitForFunction(() => game.screen === 'celebration')
      assert.ok(await page.evaluate(() => stage.downtown && stage.wacker && stage.course.laps === 1))
      await page.evaluate(() => game.act('help'))
      await page.waitForFunction(() => game.screen === 'controls' && game.elapsed > 0.2)
      await page.evaluate(() => game.act('back'))
    }
    await page.evaluate((buy) => {
      window.warmVenue = stage.venue
      if (buy) game.act('buy', 0)
      if (game.screen === 'shop') game.act('next')
    }, slot === 0)
    if (slot === 7) {
      await page.waitForFunction(() => game.screen === 'celebration' && game.elapsed > 0.2)
      assert.ok(await page.evaluate(() => stage.venue === warmVenue && stage.downtown && !!stage.wacker))
      await page.evaluate(() => game.act('next'))
      await page.waitForFunction(() => game.screen === 'invite')
      await page.evaluate(() => game.act('next'))
    }
    await ready()
    assert.deepEqual(
      await page.evaluate(() => [stage.venue === warmVenue, stage.course.stage, game.race.levels[0]]),
      [true, expected, 1],
    )
  }
  assert.deepEqual(errors, [])
  console.log('Startup wheel, World Cup, equipment, fast and resumed shops, bonus and final round passed.')
} finally {
  await browser?.close()
  await server.close()
}
