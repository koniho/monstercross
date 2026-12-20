// Run with node scripts/stage-bench.ts. Formula and limitations in docs/stage-scores.md.
import { readFileSync } from 'node:fs'
import { Course } from '../src/game/course.ts'
import { stages } from '../src/game/stages.ts'
import { buy, cupSize, freshProfile, part, settle, type Profile } from '../src/game/profile.ts'
import { releaseWindow } from '../src/game/physics.ts'
import { Race } from '../src/game/race.ts'
import { carryTime, LAPS, STEP, neutral, packedSandGrip } from '../src/game/rider.ts'
import {
  raceTimeLimit,
  steer,
  brakeBeforeCarry,
  brakeForDescent,
  brakeForBoards,
  tapForBoard,
} from '../tests/steering.ts'

const seedList = [335, 2026, 777]
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const percentile = (a: number[], p: number) => a[Math.floor(a.length * p)]
const solo = ['middle', 'line'] as const

function signature(course: Course) {
  const count = { cobbles: 0, mud: 0, sand: 0, ice: 0, steep: 0 }
  let metres = 0
  for (let s = 0.5; s < course.length; s++) {
    const road = course.surface(s)
    if (road in count) count[road as keyof typeof count]++
    if (Math.abs(course.frame(s).slope) >= 0.18) count.steep++
    metres++
  }
  const [terrain, length] = Object.entries(count).sort((a, b) => b[1] - a[1])[0]
  return { terrain, share: length / metres }
}

// Aim a bike-length or two ahead. The optional lines allow replaying the same
// test on the original courses, where a missing marking means stay central.
function target(race: Race, here: number, line: boolean) {
  const { course } = race
  const s = course.local(here)
  if (course.runUpAt(s, 9, 2)) return line ? -1.8 : 1.8
  if (!line) return 0
  if (course.surface(s) === 'mud') return race.mud.best(s, race.player.side) ?? 0
  // Cut the inside of the bend on fresh sand. On subsequent laps the
  // riders can aim for any tyre tracks the field has actually left.
  if (course.surface(s) === 'sand') {
    const rut = race.mud.best(s, race.player.side)
    if (rut !== undefined) return rut
  }
  if (course.vegas && course.surface(s) === 'cobbles') return course.stripLine(s)
  if (course.surface(s) === 'ice') return course.snowLine?.(s) ?? 0
  if (course.launches?.some((at) => Math.abs(s - at) < 10)) return course.launchLine(s)
  if (Math.abs(course.camber(s)) > 0.04) return -course.lowSide * 1.85
  // Follow the inside of unmarked bends on the line trial. Stay within
  // two metres of centre and use only the same steering input as before.
  return Math.max(-2, Math.min(2, course.curvature(s, 6) * 20))
}

// Measure the rhythm independently of the score. A turn starts where the
// next ten metres first change heading by ~29 degrees. Group nearby inputs
// into one decision when a gate, turn and surface all arrive together.
function decisions(course: Course) {
  const marks = [...course.boards, ...course.launches, ...course.runUps.map((r) => r.foot)]
  let corner = 0,
    turn = 0
  for (let s = 1; s < course.length; s++) {
    const bend = course.curvature(s + 5, 5)
    const dir = Math.abs(bend) >= 0.05 ? Math.sign(bend) : 0
    if (dir && dir !== turn) {
      if (!corner) corner = s
      marks.push(s)
    }
    turn = dir
    const surface = course.surface(s)
    if (surface !== course.surface(s - 1) && ['sand', 'ice', 'mud', 'water'].includes(surface)) marks.push(s)
  }
  const distinct: number[] = []
  for (const at of marks.sort((a, b) => a - b)) if (at >= (distinct.at(-1) ?? -12) + 12) distinct.push(at)
  return { corner, marks: distinct }
}

function run(course: Course, mode: (typeof solo)[number] | 'race', seed = 335, clear = false, career?: Profile) {
  const profile = career ?? freshProfile()
  if (!career) profile.round = course.stage
  const race = new Race(course, profile, seed)
  if (clear) race.weather = 'Clear'
  const alone = mode !== 'race'
  const line = mode !== 'middle'
  const late = !alone && seed === seedList.at(-1)
  if (alone) race.riders.length = 1
  const r = race.player
  const keys = neutral()
  const speeds: number[] = []
  const hill = course.hill
  const times = { foot: 0, crest: 0, exit: 0, bankStart: 0, bankEnd: 0 }
  const { corner, marks } = decisions(course)
  const stamps: number[] = []
  let firstTurn = 0,
    impact = 0,
    recovery = 0
  let samples = 0,
    close = 0
  for (let k = 0; k < (raceTimeLimit(course) + 10) / STEP && race.phase !== 'done'; k++) {
    // Exclude all hand-ups from the paired trials, including lap refreshes.
    if (alone) for (const item of race.items) item.taken = 255
    if (k % Math.round(0.05 / STEP) === 0) {
      const s = course.local(r.position)
      const ahead = r.position + 4.4 + r.speed * 0.33
      const board = course.nextBoard(s, r.passedBoard)
      const skip = late && r.lap === 0 && board === course.boards[0]
      keys.pedal = race.phase !== 'ready' && (!late || race.time > 1)
      keys.brake = brakeForDescent(race) || (!skip && brakeForBoards(race))
      keys.steer = steer(race, target(race, ahead, line))
      // On fresh mud the fastest choice is to shoulder. A solo rider
      // leaves no tyre marks on foot. In a pack, use firm tracks instead.
      const bog = course.bogAt(s)
      const sand = course.surface(s) === 'sand'
      const rut = bog ? race.mud.best(s + 2, r.side) : undefined
      // Start lifting while crossing to the stairs. Waiting to enter the
      // left lane can put the front tyre on a riser halfway through the lift.
      const climb = course.runUpAt(s, Math.max(4.5, r.speed * (carryTime(r) + 0.12)))
      // On the steps release the bike on yellow, just as a player would.
      const release = r.mountQueued || releaseWindow(course, r)
      const runSand =
        sand && (r.carry || (r.sandGrip < packedSandGrip && (course.beach || (r.exhausted && r.sandTime > 1))))
      keys.carry =
        (!!climb && (line || climb.fullStairs || course.stairs(s, r.side)) && !release) ||
        (line && runSand && !release) ||
        (line && !!bog && s < bog.end - 2 && (r.carry || rut === undefined || race.mud.strength(s + 2, rut) < 0.5))
      keys.jump = !skip && tapForBoard(race)
      keys.sprint =
        (sand && !keys.carry && (board - s > 9 || board < s)) ||
        course.inBog(s) ||
        (r.lap === LAPS - 1 && s > course.length - 35)
      if (career && !keys.brake && !keys.carry && r.stamina > 0.36) keys.sprint = true
      keys.boost = !alone && r.cans > 0 && s > 54 && s < 67
      brakeBeforeCarry(race, keys)
      if (race.time > 2 && !r.finish) speeds.push(r.speed)
    } else keys.jump = false
    if (!alone && !r.finish && race.time > 2 && k % Math.round(0.25 / STEP) === 0) {
      const active = race.riders.filter((a) => !a.finish)
      for (const a of active) {
        ++samples
        if (active.some((b) => a !== b && Math.abs(a.position - b.position) <= 12)) ++close
      }
    }
    race.tick(keys)
    if (!r.lap && r.position > 0) {
      if (!firstTurn && r.position >= corner) firstTurn = race.time
      if (r.position >= marks[stamps.length]) stamps.push(race.time)
      if (late && r.boardHit && !impact) impact = race.time
      if (impact && !recovery && !r.crash && r.speed >= 10) recovery = race.time - impact
    }
    // Split the first lap at the surveyed valleys. Use the same line, gear
    // and controls as the scoring run, without adding any points for height.
    if (hill && mode === 'line' && !r.lap) {
      if (!times.foot && r.position >= hill.start) times.foot = race.time
      if (!times.crest && r.position >= hill.crest) times.crest = race.time
      if (!times.exit && r.position >= hill.end) times.exit = race.time
      if (!times.bankStart && r.position >= course.traverse.start) times.bankStart = race.time
      if (!times.bankEnd && r.position >= course.traverse.end) times.bankEnd = race.time
    }
  }
  if (race.phase !== 'done' || !r.finish) throw Error('Failed to complete ' + course.event.name)
  if (career) settle(career, race.results, r.cash, r.finish, Math.min(...r.splits))
  speeds.sort((a, b) => a - b)
  return {
    time: r.finish,
    splits: r.splits,
    firstTurn,
    intervals: stamps.slice(1).map((t, i) => t - stamps[i]),
    recovery,
    hill:
      hill && mode === 'line'
        ? {
            upMetres: hill.crest - hill.start,
            upSeconds: times.crest - times.foot,
            downMetres: hill.end - hill.crest,
            downSeconds: times.exit - times.crest,
            bankSeconds: times.bankEnd - times.bankStart,
          }
        : undefined,
    hops: r.cleanHops,
    p10: percentile(speeds, 0.1),
    p90: percentile(speeds, 0.9),
    rails: race.events.filter((e) => !e.rider && e.kind === 'rail').length,
    close,
    samples,
    place: race.place,
    times: race.riders.map((a) => a.finish),
  }
}

// Replay the same seeded Cups with and without purchases. Each result
// carries into the next round, including unlocks and the actual win rate.
// This is a balance report, independent of the level design score.
if (process.argv.includes('--cup')) {
  const courses = Array.from({ length: cupSize }, (_, stage) => new Course(false, stage))
  const upgrades = [part.fitness, part.wheels, part.drivetrain, part.skills]
  const attempts = 20
  for (const shop of [false, true]) {
    let races = 0,
      wins = 0,
      sweeps = 0,
      cups = 0,
      completed = 0,
      margin = 0
    const stageWins = courses.map(() => 0)
    for (let i = 0; i < attempts; i++) {
      const profile = freshProfile()
      for (const course of courses) {
        if (course.stage >= profile.unlocked) break
        const seed = 8351 + i * 271 + course.stage * 57
        const result = run(course, 'race', seed, false, profile)
        races++
        if (result.place === 1) stageWins[course.stage]++
        margin += Math.min(...result.times.slice(1)) - result.time
        if (shop && profile.round) buy(profile, upgrades[course.stage % upgrades.length])
      }
      wins += profile.wins
      cups += profile.cups
      if (profile.races === cupSize) completed++
      if (profile.wins === cupSize) sweeps++
    }
    console.log(shop ? 'One purchase per round' : 'Stock bike', {
      attempts,
      completed,
      cups,
      sweeps,
      races,
      wins,
      stageWins,
      meanLeadSeconds: +(margin / races).toFixed(2),
    })
  }
  process.exit(0)
}

function measure(stage: number, reverse: boolean) {
  const course = new Course(false, stage, reverse)
  const { terrain, share } = signature(course)
  const [middle, line] = solo.map((mode) => run(course, mode))
  const races = seedList.map((seed) => run(course, 'race', seed))
  return {
    name: course.event.name,
    timeLimit: raceTimeLimit(course),
    reverse,
    boards: course.boards.length,
    length: course.length,
    terrain,
    share,
    middle,
    line,
    races,
  }
}

function score(observed: ReturnType<typeof measure>) {
  const { length, share, middle, line, races } = observed
  const near = races.reduce((n, r) => n + r.close, 0) / races.reduce((n, r) => n + r.samples, 0)
  const gain = 1 - line.time / middle.time
  const swing = line.p90 - line.p10
  const flow = (length * LAPS) / line.time
  const hops = middle.hops + line.hops
  const perRace = (observed.boards ?? 2) * LAPS
  const points = [
    2.5 * clamp(share / 0.36),
    2.5 * clamp(gain / 0.08),
    1.5 * clamp(swing / 7.5),
    1.5 * clamp((flow - 9) / 6),
    clamp(hops / (2 * perRace)),
    clamp(near / 0.65),
  ]
  const raw = points.reduce((a, b) => a + b, 0)
  const valid =
    line.hops === perRace &&
    (length * LAPS) / middle.time >= 10 &&
    races.every((a) => a.times.length === 8 && a.times.every((t) => t > 0 && t < (observed.timeLimit ?? 140)))
  return { ...observed, near, gain, swing, flow, hops, points, raw, valid }
}

// Replay measured observations through the same scoring function without
// keeping a second copy of the old physics or course files in the project.
const baseline = process.argv.includes('--baseline')
const trials: ReturnType<typeof measure>[] = baseline
  ? JSON.parse(readFileSync(new URL('../docs/stage-before.json', import.meta.url), 'utf8')).trials
  : stages.flatMap((_, i) => [measure(i, false), measure(i, true)])
// Keep the pre-redesign calibration fixed if a future physics change affects County.
const base = 6.946135606984913
const results = trials.map(score).map((r) => ({
  ...r,
  score: r.raw <= base ? (6 * r.raw) / base : 6 + (4 * (r.raw - base)) / (10 - base),
}))
if (process.argv.includes('--json')) console.log(JSON.stringify({ seeds: seedList, results }))
else if (process.argv.includes('--pace') && !baseline) {
  console.log(
    'Stock Trackstand / eight riders / seed 335, seconds. Recovery from a missed plank to 10 m/s on seed 777.',
  )
  // Repeat with identical weather to separate the layout from rain and
  // wind. Only the original races in each venue's weather count for score.
  for (const clear of [true, false]) {
    console.log(clear ? 'Clear weather at all venues' : 'Normal course weather')
    console.log('Course               Start lap  Flying  Bell lap  First turn   Median gap   Max gap   Recovery')
    for (const [i, r] of results.entries()) {
      const course = new Course(false, Math.floor(i / 2), r.reverse)
      const lap = clear ? run(course, 'race', seedList[0], true) : r.races[0]
      const missed = clear ? run(course, 'race', seedList[2], true) : r.races[2]
      const gaps = lap.intervals.slice().sort((a, b) => a - b)
      const mid = Math.floor(gaps.length / 2)
      const median = (gaps[mid] + gaps[gaps.length - 1 - mid]) / 2
      const row = [...lap.splits, lap.firstTurn, median, Math.max(...gaps), missed.recovery]
      console.log((r.name + (r.reverse ? ' R' : ' F')).padEnd(21), ...row.map((t) => t.toFixed(2).padStart(9)))
    }
  }
} else {
  const f = (x: number) => x.toFixed(2)
  const pct = (x: number) => (100 * x).toFixed(1) + '%'
  console.log(
    '| Course | Feature | Middle s | Line s | Saved | Swing | Flow | Hops | Pack | Last s | Raw | /10 | Gates |',
  )
  console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
  for (const r of results)
    console.log(
      '| ' +
        [
          r.name + (r.reverse ? ' R' : ' F'),
          r.terrain + ' ' + pct(r.share),
          f(r.middle.time),
          f(r.line.time),
          pct(r.gain),
          f(r.swing),
          f(r.flow),
          r.hops,
          pct(r.near),
          f(Math.max(...r.races.flatMap((a) => a.times))),
          f(r.raw),
          f(r.score),
          r.valid ? 'pass' : 'fail',
        ].join(' | ') +
        ' |',
    )
}
if (!baseline && results.slice(2).some((r) => !r.valid || r.score < 8)) process.exitCode = 1
