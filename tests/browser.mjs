import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { audioOutput } from './output.mjs'
import { chromium } from 'playwright-core'
import { checkLettering } from './typeface.mjs'
import { createServer } from 'vite'
import { turnKeys } from './keys.mjs'

// Use the installed desktop Chrome or point CHROME_PATH at Chromium.
// A fresh browser context keeps this run out of the player's local profile.
const folder = 'playtest'
await mkdir(folder, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5188, hmr: false, watch: null },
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
  const page = await browser.newPage({ viewport: { width: 1536, height: 864 } })
  await audioOutput(page)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(String(e))
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text())
      errors.push(m.text())
    }
  })
  const snap = async (name) => {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.screenshot({ path: folder + '/' + name + '.png' })
  }
  const waitFor = async (screen) => page.waitForFunction((v) => window.game?.screen === v, screen, { timeout: 15000 })
  const press = (key) => page.keyboard.press(key)
  const down = (key) => page.keyboard.down(key)
  const up = (key) => page.keyboard.up(key)
  const checkSprint = async (avatar) => {
    const preview = await page.evaluate(async () => {
      const { crankPerWheel } = await import('/src/view/bike.ts')
      const r = stage.showcase.sprinter
      const start = r.spin,
        time = game.elapsed
      await new Promise((resolve) => setTimeout(resolve, 385))
      return {
        avatar: r.avatar,
        effort: r.drops,
        rpm: ((r.spin - start) * crankPerWheel * 60) / (2 * Math.PI * (game.elapsed - time)),
      }
    })
    assert.equal(preview.avatar, avatar)
    assert.equal(preview.effort, 1)
    assert.ok(Math.abs(preview.rpm - 95) < 0.01)
  }
  await page.goto(server.resolvedUrls.local[0])
  await waitFor('title')
  await checkLettering(page)
  await snap('title')
  assert.deepEqual(
    await page.evaluate(() =>
      hud.hits.filter((h) => ['stages', 'riders', 'pick'].includes(h.action)).map((h) => h.action),
    ),
    ['stages'],
  )
  await page.evaluate(() => {
    // Exercise the returning player's uninterrupted title-to-picker transition.
    game.profile.trainingSeen = true
    window.titleDraws = { portraits: 0, course: 0 }
    for (const [target, method, label] of [
      [hud, 'portrait', 'portraits'],
      [stage, 'draw', 'course'],
    ]) {
      const draw = target[method]
      target[method] = function (...args) {
        if (game.screen === 'opening') titleDraws[label]++
        return draw.apply(this, args)
      }
    }
  })
  await press('j')
  await waitFor('opening')
  await page.waitForFunction(() => window.game.titleTime > 1.94)
  await snap('title-exit')
  await waitFor('riders')
  assert.deepEqual(await page.evaluate(() => titleDraws), { portraits: 0, course: 0 })
  assert.ok(await page.evaluate(() => mixer.theme.playing && Math.abs(mixer.titlePosition - game.titleTime) < 0.18))
  for (const i of [0, 1, 3]) {
    assert.equal(await page.evaluate(() => game.riderIndex), i)
    await checkSprint(i)
    await snap('rider-' + i)
    await press('ArrowRight')
  }
  await press('Escape')
  await waitFor('title')
  await press('h')
  await waitFor('controls')
  await snap('controls')
  assert.ok(await page.evaluate(() => !hud.hits.some((h) => ['motion', 'autoCamera', 'steering'].includes(h.action))))
  await press('Enter')
  await press('v')
  await press('v')
  assert.equal(await page.evaluate(() => game.profile.bindings.pedal), 'KeyV')
  await page.evaluate(() => game.act('defaults'))
  await press('Escape')
  await press('h')
  const verifyKeys = async (pedal, sprint) => {
    assert.deepEqual(
      await page.evaluate(() => {
        const keys = game.profile.bindings
        return [keys.pedal, keys.sprint]
      }),
      [pedal, sprint],
    )
  }
  // Reserved keys, including the dedicated hop, cannot be assigned to pedal.
  await press('Enter')
  for (const code of ['Space', 'c', 'l']) {
    await press(code)
    assert.equal(await page.evaluate(() => game.rebind), 'pedal')
    await verifyKeys('KeyW', 'KeyJ')
  }
  // Sprint and pedal must never trade places on a single stray press.
  await press('j')
  assert.equal(await page.evaluate(() => game.swapWith), 'sprint')
  await verifyKeys('KeyW', 'KeyJ')
  await snap('swap-warning')
  await press('Escape')
  await verifyKeys('KeyW', 'KeyJ')
  await press('Enter')
  await press('j')
  await press('j')
  await verifyKeys('KeyJ', 'KeyW')
  await page.reload()
  await waitFor('title')
  await verifyKeys('KeyJ', 'KeyW')
  await press('h')
  await press('Enter')
  await press('w')
  await verifyKeys('KeyJ', 'KeyW')
  await press('w')
  await verifyKeys('KeyW', 'KeyJ')
  await press('Enter')
  await press('u')
  assert.equal(await page.evaluate(() => game.profile.bindings.pedal), 'KeyU')
  await press('Escape')
  await page.reload()
  await waitFor('title')
  assert.equal(await page.evaluate(() => game.profile.bindings.pedal), 'KeyU')
  await press('h')
  await page.evaluate(() => game.act('defaults'))
  await press('Escape')
  await press('t')
  await waitFor('riders')
  await press('j')
  await waitFor('stages')
  await snap('stages')
  await press('j')
  await waitFor('race')
  await snap('grid')
  for (const key of ['Space', 'c', 'l']) await press(key)
  assert.equal(await page.evaluate(() => game.race.launch), undefined)
  await down('ArrowUp')
  await page.waitForFunction(() => game.race.launch === 'early', undefined, { timeout: 1500 })
  await up('ArrowUp')
  assert.equal(await page.evaluate(() => game.race.launch), 'early')
  await press('Escape')
  await waitFor('pause')
  await snap('pause')
  await press('v')
  assert.equal(await page.evaluate(() => game.screen), 'pause')
  assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'autoCamera')))
  const held = await page.evaluate(() => game.race.waiting)
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => game.race.waiting), held)
  await press('r')
  assert.equal(await page.evaluate(() => game.screen), 'pause')
  assert.equal(await page.evaluate(() => game.race.waiting), held)
  await press('ArrowDown')
  await press('Enter')
  await waitFor('race')
  assert.equal(await page.evaluate(() => game.race.launch), undefined)
  // The tape should scrub speed and preserve the launch heading. The
  // first bend still needs steering to make progress at race pace.
  await page.waitForFunction(() => game.race.phase === 'running')
  const heading = await page.evaluate(() => game.race.course.yaw(game.race.player.position))
  await down('ArrowUp')
  // Sample after the initial bounce but before the second row can
  // bump the rider away from the tape.
  await page.waitForFunction(() => game.race.time >= 1.68)
  const scrape = await page.evaluate(() => {
    const { player: r, course } = game.race
    return { onTape: r.blocked, speed: r.speed, s: r.position, angle: r.yaw + course.yaw(r.position) }
  })
  assert.equal(scrape.onTape, 1, JSON.stringify(scrape))
  assert.ok(Math.cos(scrape.angle - heading) > 0.999999)
  assert.ok(scrape.speed > 2 && scrape.s > 9 && scrape.s < 17, JSON.stringify(scrape))
  await snap('tape')
  await down('ArrowLeft')
  await page.waitForFunction(() => !game.race.player.blocked, undefined, { timeout: 1800 })
  await up('ArrowLeft')
  assert.ok(await page.evaluate(() => game.race.player.speed > 4))
  await up('ArrowUp')
  const ridingAt = await page.evaluate(() => game.race.time)
  await press('r')
  assert.ok(await page.evaluate((at) => game.screen === 'race' && game.race.time >= at, ridingAt))
  await press('Escape')
  await waitFor('pause')
  await press('ArrowDown')
  await press('Enter')
  await waitFor('race')
  assert.equal(await page.evaluate(() => game.race.phase), 'ready')
  await page.evaluate(() => {
    window.trace = { frames: [], events: [] }
    const loop = (t) => {
      if (game.screen === 'race') trace.frames.push(t)
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    const original = game.onCue
    game.onCue = (e) => {
      if (!e.rider || e.kind === 'holeshot') trace.events.push([e.kind, +game.race.time.toFixed(3)])
      original(e)
    }
  })
  await page.waitForFunction(() => game.race.phase === 'running')
  await down('j')
  await down('ArrowUp')
  await page.evaluate(turnKeys)
  // Keep timing-sensitive presses in the same animation loop as steering.
  // A screenshot can take longer to transfer than the window for a hop.
  await page.evaluate(async () => {
    const { brakeForBoards } = await import('/tests/steering.ts')
    const { player, course } = game.race
    let braking = false
    const send = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyJ' }))
    const actions = [
      [6, 'keyup'],
      [course.bog.start + 1, 'keydown'],
      [course.bog.end - 1, 'keyup'],
      ...course.boards.map((s) => [s, 'tap']),
    ]
    function act() {
      const [at, type] = actions[0]
      const slow = type === 'tap' && brakeForBoards(game.race)
      if (braking !== slow) {
        braking = slow
        window.dispatchEvent(new KeyboardEvent(slow ? 'keydown' : 'keyup', { code: 'KeyS' }))
      }
      const lead = type === 'tap' ? player.speed * 0.37 : 0
      if (player.position >= at - lead) {
        if (type === 'tap') {
          send('keydown')
          send('keyup')
        } else send(type)
        actions.shift()
      }
      if (actions.length && game.screen === 'race') requestAnimationFrame(act)
    }
    requestAnimationFrame(act)
  })
  await page.waitForFunction(() => game.race.time > 0.33)
  await snap('launch')
  assert.ok(['perfect', 'good'].includes(await page.evaluate(() => game.race.launch)))
  await page.waitForFunction(() => game.race.player.position >= 12)
  await page.waitForFunction(() => game.race.player.position > 18)
  await snap('climb')
  await page.waitForFunction(() => game.race.player.position > 24.5)
  await up('j')
  await page.waitForFunction(() => game.race.player.position > 31)
  assert.equal(await page.evaluate(() => game.race.player.perfectMounts), 1)
  await snap('flying-remount')
  await page.waitForFunction(() => game.race.player.position > 51)
  const beforeBoost = await page.evaluate(() => game.race.player.cans)
  await down('j')
  await press('k')
  await up('j')
  await page.waitForFunction(() => game.race.player.boost > 0, undefined, { timeout: 1000 })
  assert.equal(await page.evaluate(() => game.race.player.cans), beforeBoost - 1)
  await page.waitForFunction(() => game.feedback.drinkAge >= 0.59)
  await snap('boost')
  assert.ok(await page.evaluate(() => !game.race.player.manualHop && !game.race.player.queuedHop))
  await page.waitForFunction(() => game.race.player.position > 82)
  await snap('sand')
  await page.waitForFunction(() => game.race.player.position > 127)
  await snap('off-camber')
  await page.waitForFunction(() => game.race.player.position > 178)
  await snap('mud')
  await page.waitForFunction(() => game.race.player.position > 193)
  await snap('tunnel')
  for (const index of [0, 1]) {
    await page.waitForFunction((i) => game.race.player.position > game.race.course.boards[i] - 2.5, index)
    await snap('hop' + index)
  }
  await page.waitForFunction(() => game.race.player.position > 274)
  await snap('water')
  await down('j')
  await page.waitForFunction(() => game.race.lap === 2)
  // Free K for a dismount. With J held this would request a boost.
  await up('j')
  await snap('last')
  await page.waitForFunction(() => game.race.player.position > game.race.course.length + 166)
  await down('k')
  await page.waitForFunction(() => game.race.player.position > game.race.course.length + 176)
  await snap('mud-run')
  await page.waitForFunction(() => game.race.player.position > game.race.course.length + 196)
  await up('k')
  await page.waitForFunction(() => game.race.player.position > game.race.course.length + 200)
  await down('k')
  await page.waitForFunction(() => !!game.race.player.hurdle)
  await snap('carry')
  await page.waitForFunction(() => game.race.player.position > game.race.course.length + 238)
  await up('k')
  assert.equal(await page.evaluate(() => trace.events.filter(([event]) => event === 'hurdle').length), 2)
  await page.waitForFunction(() => game.race.lap === 3)
  await page.waitForTimeout(240)
  assert.match(await page.locator('#status').textContent(), /Bell lap/)
  await snap('final-lap')
  await page.waitForFunction(() => game.race.player.crash > 0)
  await snap('tumble')
  // A crash at the first ramp can leave almost the entire bell lap to ride.
  await page.waitForFunction(() => game.race.phase === 'coast', undefined, { timeout: 45000 })
  await page.waitForFunction(() => game.race.finishShot && game.race.reactionTime(game.race.player) >= 0.45)
  await snap('finish')
  const crossing = await page.evaluate(() => [game.race.place, game.race.player.finish])
  await page.waitForFunction(() => game.race.reactionTime(game.race.player) >= 2.64)
  assert.deepEqual(await page.evaluate(() => [game.race.phase, game.race.place, game.race.player.finish]), [
    'coast',
    ...crossing,
  ])
  await snap('reaction')
  await up('j')
  await up('ArrowUp')
  await waitFor('podium')
  await page.waitForTimeout(1350)
  await snap('podium')
  const summary = await page.evaluate(() => {
    const gl = stage.renderer.getContext()
    const frames = trace.frames
    const deltas = frames
      .slice(1)
      .map((t, i) => t - frames[i])
      .sort((a, b) => a - b)
    return {
      renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      fps: ((frames.length - 1) * 1000) / (frames.at(-1) - frames[0]),
      p95: deltas[Math.floor(deltas.length * 0.95)],
      times: game.race.results.map((id) => game.race.riders[id].finish.toFixed(3)),
      rank: game.race.place,
      photos: game.film.prints.map((p) => p.location),
      cash: game.profile.cash,
      hops: game.race.player.cleanHops,
      events: trace.events,
    }
  })
  console.log('Race', summary)
  assert.equal(summary.times.length, 8)
  assert.equal(new Set(summary.photos).size, 2)
  assert.equal(summary.hops, 2)
  for (const event of ['go', 'sprint', 'boost', 'clean', 'carry', 'mount', 'last', 'crash', 'finish'])
    assert.ok(
      summary.events.some(([v]) => event === v),
      'Missing ' + event,
    )
  await press('k')
  await waitFor('stages')
  assert.deepEqual(await page.evaluate(() => [game.pickedStage, game.profile.shopDue]), [0, true])
  await snap('return-to-stages')
  await press('ArrowRight')
  await press('k')
  await waitFor('shop')
  await page.waitForTimeout(220)
  await checkSprint(await page.evaluate(() => game.profile.avatar))
  await snap('shop')
  await press('ArrowUp')
  await press('ArrowUp')
  assert.equal(await page.evaluate(() => game.selection), 4)
  await snap('crossed-heart')
  await press('ArrowDown')
  await press('ArrowDown')
  const gear = summary.cash >= 105
  const slot = gear ? 1 : 4
  for (let i = 0; i < slot; i++) await press('ArrowDown')
  for (const key of ['Space', 'c']) await press(key)
  assert.equal(await page.evaluate(() => game.profile.cash), summary.cash)
  await press('j')
  const installed = () => page.evaluate((gear) => (gear ? game.profile.levels[1] : game.profile.cans), gear)
  assert.equal(await installed(), 1)
  assert.equal(await page.evaluate(() => game.profile.cash), summary.cash - (gear ? 105 : 45))
  await snap('upgrade')
  await press('Enter')
  await waitFor('race')
  assert.equal(await page.evaluate((gear) => (gear ? game.race.levels[1] : game.race.player.cans - 1), gear), 1)
  assert.equal(await page.evaluate(() => game.race.weather), 'Rain')
  await snap('second-grid')
  await page.reload()
  await waitFor('title')
  assert.equal(await installed(), 0)
  assert.equal(await page.evaluate(() => game.profile.cash), 0)
  assert.equal(await page.evaluate(() => game.profile.races), 1)
  await press('F2')
  await snap('oval')
  await down('j')
  await page.waitForFunction(() => game.race.player.sprint)
  await page.waitForFunction(() => game.race.player.speed > 13)
  await down('Space')
  await page.waitForFunction(() => game.race.player.manualHop, undefined, { timeout: 1000 })
  await page.waitForFunction(() => !game.race.player.manualHop)
  assert.ok(await page.evaluate(() => game.race.player.sprint && !game.race.player.boost))
  await up('Space')
  await up('j')
  await down('w')
  for (const k of ['c', 'l']) {
    await down(k)
    await page.waitForTimeout(280)
    await up(k)
    assert.ok(
      await page.evaluate(() => game.screen === 'race' && !game.race.player.manualHop && !game.race.player.sprint),
    )
  }
  await press('j')
  await page.waitForFunction(() => game.race.player.manualHop && !game.race.player.sprint, undefined, {
    timeout: 1000,
  })
  // A screenshot can outlast part of the skid. Sample the actual touchdown
  // tick, before the tyres begin pulling the bike back into line.
  const launchAngle = await page.evaluate(() => {
    const { player, course } = game.race
    const emit = game.race.emit
    game.race.emit = (kind, rider, value) => {
      if (kind === 'skid' && !rider) {
        window.touchdown = {
          facing: course.yaw(player.position) + player.yaw,
          moving: player.travelYaw,
          jump: player.jump,
        }
        game.race.emit = emit
      }
      emit(kind, rider, value)
    }
    return player.travelYaw
  })
  await down('d')
  await page.waitForFunction(() => game.race.player.airTime > 0.22, undefined, { timeout: 1600 })
  await up('d')
  await snap('sprint-jump')
  await up('w')
  await page.waitForFunction(() => window.touchdown, undefined, { timeout: 2000 })
  const slide = await page.evaluate(() => window.touchdown)
  assert.equal(slide.jump, 0)
  assert.ok(Math.cos(slide.moving - launchAngle) > 0.98)
  assert.ok(Math.sin(slide.facing - slide.moving) > 0.14)
  await snap('skid')
  await page.waitForFunction(() => !game.race.player.skid)
  assert.equal(await page.evaluate(() => game.race.riders.length), 1)
  await press('F7')
  await press(']')
  await press('Backslash')
  await press('F3')
  await press('F4')
  await snap('workbench')
  await page.setViewportSize({ width: 1280, height: 720 })
  await press('Escape')
  await page.evaluate(() => game.act('title'))
  await snap('laptop')
  await press('Tab')
  await press('ArrowLeft')
  await press('Enter')
  await waitFor('stages')
  await press('k')
  await waitFor('race')
  assert.equal(await page.evaluate(() => game.unranked), false)
  assert.equal(await page.evaluate(() => game.race.player.avatar), 3)
  assert.equal(await page.evaluate(() => new Set(game.race.riders.map((r) => r.avatar)).size), 8)
  // A pack on the lower lane must leave the deck solid for the player.
  // Move the pack up, then check the whole span as the player passes below.
  const crossings = await page.evaluate(async () => {
    const { Course } = await import('/src/game/course.ts')
    const { Race } = await import('/src/game/race.ts')
    let count = 0
    for (const i of [0, 1, 2])
      for (const reverse of [false, true]) {
        const c = new Course(false, i, reverse)
        const race = new Race(c, game.profile, 210)
        const crossing = c.flyovers.find((d) => d.tunnel !== undefined)
        for (const [here, pack, faded] of [
          [crossing.top, crossing.tunnel, false],
          [crossing.tunnel, crossing.top, true],
          [crossing.tunnel + 26, crossing.tunnel, false],
        ]) {
          for (const rider of race.riders) rider.position = rider === race.player ? here : pack
          stage.draw(race, 0, 0, !reverse, 0, 0)
          for (const [j, deck] of c.flyovers.entries()) {
            const structure = stage.bridges[j].batch.material
            const road = stage.surface.decks[j]
            const sign = Array.from(stage.signs.designs.entries()).find(([name]) =>
              name.startsWith(deck.name.toUpperCase() + ','),
            )[1]
            const dim = faded && deck === crossing
            for (const part of [road, structure, sign]) {
              if (
                part.opacity !== road.opacity ||
                part.depthWrite === dim ||
                (dim ? !part.transparent || part.opacity <= 0 || part.opacity >= 0.4 : part.opacity !== 1)
              )
                throw Error('Incorrect crossing visibility on ' + deck.name)
            }
          }
          count++
        }
      }
    return count
  })
  assert.equal(crossings, 18)
  await page.reload()
  await waitFor('title')
  assert.equal(await page.evaluate(() => game.profile.avatar), 3)
  assert.deepEqual(errors, [])
  console.log('Keyboard, race, economy, storage and tuning checks passed. Screenshots in ' + folder + '/')
} finally {
  await browser?.close()
  await server.close()
}
