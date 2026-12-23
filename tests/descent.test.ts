import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Course, bikeSlope, treads } from '../src/game/course.ts'
import { axleHeight, frontAxle, rearAxle, knobDepth, knobRadius, riderScale } from '../src/game/barriers.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { crankAngle, newRider, neutral, STEP } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import { descentPose } from '../src/view/descent.ts'
import { steer } from './steering.ts'

const courses = stages.flatMap((_, i) => [new Course(false, i), new Course(false, i, true)])

test('Reversing the lap preserves the physical width and position of every flight', () => {
  let flights = 0
  for (const [index, c] of courses.entries()) {
    const opposite = courses[index ^ 1]
    for (const down of c.descents) {
      const { name } = down
      const up = opposite.runUps.find((u) => u.name === name)!
      const { step, count } = treads(down)
      assert.ok(step < 0 && count === treads(up).count)
      for (let i = 0; i < count; i++) {
        const s = down.foot + (i + 0.5) * step
        assert.equal(c.flightAt(s + c.length, 2), down)
        assert.equal(c.flightAt(s, -2), up.fullStairs ? down : undefined)
        assert.equal(c.flightAt(s, 0), up.fullStairs ? down : undefined)
        assert.ok(!c.stairs(s, -2) && !c.stairs(s, 0))
        assert.ok(!c.stairs(s, 2) && !c.shoulderZone(s, 2))
        assert.equal(opposite.flightAt(c.length - s, -2), up)
        assert.ok(opposite.stairs(c.length - s, -2))
        const a = c.frame(s, 2)
        const b = opposite.frame(c.length - s, -2)
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.01, name)
      }
      flights++
    }
  }
  assert.equal(flights, 31)
})

test('A full flight rattles both wheels on the left and centre too, with no forced dismount', () => {
  for (const c of courses) {
    for (const descent of c.descents) {
      const { name } = descent
      if (!descent.fullStairs) continue
      for (const side of [-2, 0]) {
        const race = new Race(c, freshProfile(), 3)
        const r = race.player
        Object.assign(r, { position: descent.crest + 1, side, speed: 10, launched: true })
        const f = c.frame(r.position, side)
        assert.ok(descentPose(c, r, f, Math.atan(f.slope), true)?.brace, name)
        for (let k = 0; k < 0.3 / STEP; k++) ride(race, r, { ...neutral(), pedal: true, steer: steer(race, side) })
        assert.ok(
          race.events.some((e) => e.kind === 'tread'),
          name,
        )
        assert.ok(!r.crash && !r.carry && r.speed > 5, name)
      }
    }
  }
})

test('Riding every stair descent keeps speed and rolls the tyres over the edges without a forced dismount', () => {
  for (const c of courses)
    for (const flight of c.descents) {
      const { name } = flight
      const race = new Race(c, freshProfile(), 3)
      const r = race.player
      // On a summit without a flat deck the last uphill tread ends at the crest.
      Object.assign(r, { position: flight.crest + 0.01, speed: 10, side: 2.1, launched: true })
      for (let n = 0; n < 3 / STEP && r.position < flight.foot + 1; n++) {
        ride(race, r, {
          ...neutral(),
          pedal: true,
          steer: steer(race, 2.1),
          brake: r.speed > 11 && Math.abs(c.curvature(r.position + 2)) > 0.08,
        })
        assert.ok(!r.crash && !r.stairCarry && !r.carry && r.speed > 5, name)
      }
      assert.ok(r.position > flight.foot, name)
      const bumps = race.events.filter((e) => e.kind === 'tread')
      assert.ok(bumps.length >= treads(flight).count - 2 && bumps.length <= treads(flight).count, name)
      assert.ok(bumps.every((e) => e.rider === 0 && e.value > 0 && e.value <= 1))
    }
})

test('Both tyres clear every lip across the course set. Arms and legs take up the bumps independently', () => {
  const radius = (knobRadius + knobDepth / 2) * riderScale
  for (const c of courses)
    for (const descent of c.descents) {
      const { name } = descent
      const { step, count, cap } = treads(descent)
      const r = newRider(0, descent.crest, 2.1, 0)
      r.groundSpeed = r.speed = 10
      let stagger = 0
      for (let j = 0; j < count * 8; j++) {
        r.position = descent.crest - ((j + 0.5) * step) / 8
        const f = c.frame(r.position, r.side)
        const tilt = Math.atan(bikeSlope(f, r.yaw))
        const pose = descentPose(c, r, f, tilt, true)!
        const reduced = descentPose(c, r, f, tilt, false)!
        assert.ok(reduced.legs === 0 && reduced.arms === 0)
        stagger = Math.max(stagger, Math.abs(pose.arms - pose.legs))
        const pitch = tilt + pose.pitch
        const stretch = Math.max(0.38, 1 - f.bend * r.side)
        for (const axle of [frontAxle, rearAxle]) {
          const s = r.position + (riderScale * (axle * Math.cos(pitch) - axleHeight * Math.sin(pitch))) / stretch
          const y = f.y + pose.height + 0.049 + riderScale * (axle * Math.sin(pitch) + axleHeight * Math.cos(pitch))
          // Distance from the axle to the closest point on each horizontal cap.
          for (let k = 0; k < count; k++) {
            const lip = descent.crest - k * step
            const dx = Math.max(0, lip - s, s - lip + step) * stretch
            if (dx < radius) assert.ok(y - c.height(lip) - cap >= Math.sqrt(radius ** 2 - dx ** 2) - 0.01, name)
          }
        }
      }
      assert.ok(stagger > 0.32, name)
    }
})

test('Pedals level out on the steps. Jumping, the smooth lane and running suppress tyre chatter', () => {
  const course = courses[0]
  const { crest, foot } = course.descents[0]
  for (const mode of ['ride', 'jump', 'ramp', 'run']) {
    const race = new Race(course, freshProfile(), 2)
    const r = race.player
    Object.assign(r, { position: crest + 1, speed: 10, spin: 2, side: mode === 'ramp' ? -2 : 2, launched: true })
    if (mode === 'run') Object.assign(r, { carry: true, onFoot: 1 })
    const input = { ...neutral(), pedal: true, carry: mode === 'run', jump: mode === 'jump' }
    for (let k = 0; k < 0.3 / STEP; k++) {
      ride(race, r, input)
      input.jump = false
    }
    const f = course.frame(r.position, r.side)
    const pose = descentPose(course, r, f, Math.atan(bikeSlope(f, r.yaw)), true)
    assert.ok(r.position < foot)
    assert.equal(!!pose, mode === 'ride')
    assert.equal(
      race.events.some((e) => e.kind === 'tread'),
      mode === 'ride',
    )
    if (mode === 'ride') assert.ok(Math.abs(Math.sin(crankAngle(r))) < 1e-6)
    if (mode === 'jump') {
      assert.ok(r.jump && r.hopCrank !== undefined)
      const held = crankAngle(r)
      for (let k = 0; k < 0.4 / STEP; k++) ride(race, r, input)
      assert.ok(!r.jump && r.landing && course.descentAt(r.position))
      assert.equal(r.hopCrank, undefined)
      assert.ok(Math.abs(held - crankAngle(r)) < 1e-6)
      assert.ok(race.events.some((e) => e.kind === 'tread'))
    }
  }
})

test('Recovering from another crash on the descent shoulders the bike only to the last step', () => {
  const c = courses[0]
  const { foot } = c.descents[0]
  const race = new Race(c, freshProfile(), 2)
  const r = race.player
  Object.assign(r, { position: foot - 1.4, side: 2, crash: STEP, launched: true })
  const input = { ...neutral(), pedal: true }
  ride(race, r, input)
  assert.ok(r.stairCarry && r.carry)
  for (let n = 0; n < 2 / STEP && r.position < foot; n++) ride(race, r, input)
  assert.ok(r.position >= foot && !r.carry && !r.stairCarry && !r.perfectMounts)
})
