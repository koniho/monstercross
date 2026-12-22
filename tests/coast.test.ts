import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Euler, Vector3 } from 'three'
import { riderScale } from '../src/game/barriers.ts'
import { bikeSlope, Course } from '../src/game/course.ts'
import { TrainingField } from '../src/game/field.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { crankAngle, crankPerWheel, neutral, newRider } from '../src/game/rider.ts'
import { stopPose } from '../src/view/stop.ts'

test('Releasing pedal holds the cranks as both wheels coast, including while braking', () => {
  for (const brake of [false, true]) {
    const race = new Race(new Course(), freshProfile(), 412)
    race.phase = 'running'
    race.riders.length = 1
    const r = race.player
    Object.assign(r, { launched: true, speed: 13, position: 0, side: 2, spin: 5.6 })
    race.tick({ ...neutral(), pedal: true })
    const phase = crankAngle(r)
    const start = r.spin
    for (let i = 0; i < 24; i++) {
      race.tick({ ...neutral(), brake })
      assert.ok(Math.abs(crankAngle(r) - phase) < 1e-10, 'a rolling tyre cannot drive an idle crank')
    }
    assert.ok(r.spin > start + 1 && r.position > 1)
    const before = r.spin
    race.tick({ ...neutral(), pedal: true })
    assert.ok(crankAngle(r) > phase)
    assert.ok(Math.abs(crankAngle(r) - phase - (r.spin - before) * crankPerWheel) < 1e-10)
  }
})

test('Slow and sprint finishes keep their crossing speed and wheel rotation throughout the celebration', () => {
  for (const speed of [4, 22]) {
    const course = new Course()
    const race = new Race(course, freshProfile(), 412)
    race.riders.length = 1
    race.phase = 'running'
    race.time = 60
    const r = race.player
    Object.assign(r, {
      launched: true,
      speed,
      side: 0,
      position: course.length * course.laps - 0.01,
      lap: course.laps - 1,
      nextGate: course.gates.length,
    })
    const keys = neutral()
    race.tick(keys)
    assert.equal(race.phase, 'coast')
    const { position, spin, speed: pace } = r
    const time = race.time
    const crank = crankAngle(r)
    assert.ok(Math.abs(pace - speed) < 0.1)
    while (race.phase === 'coast') {
      race.tick(keys)
      const distance = pace * (race.time - time)
      assert.equal(r.speed, pace)
      assert.equal(r.groundSpeed, pace)
      assert.ok(Math.abs(r.position - position - distance) < 1e-6)
      assert.ok(Math.abs((r.spin - spin) * 0.62 - distance) < 1e-6)
      assert.ok(Math.abs(crankAngle(r) - crank) < 1e-6)
    }
  }
})

test('One sole rests on the actual ground at the whistle, in training and on a bank', () => {
  for (const course of [new Course(), new Course(false, 0, true), new TrainingField()]) {
    const race = new Race(course, freshProfile(), 824)
    for (const r of race.riders) {
      for (const bank of course.field ? [false] : [false, true]) {
        if (bank) Object.assign(r, { position: course.traverse.start + 10, side: -1 })
        const f = course.frame(r.position, r.side)
        const tilt = Math.atan(bikeSlope(f, r.yaw))
        const roll = Math.atan(f.camber) * Math.cos(r.yaw) * 0.38
        const y = f.y + 0.049
        const p = stopPose(course, r, f, y, tilt, roll)!
        assert.equal(p.weight, 1)
        assert.ok(p.ankle[2] * p.side > 0.55)
        const sole = new Vector3(0, -0.095, 0)
          .applyEuler(new Euler(p.roll, p.yaw, p.pitch, 'YZX'))
          .add(new Vector3(...p.ankle))
          .multiplyScalar(riderScale)
          .applyEuler(new Euler(roll, -f.yaw - r.yaw, tilt, 'YZX'))
          .add(new Vector3(f.x, y, f.z))
        assert.ok(sole.distanceTo(new Vector3(p.plant.x, p.plant.y, p.plant.z)) < 1e-6)
        if (Math.abs(f.camber) > 0.14) assert.ok(p.plant.y > f.y)
      }
    }
  }
})

test('A foot lifts smoothly to its pedal, braces at a dead stop against tape and leaves other poses alone', () => {
  const course = new Course()
  const r = newRider(0, 0, 0, 0)
  const f = course.frame(0)
  const pose = () => stopPose(course, r, f, f.y + 0.049, 0, 0)
  let before = 1
  for (let i = 0; i <= 40; i++) {
    r.speed = r.groundSpeed = i / 10
    const next = pose()?.weight ?? 0
    assert.ok(next <= before && before - next < 0.12)
    before = next
  }
  assert.equal(before, 0)
  r.blocked = 1
  r.groundSpeed = 0
  assert.equal(pose()?.weight, 1)
  for (const key of ['jump', 'crash', 'onFoot', 'finish'] as const) {
    r[key] = 1
    assert.equal(pose(), undefined)
    r[key] = 0
  }
})
