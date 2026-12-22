// Browser-only driver. Ride the full circuit using keyboard events, with
// the seven AI riders, normal camera and race clock. Each lap takes a
// different approach to the beach. The matched solo trial in
// scripts/montrose-bench.ts isolates the cost of each choice.
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { afterSeason } from './finished-season.ts'

await mkdir('playtest', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5197, hmr: false, watch: null },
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const wait = (screen) => page.waitForFunction((s) => window.game?.screen === s, screen, { timeout: 10000 })
  const key = (code) => page.keyboard.press(code)
  const snap = (label) => page.screenshot({ path: 'playtest/pc-montrose-' + label + '.jpg', quality: 92 })
  const reverse = process.argv.includes('--reverse')
  await page.goto(server.resolvedUrls.local[0])
  await wait('title')
  if (reverse) await page.evaluate((book) => (game.profile.seasons = book), afterSeason().seasons)
  await page.evaluate(() => {
    game.profile.unlocked = 9
  })
  await key('Tab')
  await wait('riders')
  await key('t')
  await wait('stages')
  await key('ArrowDown')
  assert.equal(await page.evaluate(() => game.pickedStage), 4)
  await key('ArrowDown')
  assert.equal(await page.evaluate(() => game.pickedStage), 0)
  await key('ArrowLeft')
  assert.equal(await page.evaluate(() => game.pickedStage), -1)
  await key('ArrowDown')
  if (reverse) await key('Tab')
  await page.waitForTimeout(150)
  await snap('selector')
  assert.equal(await page.evaluate(() => game.pickedStage), 6)
  await key('j')
  await wait('race')
  assert.deepEqual(
    await page.evaluate(() => [game.single, game.race.course.reverse, game.race.riders.length, game.race.phase]),
    [6, reverse, 8, 'ready'],
  )
  await page.evaluate(async () => {
    const { steer, brakeForBoards, tapForBoard } = await import('/tests/steering.ts')
    const race = game.race,
      r = race.player,
      course = race.course
    const { start, end } = course.beach
    if (race.mud.depth.some(Boolean)) throw Error('Sand should start untouched')
    const pressed = new Set()
    const hold = (code, on) => {
      if (pressed.has(code) === on) return
      if (on) pressed.add(code)
      else pressed.delete(code)
      window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }))
    }
    const info = (window.trial = { samples: [], events: [], snap: '', frames: 0 })
    const cue = game.onCue
    game.onCue = (e) => {
      if (!e.rider) info.events.push(e.kind)
      cue(e)
    }
    const snap = (name) => {
      info.snap = name
    }
    let running = false,
      pressedFor = 0,
      tapTicks = 0
    function drive() {
      if (game.screen !== 'race' || r.finish) {
        for (const code of pressed) hold(code, false)
        return
      }
      if (race.phase === 'running') {
        info.frames++
        const s = course.local(r.position)
        const ahead = s + 4.4 + 0.33 * r.speed
        const approach = s > start - 10 && s < start - 1
        // Break trail, then practise a full dismount the next lap. On
        // lap three follow whatever tracks the pack actually carved.
        const brake = r.lap === 1 && approach && r.speed > 6.1
        const crossing = s >= start && s < end
        if (!crossing) running = false
        else if (r.lap === 1 || (r.exhausted && r.sandTime > 0.7) || r.sandFallTime) running = true
        const carry = course.stairs(s, r.side) || running
        const sprint =
          r.lap !== 1 && !carry && s > start - 5 && s < end && (r.lap === 0 || r.sandGrip < 0.55 || r.stamina > 0.5)
        const aim =
          r.lap === 2 && ahead > start - 6 && ahead < end + 3
            ? (race.mud.best(Math.max(start + 1, Math.min(ahead, end - 1)), r.side) ?? 0)
            : course.camber(ahead)
              ? -course.lowSide * 1.9
              : 0
        const dx = steer(race, aim)
        hold('KeyW', true)
        hold('ArrowRight', dx > 0.13)
        hold('ArrowLeft', dx < -0.13)
        hold('KeyS', brake || brakeForBoards(race))
        const next = course.nextBoard(s, r.passedBoard)
        if (next !== pressedFor && tapForBoard(race)) {
          pressedFor = next
          tapTicks = 5
        }
        hold('KeyJ', sprint || tapTicks > 0)
        hold('KeyK', carry)
        if (tapTicks) tapTicks--
        if (s < course.boards[0] - 30) pressedFor = 0
        if (r.position > 0) {
          const trial = (info.samples[r.lap] ??= { lap: r.lap + 1, packed: 0, sprint: false, sank: false })
          if (crossing) {
            trial.packed = Math.max(trial.packed, r.sandGrip)
            trial.sprint ||= r.sprint
            trial.sank ||= !!r.sandFallTime
          }
          if (s >= start - 2 && !trial.at) trial.at = race.time
          if (s >= start && !trial.entry) {
            trial.entry = r.speed
          }
          if (s > (start + end) / 2 && s < end - 1 && !trial.choice) {
            trial.choice = r.carry ? 'run' : 'ride'
            trial.midSpeed = r.speed
          }
          if (s >= end && !trial.exit) trial.exit = race.time - trial.at
          if (s >= end + 6 && !trial.through) {
            trial.through = race.time - trial.at
            trial.mounted = !r.carry && !r.onFoot
          }
          if (!r.lap) {
            if (s < 12) snap('start')
            if (s > course.hill.crest - 5 && s < course.hill.crest + 4) snap('hill')
            if (s > start - 20 && s < start - 9) snap('approach')
          }
          if (s >= start + 24 && s < end - 6) snap(['fresh', 'run', 'rut'][r.lap])
          if (r.lap === 1 && s >= end - 3 && s < end + 3) snap('exit')
        }
      }
      requestAnimationFrame(drive)
    }
    drive()
  })
  const seen = new Set()
  const until = Date.now() + 160000
  while (Date.now() < until) {
    const { tag, screen } = await page.evaluate(() => ({ tag: trial.snap, screen: game.screen }))
    if (screen === 'podium') break
    if (tag && !seen.has(tag)) {
      seen.add(tag)
      await snap((reverse ? 'r-' : 'f-') + tag)
    }
    await page.waitForTimeout(120)
  }
  await wait('podium')
  await snap(reverse ? 'r-finish' : 'f-finish')
  const result = await page.evaluate(() => ({
    ...trial,
    lap: game.race.player.lap,
    splits: game.race.player.splits,
    results: game.race.results,
    finish: game.race.riders.map((r) => r.finish),
    single: game.result.single,
    round: game.profile.round,
    saved: game.profile.records[12 + Number(game.race.course.reverse)],
    hops: game.race.player.cleanHops,
    events: trial.events.filter((e) =>
      ['go', 'lap', 'last', 'finish', 'carry', 'mount', 'rail', 'crash'].includes(e),
    ),
  }))
  console.log(JSON.stringify(result, null, 2))
  assert.deepEqual(errors, [])
  assert.equal(result.lap, 3)
  assert.ok(result.single && result.round === 0)
  assert.equal(result.saved.race, result.finish[0])
  assert.equal(result.saved.lap, Math.min(...result.splits))
  assert.equal(new Set(result.results).size, 8)
  assert.ok(result.finish.every((t) => t > 0 && t < 140))
  assert.deepEqual(
    result.events.filter((e) => ['go', 'lap', 'last', 'finish'].includes(e)),
    ['go', 'lap', 'last', 'finish'],
  )
  const [fresh, run, rut] = result.samples
  assert.ok(result.samples.every((v) => v.mounted && v.through > 0))
  assert.ok(fresh.sprint && fresh.entry >= 13)
  assert.equal(run.choice, 'run')
  assert.ok(!run.sprint && !run.sank && run.entry < 11)
  assert.ok(rut.packed >= 0.55 && rut.sprint)
  assert.ok(run.midSpeed > 9 && run.midSpeed < 11)
  assert.ok(rut.choice === 'ride' && rut.midSpeed > run.midSpeed && rut.through < run.through)
  assert.ok(result.hops >= 4)
  await page.waitForFunction(() => game.screen === 'stages' && game.elapsed > 0, undefined, { timeout: 12500 })
  assert.deepEqual(await page.evaluate(() => [game.pickedStage, game.reversed]), [6, reverse])
  for (let i = 0; i < 3; i++) await key('ArrowLeft')
  assert.equal(await page.evaluate(() => game.pickedStage), 8)
  await key('j')
  await wait('shop')
  await key('Enter')
  await wait('race')
  const restart = await page.evaluate(() => [game.race.course.stage, game.race.course.reverse, game.profile.round])
  assert.deepEqual(restart, [8, reverse, 0])
  assert.deepEqual(errors, [])
  console.log('Continued to Hoogerheide', reverse ? 'in reverse' : 'forward')
} finally {
  await browser?.close()
  await server.close()
}
