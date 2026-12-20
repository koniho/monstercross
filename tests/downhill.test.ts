import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { TouchControls } from '../src/touch.ts'
import { brakeForDescent, steer } from './steering.ts'

const routes = [1, 5].flatMap((stage) => [new Course(false, stage), new Course(false, stage, true)])

test('Both faces of each mountain have linked turns, open inside rails and a readable tape gap', () => {
  for (const c of routes) {
    const { crest, end } = c.mountain!
    let previous = 0,
      changes = 0
    for (let s = crest; s < end; s += 0.2) {
      const k = c.curvature(s, 5)
      if (Math.abs(k) > 0.05 && Math.sign(k) !== previous) {
        changes++
        previous = Math.sign(k)
      }
      assert.ok(1 - Math.abs(c.curvature(s, 0.1)) * c.width(s) > 0.15, c.event.name + ' inside rail at ' + s)
      assert.ok(c.width(s) >= 3.7)
    }
    assert.ok(changes >= 3)
  }
})

// Same stock bike, entry speed and steering policy. Only the brake differs.
// Sample the keyboard at 20 Hz, holding the keys between decisions. The
// second driver steers with the touch stick and holds Brake in a turn.
function descent(course: Course, brake: boolean, mobile: boolean) {
  const race = new Race(course, freshProfile(), 335),
    r = race.player
  const { crest, end } = course.mountain!
  race.riders.length = 1
  race.phase = 'running'
  Object.assign(r, { launched: true, speed: 21, position: crest, side: 0 })
  const stick = new TouchControls()
  let keys = neutral()
  let slow = 0,
    slowest = Infinity,
    scrub = 0
  for (let i = 0; i < 12 / STEP && r.position < end; i++) {
    if (i % (mobile ? 2 : 6) === 0) {
      // Compensate for the sideways drift over the steering lookahead.
      const turn = steer(race, -r.slide * 0.6)
      const slowDown = brake && brakeForDescent(race)
      keys = neutral()
      if (mobile) {
        const amount = Math.sqrt(Math.abs(turn))
        stick.drag(Math.sign(turn) * (0.18 + 0.82 * amount), -1)
        stick.brakeHeld = slowDown
        stick.apply(keys, STEP)
      } else {
        keys.steer = Math.abs(turn) > 0.22 ? Math.sign(turn) : 0
        keys.pedal = true
        keys.brake = slowDown
      }
    }
    if (keys.brake) slow += STEP
    race.time += STEP
    ride(race, r, keys)
    scrub = Math.max(r.scrub, scrub)
    slowest = Math.min(slowest, r.speed)
    assert.ok(!r.crash)
  }
  assert.ok(r.position >= end)
  return { time: race.time, hits: race.events.filter((e) => e.kind === 'rail').length, slowest, slow, scrub }
}
for (const course of routes) {
  const label = course.event.name + (course.reverse ? ' reverse' : ' forward')
  test(label + ' rewards braking before the apex while an overcooked corner remains rideable', () => {
    for (const mobile of [false, true]) {
      const hot = descent(course, false, mobile)
      const clean = descent(course, true, mobile)
      const message = JSON.stringify({ mobile, hot, clean })
      assert.equal(clean.hits, 0, message)
      assert.ok(hot.hits >= 2 && hot.slowest > 5 && hot.scrub > 0.25, message)
      assert.ok(clean.slow > 0.3 && clean.slow < clean.time * 0.36, message)
      assert.ok(hot.time > clean.time + 0.08, message)
    }
  })
}
test('A fast descent limits turning force without steering or applying the brakes for the rider', () => {
  const c = routes[0]
  const at = c.bends.find((s) => s > c.mountain!.crest)! - 5
  function run(speed: number, turn: number) {
    const race = new Race(c, freshProfile(), 335),
      r = race.player
    Object.assign(r, { launched: true, position: at, side: 0, speed, steer: turn })
    const yaw = c.yaw(at)
    ride(race, r, { ...neutral(), pedal: true, steer: turn })
    return { rate: Math.abs(r.yaw + c.yaw(r.position) - yaw) / STEP, speed: r.speed, scrub: r.scrub }
  }
  const straight = run(18, 0)
  const fast = run(23, 1),
    slow = run(12, 1)
  assert.ok(straight.rate < 1e-6 && straight.speed >= 18 && straight.scrub === 0)
  assert.ok(slow.rate > fast.rate * 1.65 && fast.scrub > slow.scrub)
})
test('Holding the brake at the Blue Run crest can keep both wheels down', () => {
  const course = routes[3]
  for (const brake of [false, true]) {
    const race = new Race(course, freshProfile(), 335)
    const r = race.player
    Object.assign(r, { position: course.hill!.crest - 0.1, launched: true, side: 0, speed: 22 })
    for (let i = 0; i < 4; i++) ride(race, r, { ...neutral(), pedal: true, brake })
    assert.equal(!!r.jump, !brake)
  }
})
