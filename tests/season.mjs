import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const folder = 'playtest/season'
await mkdir(folder, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5199, watch: null, hmr: false },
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
  const errors = []
  for (const mobile of [true, false]) {
    const page = await browser.newPage(
      mobile
        ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
        : { viewport: { width: 1440, height: 810 } },
    )
    page.on('pageerror', (error) => {
      errors.push(String(error))
      console.log(String(error))
    })
    const wait = async (screen) => {
      try {
        await page.waitForFunction((v) => window.game?.screen === v, screen, { timeout: 7000 })
      } catch (e) {
        console.error(
          'Expected',
          screen,
          'got',
          await page.evaluate(() => [game.screen, hud.hits.map((h) => h.action)]),
        )
        await snap('failed')
        throw e
      }
    }
    const snap = async (name) => {
      await page.waitForTimeout(380)
      await page.screenshot({ path: folder + '/' + (mobile ? 'phone-' : '') + name + '.png', scale: 'css' })
    }
    const action = async (key, action, index) => {
      if (!mobile) return page.keyboard.press(key)
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      await page.waitForFunction(
        ([action, index]) => hud.hits.some((h) => h.action === action && (index == null || index === h.index)),
        [action, index],
        { timeout: 4500 },
      )
      const [x, y] = await page.evaluate(
        ([action, index]) => {
          const h = hud.hits.find((h) => h.action === action && (index == null || index === h.index))
          return [(h.x + h.w / 2) * hud.unit, (h.y + h.h / 2) * hud.unit]
        },
        [action, index],
      )
      assert.ok(x > 0 && y > 0 && x < 844 && y < 390, action)
      await page.touchscreen.tap(x, y)
    }
    const recordCounts = () =>
      page.evaluate(() => [
        game.profile.seasons.active?.results.length ?? -1,
        game.profile.seasons.records.length,
        game.profile.races,
      ])
    await page.clock.setFixedTime(new Date('2026-12-19T11:00:00Z'))
    await page.goto(server.resolvedUrls.local[0])
    await wait('title')
    await page.evaluate(() => game.act('toggleMute'))
    await snap('title')
    await action('r', 'records')
    await wait('records')
    await snap('blank')
    await action('Escape', 'leaveRecords')
    await wait('title')
    await action('t', 'stages')
    await wait('riders')
    await action('j', 'stages')
    await wait('stages')
    await snap('first-stages')
    assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'direction')))
    await action('Escape', 'back')
    await wait('title')
    await action('j', 'play')
    await wait('opening')
    await action('k', 'riders')
    await wait('riders')
    await action('ArrowRight', 'pick', 1)
    await snap('riders')
    assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'direction')))
    assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'stages')))
    await action('j', 'startSeason')
    await wait('welcome')
    await snap('welcome')
    await action('j', 'training')
    await wait('race')
    assert.ok(
      await page.evaluate(
        () => game.introTraining && !game.season && !game.reverseUnlocked && game.race.player.avatar === 1,
      ),
    )
    await snap('first-ride')
    await action('Enter', 'startSeason')
    await wait('race')
    assert.deepEqual(
      await page.evaluate(() => [game.race.player.avatar, game.race.course.reverse, game.race.course.laps]),
      [1, false, 3],
    )
    await action('Escape', 'pause')
    await wait('pause')
    await snap('pause')
    if (!mobile) await page.keyboard.press('ArrowUp')
    await action('j', 'title')
    await wait('title')
    await page.reload()
    await wait('title')
    await snap('resume')
    if (!mobile) await page.keyboard.press('ArrowRight')
    await action('k', 'play')
    await wait('replace')
    await snap('replace')
    if (!mobile) await page.keyboard.press('ArrowRight')
    await action('j', 'replaceSeason')
    await wait('opening')
    await action('k', 'riders')
    await wait('riders')
    await action('Escape', 'title')
    await wait('title')
    await action('j', 'continueSeason')
    const picks = []
    for (let slot = 0; slot < 9; ++slot) {
      await wait('race')
      if (slot === 8 || slot === 0) await snap('start-' + slot)
      assert.deepEqual(await recordCounts(), [slot, 0, 0])
      const current = await page.evaluate(async (late) => {
        const { steer, brakeBeforeCarry, brakeForBoards, brakeForDescent, tapForBoard } =
          await import('/tests/steering.ts')
        const { neutral } = await import('/src/game/rider.ts')
        const { race, input } = game
        const r = race.player,
          c = race.course
        const keys = neutral()
        const read = input.read
        let n = 0
        // Only accelerate the clock. The course, riders, physics and result
        // handling are the same ones used with keyboard or touch input.
        input.read = () => {
          if (n++ % 6 === 0) {
            const s = c.local(r.position)
            const sand = c.surface(s) === 'sand'
            const climb = c.runUpAt(s, 8)
            const drop = c.alley && race.items.find((i) => i.courier && i.s > s && i.s < s + 17)
            // Give the rematch run a clear deficit even with a favourable pack.
            keys.pedal = race.phase !== 'ready' && (!late || race.time > 18)
            const target = s + 4.4 + 0.33 * r.speed
            const cut = c.shortcut(target)
            keys.steer = steer(race, cut ? cut.aim(c, target) : drop ? drop.side : climb ? -1.8 : 0)
            keys.brake = brakeForBoards(race) || brakeForDescent(race)
            keys.sprint = !keys.brake && (r.stamina > 0.32 || sand)
            keys.jump = tapForBoard(race)
            keys.carry = !!climb || c.inBog(s)
            brakeBeforeCarry(race, keys)
          } else keys.jump = false
          return keys
        }
        function advance(until) {
          for (let j = 0; j < 4400 && game.screen === 'race' && r.position < until; ++j) game.update(0.1)
        }
        window.rideOut = () => advance(c.cuts[0].end + 20)
        window.rideUnder = () => advance(c.lower.middle - 5)
        window.rideToCamera = () => advance(race.photographer.site.mark)
        window.finishSeasonRace = () => {
          advance(Infinity)
          input.read = read
        }
        // Enter the steady section before the hop. At sprint speed the
        // exit sweep can already be underway by the time a screenshot saves.
        advance(c.alley ? (c.cuts[0].start + c.cuts[0].end) / 2 - 6 : 13)
        return { name: c.event.name, laps: c.laps, stage: c.stage, difficulty: race.difficulty }
      }, mobile)
      if (slot === 8) {
        assert.equal(current.name, 'Alley Cat')
        assert.equal(current.laps, 1)
        assert.ok(await page.evaluate(() => Math.abs(game.race.player.side) > 8))
        await page.waitForFunction(
          () => stage.inAlley && !stage.effects.marker.visible && stage.alleys.paint.map.image?.complete,
          null,
          { timeout: 2000 },
        )
        await snap('alley')
        await page.evaluate(() => rideOut())
        await page.waitForFunction(() => !stage.inAlley)
        await snap('avenue')
        // Check the actual tower materials against the active race camera.
        // Moving a rival must never change which buildings fade.
        const visibility = await page.evaluate(() => {
          const { downtown, active } = stage
          const { race } = game
          const rival = race.riders[1]
          const before = rival.position
          function materials() {
            downtown.update(active, race)
            return downtown.children.map(({ material: m }) => [m.opacity, m.depthWrite])
          }
          const current = materials()
          rival.position = race.course.cuts[2].start + 30
          const moved = materials()
          rival.position = before
          return { current, moved }
        })
        assert.deepEqual(visibility.current, visibility.moved)
        assert.ok(visibility.current.some(([opacity, depth]) => opacity < 0.1 && !depth))
        assert.ok(visibility.current.some(([opacity, depth]) => opacity === 1 && depth))
        const tunnel = async () => {
          await page.evaluate(() => rideUnder())
          await page.waitForFunction(
            () => {
              const { ribs, works } = stage.wacker
              const { course, player } = game.race
              return (
                course.height(player.position) < -11 &&
                !stage.inAlley &&
                !stage.ground.visible &&
                !stage.venue.visible &&
                !stage.downtown.visible &&
                works.visible &&
                ribs.some(({ batch }) => !batch.visible) &&
                ribs.some(({ batch }) => batch.visible)
              )
            },
            null,
            { timeout: 2000 },
          )
          await snap('wacker')
        }
        await page.evaluate(() => rideToCamera())
        await page.waitForFunction(() => game.film.prints.length > 0, null, { timeout: 3500 })
        await snap('photographer')
        await tunnel()
      } else {
        assert.equal(current.stage, slot)
        // Render some real exposures. The accelerated clock ordinarily
        // passes both camera stations between animation frames.
        if ([0, 2, 3, 5, 7].includes(slot)) {
          await page.evaluate(() => rideToCamera())
          await page.waitForFunction(() => !!game.film.current, null, { timeout: 3500 })
        }
      }
      await page.evaluate(() => finishSeasonRace())
      await wait('podium')
      if (slot === 8) assert.equal(await page.evaluate(() => game.film.current.course), 'Alley Cat')
      const result = await page.evaluate(() => [game.result.order.length, game.race.place])
      assert.equal(result[0], 8)
      console.log(mobile ? 'phone' : 'desktop', current.name, 'place', result[1])
      assert.deepEqual(await recordCounts(), slot === 8 ? [-1, 1, 0] : [slot + 1, 0, 0])
      if (!slot || slot === 4 || slot >= 6) await snap('podium-' + slot)
      else await page.evaluate(() => game.update(0.3))
      if (slot === 7) {
        assert.equal(await page.evaluate(() => game.podiumLabel), 'Celebrate')
        assert.ok(await page.evaluate(() => !hud.hits.some((hit) => hit.action === 'shop' || hit.action === 'buy')))
      }
      if (!mobile && (slot === 0 || slot === 7)) {
        picks.push(await page.evaluate(() => game.film.current.seed))
        await action('j', 'keep')
        // The first shop reloads the entire page. Let IndexedDB commit
        // that pick, then test an immediate exit on the final podium.
        if (slot === 0) await page.waitForFunction(() => game.film.saved === game.film.current)
      }
      await action('k', slot === 7 ? 'celebrate' : 'shop')
      if (slot === 8) break
      if (slot !== 7) await wait('shop')
      if (slot === 0) {
        if (await page.evaluate(() => game.bike.cash >= 110)) await action('j', 'buy', 0)
        const bike = await page.evaluate(() => structuredClone(game.bike))
        await page.reload()
        await wait('title')
        await action('j', 'continueSeason')
        await wait('shop')
        assert.deepEqual(await page.evaluate(() => game.bike), bike)
      }
      if (slot === 3) {
        await snap('shop')
        await action('Tab', 'records')
        await wait('records')
        await snap('standings')
        await action('Escape', 'leaveRecords')
        await wait('shop')
      }
      if (slot === 7) {
        await wait('celebration')
        await page.waitForFunction(() => game.celebration.prints.length === 4, null, { timeout: 4000 })
        await snap('celebration')
        assert.deepEqual(
          await page.evaluate(() => game.celebration.prints.filter((p) => p.kept).map((p) => p.seed)),
          picks,
        )
        assert.deepEqual(await recordCounts(), [8, 0, 0])
        await page.evaluate(async () => {
          const { firstPrint } = await import('/src/game/celebration.ts')
          game.celebration.time = firstPrint + 1.28
        })
        await snap('passing-print')
        await action('ArrowRight', 'flip', 1)
        await page.waitForFunction(() => game.celebration.shot.index === 1)
        await action('ArrowLeft', 'flip', -1)
        await page.waitForFunction(() => game.celebration.shot.index === 0)
        await action('j', 'next')
        await wait('invite')
        await page.waitForFunction(() => game.invitation.length && game.elapsed >= 0.35)
        await snap('neeko')
        assert.deepEqual(await recordCounts(), [8, 0, 0])
        await action('k', 'next')
      } else await action('Enter', 'next')
    }
    await wait('records')
    await snap('final')
    await action('Tab', 'rivals')
    await snap('rivals')
    const saved = await page.evaluate(() => game.profile.seasons.records[0])
    assert.equal(saved.results.length, 9)
    assert.ok(!('films' in saved) && !('celebrated' in saved))
    assert.equal(
      await page.evaluate(async () => {
        await game.album.open()
        const count = game.album.count
        game.album.close()
        return count
      }),
      picks.length,
    )
    const status = await page.evaluate(() => [
      game.sheet.stats.scores[0],
      game.sheet.stats.place,
      game.sheet.stats.target,
      game.maxCategory,
    ])
    console.log('Summary', status)
    if (mobile) {
      assert.ok(status[0] < 80 && status[2])
      assert.equal(status[3], 0)
    } else assert.equal(status[3], 1)
    await page.reload()
    await wait('title')
    await action('r', 'records')
    await wait('records')
    assert.deepEqual(await page.evaluate(() => game.profile.seasons.records[0]), saved)
    assert.ok(await page.evaluate(() => game.reverseUnlocked))
    await snap('archive')
    await action(mobile ? 'j' : 'k', mobile ? 'rematch' : 'catUp')
    await wait('race')
    assert.deepEqual(await recordCounts(), [0, 1, 0])
    assert.equal(await page.evaluate(() => game.season.category), mobile ? 0 : 1)
    assert.deepEqual(await page.evaluate(() => [game.bike, game.race.player.avatar, game.race.course.reverse]), [
      { cash: 0, cans: 0, levels: [0, 0, 0, 0] },
      1,
      false,
    ])
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
