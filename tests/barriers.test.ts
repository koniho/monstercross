import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { boardGap, boardLift, upcomingGap } from '../src/game/barriers.ts'
import { Course } from '../src/game/course.ts'
import { signed, TAU } from '../src/game/math.ts'
import { freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import { brakeForBoards, steer, tapForBoard } from './steering.ts'

const pedal = { ...neutral(), pedal: true }

function solo(course: Course, position: number, speed: number, skills = 0) {
  const p = freshProfile()
  p.levels[part.skills] = skills
  const race = new Race(course, p, 987)
  race.phase = 'running'
  race.riders.length = 1
  Object.assign(race.player, { launched: true, position, speed, side: 0, boost: speed > 30 ? 1 : 0 })
  return race
}

test('The tread stops at the near edge, including at sprint speed, then rolls over the plank once', () => {
  const c = new Course()
  const board = c.boards[0]
  for (const speed of [8, 17, 33]) {
    const race = solo(c, board - 2.55, speed)
    const r = race.player
    while (r.position < board && !r.boardHit) {
      assert.ok(upcomingGap(c, r) > 0)
      race.tick(pedal)
    }
    assert.ok(Math.abs(board - r.position - 2.078) < 0.015)
    assert.equal(!!r.crash, speed > 11)
    assert.ok(Math.abs(upcomingGap(c, r) - (c.boards[1] - board)) < 0.03)
    const at = r.position
    let liftedFront = false,
      liftedRear = false
    for (let i = 0; i < 270 && r.position < board + 3; i++) {
      race.tick(pedal)
      const lift = boardLift(c, r)
      if (r.crash) {
        assert.ok(Math.abs(r.position - at) < 0.001)
        assert.equal(lift, undefined)
      }
      if (lift?.angle && lift.angle > 0.31) liftedFront = true
      if (lift?.angle && lift.angle < -0.31) {
        assert.ok(liftedFront)
        liftedRear = true
      }
    }
    assert.ok(r.position >= board + 3)
    assert.ok(liftedRear)
    assert.equal(boardLift(c, r), undefined)
    assert.equal(r.cleanHops, 0)
    assert.equal(race.events.filter((e) => e.kind === 'plank').length, 1)
    assert.equal(race.events.filter((e) => e.kind === (speed > 11 ? 'crash' : 'bump')).length, 1)
  }
})

test('Oblique approaches on either side of each plank meet the same face on every route', () => {
  for (const stage of stages.keys())
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      for (const board of c.boards)
        for (const side of [-3, 3])
          for (const angle of [-0.48, 0.48]) {
            const race = solo(c, board - 3.8, 33)
            const r = race.player
            Object.assign(r, { side: side - 2 * angle, yaw: angle })
            for (let tick = 0; tick < 20 && !r.crash; tick++) race.tick(pedal)
            assert.ok(r.crash && r.boardHit && r.passedBoard === board)
            assert.ok(Math.abs(boardGap(c, r, board)) < 0.002)
          }
    }
})

test('Carried jumps keep their takeoff velocity in world space on every route', () => {
  const run = { ...pedal, carry: true }
  for (const stage of stages.keys())
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      for (const board of c.boards)
        for (const side of [-1.7, 0, 1.7])
          for (const speed of [7, 10.5, 16, 22, 30]) {
            const race = solo(c, board - 6.65, speed)
            const r = race.player
            Object.assign(r, { side, carry: true, onFoot: 1, slip: side })
            for (let i = 0; i < 140 && !r.hurdle; i++) race.tick({ ...run, steer: steer(race, side) })
            assert.ok(r.hurdle && r.passedBoard === board)
            const start = c.frame(r.position, r.side)
            const { travelYaw, speed: pace } = r
            for (let tick = 1; r.hurdle; tick++) {
              assert.ok(tick < 82)
              race.tick({ ...run, steer: side ? Math.sign(side) : 0, brake: side < 0, boost: side > 0 && tick === 2 })
              const f = c.frame(r.position, r.side)
              const distance = tick * STEP * pace
              assert.ok(Math.abs(f.x - start.x - distance * Math.cos(travelYaw)) < 1e-5)
              assert.ok(Math.abs(f.z - start.z - distance * Math.sin(travelYaw)) < 1e-5)
            }
            assert.ok(r.position > board && r.stride && r.landing && !r.skid)
          }
    }
})

test('A last instant lift, a short mud hop and a free hop each have one launch and one touchdown', () => {
  const c = new Course()
  for (const at of [c.boards.at(-1)! - 2.14, c.bog.start + 1, 17]) {
    const race = solo(c, at, 15)
    race.tick({ ...pedal, jump: true })
    assert.ok(race.player.manualHop && !race.player.crash)
    for (let i = 0; i < 98; i++) race.tick(pedal)
    const cues = race.events
      .filter((e) => ['hop', 'land', 'plank', 'clean', 'crash'].includes(e.kind))
      .map((e) => e.kind)
    assert.deepEqual(cues, at === c.boards.at(-1)! - 2.14 ? ['hop', 'land', 'clean'] : ['hop', 'land'])
  }
})

// Hold the actual speed at takeoff constant across different approaches.
// A long run-in on Frostbite scrubs speed in the bend before the planks.
function attempt(c: Course, mode: 'sprint' | 'brake' | 'carry', lead: number, skills = 0) {
  const first = c.boards[0],
    last = c.boards.at(-1)!
  const sprint = mode === 'sprint'
  const speed = sprint ? 19.65 : mode === 'brake' ? 21 : 26
  const race = solo(c, first - (sprint ? speed * lead : 19), speed, skills)
  const r = race.player
  if (sprint) {
    const entry = c.frame(r.position),
      aim = c.frame(first + 4.5)
    const yaw = Math.atan2(aim.z - entry.z, aim.x - entry.x) - entry.yaw
    r.yaw = signed(yaw, TAU)
  }
  let presses = 0
  for (let step = 0; step < 600 && r.position < last + 12 && !r.crash && !r.boardHit; step++) {
    const carry = mode === 'carry' && r.position > first - 7.5 && r.position < last + 1.6
    const jump =
      mode !== 'carry' && tapForBoard(race) && (!!r.passedBoard || sprint || first - r.position < r.speed * lead)
    if (jump) presses++
    race.tick({ ...pedal, steer: steer(race), sprint, brake: mode === 'brake' && brakeForBoards(race), jump, carry })
  }
  return { r, presses, events: race.events, clear: r.position >= last + 11 && !r.boardHit && !r.crash }
}

test('Full-speed hops usually catch plank two. Braking or carrying clears each set in either direction', () => {
  const times = [0.26, 0.29, 0.32, 0.35, 0.38, 0.41, 0.43]
  let sprints = 0,
    controlled = 0,
    total = 0
  for (const stage of stages.keys())
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      assert.equal(c.boards.length, c.vegas ? 3 : 2)
      for (const [i, board] of c.boards.entries())
        if (i) {
          const gap = board - c.boards[i - 1]
          assert.ok(gap >= 9 && gap <= 10)
        }
      const tag = c.event.name + (reverse ? ' reverse' : '')
      let second = 0,
        clean = 0
      for (const time of times) {
        const hot = attempt(c, 'sprint', time)
        assert.ok(hot.events.some((e) => e.kind === 'hop'))
        if (hot.r.crash && hot.r.boardHit && hot.r.passedBoard === c.boards[1]) {
          second++
          assert.ok(Math.abs(boardGap(c, hot.r, c.boards[1])) < 0.002)
        }
        if (c.vegas) assert.equal(hot.r.cash, 0)
        const slow = attempt(c, 'brake', time)
        if (slow.clear) {
          clean++
          assert.equal(slow.presses, c.boards.length)
          assert.equal(slow.r.cleanHops, c.boards.length)
          if (c.vegas) assert.equal(slow.r.cash, 77)
          assert.equal(slow.events.filter((e) => e.kind === 'clean' && e.value === 77).length, Number(c.vegas))
        }
      }
      assert.ok(second >= 5, tag + ' sprint hits on plank two: ' + second)
      assert.ok(clean >= 6, tag + ' clean sets after braking: ' + clean)
      const run = attempt(c, 'carry', 0)
      assert.ok(run.clear && run.r.passedBoard === c.boards.at(-1), tag)
      if (c.vegas) assert.equal(run.r.cash, 0)
      assert.equal(run.r.cleanHops, 0)
      assert.ok(!run.events.some((e) => ['hop', 'plank', 'crash', 'skid', 'clean'].includes(e.kind)))
      assert.deepEqual(
        run.events.filter((e) => e.kind === 'hurdle' || e.kind === 'land').map((e) => e.kind),
        c.boards.flatMap(() => ['hurdle', 'land']),
        tag,
      )
      sprints += second
      controlled += clean
      total += times.length
    }
  console.log('Plank two sprint crashes', sprints, '/', total, 'clean sets under braking', controlled, '/', total)
})

test('Max Skills helps with a close pair but still needs braking and one deliberate tap per plank', () => {
  let crashes = 0,
    controlled = 0,
    total = 0
  for (const stage of stages.keys()) {
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      for (const time of [0.26, 0.29, 0.32, 0.35, 0.38, 0.41, 0.43]) {
        const hot = attempt(c, 'sprint', time, 5)
        if (hot.r.crash && hot.r.boardHit && hot.r.passedBoard === c.boards[1]) crashes++
        const slow = attempt(c, 'brake', time, 5)
        if (slow.clear) {
          controlled++
          assert.equal(slow.presses, c.boards.length)
          assert.equal(slow.r.cleanHops, c.boards.length)
        }
        total++
      }
    }
  }
  assert.ok(crashes > total / 2 && crashes < total * 0.9)
  assert.ok(controlled >= total * 0.95)
})

test('Vegas has the same physical planks, fast strip and dirt chute from either end', () => {
  const f = new Course(false, 7),
    r = new Course(false, 7, true)
  assert.equal(f.event.weather, 'Night')
  assert.equal(f.event.region, 'Las Vegas')
  assert.equal(f.boards.length, 3)
  assert.ok(f.hill && f.frame(f.hill.crest).y > 14)
  assert.ok(f.segments.some((s) => s.surface === 'mud'))
  for (const [i, b] of f.boards.entries()) {
    const back = r.boards[2 - i]
    assert.ok(Math.abs(b + back - f.length) < 0.01)
    const a = f.frame(b),
      z = r.frame(back)
    assert.ok(Math.hypot(a.x - z.x, a.z - z.z) < 0.03)
  }
  for (let s = 0; s < f.length; s += 0.5) {
    const side = f.stripLine(s)
    assert.ok(Math.abs(side) + 1.43 < f.width(s))
    assert.equal(f.asphalt(s, side), Number(f.surface(s) === 'cobbles'))
    assert.equal(f.asphalt(s, -side), 0)
    assert.equal(f.asphalt(s, side), r.asphalt(r.length - s, -side))
  }
})
