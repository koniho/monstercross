import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { TrainingField, sandPit } from '../src/game/field.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { STEP, neutral, newRider, packedSandGrip } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import { steer } from './steering.ts'

const pedal = { ...neutral(), pedal: true }
const sprint = { ...pedal, sprint: true }
const field = new TrainingField()
function practice(direction = 1) {
  const race = new Race(field, freshProfile(), 8)
  const r = race.player
  const yaw = direction === 1 ? 0 : Math.PI
  Object.assign(r, {
    position: direction === 1 ? sandPit.start + 1 : sandPit.end - 1,
    side: sandPit.z,
    yaw,
    travelYaw: yaw,
    speed: 12,
    launched: true,
  })
  return { race, r }
}

test('Every sand pit starts loose in either direction, even on replaying the same course', () => {
  for (const stage of stages.keys())
    for (const reverse of [false, true]) {
      const course = new Course(false, stage, reverse)
      const pits = course.segments.filter((s) => s.surface === 'sand')
      if (!pits.length) continue
      const race = new Race(course, freshProfile(), 99)
      for (const { start } of pits) {
        for (let s = start + 0.5; s < course.length && course.surface(s) === 'sand'; s++) {
          assert.equal(race.mud.best(s, 0), undefined)
          assert.equal(race.mud.strength(s, 0), 0)
        }
        race.mud.roll(start, 1, start + 3, 1)
        assert.ok(race.mud.strength(start + 1, 1) > 0.45)
        assert.equal(race.mud.strength(start + 1, -1), 0)
      }
      const again = new Race(course, freshProfile(), 99)
      assert.ok(!again.mud.depth.some(Boolean))
    }
})

test('Normal sand tips a pedaling rider after two seconds even with upgrades. Holding sprint on empty also sinks', () => {
  for (const [level, exhausted] of [
    [0, false],
    [5, false],
    [0, true],
  ] as const) {
    const course = new Course(false, 3)
    const profile = freshProfile()
    profile.levels.fill(level)
    const race = new Race(course, profile, 91)
    const r = race.player
    const pit = course.segments.find((s) => s.surface === 'sand' && s.start > course.boards.at(-1)!)!
    Object.assign(r, { position: pit.start + 1, speed: 12, side: 0, launched: true, stamina: exhausted ? 0 : 1 })
    for (let n = 0; n < 2 / STEP; n++) {
      assert.ok(!r.crash && !r.sprint)
      ride(race, r, { ...pedal, sprint: exhausted, steer: steer(race) })
      assert.equal(r.surface, 'sand')
      assert.ok(r.sandGrip < packedSandGrip)
    }
    assert.equal(r.sandFallTime, 1.28)
    assert.ok(r.crash === r.sandFallTime && !r.overBars)
    assert.ok(!race.events.some((e) => e.kind === 'crash'))
  }
})

test('Sprinting cuts a usable line in either direction. Only later wheels in that track gain grip', () => {
  for (const direction of [1, -1]) {
    const { race, r: follower } = practice(direction)
    const r = newRider(4, follower.position, follower.side, 0)
    r.speed = follower.speed
    r.yaw = follower.yaw
    for (let i = 0; i < 3.2 / STEP; i++) {
      ride(race, r, sprint)
      assert.ok(!r.crash && !r.sandTime && !r.sandGrip)
    }
    for (let i = 0; i < 2.05 / STEP; i++) {
      ride(race, follower, pedal)
      assert.ok(!follower.crash && !follower.sandTime && follower.sandGrip > packedSandGrip)
    }
    assert.ok(follower.speed > 10)
    assert.equal(race.mud.strength(15, r.side - 2), 0)
    assert.ok(race.mud.strength(15, r.side) > 0.7)
    const nextVisit = practice(direction)
    assert.ok(!nextVisit.race.mud.depth.some(Boolean))
    assert.ok(race.mud.strength(15, r.side) > 0.7)
  }
})

test('The short axis of the practice pit records wheel marks too, never boots or a stationary wheel', () => {
  const { race } = practice()
  const x = 16,
    z = sandPit.z
  race.mud.roll(x, z, x, z)
  assert.equal(race.mud.revision, 0)
  for (const sign of [1, -1]) {
    const r = newRider(0, x, z - sign * 4, 0)
    r.yaw = (sign * Math.PI) / 2
    r.speed = 11
    r.carry = true
    r.onFoot = 1
    for (let i = 0; i < 0.7 / STEP; i++) ride(race, r, { ...pedal, carry: true })
    assert.ok(!r.sandTime && !r.crash && !race.mud.depth.some(Boolean))
  }
  race.mud.roll(x, z + 4, x, z - 4)
  assert.ok(race.mud.strength(x, z) > 0.5)
  assert.equal(race.mud.strength(x + 2, z), 0)
  race.mud.roll(x, z - 4, x, z + 4)
  assert.ok(race.mud.strength(x, z) > 0.7)
})

test('A hop pauses sinking, a short burst buys time, and a completed lift clears the risk', () => {
  const { race, r } = practice()
  for (let i = 0; i < 1.3 / STEP; i++) ride(race, r, pedal)
  const time = r.sandTime
  const revision = race.mud.revision
  ride(race, r, { ...pedal, jump: true })
  assert.ok(r.jump)
  while (r.jump) {
    assert.equal(race.mud.revision, revision)
    assert.equal(r.sandTime, time)
    ride(race, r, pedal)
  }
  ride(race, r, sprint)
  assert.ok(r.sandTime < time && r.sandTime > 1)
  const lift = { ...pedal, carry: true }
  ride(race, r, lift)
  assert.ok(r.sandTime && r.onFoot < 1)
  for (let i = 0; i < 40; i++) ride(race, r, lift)
  assert.ok(r.onFoot === 1 && !r.sandTime && !r.crash)
})
