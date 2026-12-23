import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Euler, Vector3 } from 'three'
import { Course, treads } from '../src/game/course.ts'
import { TrainingField, planks } from '../src/game/field.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, newRider, STEP } from '../src/game/rider.ts'
import { reach, stance, stepRunner } from '../src/game/stride.ts'
import { builds } from '../src/view/bike.ts'
import { riderScale, runningPose } from '../src/view/running.ts'
import { steer } from './steering.ts'

test('The ball of each boot stays fixed in the world as every rider banks, turns and pushes off', () => {
  for (const reverse of [false, true]) {
    const c = new Course(false, 1, reverse)
    for (const [id, { leg }] of builds.entries()) {
      const r = newRider(id, c.traverse.start + 12, -1.7, 0)
      Object.assign(r, { speed: 12 + id, carry: true, onFoot: 1 })
      let marks = 0,
        planted = 0
      for (let n = 0; n < 120; n++) {
        const before = c.frame(r.position, r.side)
        r.position += r.speed * STEP
        r.yaw = 0.21 * Math.sin(n / 14)
        const last = r.stride
        if (stepRunner(c, r, before)) {
          if (last) assert.equal(last.side, -r.stride!.side)
          marks++
        }
        const { distance, plant, side } = r.stride!
        if (distance < stance * 0.17 || distance > stance) continue
        const f = c.frame(r.position, r.side)
        const pose = runningPose(r, leg, c)
        const shoe = side === 1 ? pose.right : pose.left
        // Rebuild the mesh transform from boot space, independent of the IK.
        const contact = new Vector3(0.215, -0.095, 0)
          .applyEuler(new Euler(shoe.roll, shoe.yaw, shoe.pitch, 'YZX'))
          .add(new Vector3(...shoe.ankle))
          .multiplyScalar(riderScale)
          .applyAxisAngle(new Vector3(0, 1, 0), -f.yaw - r.yaw)
          .add(new Vector3(f.x, f.y, f.z))
        assert.ok(contact.distanceTo(new Vector3(plant.x, plant.y, plant.z)) < 1e-6)
        planted++
      }
      assert.ok(planted > 25 && marks >= 3)
    }
  }
})
test('Fast and slow bounds land on level treads without folding the hips or stretching either leg', () => {
  for (const stage of [0, 1, 2, 3, 5])
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      for (const run of c.runUps) {
        const { step, cap } = treads(run)
        for (const speed of [10, 16, 22, 26, 31]) {
          const r = newRider(0, run.foot - 2.2, -1.5, 0)
          Object.assign(r, { speed, carry: true, onFoot: 1 })
          let contacts = 0
          while (r.position < run.crest + 1) {
            const f = c.frame(r.position, r.side)
            r.position += speed * STEP
            if (stepRunner(c, r, f)) {
              const { plant } = r.stride!
              const s = c.project(r.position - 1, plant.x, plant.z).position
              if (s >= run.foot && s < run.crest) {
                const tread = Math.floor((s - run.foot) / step)
                const y = c.height(run.foot + (tread + 1) * step) + cap
                assert.ok(Math.abs(plant.y - y) < 1e-6 && !plant.tilt && !plant.roll)
                contacts++
              }
            }
            for (const { leg } of [builds[6], builds[0]]) {
              const { left, right, hip } = runningPose(r, leg, c)
              assert.ok(hip[1] > 1.15 * leg, [stage, reverse, speed, r.position, hip[1]].join(' '))
              for (const shoe of [left, right]) {
                const [x, y, z] = shoe.ankle
                assert.ok(
                  Math.hypot(x - hip[0], y - hip[1], z - hip[2] - (shoe === right ? 0.155 : -0.155)) <= 2 * leg,
                )
              }
            }
          }
          assert.ok(contacts > 0)
        }
      }
    }
})
test('The last grounded toe pushes off, both boots clear the plank, and the leading foot takes the landing', () => {
  const c = new TrainingField()
  const race = new Race(c, freshProfile(), 91)
  const r = race.player
  Object.assign(r, { position: -4, side: 0 })
  const run = { ...neutral(), carry: true }
  for (let tick = 0; tick < 240 && !r.hurdle; tick++) race.tick(run)
  const h = r.hurdle
  assert.ok(h?.push && h.push.distance > reach && h.push.distance < stance)
  assert.equal(h.lead, -h.push.side)
  let over = false
  while (r.hurdle) {
    assert.ok(!r.stride && r.carry && r.jump)
    for (const { leg } of builds) {
      const { left, right, hip } = runningPose(r, leg, c)
      const [front, back] = h.lead === 1 ? [right, left] : [left, right]
      if (Math.abs(r.position - planks[0].x) < 0.1) {
        over = true
        assert.ok(front.ankle[0] > 0.8 * leg && back.ankle[0] < -leg)
        assert.ok(back.ankle[1] > front.ankle[1] + 0.48 * leg)
      }
      for (const shoe of [left, right]) {
        const [x, y, z] = shoe.ankle
        assert.ok(Math.hypot(x - hip[0], y - hip[1], z - hip[2] - (shoe === right ? 0.155 : -0.155)) <= 2 * leg)
        if (Math.abs(r.position + x * riderScale - planks[0].x) < 0.6)
          assert.ok(r.jump + y * riderScale - 0.36 > 0.76)
      }
    }
    race.tick(run)
  }
  assert.ok(over && r.landing && r.stride?.side === h.lead && !r.stride.distance)
  const foot = r.stride.plant
  for (let i = 0; i < 12; i++) race.tick(run)
  assert.equal(r.stride?.plant, foot)
})

test('A dismount drives the running close-up, contacts and crank together, including stops and remounts', () => {
  const c = new Course(true),
    race = new Race(c, freshProfile(), 19)
  const r = race.player,
    leg = builds[0].leg
  Object.assign(r, { position: 1, speed: 11, side: 0, launched: true })
  let plants = 0,
    heel = 0,
    reach = 0
  const step = (carry: boolean, brake = false) =>
    ride(race, r, { ...neutral(), pedal: true, carry, brake, steer: steer(race) })
  for (let i = 0; i < 185; i++) {
    const previous = r.stride
    const phase = r.spin - r.freewheel
    step(true)
    if (!r.stride) continue
    if (r.stride !== previous) plants++
    assert.ok(Math.abs(r.spin - r.freewheel - phase) < 1e-8)
    const pose = runningPose(r, leg)
    const swing = r.stride.side === 1 ? pose.left : pose.right
    heel = Math.max(heel, swing.ankle[1])
    reach = Math.max(reach, swing.ankle[0])
  }
  assert.ok(heel > 1.4 * leg && reach > 0.88 * leg)
  assert.ok(plants >= 6 && plants <= 8)
  assert.equal(race.events.filter((e) => e.kind === 'step').length, plants)
  for (let i = 0; i < 80; i++) step(true, true)
  assert.equal(r.speed, 0)
  assert.equal(r.stride, undefined)
  const quiet = race.events.length
  for (let i = 0; i < 45; i++) step(true, true)
  assert.equal(race.events.length, quiet)
  for (let i = 0; i < 50; i++) step(true)
  assert.ok(r.stride)
  const count = race.events.filter((e) => e.kind === 'step').length
  for (let i = 0; i < 60; i++) {
    const phase = r.spin - r.freewheel
    step(false)
    assert.ok(Math.abs(r.spin - r.freewheel - phase) < 0.35)
  }
  assert.equal(race.events.filter((e) => e.kind === 'step').length, count)
  assert.ok(!r.carry && !r.onFoot && !r.stride)
})
