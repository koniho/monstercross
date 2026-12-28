import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { afterSeason } from './finished-season.ts'

await mkdir('playtest', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5194, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  // Record requests at the browser boundary. A headless phone has no motor.
  await page.addInitScript(() => {
    window.pulses = []
    Object.defineProperty(navigator, 'vibrate', {
      value: (pattern) => {
        pulses.push(pattern)
        return true
      },
      configurable: true,
    })
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  const client = await page.context().newCDPSession(page)
  const snap = async (name) => page.screenshot({ path: 'playtest/mobile-' + name + '.jpg', quality: 90 })
  const wait = async (screen) => page.waitForFunction((screen) => window.game?.screen === screen, screen)
  const pause = async () => {
    await page.waitForFunction(() => hud.hits.some((h) => h.action === 'pause'), undefined, { timeout: 2500 })
    const targets = await page.evaluate(() =>
      hud.hits
        .filter((h) => h.action === 'pause')
        .map((h) => [Math.round((h.x - hud.safeLeft) / 1.12), Math.round(h.w / 1.12), Math.round(h.h * hud.unit)]),
    )
    assert.equal(targets.length, 1)
    assert.deepEqual(targets[0].slice(0, 2), [209, 251])
    assert.ok(targets[0][2] >= 44)
    const url = page.url()
    await page.goBack()
    await wait('pause')
    assert.equal(page.url(), url)
  }
  const tap = async (action, index) => {
    await page.waitForFunction((action) => hud.hits.some((h) => h.action === action), action, { timeout: 2500 })
    const [x, y] = await page.evaluate(
      ([action, index]) => {
        const hit = hud.hits.find((h) => h.action === action && (index === null || h.index === index))
        return [(hit.x + hit.w / 2) * hud.unit, (hit.y + hit.h / 2) * hud.unit]
      },
      [action, index ?? null],
    )
    await page.touchscreen.tap(x, y)
  }
  async function openStages() {
    await tap('stages')
    await wait('riders')
    await page.waitForFunction(() => hud.hits.some((h) => h.action === 'pick'))
    await tap('stages')
    await wait('stages')
  }
  async function start(firstPlay = false) {
    await wait('title')
    await tap('play')
    await wait('opening')
    await tap('riders') // Skip the rest of the title exit with a second tap.
    await wait('riders')
    if (firstPlay) {
      await tap('startSeason')
      await wait('welcome')
      await snap('first-choice')
      await page.goBack()
      await wait('riders')
      assert.ok(await page.evaluate(() => game.firstPlay && !game.season))
    }
  }
  const fingers = new Map()
  const origins = new Map()
  const button = (key) => page.locator('[data-control=' + key + ']')
  const send = (type, touchPoints = [...fingers.values()]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints })
  async function swipe(x = 3, y = 145, dx = 114, dy = 0, cancel = false) {
    await send('touchStart', [{ id: 7, x, y }])
    const end = { id: 7, x: x + dx, y: y + dy }
    await send('touchMove', [end])
    await send(cancel ? 'touchCancel' : 'touchEnd', cancel ? [] : [end])
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  }
  async function down(id, key, offset = 0) {
    assert.ok(!fingers.has(id))
    await button(key).waitFor({ state: 'visible', timeout: 2000 })
    const rect = await button(key).boundingBox()
    assert.ok(rect && rect.width >= 44 && rect.height >= 44, key)
    const point = { x: rect.x + rect.width * (0.5 + offset), y: rect.y + rect.height / 2, id }
    origins.set(id, { ...point, radius: rect.width * 0.31 })
    fingers.set(id, point)
    await send('touchStart')
  }
  async function move(id, dx, dy) {
    const p = origins.get(id)
    fingers.set(id, { x: p.x + p.radius * dx, y: p.y + p.radius * dy, id })
    await send('touchMove')
    // Wait for the browser to deliver coalesced moves before the test clock advances.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  }
  async function lift(id) {
    const point = fingers.get(id)
    fingers.delete(id)
    origins.delete(id)
    // CDP touchEnd takes only the IDs being lifted.
    await send('touchEnd', [point])
  }
  async function cancel() {
    origins.clear()
    fingers.clear()
    await send('touchCancel')
  }
  const held = () => page.locator('.touch-pad button.held').evaluateAll((bs) => bs.map((b) => b.dataset.control))
  async function checkFraming() {
    await page.locator('.touch-pad').waitFor({ state: 'visible' })
    const view = await page.evaluate(() => {
      const { player, course } = game.race
      const buttons = [...document.querySelectorAll('.touch-pad button')].map((el) => el.getBoundingClientRect())
      const actions = buttons.slice(1)
      const column =
        actions.length === 3 &&
        actions.every(
          (r, i) =>
            Math.abs(r.width - actions[0].width) < 0.1 &&
            Math.abs(r.height - actions[0].height) < 0.1 &&
            Math.abs(r.x - actions[0].x) < 0.1 &&
            r.x > innerWidth * 0.65 &&
            (i === 0 || r.top > actions[i - 1].bottom),
        )
      const labels = [...document.querySelectorAll('.touch-pad .action-label')]
      const legible =
        labels.length === 3 &&
        labels.every(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.offsetHeight <= el.parentElement.clientHeight &&
            el.parentElement.scrollWidth <= el.parentElement.clientWidth + 1,
        )
      const track = [0, 5, 9].map((ds) => {
        const f = course.frame(player.position + ds, ds ? 0 : player.side)
        const pt = stage.project(f.x, f.y, f.z)
        const covered = buttons.some((b) => pt.x >= b.left && pt.x <= b.right && pt.y >= b.top && pt.y <= b.bottom)
        return { x: pt.x / innerWidth, y: pt.y / innerHeight, covered }
      })
      const targets = buttons.every(
        (b) =>
          b.width >= 44 && b.height >= 44 && b.x >= 0 && b.right <= innerWidth && b.y >= 0 && b.bottom <= innerHeight,
      )
      return {
        width: innerWidth,
        height: innerHeight,
        metres: Math.min(innerWidth, innerHeight) / stage.scale,
        track,
        targets,
        legible,
        column,
      }
    })
    const { x, y } = view.track[0]
    assert.ok(view.column && view.legible, JSON.stringify(view))
    assert.ok(view.targets && view.metres <= 34 && view.metres >= 15.99, JSON.stringify(view))
    assert.ok(x >= 0.3 && x <= 0.7 && y > 0.27 && y < 0.66, JSON.stringify(view))
    assert.ok(
      view.track.every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && !p.covered),
      JSON.stringify(view),
    )
  }
  await page.goto(server.resolvedUrls.local[0])
  await wait('title')
  await snap('title')
  await tap('help')
  await wait('controls')
  await snap('screen-help')
  const noRetiredOptions = () =>
    page.evaluate(() => !hud.hits.some((h) => ['steering', 'autoCamera', 'motion'].includes(h.action)))
  assert.ok(await noRetiredOptions())
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).webkitTapHighlightColor),
    'rgba(0, 0, 0, 0)',
  )
  assert.ok(await page.evaluate(() => game.profile.haptics))
  await tap('haptics')
  assert.equal(await page.evaluate(() => game.profile.haptics), false)
  await page.reload()
  await wait('title')
  const wasMuted = await page.evaluate(() => game.profile.muted)
  await tap('toggleMute')
  if ((await page.evaluate(() => game.profile.muted)) === wasMuted) {
    // An autoplay block consumes the first tap. Wait for the audio
    // context to resume before trying to change the saved preference.
    await page.waitForFunction(() => !game.soundBlocked)
    await tap('toggleMute')
  }
  assert.equal(await page.evaluate(() => game.profile.muted), !wasMuted)
  await tap('toggleMute')
  assert.equal(await page.evaluate(() => game.profile.muted), wasMuted)
  await tap('help')
  assert.equal(await page.evaluate(() => game.profile.haptics), false)
  await tap('haptics')
  assert.ok(await page.evaluate(() => game.profile.haptics && pulses.length === 0))
  assert.ok(await noRetiredOptions())
  await tap('resetAll')
  await page.waitForFunction(() => !!game.resetChoice)
  await swipe()
  assert.deepEqual(await page.evaluate(() => [game.screen, !!game.resetChoice]), ['controls', false])
  await swipe()
  await wait('title')
  await start(true)
  await tap('title')
  await openStages()
  await tap('riders')
  await wait('riders')
  // If the browser takes over the edge, its Back action must move through
  // the same menus without leaving the game or growing the history stack.
  const menuSize = await page.evaluate(() => history.length)
  await page.goBack()
  await wait('stages')
  await page.goBack()
  await wait('title')
  await openStages()
  assert.equal(await page.evaluate(() => history.length), menuSize)
  await tap('selectStage', 3)
  assert.match(await page.locator('#status').textContent(), /locked/)
  await page.waitForFunction(() => !hud.hits.some((h) => h.action === 'confirmStage' || h.action === 'direction'))
  await snap('locked')
  await tap('selectStage', 1)
  await page.waitForFunction(() => hud.hits.some((h) => h.action === 'confirmStage'))
  assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'direction') && !game.reversed))
  await snap('stages')
  await swipe(4, 135, 29) // Short pull
  await swipe(4, 135, 75, 115) // Vertical pull
  await swipe(4, 135, 102, 0, true)
  assert.equal(await page.evaluate(() => game.screen), 'stages')
  await swipe()
  assert.equal(await page.evaluate(() => game.profile.reverse), false)
  await wait('title')
  await tap('stages')

  await wait('riders')
  await page.waitForTimeout(450)
  await snap('riders')
  await tap('pick', 1)
  await tap('stages')
  await tap('confirmStage')
  await wait('race')
  // Keep the first few seconds clear for the jump and dismount measurements.
  // The full reversed race below runs with the pack at normal reaction times.
  await page.evaluate(() => {
    for (const rider of game.race.riders.slice(1)) rider.reaction = 5
  })
  await page.waitForFunction(() => game.race.phase === 'running')
  const until = async (f) => page.waitForFunction(f, undefined, { timeout: 2700 })
  assert.deepEqual(await page.locator('.touch-pad button').evaluateAll((bs) => bs.map((b) => b.dataset.control)), [
    'stick',
    'carry',
    'hop',
    'brake',
  ])
  await checkFraming()
  // The origin follows the thumb. An off-centre first press never steers.
  await snap('rider')
  await down(1, 'stick', -0.16)
  const knob = button('stick').locator('.knob')
  await until(() => game.input.touch.driving)
  await until(() => game.input.touch.pedaling && game.race.player.speed > 5)
  assert.equal(await knob.textContent(), 'Pedal')
  assert.equal(await page.evaluate(() => game.input.touch.steer), 0)
  await move(1, 0, -0.9)
  await until(() => game.input.touch.steer < -0.2)
  await move(1, 0, 0.9)
  await until(() => game.input.touch.steer > 0.2)
  assert.ok(await page.evaluate(() => !game.input.touch.brakeHeld && game.input.touch.pedaling))
  const arc = await button('stick').locator('.steering').boundingBox()
  assert.ok(Math.abs(arc.height - arc.width) < 1, 'The full stick can aim in every direction')
  await snap('held')
  await checkFraming()
  await down(2, 'brake')
  await move(1, 0, 0)
  await until(() => !game.input.touch.steer && game.input.touch.brakeHeld && game.race.player.speed < 1)
  await snap('brake')
  await lift(1)
  await lift(2)
  await until(() => !game.input.touch.driving && !game.input.touch.brakeHeld)
  await page.evaluate(() => {
    const r = game.race.player
    r.side = r.yaw = 0
  })
  await down(1, 'stick')
  await until(() => !game.race.player.steer && game.race.player.speed > 5)
  await down(2, 'hop')
  await lift(2)
  await until(() => game.race.player.manualHop)
  await snap('jump')
  assert.deepEqual(await held(), ['stick'])
  assert.equal(await page.evaluate(() => game.race.player.cans), 1)
  assert.ok(await page.locator('.touch-pad .rack').isVisible())
  const action = page.locator('[data-control="hop"]')
  const labels = page.locator('.touch-pad .action-label')
  const words = () => labels.evaluateAll((els) => els.map((el) => el.firstChild.data))
  assert.deepEqual(await words(), ['Carry', 'Hop', 'Brake'])
  assert.deepEqual(await labels.locator('small:visible').allTextContents(), ['Hold', 'Hold to sprint'])
  const icons = page.locator('.touch-pad .actions img:visible')
  assert.equal(await icons.count(), 1)
  assert.ok(await icons.evaluate((image) => image.naturalWidth > 0 && image.alt === ''))
  assert.equal(await action.locator('.rack').textContent(), '×1')
  assert.equal(await action.getAttribute('aria-label'), 'Tap to hop. Hold to sprint. Swipe up to boost. 1 left.')
  await until(() => !game.race.player.jump)
  // Carry keeps its label, border and accessible name even at sprint speed.
  const carryStates = await page.evaluate(() => {
    const rider = game.race.player
    const speed = rider.speed
    const control = document.querySelector('[data-control=carry]')
    const read = (v) => {
      rider.speed = v
      touchPad.update(stage.steeringLens)
      return {
        label: control.innerText,
        name: control.getAttribute('aria-label'),
        border: getComputedStyle(control).borderColor,
        overlay: getComputedStyle(control, '::after').content,
      }
    }
    const states = [read(30), read(8)]
    read(speed)
    return states
  })
  assert.deepEqual(carryStates[0], carryStates[1])
  assert.equal(carryStates[0].name, 'Carry. Hold to run, release to remount.')
  assert.equal(carryStates[0].overlay, 'none')
  await down(2, 'hop')
  await until(() => game.race.player.sprint)
  assert.deepEqual(await words(), ['Carry', 'Sprint', 'Brake'])
  assert.ok(await action.locator('small').isHidden())
  await lift(2)
  await until(() => !game.race.player.sprint)
  assert.equal(await page.evaluate(() => game.race.player.manualHop), false)
  await down(2, 'brake')
  await until(() => game.race.player.speed < 12)
  await lift(2)
  assert.deepEqual(await words(), ['Carry', 'Hop', 'Brake'])
  assert.ok(await action.locator('small').isVisible())
  await down(2, 'carry')
  await until(() => game.race.player.carry && game.race.player.stride)
  await lift(2)
  await until(() => !game.race.player.carry)
  const feedback = await page.evaluate(() => pulses)
  assert.ok(feedback.includes(23), 'The front wheel landing should vibrate')
  assert.ok(feedback.includes(9), 'The planted foot should give a light pulse')
  assert.ok(
    feedback.some((p) => Array.isArray(p) && p.join() === '14,54,25'),
    'The shoulder lift should double tap',
  )
  assert.deepEqual(await held(), ['stick'])
  // Swipe straight up through the neighbouring Carry button. Capture must
  // keep this one swipe on Hop and spend exactly one can.
  await down(2, 'hop')
  await move(2, 0, -2.1)
  await until(() => game.race.player.boost > 0)
  assert.ok(await page.locator('.touch-pad .rack').isHidden(), 'Hide the spent boost count')
  assert.equal(await icons.count(), 0)
  assert.ok(await action.locator('small').isVisible())
  assert.equal(await action.getAttribute('aria-label'), 'Tap to hop. Hold to sprint. No boosts left.')
  assert.ok(await page.locator('[data-control="hop"]').isVisible(), 'Hop and sprint stay available')
  await snap('boost')
  await lift(2)
  assert.deepEqual(
    await page.evaluate(() => [game.race.player.cans, game.race.player.carry, game.race.player.manualHop]),
    [0, false, false],
  )
  await move(1, 0.75, 0.8)
  await down(2, 'hop')
  await cancel()
  await until(() => !game.input.touch.driving && !game.input.touch.brakeHeld && !game.race.player.steer)
  assert.deepEqual(await held(), [])
  assert.ok(await page.evaluate(() => !game.race.player.manualHop && !game.race.player.sprint))
  await pause()
  await snap('pause')
  await swipe()
  await wait('race')
  await swipe(208, 24, 121) // Dragging off the timer is not a tap.
  await swipe(208, 24, 5, 0, true)
  await swipe(40, 167, 134) // Not on the edge.
  assert.equal(await page.evaluate(() => game.screen), 'race')
  // Start on the stick, drag to the edge and back across the track.
  await down(1, 'stick')
  await move(1, -2.6, 0)
  await move(1, 3, 0)
  await until(() => game.input.touch.driving)
  assert.equal(await page.evaluate(() => game.screen), 'race')
  const timer = { id: 2, x: 208, y: 24 }
  await send('touchStart', [...fingers.values(), timer])
  assert.equal(await page.evaluate(() => game.screen), 'race')
  await send('touchEnd', [timer])
  await wait('pause')
  await until(() => !game.input.touch.driving)
  await cancel()
  await tap('resume')
  await wait('race')
  await swipe()
  await wait('pause')
  const historySize = await page.evaluate(() => history.length)
  const pausedAt = await page.evaluate(() => game.race.player.position)
  assert.ok(await noRetiredOptions())
  await tap('resume')
  await wait('race')
  await snap('resumed')
  await pause()
  assert.equal(await page.evaluate(() => history.length), historySize)
  const after = await page.evaluate(() => game.race.player.position)
  assert.ok(after >= pausedAt)
  assert.ok(await noRetiredOptions())
  assert.equal(await page.evaluate(() => game.race.player.position), after)
  await tap('resume')
  await wait('race')
  await down(1, 'stick')
  await down(2, 'carry')
  await page.setViewportSize({ width: 390, height: 844 })
  await until(() => !game.input.touch.driving && !game.input.touch.carry)
  await cancel()
  await wait('pause')
  await page.locator('#turn').waitFor({ state: 'visible' })
  assert.equal(await page.locator('canvas:visible').count(), 0)
  assert.equal(await page.locator('.touch-pad').isVisible(), false)
  const frozenTime = await page.evaluate(() => game.race.time)
  await page.keyboard.press('j')
  await page.touchscreen.tap(190, 400)
  await page.waitForTimeout(350)
  assert.deepEqual(await page.evaluate(() => [game.screen, game.race.time, game.input.blocked]), [
    'pause',
    frozenTime,
    true,
  ])
  await snap('rotate')
  await page.setViewportSize({ width: 844, height: 390 })
  await until(() => !game.input.blocked && stage.width === 844)
  await tap('resume')
  await wait('race')
  await checkFraming()
  await pause()
  // Down points down the screen, and
  // pausing with both thumbs pressed must release the stick and Brake.
  await tap('help')
  assert.ok(await noRetiredOptions())
  await tap('back')
  await tap('resume')
  await wait('race')
  await down(1, 'stick')
  await move(1, 0, 1)
  await until(() => game.input.touch.driving && Math.abs(game.input.touch.steer) > 0.4)
  assert.equal(await page.evaluate(() => game.input.touch.brakeHeld), false)
  await down(2, 'brake')
  await until(() => game.input.touch.brakeHeld)
  await pause()
  await cancel()
  await tap('help')
  assert.ok(await noRetiredOptions())
  await tap('back')
  await tap('resume')
  await wait('race')
  await until(() => !game.input.touch.brakeHeld && !game.input.touch.driving && !game.input.touch.steer)
  await button('brake').waitFor({ state: 'visible', timeout: 2000 })
  assert.deepEqual(await held(), [])
  await pause()
  await tap('title')
  await wait('title')
  // Exercise a late stage with a returning player's save.
  await page.evaluate((book) => {
    game.profile.unlocked = 9
    game.profile.seasons = book
    game.save()
  }, afterSeason().seasons)
  await snap('second-title')
  await tap('help')
  await wait('controls')
  await snap('second-help')
  await tap('back')
  await tap('stages')

  await wait('riders')
  await page.waitForTimeout(460)
  await snap('second-riders')
  await tap('stages')
  await wait('stages')
  await tap('selectStage', 5)
  assert.match(await page.locator('#status').textContent(), /Frostbite Pass.*Peak 23 metres/)
  await tap('direction', 1)
  await tap('direction', 1)
  assert.ok(await page.evaluate(() => game.reversed))
  await tap('selectStage', 0)
  assert.ok(await page.evaluate(() => game.reversed))
  await tap('selectStage', 5)
  await snap('second-stages')
  await tap('confirmStage')
  await wait('race')
  await snap('second-grid')
  assert.deepEqual(
    await page.evaluate(() => [game.race.course.stage, game.race.course.reverse, game.race.player.avatar]),
    [5, true, 1],
  )
  async function rideWithThumb(firstSet = false) {
    // Advance the normal race clock in six-frame chunks. All driving goes
    // through touch events dispatched to the actual browser button bounds.
    await page.evaluate(async () => {
      const { steer, brakeForDescent, brakeForBoards, tapForBoard } = await import('/tests/steering.ts')
      const step = game.update.bind(game)
      game.update = () => {}
      while (game.race.phase === 'ready') step(1 / 60)
      window.nextInput = () => {
        const { race } = game,
          r = race.player,
          course = race.course
        const s = course.local(r.position)
        const a = steer(race, course.runUpAt(s, 10, 5) ? 1.4 : 0)
        // Project a target direction through the current camera, just as a thumb aims on screen.
        const turn = Math.round(a * 8) / 8
        const lens = stage.steeringLens
        const angle = course.yaw(r.position) + r.yaw + lens.bearing + turn / 3.5 + Math.sign(turn) * 0.06
        const x = Math.cos(angle)
        const y = Math.sin(angle) * lens.vertical - x * lens.across
        const radius = turn ? 0.91 / Math.hypot(x, y) : 0
        return {
          dx: x * radius,
          dy: y * radius,
          carry: !!course.stairs(s, r.side),
          lap: r.lap,
          steer: turn,
          brake: brakeForDescent(race) || brakeForBoards(race),
          // The on-screen cue already accounts for the leading tire.
          // A 100 ms Hop tap takes effect on release.
          jump: tapForBoard(race),
          through: r.position > course.boards.at(-1) + 14,
          done: !!r.finish,
        }
      }
      window.stepGame = () => {
        for (let i = 0; i < 6 && !game.race.player.finish; i++) step(1 / 60)
        return nextInput()
      }
      window.unfreeze = () => {
        game.update = step
      }
    })
    let taps = 0
    let state = await page.evaluate(() => nextInput())
    let carrying = false,
      steering = 0,
      braking = false,
      brakeTurns = 0,
      moves = 0
    async function setBrake(held) {
      if (braking === held) return
      braking = held
      if (held) await down(3, 'brake')
      else await lift(3)
    }
    await down(1, 'stick')
    for (let tick = 0; tick < 1450 && !state.done; tick++) {
      if (state.steer || state.steer !== steering || braking !== state.brake) {
        steering = state.steer
        await setBrake(state.brake)
        await move(1, state.dx, state.dy)
        if (braking && steering && (await page.evaluate(() => game.input.touch.brakeHeld))) brakeTurns++
        moves++
      }
      if (firstSet && state.through) break
      if (carrying !== state.carry) {
        carrying = state.carry
        if (carrying) await down(2, 'carry')
        else await lift(2)
      }
      if (state.jump && !carrying) {
        taps++
        await down(2, 'hop')
        if (firstSet) {
          state = await page.evaluate(() => stepGame())
          await snap('vegas-tap-' + taps)
        }
        await lift(2)
        // A landing during the tap changes speed. Check the brake at
        // release so we don't skip a 100 ms decision between planks.
        if (firstSet) await setBrake(state.brake)
      }
      if (!firstSet && tick === 61) await snap('second-turn')
      if (tick % 63 === 0) {
        // Several six-frame simulation chunks can pass between browser
        // renders on a straight. Project the rider with the matching camera.
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
        await checkFraming()
      }
      state = await page.evaluate(() => stepGame())
    }

    await cancel()
    await page.evaluate(() => unfreeze())
    return { state, moves, brakeTurns, taps }
  }
  const { state, moves, brakeTurns } = await rideWithThumb()
  assert.ok(state.done && state.lap === 3 && moves > 20, JSON.stringify({ state, moves }))
  assert.ok(brakeTurns > 0, 'Hold Brake and steer together on the descent')
  const ride = await page.evaluate(() => [game.race.player.cleanHops, game.race.player.finish, game.race.place])
  console.log('Reversed touch race', {
    cleanHops: ride[0],
    seconds: ride[1],
    place: ride[2],
    steeringChanges: moves,
    brakeTurns,
  })
  assert.ok(ride[0] >= 3 && ride[1] < 145)
  await page.waitForTimeout(2200)
  await snap('second-finish')
  await wait('podium')
  await page.waitForTimeout(940)
  await snap('second-results')
  assert.deepEqual(
    await page.evaluate(() => [
      game.profile.round,
      game.profile.races,
      game.profile.records[11].race,
      game.result.single,
    ]),
    [0, 1, ride[1], true],
  )
  await tap('stages')
  await wait('stages')
  assert.deepEqual(await page.evaluate(() => [game.pickedStage, game.reversed, game.profile.shopDue]), [
    5,
    true,
    true,
  ])
  await snap('return-to-stages')
  await tap('selectStage', 6)
  await tap('confirmStage')
  await wait('shop')
  await page.waitForTimeout(510)
  await snap('second-shop')
  // Use a fixed budget so the taps below work for an eighth-place rider too.
  await page.evaluate(() => {
    game.profile.cash = 420
  })
  await tap('buy', 0)
  await tap('buy', 2)
  await tap('buy', 3)
  assert.deepEqual(await page.evaluate(() => game.profile.levels), [1, 0, 1, 1])
  await snap('shop-skills')
  await tap('buy', 4)
  assert.equal(await page.evaluate(() => game.profile.cans), 1)
  assert.equal(await page.evaluate(() => game.profile.cash), 0)
  assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'stages')))
  await tap('next')
  await wait('race')
  assert.deepEqual(
    await page.evaluate(() => [
      game.race.course.stage,
      game.race.course.reverse,
      game.race.player.cans,
      game.race.player.skills,
    ]),
    [6, true, 2, 1],
  )
  await page.keyboard.press('w')
  await until(() => !game.input.usingTouch && document.querySelector('.touch-pad').hidden)
  await page.touchscreen.tap(385, 173)
  await until(() => game.input.usingTouch && !document.querySelector('.touch-pad').hidden)
  await pause()
  await tap('title')
  await wait('title')
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [768, 1024],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    if (height > width) {
      await until(() => game.input.blocked)
      await page.locator('#turn').waitFor({ state: 'visible' })
      await page.touchscreen.tap(width / 2, height / 2)
      assert.equal(await page.evaluate(() => game.screen), 'title')
      continue
    }
    await page.waitForFunction(
      ([w, h]) => innerWidth === w && innerHeight === h && stage.width === w && stage.height === h,
      [width, height],
    )
    await openStages()
    await until(() => hud.hits.some((hit) => hit.action === 'selectStage'))
    const cards = await page.evaluate(() =>
      hud.hits.filter((hit) => hit.action === 'selectStage').map(({ index, x, y, w, h }) => ({ index, x, y, w, h })),
    )
    assert.deepEqual(
      cards.map((c) => c.index),
      [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8],
    )
    assert.equal(new Set(cards.map((c) => c.x)).size, 5)
    assert.equal(new Set(cards.map((c) => c.y)).size, 2)
    assert.ok(cards.every((c) => c.w === cards[0].w && c.h === cards[0].h))
    await tap('selectStage', 6)
    assert.match(await page.locator('#status').textContent(), /Hoogerheide.*single race/)
    await snap('stages-' + width)
    await tap('selectStage', 8)
    assert.match(await page.locator('#status').textContent(), /Alley Cat.*single race/)
    await tap('selectStage', 7)
    assert.match(await page.locator('#status').textContent(), /CrossVegas.*single race/)
    await tap('direction', 0)
    assert.ok(await page.evaluate(() => !game.reversed))
    await snap('vegas-' + width)
    assert.ok(
      await page.evaluate(() =>
        hud.hits.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= hud.W && r.y + r.h <= hud.H),
      ),
    )
    await tap('back')
    await wait('title')
    await openStages()
    await tap('confirmStage')
    await wait('race')
    await snap('grid-' + width)
    await checkFraming()
    await pause()
    await tap('title')
    await wait('title')
  }

  // Leave the thumb on the stick. Give each plank a separate 100 ms tap.
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto(server.resolvedUrls.local[0] + '?stage=vegas-inferno')
  await wait('riders')
  // Keep the seven opponents' decisions repeatable across triple runs.
  await page.clock.setFixedTime(new Date('2026-12-18T12:00:00Z'))
  await tap('stages')
  await tap('confirmStage')
  await wait('race')
  await page.evaluate(() => {
    window.prizes = 0
    const cue = game.onCue
    game.onCue = (e) => {
      cue(e)
      if (!e.rider && e.kind === 'clean' && e.value === 77) window.prizes++
    }
  })
  const triple = await rideWithThumb(true)
  const result = await page.evaluate(() => ({
    clean: game.race.player.cleanHops,
    prizes: window.prizes,
  }))
  console.log('Fire triple', triple, result)
  assert.equal(triple.taps, 3)
  assert.deepEqual(result, { clean: 3, prizes: 1 })
  assert.deepEqual(errors, [])
  console.log(
    'Touch menus, camera, analog steering and the Brake button, Hop tap, hold and swipe, carry, cancel, pause and rotation passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
