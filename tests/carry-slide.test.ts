import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { boardGap } from '../src/game/barriers.ts'
import type { Surface } from '../src/game/course.ts'
import { Feedback } from '../src/game/feedback.ts'
import { planks, TrainingField } from '../src/game/field.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { carrySlidePose } from '../src/view/slide.ts'

function slide(speed: number, surface: Surface = 'grass', yaw = 0) {
  const course = new TrainingField()
  const race = new Race(course, freshProfile(), 719)
  race.lineUp('steer')
  // Compare materials on the same level patch away from tape or planks.
  course.surface = () => surface
  course.snowPack = () => 0
  course.snowGrip = () => 0
  const r = race.player
  Object.assign(r, { position: -28, side: 8, speed, yaw, travelYaw: yaw })
  const fall = () => race.tick({ ...neutral(), carry: true })
  const run = () => {
    const { position, side } = r
    fall()
    assert.ok(r.crash && r.carrySlide && !r.overBars)
    for (let i = 0; i < 2 / STEP && r.crash; ++i) {
      const last = r.speed
      // Let go before recovery so the rider does not start a foot pivot.
      race.tick(r.crash > 2 * STEP ? { ...neutral(), steer: 1, pedal: true, brake: true } : neutral())
      assert.ok(r.speed <= last)
      if (r.crash) assert.equal(r.stamina, 0.7)
    }
    assert.ok(!r.crash && !r.speed)
    return Math.hypot(r.position - position, r.side - side)
  }
  return { run, r, course, race, fall }
}

test('A missed dismount carries real momentum. Rough ground shortens the slide and bare ice lengthens it', () => {
  const slow = slide(16.5).run()
  const fast = slide(20).run()
  const boosted = slide(25).run()
  assert.ok(slow > 1 && fast > slow * 1.25 && boosted > fast * 1.25)
  const deep = slide(20, 'mud')
  deep.course.inBog = () => true
  const sand = slide(20, 'sand').run()
  const ice = slide(20, 'ice').run()
  assert.ok(deep.run() < sand && sand < fast && ice > fast * 1.4)
  const mixed = slide(20)
  mixed.course.surface = (x) => (x < -26 ? 'ice' : 'sand')
  const distance = mixed.run()
  assert.ok(distance > sand && distance < ice)
  const reverse = slide(20, 'grass', Math.PI)
  assert.ok(Math.abs(reverse.run() - fast) < 0.01 && reverse.r.position < -28)
})

test('Sliding into a plank stops at the face, with no free hop or second hit', () => {
  const { r, course, race, run } = slide(26)
  const board = planks[0].x
  Object.assign(r, { position: board - 4, side: 0 })
  run()
  assert.ok(r.boardHit && Math.abs(boardGap(course, r, board)) < 0.001)
  assert.equal(r.cleanHops, 0)
  assert.deepEqual(
    race.events.map((event) => event.kind),
    ['crash'],
  )
})

test('The bike fishtails away from the sliding hip and the explanation outlasts the fall', () => {
  for (const yaw of [0, Math.PI]) {
    const { r, race, fall } = slide(21, 'grass', yaw)
    fall()
    assert.equal(r.crash, 0.76)
    assert.equal(r.recovery, 1.46)
    const feedback = new Feedback()
    feedback.fire(
      race.events.find((e) => e.kind === 'crash')!,
      race,
    )
    assert.equal(feedback.header?.text, 'TOO FAST TO CARRY!')
    assert.equal(feedback.header?.sub, 'BRAKE FIRST')
    for (let i = 0; i < 0.4 / STEP; i++) race.tick(neutral())
    const pose = carrySlidePose(r)!
    assert.ok(pose.kick > 0.9 && Math.abs(pose.roll) > 1.2 && Math.abs(pose.yaw) > 0.7)
    assert.ok(pose.hipZ * pose.bikeZ < 0 && pose.hipZ * Math.cos(yaw) > 0)
    while (r.crash) race.tick(neutral())
    assert.ok(!carrySlidePose(r) && r.carrySlide)
    for (let i = 0; i < 0.71 / STEP; i++) race.tick(neutral())
    assert.ok(!r.recovery && !r.carrySlide)
  }
})
