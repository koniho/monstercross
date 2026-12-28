import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course, type Surface } from '../src/game/course.ts'
import { TrainingField } from '../src/game/field.ts'
import { bogReleaseWindow, carryLimit, ride } from '../src/game/physics.ts'
import { buy, freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { hopNow, neutral, STEP, type Controls } from '../src/game/rider.ts'

const pedal = { ...neutral(), pedal: true }
const flat = new Course(true)

function build(skills: number, fitness = 0) {
  const p = freshProfile()
  p.cash = 5000
  for (let i = 0; i < skills; i++) assert.ok(buy(p, part.skills))
  for (let i = 0; i < fitness; i++) assert.ok(buy(p, part.fitness))
  return p
}

// Hold the approach and the ground constant so a quicker start can't hide
// the difference between cornering grip, rolling resistance and braking.
function approach(wheels: number, skills: number, surface: Surface, controls: Controls, ticks: number) {
  const track = new Course(true)
  track.surface = () => surface
  const p = build(skills)
  p.levels[part.wheels] = wheels
  const race = new Race(track, p, 42)
  if (surface === 'mud') race.weather = 'Rain'
  const r = race.player
  Object.assign(r, { position: 0, side: 0, speed: 16 })
  for (let i = 0; i < ticks && r.speed > 0; ++i) ride(race, r, controls)
  assert.ok(!r.crash && !r.blocked)
  return {
    speed: r.speed,
    distance: r.position,
    skidded: race.events.some((e) => e.kind === 'skid'),
    turn: r.yaw + track.yaw(r.position) - track.yaw(0),
    drift: Math.abs(r.slide),
  }
}

test('Skills give more cornering grip per level than Wheels, including on ice', () => {
  const turn = { ...neutral(), steer: 1 }
  const stock = approach(0, 0, 'dirt', turn, 35)
  const ice = approach(0, 0, 'ice', turn, 35)
  for (let level = 1; level <= 5; level++) {
    const wheels = approach(level, 0, 'dirt', turn, 35)
    const skills = approach(0, level, 'dirt', turn, 35)
    assert.ok(skills.turn > wheels.turn && wheels.turn > stock.turn)
    const wheelDrift = approach(level, 0, 'ice', turn, 35).drift
    const skillDrift = approach(0, level, 'ice', turn, 35).drift
    assert.ok(skillDrift < wheelDrift && wheelDrift < ice.drift)
  }
})

test('Skills give more room for corrections in wet mud, but a sprint into a hard turn still slides', () => {
  function skidThreshold(wheels: number, skills: number) {
    for (let stick = 1; stick <= 100; stick++) {
      if (approach(wheels, skills, 'mud', { ...pedal, steer: stick / 100 }, 48).skidded) return stick
    }
    assert.fail('Expected a skid with full steering in wet mud')
  }
  const wheels = skidThreshold(5, 0)
  assert.ok(skidThreshold(0, 0) < wheels && wheels < skidThreshold(0, 5))
  assert.ok(approach(5, 5, 'mud', { ...pedal, steer: 1, sprint: true }, 48).skidded)
})

test('Wheels and Skills leave full and partial braking to the surface', () => {
  for (const surface of ['dirt', 'mud', 'sand', 'ice'] as const) {
    for (const brakePressure of [0.4, 1]) {
      const brake = { ...neutral(), brake: true, brakePressure }
      const stock = approach(0, 0, surface, brake, 3 / STEP)
      assert.equal(stock.speed, 0)
      assert.ok(stock.distance > 0)
      for (const [wheels, skills] of [
        [5, 0],
        [0, 5],
        [5, 5],
      ])
        assert.deepEqual(approach(wheels, skills, surface, brake, 3 / STEP), stock)
    }
  }
})

test('Each Skills level carries more speed through mud and sand without changing flat pace', () => {
  for (const surface of ['mud', 'sand'] as const) {
    let speed = approach(0, 0, surface, pedal, 70).speed
    for (let level = 1; level <= 5; level++) {
      const next = approach(0, level, surface, pedal, 70).speed
      assert.ok(next > speed && next < 16.2)
      speed = next
    }
    assert.ok(speed > approach(5, 0, surface, pedal, 70).speed)
    assert.ok(approach(0, 5, surface, neutral(), 70).speed > approach(0, 0, surface, neutral(), 70).speed)
  }
  assert.equal(approach(0, 5, 'dirt', pedal, 70).speed, approach(0, 0, 'dirt', pedal, 70).speed)
})

test('Every Fitness level leaves cruising speed and the safe dismount limit to the drivetrain', () => {
  for (const gears of [0, 5]) {
    const expected = 16.2 * (1 + gears * 0.008)
    for (let level = 0; level <= 5; level++) {
      const profile = build(0, level)
      profile.levels[part.drivetrain] = gears
      const race = new Race(flat, profile, 42)
      const r = Object.assign(race.player, { position: 0, side: 0, speed: 15 })
      for (let i = 0; i < 2.5 / STEP; i++) ride(race, r, pedal)
      assert.ok(Math.abs(r.speed - expected) < 0.001)
      assert.equal(carryLimit(race, r), expected)
      // Holding the button while exhausted shouldn't keep the sprint bonus.
      r.stamina = 0
      ride(race, r, { ...pedal, sprint: true })
      assert.ok(!r.sprint && Math.abs(r.speed - expected) < 0.001)
    }
  }
})

test('Fitness improves sprint speed, endurance and stamina recovery independently of Skills', () => {
  function sprint(skills: number, fitness: number) {
    const p = build(skills, fitness)
    p.races = 20
    const race = new Race(flat, p, 42)
    const r = race.player
    r.speed = 15
    function pedalFor(seconds: number, sprint: boolean) {
      const keys = { ...pedal, sprint }
      for (let i = 0; i < seconds / STEP; i++) {
        // Sample the same flat dirt for the whole effort and recovery.
        Object.assign(r, { position: 0, side: 0, yaw: 0 })
        ride(race, r, keys)
      }
    }
    pedalFor(2.5, true)
    const { speed, stamina } = r
    pedalFor(0.5, false)
    const restored = r.stamina - stamina
    pedalFor(1.5, false)
    assert.ok(!r.sprint && !r.blocked && Math.abs(r.speed - 16.2) < 0.001)
    return { speed, stamina, restored, difficulty: race.difficulty }
  }
  const stock = sprint(0, 0)
  assert.ok(Math.abs(stock.speed - 19.65) < 0.01)
  let fit = stock
  for (let level = 1; level <= 5; level++) {
    const next = sprint(0, level)
    assert.ok(Math.abs(next.speed - stock.speed * (1 + 0.023 * level)) < 0.01)
    assert.ok(next.stamina > fit.stamina && next.restored > fit.restored)
    fit = next
  }
  assert.deepEqual(sprint(5, 0), stock)
  assert.deepEqual(sprint(5, 5), fit)
})

test('Each Skills level quickens both transitions, improves the first pedal stroke and raises the hop', () => {
  let previous = { off: Infinity, on: Infinity, speed: 0, peak: 0 }
  for (let level = 0; level <= 5; level++) {
    const race = new Race(flat, build(level), 42)
    const r = race.player
    Object.assign(r, { position: 0, side: 0, speed: 10.5 })
    let off = 0,
      on = 0,
      speed = 0,
      peak = 0
    // Let all riders settle at running pace before comparing the first stroke.
    for (let i = 1; i <= 2 / STEP; i++) {
      ride(race, r, { ...pedal, carry: true })
      if (r.onFoot === 1 && !off) off = i
    }
    for (let i = 1; i <= 48; i++) {
      ride(race, r, pedal)
      if (!r.onFoot && !on) on = i
      if (i === 24) speed = r.speed
    }
    // Stock takes a third of a second each way. Each upgrade saves
    // 1/30 second, reaching the former stock timing at level five.
    assert.deepEqual([off, on], [40 - 4 * level, 40 - 4 * level])
    assert.equal(r.perfectMounts, 0)
    for (let i = 0; i < 100; i++) {
      ride(race, r, { ...pedal, jump: i === 0 })
      peak = Math.max(peak, r.jump)
    }
    assert.ok(!r.jump && off && on && off < previous.off && on < previous.on)
    assert.ok(speed > previous.speed && peak > previous.peak)
    previous = { off, on, speed, peak }
  }
})

test('Skills give a rider more time to remount after a real run, never a free remount after a crash', () => {
  const hill = new Course()
  const bog = new Course(false, 4)
  for (const level of [0, 5]) {
    const race = new Race(hill, build(level), 42)
    const r = race.player
    Object.assign(r, { position: hill.stairCrest + 3, side: -2, speed: 8, carry: true, stepsRun: 8, onFoot: 1 })
    ride(race, r, pedal)
    assert.equal(r.perfectMounts, level ? 1 : 0)
    assert.equal(!!r.remount, !!level)
    Object.assign(r, { position: bog.bogs[0].end + 2, carry: true, onFoot: 1, bogRun: 8 })
    assert.equal(bogReleaseWindow(bog, r), !!level)
    r.bogRun = 0
    assert.ok(!bogReleaseWindow(bog, r))
    const fall = new Race(hill, build(level), 42)
    Object.assign(fall.player, { position: hill.stairCrest - 7, side: -2, crash: STEP })
    for (let i = 0; i < 180 && fall.player.position < hill.stairCrest + 1; i++) ride(fall, fall.player, pedal)
    assert.ok(fall.player.position > hill.stairCrest && !fall.player.carry && !fall.player.perfectMounts)
  }
})

test('Training keeps the earlier tap cue and the player’s purchased technique', () => {
  const race = new Race(new TrainingField(), build(5), 42)
  const stock = new Race(new TrainingField(), build(0), 42)
  assert.equal(race.player.skills, 5)
  assert.equal(race.riders[1].skills, 0)
  stock.player.speed = race.player.speed = 14
  assert.ok(!hopNow(stock.player, 7) && hopNow(race.player, 7))
})
