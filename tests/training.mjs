import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

await mkdir('playtest/training', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5211, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const url = server.resolvedUrls.local[0]
let browser
const errors = []
async function checkTrainingHud(page, firstRide) {
  const state = await page.evaluate(() => {
    const portrait = hud.portrait
    let left = Infinity
    hud.portrait = function (i, x, y, ...rest) {
      const edge = this.c.getTransform().transformPoint({ x, y }).x / this.pixel
      left = Math.min(left, edge)
      portrait.call(this, i, x, y, ...rest)
    }
    try {
      hud.draw()
      const start = hud.hits.find((h) => h.action === 'startSeason')
      return {
        start: !!start,
        clear: Number.isFinite(left) && (!start || start.x + start.w < left),
        actions: hud.hits.map((h) => h.action),
      }
    } finally {
      delete hud.portrait
    }
  })
  assert.equal(state.start, firstRide)
  assert.ok(state.clear, 'Mika must leave room for Start Season')
  assert.ok(!state.actions.some((a) => a === 'restart' || a.startsWith('drill')))
}

async function visit(width, height, name, link = '') {
  const mobile = name !== 'desktop'
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
  })
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.stack))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(url + link)
  const screen = (s) => page.waitForFunction((s) => window.game?.screen === s, s)
  await screen(link ? 'race' : 'title')
  const snap = async (tag) => {
    await page.waitForTimeout(160)
    await page.screenshot({ path: 'playtest/training/' + name + '-' + tag + '.png' })
  }
  const tap = async (action, index) => {
    const point = await page.waitForFunction(
      ([a, i]) => {
        const hit = hud.hits.find((h) => h.action === a && (i === undefined || i === h.index))
        if (!hit) return
        return [(hit.x + hit.w / 2) * hud.unit, (hit.y + hit.h / 2) * hud.unit]
      },
      [action, index],
    )
    const [x, y] = await point.jsonValue()
    if (mobile) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
  }
  return {
    page,
    tap,
    screen,
    snap,
    // Place the test rider directly for the obstacle-specific checks.
    // The player rides between drills without a menu or teleport.
    approach: (id) =>
      page.evaluate(async (id) => {
        const { coachApproach } = await import('/tests/training-field.ts')
        const { Race } = await import('/src/game/race.ts')
        const { Feedback } = await import('/src/game/feedback.ts')
        game.race = new Race(game.race.course, game.profile, 93)
        game.feedback = new Feedback()
        game.coachPrompt = undefined
        game.input.consume()
        coachApproach(game.race, id)
      }, id),
    press: (k) => page.keyboard.press(k),
    said: (words) =>
      page.waitForFunction(
        (words) => document.querySelector('#status').textContent.includes('Coach Mika. ' + words),
        words,
      ),
  }
}

try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
  })
  {
    const { page, tap, approach, press, snap, screen, said } = await visit(1440, 810, 'desktop')
    await press('Enter')
    await press('Space')
    await screen('title')
    const initial = await page.evaluate(() => JSON.stringify({ ...game.profile, trainingSeen: true }))
    await press('t')
    await press('c')
    await screen('title')
    assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'training')))
    await press('j')
    await screen('opening')
    await press('k')
    await screen('riders')
    await press('j')
    await screen('welcome')
    await snap('welcome')
    await press('k')
    await screen('race')
    await said('Take it for a spin!')
    assert.ok(await page.evaluate(() => game.introTraining))
    await checkTrainingHud(page, true)
    // Sample the actual keycaps, including the canvas transform and the
    // opacity of the keys Mika isn't calling for.
    const checkKeys = async (lit) => {
      const keys = await page.evaluate(() => {
        const drawn = []
        const key = hud.key
        hud.key = function (text, x, y, w, h, ...args) {
          if (h === 70) {
            const { e, f } = this.c.getTransform()
            drawn.push([text, e / this.pixel / this.W, f / this.pixel / this.H, this.c.globalAlpha])
          }
          key.call(this, text, x, y, w, h, ...args)
        }
        try {
          hud.draw()
        } finally {
          delete hud.key
        }
        return drawn
      })
      assert.equal(keys.map(([label]) => label).join(''), 'WASDJK')
      for (const [label, x, y, alpha] of keys) {
        assert.ok('JK'.includes(label) ? x > 0.8 : x < 0.2, label)
        assert.ok(y > 0.78 && (label === 'W' ? y < 0.9 : y > 0.9), label)
        assert.ok(lit.includes(label) ? alpha === 1 : alpha < 0.45, label)
      }
    }
    await checkKeys('W')
    assert.match(await page.locator('#status').textContent(), /Hold W /)
    assert.equal(await page.evaluate(() => game.race.riders.length), 2)
    await snap('field')
    await page.keyboard.down('a')
    await said('Turn on foot!')
    await page.waitForFunction(() => game.race.player.yaw < -0.33)
    await page.keyboard.up('a')
    assert.ok(await page.evaluate(() => game.race.player.carry && !game.race.player.speed))
    await page.keyboard.down('w')
    await page.waitForFunction(() => !game.race.player.carry && game.race.player.speed > 0)
    await page.keyboard.up('w')
    const ridingAt = await page.evaluate(() => game.race.time)
    await press('t')
    await press('Tab')
    await page.waitForFunction((t) => game.race.time > t + 0.1, ridingAt)
    assert.equal(await page.evaluate(() => game.screen), 'race')
    await press('r')
    assert.ok(await page.evaluate((at) => game.race.time > at && game.race.player.yaw < -0.3, ridingAt))
    await page.keyboard.down('w')
    await page.waitForFunction(() => game.race.training.done.has('pedal'))
    assert.equal(await page.evaluate(() => game.race.training.coach.spin), 0)
    await page.keyboard.down('d')
    await page.waitForFunction(() => game.race.training.done.has('steer'))
    await page.keyboard.up('d')
    await page.keyboard.up('w')
    await page.keyboard.down('s')
    await page.waitForFunction(() => game.race.training.done.has('brake'))
    await page.keyboard.up('s')
    await approach('carry')
    await said('Bike on your shoulder!')
    await checkKeys('K')
    await page.keyboard.down('k')
    await page.waitForFunction(() => game.race.player.carry)
    assert.equal(await page.evaluate(() => game.race.training.coach.carry), false)
    await said('Run it through!')
    await snap('carry')
    await page.waitForFunction(() => game.race.player.hurdle && game.race.player.jump > 0.92)
    await snap('hurdle')
    await said('Back on the bike!')
    assert.ok(await page.evaluate(() => game.race.player.carry && !game.race.player.jump))
    await page.keyboard.up('k')
    await page.waitForFunction(() => game.race.training.done.has('carry'))
    const remount = await page.evaluate(() => game.race.player.position)
    await press('r')
    await page.waitForFunction((x) => game.race.player.position > x, remount)
    assert.ok(await page.evaluate(() => game.race.training.done.has('carry')))
    await approach('hill')
    await screen('race')
    await said('Feel the climb!')
    await page.keyboard.down('w')
    await said('Look over the crest!')
    await snap('summit')
    await said('Let it roll!')
    await page.waitForFunction(() => game.race.training.done.has('hill'))
    await page.keyboard.up('w')
    await page.keyboard.down('s')
    await page.waitForFunction(() => !game.race.player.speed)
    await page.keyboard.up('s')
    await approach('double')
    await said('Take on the pair!')
    await page.keyboard.down('w')
    for (let i = 1; i <= 2; i++) {
      await said('Hop now!')
      await press(i === 1 ? 'Space' : 'j')
      await page.waitForFunction((i) => game.race.player.cleanHops >= i || !!game.race.player.crash, i)
      assert.equal(await page.evaluate(() => game.race.player.cleanHops), i)
    }
    await page.keyboard.up('w')
    assert.ok(await page.evaluate(() => game.race.training.done.has('double')))
    await approach('handup')
    await said('Come up to the tents.')
    await snap('tents')
    await page.keyboard.down('w')
    await page.waitForFunction(() => game.race.player.cans === 3)
    await page.keyboard.up('w')
    await snap('handup')
    await approach('boost')
    await said('Crack a Crossed Heart!')
    assert.match(await page.locator('#status').textContent(), /J\+K/)
    await checkKeys('JK')
    // The chug replaces the rack in the corner just above J and K.
    const corner = () =>
      page.evaluate(() => {
        const alpha = (x) => hud.c.getImageData((hud.W - x) * hud.pixel, (hud.H - 112 - 49) * hud.pixel, 1, 1).data[3]
        return [alpha(355) > 200, alpha(180) > 200, alpha(12) > 200]
      })
    assert.deepEqual(await corner(), [false, true, true])
    await page.keyboard.down('j')
    await press('k')
    await page.keyboard.up('j')
    await page.waitForFunction(() => game.race.training.done.has('boost') && game.race.player.cans === 1)
    assert.ok(
      await page.evaluate(
        () => !game.race.player.carry && !game.race.player.manualHop && !game.race.player.queuedHop,
      ),
    )
    for (const [hold, tapKey, stance] of [
      ['k', 'j', 'carry'],
      ['j', 'k', 'sprint'],
    ]) {
      await approach('boost')
      await page.waitForFunction(() => game.race.player.cans === 2 && !game.race.player.boost)
      await page.keyboard.down(hold)
      await page.waitForFunction((s) => game.race.player[s], stance)
      await said('Crack a Crossed Heart! Hold ' + hold.toUpperCase() + ' and tap ' + tapKey.toUpperCase())
      await press(tapKey)
      await page.waitForFunction(() => game.race.player.boost > 0)
      await said('See you at the fence!')
      await page.waitForFunction(() => game.feedback.drinkAge >= 0.5)
      assert.deepEqual(await corner(), [true, true, false])
      await snap('boost-' + stance)
      assert.ok(
        await page.evaluate((s) => {
          const p = game.race.player
          return p.cans === 1 && p[s] && !p.jump && !p.queuedHop && !p.queuedBoost
        }, stance),
      )
      await page.keyboard.up(hold)
      await page.waitForFunction(() => game.feedback.drinkAge === undefined)
      assert.deepEqual(await corner(), [false, true, true])
    }
    // Release the original key instead. The other key now controls the
    // next stance without another press, hop or drink.
    for (const [start, end, from, to] of [
      ['k', 'j', 'carry', 'sprint'],
      ['j', 'k', 'sprint', 'carry'],
    ]) {
      await approach('boost')
      await page.waitForFunction(() => game.race.player.cans === 2 && !game.race.player.boost)
      await page.keyboard.down(start)
      await page.waitForFunction((s) => game.race.player[s], from)
      await page.keyboard.down(end)
      await page.waitForFunction(() => game.feedback.drinkAge >= 0.24)
      // A boosted sprint can be too fast to lift. Brake before releasing
      // J so this checks the stance change at a safe dismount speed.
      if (to === 'carry') {
        await page.keyboard.down('s')
        await page.waitForFunction(() => game.race.player.speed < 13)
      }
      await page.keyboard.up(start)
      await page.waitForFunction((s) => game.race.player[s] && game.race.player.boost > 0, to)
      if (to === 'carry') await page.keyboard.up('s')
      await page.keyboard.up(end)
      await page.waitForFunction(() => !game.race.player.carry && !game.race.player.sprint)
      assert.ok(
        await page.evaluate(() => {
          const p = game.race.player
          return p.cans === 1 && !p.manualHop && !p.queuedHop && !p.queuedBoost
        }),
      )
    }
    await press('Escape')
    await screen('pause')
    await tap('title')
    await screen('title')
    assert.equal(await page.evaluate(() => JSON.stringify(game.profile)), initial)
    await press('j')
    await screen('opening')
    await press('j')
    await screen('riders')
    await press('t')
    await screen('stages')
    await press('k')
    await screen('race')
    assert.ok(await page.evaluate(() => !game.race.training && game.race.riders.length === 8))
    await page.close()
    console.log(
      'Desktop training, parked coach, planted carry, both hop calls, handups, J+K boost, clean return to racing passed.',
    )
  }

  for (const [w, h, name] of [
    [926, 428, 'wide'],
    [844, 390, 'landscape'],
  ]) {
    const { page, tap, approach, snap, screen, said } = await visit(
      w,
      h,
      name,
      name === 'wide' ? '?stage=training' : '',
    )
    const guided = async (...expected) => {
      assert.deepEqual(
        await page.locator('.touch-pad .guided').evaluateAll((nodes) => nodes.map((node) => node.dataset.control)),
        expected,
      )
      await page.waitForFunction(
        (cues) =>
          [...document.querySelectorAll('.touch-pad button')].every((button) => {
            const style = getComputedStyle(button)
            const lit = !cues.length || cues.includes(button.dataset.control)
            return style.pointerEvents === 'auto' && (lit ? style.opacity === '1' : Number(style.opacity) < 0.4)
          }),
        expected,
      )
    }
    if (name === 'landscape') {
      await tap('play')
      await tap('riders')
      await tap('pick', 1)
      await tap('startSeason')
      await screen('welcome')
      await tap('training')
    }
    await screen('race')
    await said('Take it for a spin!')
    assert.equal(await page.evaluate(() => game.introTraining), name === 'landscape')
    await checkTrainingHud(page, name === 'landscape')
    await guided('stick')
    assert.match(await page.locator('#status').textContent(), /Hold Pedal/)
    const checkControls = async () => {
      // Training has no clock. Only the regular race has the timer tap target.
      assert.ok(await page.evaluate(() => hud.hits.some((h) => h.action === 'pause') === !game.race.training))
      await page.goBack()
      await screen('pause')
      await page.waitForFunction(() => hud.hits.some((h) => h.action === 'resume'))
      await guided()
      const paused = await page.evaluate(() => ({
        training: !!game.race.training,
        rows: hud.hits.map((h) => h.action),
      }))
      assert.deepEqual(
        paused.rows,
        paused.training ? ['resume', 'help', 'title'] : ['resume', 'restart', 'help', 'title'],
      )
      await tap('help')
      await screen('controls')
      assert.ok(
        await page.evaluate(() => !hud.hits.some((h) => ['steering', 'motion', 'autoCamera'].includes(h.action))),
      )
      await tap('back')
      await tap('resume')
      await screen('race')
      await page.waitForFunction(() => !hud.hits.some((h) => h.action === 'steering'))
    }
    assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'steering')))
    const rack = page.locator('.touch-pad .rack')
    assert.ok(await rack.isVisible())
    assert.match(await rack.textContent(), /×2/)
    await snap('field')
    const brakeButton = page.locator('[data-control="brake"]')
    await brakeButton.waitFor({ state: 'visible' })
    await snap('point')
    // The count and the map are read-only. Neither tap interrupts riding.
    await page.touchscreen.tap(47, 26)
    await page.touchscreen.tap(w - 60, 36)
    assert.equal(await page.evaluate(() => game.screen), 'race')
    await brakeButton.waitFor({ state: 'visible' })
    await guided('stick')
    const bounds = await page.evaluate(() =>
      hud.hits.map((h) => [h.x * hud.unit, h.y * hud.unit, h.w * hud.unit, h.h * hud.unit]),
    )
    for (const [x, y, width, height] of bounds) {
      assert.ok(x >= 0 && y >= 0 && x + width <= w && y + height <= h)
      assert.ok(width >= 44 && height >= 44, JSON.stringify([x, y, width, height]))
    }
    await approach('hill')
    await said('Feel the climb!')
    await guided('stick')
    await snap('hill')
    const cdp = await page.context().newCDPSession(page)
    const button = async (key) =>
      page.locator('[data-control="' + key + '"]').evaluate((b) => {
        const r = b.getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      })
    const stick = await button('stick')
    const touch = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ ...p, id: i + 1 })) })
    const brake = await button('brake')
    // Aim up the ridge once. Keep the thumb still through the change in view.
    const upHill = { x: stick.x - 20, y: stick.y - 43 }
    await touch('touchStart', stick)
    await touch('touchMove', upHill)
    await said('Look over the crest!')
    await guided()
    await snap('summit')
    await said('Over the top!')
    await touch('touchStart', upHill, brake)
    await page.waitForFunction(() => !game.race.player.speed)
    assert.ok(await page.evaluate(() => !game.race.player.blocked && game.race.training.done.has('hill')))
    await touch('touchEnd')
    await approach('turns')
    await said('First bend goes right!')
    assert.match(await page.locator('#status').textContent(), /Hold Brake/)
    await snap('tape')
    await approach('steer')
    await said('Try a turn!')
    assert.match(await page.locator('#status').textContent(), /Point Pedal/)
    // Screen mode reserves down for steering, even at full deflection.
    const down = { x: stick.x, y: stick.y + 48 }
    await touch('touchStart', stick)
    await page.waitForFunction(() => game.race.player.speed > 6)
    await touch('touchMove', down)
    await page.waitForFunction(() => game.race.player.yaw > 0.45)
    assert.ok(await page.evaluate(() => !game.input.touch.brakeHeld))
    await snap('down')
    const right = { x: stick.x + 49, y: stick.y }
    await touch('touchMove', right)
    const rolling = await page.evaluate(() => game.race.player.speed)
    await touch('touchStart', right, brake)
    await page.waitForFunction(() => game.input.touch.brakeHeld && game.input.touch.steer < -0.1)
    await page.waitForFunction((speed) => game.race.player.speed < speed - 1, rolling)
    await touch('touchCancel')
    await page.waitForFunction(() => !game.input.touch.driving && !game.input.touch.brakeHeld)
    await page.waitForFunction(() => game.race.training.done.has('steer'))
    await approach('steer')
    await touch('touchStart', stick)
    await page.waitForFunction(() => game.race.player.speed > 5)
    await touch('touchEnd')
    // Let go of the stick while rolling. Only the tyres should turn.
    const wheels = () =>
      page.evaluate(() => {
        const { spin, freewheel } = game.race.player
        return { spin, phase: spin - freewheel }
      })
    const before = await wheels()
    await page.waitForFunction((spin) => game.race.player.spin > spin + 0.6, before.spin, { timeout: 1800 })
    assert.ok(Math.abs((await wheels()).phase - before.phase) < 1e-8)
    // Returning from global Controls keeps the current drill and checkmarks.
    await checkControls()
    await said('Try a turn!')
    assert.match(await page.locator('#status').textContent(), /Point Pedal/)
    await brakeButton.waitFor({ state: 'visible', timeout: 2000 })
    assert.ok(
      await page.evaluate(
        () =>
          !game.input.touch.driving &&
          !game.input.touch.brakeHeld &&
          game.race.training.nextDrill === 'steer' &&
          game.race.training.done.has('pedal'),
      ),
    )
    const base = await button('stick')
    await touch('touchStart', base)
    await page.waitForFunction(() => game.race.player.speed > 5 && game.input.touch.pedaling)
    assert.ok(await page.evaluate(() => !game.input.touch.brakeHeld && !game.input.touch.steer))
    await touch('touchStart', base, brake)
    await page.waitForFunction(() => game.input.touch.brakeHeld && game.race.player.speed === 0)
    await snap('foot-down')
    await touch('touchEnd')
    // A fresh drag starts as a pedal press. Turn back on foot, then
    // hold the same direction to ride off without tapping Carry.
    await touch('touchStart', base)
    await touch('touchMove', { x: base.x - 50, y: base.y })
    await page.waitForFunction(() => game.race.player.pivoting && game.race.player.onFoot === 1, null, {
      timeout: 2400,
    })
    assert.ok(await page.evaluate(() => game.race.player.speed === 0 && !game.input.touch.carry))
    await snap('pivot')
    await page.waitForFunction(() => !game.race.player.carry && game.race.player.speed > 3, null, { timeout: 3200 })
    assert.ok(await page.evaluate(() => Math.cos(game.race.player.yaw) < -0.7))
    await touch('touchEnd')
    await approach('carry')
    await said('Bike on your shoulder!')
    await guided('carry')
    await touch('touchStart', await button('carry'))
    await page.waitForFunction(() => game.race.player.hurdle && game.race.player.jump > 0.75)
    await touch('touchEnd')
    await page.waitForFunction(() => game.race.training.done.has('carry'))
    assert.ok(
      await page.evaluate(() => {
        const { player } = game.race
        return !player.carry && !player.jump && player.position > 8 && !player.manualHop && !player.cleanHops
      }),
    )
    await approach('sand')
    await said('Cross the sand pit.')
    await guided('carry', 'hop')
    await snap('sand')
    await touch('touchStart', base)
    await page.waitForFunction(() => game.race.player.surface === 'sand')
    await said('Loose sand!')
    await page.evaluate(() => {
      window.fallSounds = []
      const play = mixer.sound.bind(mixer)
      mixer.sound = (name, ...args) => {
        const r = game.race.player
        if (name === 'thud' || name === 'gasp' || name === 'slide') {
          fallSounds.push([name, r.sandFallTime - r.crash])
        }
        play(name, ...args)
      }
    })
    await touch('touchEnd')
    await said('You sank!')
    await page.waitForFunction(() => fallSounds.length)
    await snap('fall')
    await page.waitForFunction(() => !game.race.player.crash)
    const sounds = await page.evaluate(() => fallSounds)
    assert.deepEqual(
      sounds.map(([name]) => name),
      ['thud'],
    )
    // A render frame can include several physics ticks.
    assert.ok(sounds[0][1] >= 0.53 && sounds[0][1] < 0.7)
    // Recover where the rider fell. Walk out of the sand without losing progress.
    assert.equal(await page.evaluate(() => game.race.player.surface), 'sand')
    const completed = await page.evaluate(() => [...game.race.training.done])
    await touch('touchStart', await button('carry'))
    await page.waitForFunction(() => game.race.player.carry && game.race.player.surface === 'grass')
    await touch('touchEnd')
    assert.ok(await page.evaluate((ids) => ids.every((id) => game.race.training.done.has(id)), completed))
    assert.ok(await page.evaluate(() => !game.race.training.done.has('sand')))
    await approach('hop')
    await said('Get some air!')
    await guided('hop')
    assert.match(await page.locator('#status').textContent(), /Tap Hop/)
    const jump = await button('hop')
    await touch('touchStart', base)
    await page.waitForFunction(() => game.race.player.speed > 5)
    await touch('touchStart', base, jump)
    // CDP touchEnd lists the lifted finger. Keep pedaling while Hop comes up.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...jump, id: 2 }] })
    await page.waitForFunction(() => game.race.training.done.has('hop'))
    await touch('touchEnd')
    await approach('boost')
    await said('Crack a Crossed Heart!')
    await guided('hop')
    assert.equal(await page.locator('[data-control=hop].swipe-guide').count(), 1)
    assert.match(await page.locator('#status').textContent(), /Swipe up on Hop/)
    await touch('touchStart', jump)
    await touch('touchMove', { ...jump, y: jump.y - 100 })
    await touch('touchEnd')
    await page.waitForFunction(() => game.race.training.done.has('boost'))
    assert.match(await rack.textContent(), /×1/)
    await checkControls()
    await brakeButton.waitFor({ state: 'visible' })
    await page.evaluate(async () => {
      const { drills } = await import('/src/game/training.ts')
      for (const drill of drills) game.race.training.done.add(drill.id)
    })
    await said('Ride through the exit!')
    await guided()
    await snap('exit')
    assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'restart')))
    await page.goBack()
    await screen('pause')
    await tap('title')
    await screen('title')
    await tap('play')
    await tap('riders')
    // The direct link opened practice, so this is still the first Start Game.
    await screen('riders')
    assert.equal(await page.evaluate(() => game.firstPlay), name === 'wide')
    await tap('stages')
    await tap('confirmStage')
    await screen('race')
    await brakeButton.waitFor({ state: 'visible' })
    assert.ok(await page.evaluate(() => !game.race.training && !hud.hits.some((h) => h.action === 'steering')))
    await guided()
    await snap('race-screen')
    await checkControls()
    await brakeButton.waitFor({ state: 'visible', timeout: 2000 })
    await page.close()
    console.log(
      name,
      'touch training, contextual coaching, free riding, sand fall, recovery, thud, tap and swipe passed.',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
