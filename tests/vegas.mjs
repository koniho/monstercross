import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { audioOutput } from './output.mjs'
import { afterSeason } from './finished-season.ts'

// Ride one complete race in each direction. Run several 60 Hz updates
// between renders, but send ordinary keyboard events through Input. The
// actual physics, opponents, photo shutters and results screen stay live.
async function driveVegas() {
  const { steer, brakeForBoards, brakeForDescent, tapForBoard } = await import('/tests/steering.ts')
  const { unsafeCarry } = await import('/src/game/physics.ts')
  const race = game.race,
    { course, player: r } = race
  const first = course.boards[0],
    last = course.boards.at(-1)
  const update = game.update.bind(game)
  const down = new Set()
  const result = (window.trial = { events: [], planks: [], carries: [], markers: [], crossings: [], steps: 0 })
  const hold = (code, on) => {
    if (down.has(code) === on) return
    if (on) down.add(code)
    else down.delete(code)
    // Measure the five-frame tap on the same clock as the race, even
    // when a screenshot stalls rendering between keydown and keyup.
    const event = new KeyboardEvent(on ? 'keydown' : 'keyup', { code })
    Object.defineProperty(event, 'timeStamp', { value: (result.steps * 1000) / 60 })
    window.dispatchEvent(event)
  }
  const previous = game.onCue
  game.onCue = (e) => {
    previous(e)
    if (e.rider) return
    if (['go', 'lap', 'last', 'finish'].includes(e.kind)) result.events.push(e.kind)
    if (['hop', 'clean', 'plank', 'crash'].includes(e.kind)) {
      const s = course.local(r.position)
      if (s >= first - 17 && s < last + 16)
        result.planks.push([r.lap, e.kind, e.value ?? 0, course.boards.indexOf(r.passedBoard) + 1])
    }
  }
  let pressedFor = 0,
    pressed = 0,
    boost = false
  const drive = () => {
    if (race.phase !== 'running' || r.finish) {
      for (const key of down) hold(key, false)
      return
    }
    const s = course.local(r.position)
    if (r.lap === 0) {
      for (const deck of course.flyovers) {
        for (const layer of ['top', 'tunnel']) {
          if (Math.abs(s - deck[layer]) > 0.5) continue
          const label = deck.name + ' ' + layer
          if (!result.crossings.includes(label)) result.crossings.push(label)
        }
      }
    }
    const approach = first - s
    const near = s > first - 21 && s < last + 2
    const hot = r.lap === 1 && near
    // Brake on the approach so the whole stock lift fits before the flames.
    const run = r.lap === 2 && s > first - 12 && s < last + 1.9
    const hill = course.runUpAt(s, 12, 1)
    const bog = course.bogAt(s, 2)
    const look = s + 4.4 + r.speed * 0.33
    const line = near || Math.abs(approach) < 30 ? 0 : course.surface(look) === 'cobbles' ? course.stripLine(look) : 0
    const aim = steer(race, hill ? -1.9 : line)
    hold('KeyW', true)
    hold('ArrowRight', aim > 0.125)
    hold('ArrowLeft', aim < -0.125)
    const carry = run || !!(hill && s > hill.foot - 7.5 && s < hill.crest - 1.6) || !!(bog && s < bog.end - 1)
    const slowForLift = (r.lap === 2 && near && !r.carry && r.speed > 15) || (carry && unsafeCarry(race, r))
    hold('KeyS', slowForLift || brakeForDescent(race) || (r.lap === 0 && brakeForBoards(race)))
    hold('KeyK', carry && !slowForLift)
    if (hot && !boost && approach < 18 && approach > 11) {
      hold('ShiftLeft', true)
      boost = true
    } else hold('ShiftLeft', false)
    const next = course.nextBoard(s, r.passedBoard)
    if (!near) pressedFor = 0
    if (
      r.lap !== 2 &&
      near &&
      pressedFor !== next &&
      tapForBoard(race) &&
      (r.passedBoard || approach < r.speed * 0.43)
    ) {
      pressedFor = next
      pressed = 5
    }
    hold('KeyJ', pressed > 0)
    if (pressed) pressed--
    if (run && r.carry && r.hurdle && r.jump > 0.8 && course.boards.some((board) => Math.abs(s - board) < 0.65)) {
      const i = course.boards.findIndex((board) => Math.abs(s - board) < 0.65)
      if (!result.carries.includes(i)) result.carries.push(i)
    }
  }
  game.update = (dt) => {
    if (game.screen !== 'race' || game.frozen) {
      update(dt)
      return
    }
    for (let k = 0; k < 6 && game.screen === 'race'; k++) {
      drive()
      update(1 / 60)
      result.steps++
    }
    if (race.phase === 'running' && r.lap === 0 && r.cleanThisLap && !result.markers.includes(r.cleanThisLap))
      result.markers.push(r.cleanThisLap)
  }
}

async function play(page, url, reverse) {
  const label = reverse ? 'reverse' : 'forward'
  const snap = (name) => page.screenshot({ path: 'playtest/vegas/' + label + '-' + name + '.jpg', quality: 94 })
  const screen = (name) => page.waitForFunction((name) => window.game?.screen === name, name, { timeout: 10000 })
  await page.goto(url + '?stage=crossvegas')
  await screen('riders')
  if (reverse) await page.evaluate((book) => (game.profile.seasons = book), afterSeason().seasons)
  await page.evaluate(() => {
    game.profile.unlocked = game.profile.cleared.length
  })
  await page.keyboard.press('k')
  await screen('stages')
  if (reverse) await page.keyboard.press('Tab')
  await page.keyboard.press('k')
  await screen('race')
  assert.deepEqual(
    await page.evaluate(() => [
      game.race.course.vegas,
      game.race.course.reverse,
      game.race.weather,
      game.race.riders.length,
    ]),
    [true, reverse, 'Night', 8],
  )
  await page.evaluate(driveVegas)
  const seen = new Set()
  const deadline = Date.now() + 85000
  while (Date.now() < deadline) {
    const tag = await page.evaluate(() => {
      if (game.screen === 'podium') return 'podium'
      const { player: r, course: c } = game.race
      const s = c.local(r.position)
      const close = s >= c.boards[0] - 13 && s < c.boards.at(-1) + 7
      if (r.lap === 0) {
        const bank = c.flyovers.find((deck) => deck.bank)
        const stairs = c.flyovers.find((deck) => deck.fullStairs)
        if (Math.abs(s - bank.top) < 3) return 'bank'
        if (Math.abs(s - bank.tunnel) < 3) return 'under-bank'
        if (Math.abs(s - (stairs.foot + stairs.crest) / 2) < 3) return 'run-up'
        if (Math.abs(s - stairs.top) < 3) return 'high-roller'
        if (Math.abs(s - stairs.tunnel) < 3) return 'under-roller'
        if (Math.abs(s - c.hill.crest) < 4) return 'summit'
        if (close) return r.cleanThisLap === 3 ? 'jackpot' : r.jump ? 'hop' : 'planks'
      }
      if (close && r.lap === 1 && r.crash) return 'crash'
      if (close && r.lap === 2 && r.carry) return 'run'
    })
    if (tag === 'podium') break
    if (tag && !seen.has(tag)) {
      seen.add(tag)
      await snap(tag)
    }
    await page.waitForTimeout(46)
  }
  await screen('podium')
  await snap('podium')
  const result = await page.evaluate(() => ({
    ...trial,
    prints: game.film.prints.map((p) => p.location),
    place: game.race.place,
    finish: game.race.player.finish,
    record: game.profile.records[14 + Number(game.race.course.reverse)].race,
    full: game.race.results.length,
    upNext: [game.stageIndex, game.reverse],
  }))
  console.log(label, JSON.stringify(result))
  assert.equal(result.full, 8)
  const passes = ['Velodrome top', 'Velodrome tunnel', 'High Roller top', 'High Roller tunnel']
  assert.deepEqual(result.crossings, reverse ? passes.reverse() : passes)
  assert.deepEqual(result.events, ['go', 'lap', 'last', 'finish'])
  assert.deepEqual(result.markers, [1, 2, 3])
  assert.equal(result.planks.filter(([lap, e]) => !lap && e === 'clean').length, 3)
  assert.equal(result.planks.filter(([, e, prize]) => e === 'clean' && prize === 77).length, 1)
  assert.ok(result.planks.some(([lap, e, , i]) => lap === 1 && e === 'crash' && i === 2))
  assert.deepEqual(result.carries, [0, 1, 2])
  assert.ok(!result.planks.some(([lap]) => lap === 2))
  assert.equal(result.finish, result.record)
  assert.deepEqual(result.upNext, [8, reverse])
  assert.equal(result.prints[0], 'Ring of fire')
  assert.ok(result.prints.includes('Snake Eyes'))
  const prints = await page.evaluate(() =>
    game.film.prints.map((p) => p.image.toDataURL('image/jpeg', 0.97).split(',')[1]),
  )
  for (const [i, data] of prints.entries())
    await writeFile('playtest/vegas/' + label + '-print-' + i + '.jpg', Buffer.from(data, 'base64'))
  await page.keyboard.press('k')
  await screen('stages')
  assert.deepEqual(await page.evaluate(() => [game.pickedStage, game.reversed]), [7, reverse])
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('k')
  await screen('shop')
  await page.keyboard.press('Enter')
  await screen('race')
  assert.deepEqual(
    await page.evaluate(() => [
      game.race.course.stage,
      game.race.course.reverse,
      game.race.weather,
      !!stage.night,
      stage.peloton.material.customProgramCacheKey().includes(':night:'),
    ]),
    [8, reverse, 'Clear', false, false],
  )
  await snap('daylight')
}

async function main() {
  await mkdir('playtest/vegas', { recursive: true })
  const server = await createServer({
    server: { host: '127.0.0.1', port: 5294, watch: null, hmr: false },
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
    for (const reverse of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
      await audioOutput(page)
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error' || m.text().includes('Race photo unavailable')) errors.push(m.text())
      })
      await play(page, server.resolvedUrls.local[0], reverse)
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally {
    await browser?.close()
    await server.close()
  }
}
await main()
