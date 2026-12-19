import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { timeBeach } from '../scripts/montrose-bench.ts'
import { Course } from '../src/game/course.ts'
import { TrainingField } from '../src/game/field.ts'
import { bogReleaseWindow, ride } from '../src/game/physics.ts'
import { buy, freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { hopNow, neutral, STEP } from '../src/game/rider.ts'

const pedal = { ...neutral(), pedal: true }
const flat = new Course(true)

function build(skills: number, fitness = 0) {
  const p = freshProfile()
  p.cash = 5000
  for (let i = 0; i < skills; i++) assert.ok(buy(p, part.skills))
  for (let i = 0; i < fitness; i++) assert.ok(buy(p, part.fitness))
  return p
}

test('Only Fitness raises flat speed, sprint endurance and stamina recovery of the two rider upgrades', () => {
  function sprint(skills: number, fitness: number) {
    const p = build(skills, fitness)
    p.races = 20
    const race = new Race(flat, p, 42)
    const r = race.player
    Object.assign(r, { position: 0, side: 0, speed: 15 })
    for (let i = 0; i < 2.5 / STEP; i++) ride(race, r, { ...pedal, sprint: true })
    const { speed, stamina } = r
    for (let i = 0; i < 60; i++) ride(race, r, pedal)
    return { speed, stamina, restored: r.stamina - stamina, difficulty: race.difficulty }
  }
  const stock = sprint(0, 0)
  const fit = sprint(0, 5)
  assert.deepEqual(sprint(5, 0), stock)
  assert.deepEqual(sprint(5, 5), fit)
  assert.ok(fit.speed > stock.speed && fit.stamina > stock.stamina && fit.restored > stock.restored)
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

test('On both Montrose lines, skill rewards pedalling but deep sand and coasting still punish mistakes', () => {
  for (const reverse of [true, false]) {
    const c = new Course(false, 6, reverse)
    const p = build(5)
    const quick = timeBeach(c, 16, 'ride', p)
    assert.ok(quick.total + 0.3 < timeBeach(c, 16, 'ride').total)
    assert.ok(timeBeach(c, 16, 'run', p).total < timeBeach(c, 16, 'loose', p).total)
    assert.ok(timeBeach(c, 4, 'run', p).total < timeBeach(c, 4, 'ride', p).total)
    const race = new Race(c, p, 42)
    const position = c.beach!.start + 6
    Object.assign(race.player, { position, side: 1.8, speed: 13 })
    ride(race, race.player, neutral())
    assert.ok(race.player.sandFallTime > 0)
  }
})

test('A retry with Mika keeps the earlier tap cue and the player’s purchased technique', () => {
  const race = new Race(new TrainingField(), build(5), 42)
  const stock = new Race(new TrainingField(), build(0), 42)
  race.lineUp('carry')
  race.lineUp('sand')
  assert.equal(race.player.skills, 5)
  assert.equal(race.riders[1].skills, 0)
  stock.player.speed = race.player.speed = 14
  assert.ok(!hopNow(stock.player, 7) && hopNow(race.player, 7))
})
