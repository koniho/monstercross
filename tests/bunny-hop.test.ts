import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  axleHeight,
  contactLead,
  frontAxle,
  hopGravity,
  knobDepth,
  knobRadius,
  plankDepth,
  rearAxle,
  riderScale,
} from '../src/game/barriers.ts'
import { TrainingField, planks } from '../src/game/field.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { crankAngle, neutral, newRider, spinWheels, STEP, type Rider } from '../src/game/rider.ts'
import { builds } from '../src/view/bike.ts'
import { bunnyPose } from '../src/view/hop.ts'

const field = new TrainingField()
const tyre = (knobRadius + knobDepth / 2) * riderScale
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-7)

function pose(r: Rider) {
  const p = bunnyPose(r, builds[r.avatar], field)
  assert.ok(p)
  return p
}

// Reconstruct the centres from the actual rig pivot in Stage.drawRiders.
function wheel(r: Rider, axle: number) {
  const p = pose(r)
  const c = Math.cos(p.pitch),
    s = Math.sin(p.pitch)
  return {
    x: r.position + Math.cos(r.yaw) * (p.x + axle * c - axleHeight * s) * riderScale,
    lift: r.jump + (p.y + axle * s + axleHeight * (c - 1)) * riderScale,
  }
}

test('The front lifts off a planted rear tyre, the bars push out, and rear contact leads the compression', () => {
  const race = new Race(field, freshProfile(), 1599)
  race.lineUp('plank')
  Object.assign(race.player, { speed: 15, position: -3.2, spin: 2.76 })
  const frames: Rider[] = []
  for (let i = 0; i < 160; ++i) {
    frames.push({ ...race.player })
    race.tick({ ...neutral(), pedal: true, jump: i === 46, preload: i >= 37 && i < 46 })
  }
  near(wheel(frames[53], rearAxle).lift, 0)
  assert.ok(wheel(frames[53], frontAxle).lift > 0.2)
  assert.ok(pose(frames[67]).pitch > 0.48)
  assert.ok(pose(frames[67]).hipY - pose(frames[93]).hipY > 0.4)
  assert.ok(pose(frames[93]).pitch < -0.08)
  assert.ok(pose(frames[93]).shoulderX < pose(frames[67]).shoulderX - 0.5)
  const contact = frames.findIndex((r) => r.landing > 0)
  assert.equal(contact, 122)
  near(wheel(frames[contact], rearAxle).lift, 0)
  assert.ok(wheel(frames[contact], frontAxle).lift > 0.2)
  near(wheel(frames[contact + 8], frontAxle).lift, 0)
  assert.ok(pose(frames[contact]).hipY > pose(frames[contact + 8]).hipY + 0.2)
  assert.equal(bunnyPose(frames[148], builds[0]), undefined)
  assert.equal(race.player.cleanHops, 1)
})

test('A clean tap at the lip clears both rail corners in either direction, including a late sprint', () => {
  for (const sign of [1, -1])
    for (const [speed, gap] of [
      [9, 0.02],
      [15, 0.4],
      [24, 0.02],
      [28, 1.5],
      [12, 6],
    ]) {
      const race = new Race(field, freshProfile(), 5)
      race.lineUp('plank')
      const r = race.player
      const yaw = sign === 1 ? 0 : Math.PI
      Object.assign(r, { speed, position: planks[0].x - sign * (contactLead + gap), side: 0, yaw, travelYaw: yaw })
      for (let i = 0; i < 137; i++) {
        race.tick({ ...neutral(), jump: i === 0, pedal: true })
        if (!r.hopped && !r.landing) continue
        for (const axle of [frontAxle, rearAxle]) {
          const centre = wheel(r, axle)
          const x = Math.max(0, Math.abs(centre.x - planks[0].x) - plankDepth / 2)
          const y = 0.049 + axleHeight * riderScale + centre.lift - 0.763
          assert.ok(Math.hypot(x, Math.max(0, y)) >= tyre - 0.001, [sign, speed, gap, i, axle].join(' '))
        }
      }
      assert.equal(r.cleanHops, 1)
    }
})

test('The crank levels and stays put while the tyres turn, then resumes without snapping on a buffered hop', () => {
  for (let id = 0; id < builds.length; id++) {
    const r = newRider(id, 0, 0, 0)
    Object.assign(r, { spin: 2.64, manualHop: true })
    for (let i = 0; i < 58; i++) {
      spinWheels(r, 0.19)
      r.airTime += STEP
      if (i > 13) near(Math.sin(crankAngle(r)), 0)
    }
    near(r.spin, 2.64 + 0.19 * 58)
    const held = crankAngle(r)
    Object.assign(r, { airTime: 0, manualHop: false, landing: 0.19 })
    spinWheels(r, 0.19)
    near(crankAngle(r), held)
    r.manualHop = true
    spinWheels(r, 0.19)
    near(crankAngle(r), held)
    Object.assign(r, { manualHop: false, landing: 0 })
    spinWheels(r, 0.19)
    assert.ok(crankAngle(r) > held)
    assert.equal(r.hopCrank, undefined)
  }
})

test('All eight builds reach the bars and pedals during a standard and bog hop', () => {
  for (const [id, build] of builds.entries())
    for (const launch of [10.8, 6.8]) {
      const r = newRider(id, 0, 0, 0)
      Object.assign(r, { manualHop: true, jump: 0.01, jumpVelocity: launch })
      while (r.jump > 0) {
        spinWheels(r, STEP * 24)
        r.airTime += STEP
        r.jumpVelocity -= STEP * hopGravity
        r.jump += r.jumpVelocity * STEP
        if (!r.jump || r.jump < 0) break
        const p = pose(r)
        if (p.weight < 0.99) continue
        const arm = Math.hypot(p.shoulderX - 1.053, p.shoulderY - 1.893, 0.455 - 0.3 * build.width)
        assert.ok(arm < 2 * build.arm, [id, launch, r.airTime, arm].join(' '))
        for (const sign of [-1, 1]) {
          const x = -0.155 + Math.cos(crankAngle(r)) * sign * 0.298 - 0.09 * Math.sin(p.shoe)
          const y = 0.61 - Math.sin(crankAngle(r)) * sign * 0.298 + 0.09 * Math.cos(p.shoe)
          const leg = Math.hypot(p.hipX - x, p.hipY - y, 0.308 - 0.155)
          assert.ok(leg < 2 * build.leg, [id, launch, r.airTime, leg].join(' '))
        }
      }
    }
})

test('Natural air, shoulder bounds, crash recovery and ordinary landings keep their own animations', () => {
  const r = newRider(0, 0, 0, 0)
  for (const state of [
    { jump: 1 },
    { jump: 1, deckAir: true },
    { landing: 0.19 },
    { manualHop: true, jump: 1, carry: true },
    { manualHop: true, jump: 1, crash: 0.41 },
  ]) {
    assert.equal(bunnyPose({ ...r, ...state }, builds[0]), undefined)
  }
})
