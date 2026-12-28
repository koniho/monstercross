import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { boardGap, boardLift, upcomingGap } from '../src/game/barriers.ts'
import { Course } from '../src/game/course.ts'
import { planks, TrainingField } from '../src/game/field.ts'
import { signed, TAU } from '../src/game/math.ts'
import { unsafeCarry } from '../src/game/physics.ts'
import { freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { barContact, barImpact, neutral, STEP } from '../src/game/rider.ts'
import { tumblePose } from '../src/view/tumble.ts'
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

test('A late lift hits the plank like riding. Completing it before contact clears the plank', () => {
  const course = new Course()
  const at = course.boards[0]
  for (const skills of [0, 5]) {
    for (const lead of [2.55, 5.75, 10]) {
      const race = solo(course, at - lead, 15, skills)
      const r = race.player
      for (let i = 0; i < 120 && !r.hurdle && !r.boardHit; i++) race.tick({ ...pedal, carry: true })
      const late = lead < 3 || (!skills && lead < 6)
      assert.equal(!!r.crash, late, `lead ${lead}, Skills ${skills}`)
      assert.equal(!!r.hurdle, !late)
      if (late) {
        assert.ok(r.boardHit && !r.carry && !r.jump && !r.onFoot)
        assert.ok(Math.abs(boardGap(course, r, at)) < 0.001)
      } else assert.equal(r.onFoot, 1)
    }
  }
})

test('Impact speed scales throw and recovery through sprint speed. A slow bump stays upright.', () => {
  const c = new Course()
  for (const wheels of [0, 5]) {
    let previous = 0
    let lastReach = 0
    for (const speed of [7, 11.5, 15, 17, 20, 32]) {
      const race = solo(c, c.boards[0] - 2.3, speed)
      race.levels[part.wheels] = wheels
      const r = race.player
      // Coast the last few centimetres so acceleration upgrades cannot
      // change the impact speed between the two runs.
      for (let i = 0; i < 10 && !r.boardHit; i++) race.tick(neutral())
      assert.ok(r.boardHit)
      const impact = race.events.find((e) => e.kind === 'plank')!.value
      const severity = barImpact(impact)
      const baseline = 0.76 * 1.3
      const duration = impact > 11 ? baseline * (1 + 1.5 * severity) : 0
      assert.equal(r.crash, duration)
      assert.equal(r.overBars, duration)
      assert.equal(r.stamina, duration ? 0 : 1)
      assert.equal(r.exhausted, !!duration)
      assert.equal(race.events.filter((e) => e.kind === 'crash').length, 0)
      if (!duration) continue
      if (speed < 12) assert.equal(duration, baseline)
      if (speed >= 20) assert.equal(duration, baseline * 2.5)
      if (speed <= 20) assert.ok(duration > previous)
      previous = duration
      let reach = 0
      let ticks = 0
      while (r.crash && ticks < 360) {
        reach = Math.max(reach, tumblePose(r)!.x)
        assert.equal(r.stamina, 0)
        assert.deepEqual(r.staminaAtFall, { value: 1, duration })
        race.tick({ ...pedal, sprint: true })
        assert.ok(!r.sprint)
        ++ticks
        const impacts = race.events.filter((e) => e.kind === 'crash').length
        assert.equal(impacts, ticks * STEP < barContact(duration) ? 0 : 1)
      }
      assert.equal(ticks, Math.ceil(duration / STEP))
      assert.ok(reach >= lastReach && reach <= 9.241)
      if (speed < 12) assert.ok(reach < 4.2)
      if (speed === 32) assert.ok(Math.abs(reach - 9.24) < 0.001)
      lastReach = reach
      assert.equal(r.barThrow, 0)
      assert.equal(r.barImpact, 0)
      assert.equal(r.overBars, 0)
      assert.equal(r.staminaAtFall, undefined)
      assert.ok(r.stamina > 0 && r.stamina < 0.01 && r.exhausted)
    }
  }
})

test('Braking, pedalling and sprinting into the same plank produce distinct throws even with full upgrades', () => {
  for (const course of [new TrainingField(), new Course(false, 2)]) {
    const board = course.field ? planks[0].x : course.boards[0]
    for (const level of [0, 5]) {
      const throws = ['brake', 'pedal', 'sprint'].map((mode) => {
        const race = solo(course, board - 32, 13, level)
        race.levels.fill(level)
        const r = race.player
        for (let tick = 0; tick < 480 && !r.boardHit; tick++) {
          race.tick({
            ...pedal,
            steer: course.field ? 0 : steer(race),
            sprint: mode === 'sprint',
            brake: mode === 'brake' && r.position > board - 4 && r.speed > 11.9,
          })
        }
        assert.ok(r.overBars)
        let peak = 0
        for (let tick = 0; tick < 360 && r.crash; tick++) {
          peak = Math.max(peak, tumblePose(r)!.x)
          race.tick(neutral())
        }
        assert.equal(r.crash, 0)
        return peak
      })
      const [braked, normal, sprint] = throws
      assert.ok(braked < normal - 0.25 && normal < 5 && sprint > 1.7 * normal, throws.join(', '))
    }
  }
})

test('Rivals shoulder before a congested set, stay on foot if the line opens and remount after the last plank', () => {
  for (const stage of [0, 7]) {
    for (const reverse of [false, true]) {
      const course = new Course(false, stage, reverse)
      const [first] = course.boards
      for (const traffic of ['open', 'behind', 'crowded', 'fallen']) {
        const race = new Race(course, freshProfile(), 987)
        race.phase = 'running'
        race.riders.length = 4
        const r = race.riders[1]
        const run = traffic === 'crowded' || traffic === 'fallen'
        for (const other of race.riders) {
          const lead = other === r ? 0 : traffic === 'behind' ? -2.5 : 2
          Object.assign(other, {
            launched: true,
            position: first - 10 + lead,
            speed: 14,
            side: (other.id - 1) * 2,
          })
        }
        if (traffic === 'fallen') Object.assign(race.player, { crash: 1, speed: 0, side: 0 })
        if (traffic === 'open' || traffic === 'fallen') race.riders.length = 2
        race.tick(pedal)
        assert.equal(r.carry, run, traffic)
        if (!run) continue
        // Open the lane immediately after the decision. No mid-set remount.
        for (const other of race.riders) if (other !== r) other.position = first - 45
        const cleared = new Set<number>()
        for (let tick = 0; tick < 720 && r.position < course.boards.at(-1)! + 8; tick++) {
          race.tick(pedal)
          if (r.hurdle) cleared.add(r.passedBoard)
          assert.ok(!r.boardHit && !r.crash)
        }
        assert.deepEqual([...cleared], course.boards)
        assert.ok(!r.carry && !r.hurdle)
      }
    }
  }
})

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
    const recoveryTicks = Math.ceil(r.crash / STEP)
    for (let i = 0; i < recoveryTicks + 150 && r.position < board + 3; i++) {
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
    // On ice, braking from 26 m/s can take more than the first nine metres.
    const carry = mode === 'carry' && r.position > first - 10 && r.position < last + 1.6 && !unsafeCarry(race, r)
    const jump =
      mode !== 'carry' && tapForBoard(race) && (!!r.passedBoard || sprint || first - r.position < r.speed * lead)
    if (jump) presses++
    // Keep the wheels afloat on a fresh dune. Ease off to set up the two hops.
    const dig = mode === 'brake' && c.surface(r.position) === 'sand' && (r.position < first - 9 || r.position > last)
    race.tick({
      ...pedal,
      steer: steer(race),
      sprint: sprint || dig,
      brake: mode === 'carry' ? r.speed > 15 && !r.carry : mode === 'brake' && brakeForBoards(race),
      jump,
      carry,
    })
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
