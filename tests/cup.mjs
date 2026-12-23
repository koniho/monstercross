import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { raceStages } from '../src/game/stages.ts'
import { afterSeason } from './finished-season.ts'

// Exercise the browser's input and session code. Drive all six stages
// with synthetic Gamepad API samples, advancing the regular fixed steps.
await mkdir('playtest', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5189, watch: null, hmr: false },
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (error) => {
    errors.push(String(error))
    console.log(error)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(() => {
    // Keep rival decisions repeatable. This run must earn enough podiums to
    // unlock Montrose through the regular shop, even when CI timing varies.
    Date.now = () => 1767225600719
    window.pad = {
      connected: true,
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [null, window.pad, null, null],
    })
    window.button = (id, pressed) => {
      window.pad.buttons[id] = { pressed, value: +pressed }
      game.input.pollPad()
    }
  })
  const wait = async (screen) =>
    page.waitForFunction((screen) => window.game?.screen === screen, screen, { timeout: 6000 })
  const tap = (id) =>
    page.evaluate((id) => {
      button(id, true)
      button(id, false)
    }, id)
  const snap = async (name) => {
    await page.waitForTimeout(120)
    await page.screenshot({ path: 'playtest/cup-' + name + '.png' })
  }
  await page.goto(server.resolvedUrls.local[0])
  await wait('title')
  await page.evaluate((book) => (game.profile.seasons = book), afterSeason().seasons)
  await page.keyboard.press('h')
  await page.evaluate(() => game.act('music'))
  await page.keyboard.press('m')
  await page.keyboard.press('m')
  assert.deepEqual(await page.evaluate(() => [game.profile.sfx, game.profile.music, game.profile.muted]), [
    true,
    false,
    false,
  ])
  await page.keyboard.press('m')
  assert.ok(await page.evaluate(() => game.profile.muted))
  await page.keyboard.press('Escape')
  await tap(2) // X opens the rider picker
  await wait('riders')
  await tap(14)
  assert.equal(await page.evaluate(() => game.riderIndex), 3)
  await tap(12)
  assert.equal(await page.evaluate(() => game.riderIndex), 1)
  await tap(15)
  assert.equal(await page.evaluate(() => game.riderIndex), 3)
  await snap('bonk')
  await tap(0) // A confirms the rider
  await wait('stages')
  assert.equal(await page.evaluate(() => game.profile.unlocked), 2)
  await tap(2) // X chooses reverse here, before the first start.
  assert.ok(await page.evaluate(() => game.reversed))
  await snap('routes')
  await tap(0) // A starts the selected course
  let cash = 0
  for (let i = 0; i < 6; i++) {
    await wait('race')
    assert.equal(await page.evaluate(() => game.race.kit(0).name), 'Bonk')
    assert.equal(await page.evaluate(() => game.race.weather), ['Clear', 'Rain', 'Sunset', 'Wind', 'Mist', 'Snow'][i])
    assert.equal(await page.evaluate(() => game.race.course.stage), i)
    assert.equal(await page.evaluate(() => game.race.course.reverse), true)
    if (i === 0) {
      await tap(9)
      await wait('pause')
      await tap(13) // Down now selects Restart.
      assert.equal(await page.evaluate(() => game.cursor), 1)
      // The pad handler can change screens before the next canvas draw.
      await page.waitForFunction(() => hud.hits.some((h) => h.action === 'resume'))
      assert.deepEqual(await page.evaluate(() => hud.hits.map((h) => h.action)), [
        'resume',
        'restart',
        'help',
        'title',
      ])
      await tap(12)
      await tap(1)
      await wait('race')
    }
    assert.equal(await page.evaluate(() => game.race.mud.revision), 0)
    await snap('grid' + i)
    const played = await page.evaluate(async () => {
      const { raceTimeLimit, steer, brakeBeforeCarry, brakeForDescent, brakeForBoards, tapForBoard } =
        await import('/tests/steering.ts')
      const { neutral } = await import('/src/game/rider.ts')
      const approach = neutral()
      const { race } = game,
        r = race.player
      for (let i = 0; race.phase === 'ready' && i < 200; i++) game.update(1 / 60)
      button(7, true) // pedal
      button(0, true) // launch and sprint
      // This rider steers left and right, and pedals with the trigger.
      game.profile.stickAim = false
      pad.axes[0] = 0.1
      game.input.pollPad()
      game.update(0.075)
      if (Math.abs(r.steer) > 1e-5) throw Error('Dead zone')
      let usedBrake = false
      let usedStick = false
      let usedBoost = false
      let usedJump = false
      // Blackwater is far longer than the other rounds.
      const steps = raceTimeLimit(race.course) * 60
      for (let step = 0; step < steps && !r.finish; step++) {
        const s = race.course.local(r.position)
        const distance = race.course.nextBoard(s, r.passedBoard) - s
        const bog = race.course.inBog(s)
        const climb = race.course.runUpAt(s, 9, 5)
        const aim = bog ? (race.mud.best(s + 8, r.side) ?? 0) : climb && !climb.fullStairs ? 1.56 : 0
        // Start lifting on the approach. Waiting for contact only worked
        // while every staircase had an open right-hand ramp.
        approach.carry = !!race.course.runUpAt(s, 8)?.fullStairs || !!bog || race.course.stairs(s, r.side)
        approach.brake = brakeForDescent(race) || brakeForBoards(race)
        brakeBeforeCarry(race, approach)
        const { brake, carry } = approach
        if (brake !== pad.buttons[6].pressed) button(6, brake)
        if (carry !== pad.buttons[1].pressed) button(1, carry)
        const speed = r.speed
        const input = steer(race, aim)
        pad.axes[0] = Math.sign(input) * (0.15 + 0.85 * Math.abs(input))
        const takeoff = tapForBoard(race) && (r.passedBoard > 0 || distance < r.speed * 0.38)
        if (r.lap === 1) {
          // Keep A down on lap two and lift the front wheel with Y.
          if (takeoff !== pad.buttons[3].pressed) button(3, takeoff)
        } else {
          if (!takeoff && distance < 19 && pad.buttons[0].pressed) button(0, false)
          if ((takeoff || distance > 22) && !pad.buttons[0].pressed) button(0, true)
        }
        if (s > 55 && s < 65 && r.cans && !r.boost) {
          button(2, true)
          button(2, false)
        }
        game.input.pollPad()
        game.update(1 / 60)
        usedBrake ||= brake && r.speed < speed && r.scrub > 0.08 && !r.sprint
        usedStick ||= Math.abs(r.steer) > 0.15
        usedBoost ||= r.boost > 0
        usedJump ||= pad.buttons[3].pressed && pad.buttons[0].pressed && r.manualHop
      }
      button(6, false)
      button(7, false)
      button(0, false)
      pad.axes[0] = 0
      return {
        phase: race.phase,
        launch: race.launch,
        lap: r.lap,
        time: r.finish,
        usedBrake,
        usedStick,
        usedBoost,
        usedJump,
      }
    })
    if ([0, 1, 4].includes(i)) assert.ok(await page.evaluate(() => game.race.mud.revision > 0))
    console.log('Round', i + 1, played)
    assert.equal(played.phase, 'coast')
    assert.equal(played.launch, 'perfect')
    if (i === 1 || i === 5) assert.ok(played.usedBrake)
    assert.ok(played.usedStick && played.usedBoost && played.usedJump)
    assert.equal(played.lap, 3)
    await page.waitForTimeout(440)
    await snap('finish' + i)
    await wait('podium')
    await page.waitForTimeout(955)
    await snap('result' + i)
    const score = await page.evaluate(() => {
      const { profile: p, result: r, race } = game
      return {
        races: p.races,
        total: p.cash,
        prize: r.cash + r.purse + r.bonus,
        over: r.cupOver,
        rank: r.rank,
        scores: p.scores,
        order: r.displayOrder,
        times: race.results.map((id) => race.riders[id].finish),
      }
    })
    assert.equal(score.races, i + 1)
    console.log('Place', score.rank + 1)
    assert.equal(score.over, i === 5)
    assert.equal(score.total, cash + score.prize)
    assert.deepEqual(
      score.times,
      score.times.slice().sort((a, b) => a - b),
    )
    assert.equal(
      score.scores.reduce((a, b) => a + b),
      58 * (i + 1),
    )
    if (i === 5) assert.equal(score.scores[score.order[0]], Math.max(...score.scores))
    cash = score.total
    if (i === 5) {
      // The last Cup podium also returns to the picker. Move past the
      // two remaining season cards and Alley Cat to pick Montrose.
      await page.waitForFunction(() => game.screen === 'stages' && game.elapsed > 0, undefined, { timeout: 12500 })
      assert.deepEqual(await page.evaluate(() => [game.pickedStage, game.stageIndex]), [5, 6])
      for (let j = 0; j < 4; j++) await tap(15)
      await tap(0)
      await wait('shop')
      await tap(3)
      await wait('race')
      assert.deepEqual(await page.evaluate(() => [game.race.course.stage, game.reverse, game.raceType]), [
        6,
        true,
        'Bonus race',
      ])
      break
    }
    await tap(i === 1 ? 3 : 0) // Both Y and A return to the stage picker.
    await wait('stages')
    assert.deepEqual(await page.evaluate(() => [game.pickedStage, game.reversed]), [i, true])
    await tap(15)
    await tap(0)
    await wait('shop')
    if (i === 0) {
      if (cash >= 110) {
        await tap(0)
        cash -= 110
        assert.equal(await page.evaluate(() => game.profile.levels[0]), 1)
      }
      await snap('purchase')
    }
    await tap(2) // X no longer leaves the shop or changes the course.
    assert.equal(await page.evaluate(() => game.screen), 'shop')
    assert.equal(await page.evaluate(() => game.stageIndex), i + 1)
    await tap(3) // Y advances to the scheduled course.
    await wait('race')
  }
  await page.reload()
  await wait('title')
  const saved = await page.evaluate(() => game.profile)
  assert.equal(saved.races, 6)
  assert.equal(saved.round, 0)
  assert.deepEqual(saved.next, { stage: 6, reverse: true })
  assert.deepEqual(
    saved.reverse,
    raceStages.map((_, i) => i <= 6),
  )
  assert.equal(saved.records.filter((record) => record.lap > 0 && record.race > 0).length, 6)
  assert.equal(saved.cash, cash)
  assert.equal(saved.avatar, 3)
  assert.ok(saved.muted && !saved.music && saved.sfx)
  await tap(0)
  await wait('opening')
  await tap(0)
  await wait('riders')
  await tap(2)
  await wait('stages')
  await tap(0)
  await wait('race')
  assert.equal(await page.evaluate(() => game.race.weather), 'Overcast')
  assert.deepEqual(await page.evaluate(() => [game.race.course.stage, game.race.course.reverse, game.scoring]), [
    6,
    true,
    false,
  ])
  await page.keyboard.press('Backquote')
  await page.keyboard.press('F6')
  await page.keyboard.press('F7')
  await page.keyboard.press('Backslash')
  assert.ok(await page.evaluate(() => game.unranked))
  await page.evaluate(() => game.act('title'))
  await tap(0)
  await wait('riders')
  await tap(2)
  await wait('stages')
  await tap(0)
  await wait('race')
  assert.equal(await page.evaluate(() => game.race.course.surface(0)), 'cobbles')
  assert.equal(await page.evaluate(() => game.unranked), false)
  assert.deepEqual(errors, [])
  console.log('Simulated gamepad, six consecutive reverse stages, points, persistence and unranked reset passed.')
} finally {
  await browser?.close()
  await server.close()
}
