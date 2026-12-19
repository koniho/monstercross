import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { racePressure } from '../src/game/ai.ts'
import { Course } from '../src/game/course.ts'
import { TrainingField } from '../src/game/field.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { LAPS, neutral, newRider, STEP } from '../src/game/rider.ts'

const course = new Course()
const pedal = { ...neutral(), pedal: true }

test('Repeated wins raise the stock-bike ceiling, with less pressure after a run of losses', () => {
  const p = freshProfile()
  function difficulty(races: number, wins: number) {
    return new Race(course, { ...p, races, wins }, 7).difficulty
  }
  assert.equal(difficulty(0, 0), 0)
  assert.equal(difficulty(1, 1), 0.28)
  assert.equal(difficulty(20, 0), 0.9)
  assert.ok(difficulty(2, 2) > difficulty(2, 0))
  const hot = difficulty(4, 4)
  assert.equal(hot, 1.55)
  assert.ok(difficulty(7, 4) < hot)
  assert.equal(difficulty(16, 4), 0.9)
  p.levels[part.skills] = 5
  p.cans = 3
  assert.equal(difficulty(4, 4), hot)
  p.levels.fill(5)
  assert.equal(difficulty(40, 40), 5)
})

test('The chase builds gradually, leaves close racing alone and gives a struggling player room', () => {
  for (const gap of [-90, -18, -6, 0, 6, 90]) assert.equal(racePressure(0, gap, 0, 250, 4), 0)
  for (const gap of [-18, -6, 0, 6]) assert.equal(racePressure(0, gap, 0, 250, 10), 0)
  const effort = (gap: number, deficit = 0) => racePressure(0, gap, deficit, 250, 10)
  assert.ok(effort(12) > 0 && effort(12) < effort(24))
  assert.ok(effort(36) < 0.01 && effort(36) === effort(120))
  assert.ok(effort(25, 42) < effort(25) / 2)
  assert.ok(effort(72, 42) > effort(36, 42))
  assert.ok(effort(-35) < 0 && effort(-35) > effort(-72))
  let pressure = 0
  for (let i = 0; i < 3 / STEP; i++) pressure = racePressure(pressure, 40, 0, 300, 10 + i * STEP)
  assert.ok(pressure > 0.8 && pressure < 1)
  for (let i = 0; i < 2 / STEP; i++) pressure = racePressure(pressure, 0, 0, 250, 13 + i * STEP)
  assert.ok(pressure > 0 && pressure < 0.05)
})

test('Use the gap across laps and switch off both ways for the leader’s last 50 metres', () => {
  for (const playerLeads of [true, false]) {
    const race = new Race(course, freshProfile(), 71)
    race.phase = 'running'
    race.time = 30
    const [lead, chase] = playerLeads ? race.riders : [race.riders[1], race.player]
    Object.assign(lead, { launched: true, position: course.length + 16, lap: 1 })
    Object.assign(chase, { launched: true, position: course.length - 20 })
    race.tick(pedal)
    assert.equal(race.player.ai.pressure, 0)
    const rival = race.riders[1]
    assert.ok(playerLeads ? rival.ai.pressure > 0 : rival.ai.pressure < 0)
    const sign = playerLeads ? 1 : -1
    rival.ai.pressure = sign
    lead.position = LAPS * course.length - 80
    chase.position = lead.position - 80
    lead.lap = chase.lap = LAPS - 1
    race.tick(pedal)
    assert.ok(sign * rival.ai.pressure > 0 && sign * rival.ai.pressure < 0.5)
    lead.position = LAPS * course.length - 50
    race.tick(pedal)
    assert.ok(rival.ai.pressure === 0)
  }
})

test('Pressure affects rival pedalling only, with no displacement, instant acceleration or free consumables', () => {
  const race = new Race(course, freshProfile(), 141)
  function trial(id: number, pressure: number, carry = false, ticks = 180) {
    const r = newRider(id, 0, 0, 0)
    r.ai.pressure = pressure
    for (let i = 0; i < ticks; i++) ride(race, r, { ...pedal, carry })
    return { speed: r.speed, position: r.position, stamina: r.stamina, cans: r.cans }
  }
  assert.deepEqual(trial(0, 1), trial(0, -1))
  assert.deepEqual(trial(1, 1, true), trial(1, -1, true))
  assert.deepEqual(trial(1, 1, false, 1), trial(1, 0, false, 1))
  const normal = trial(1, 0)
  const chasing = trial(1, 1)
  const easing = trial(1, -1)
  assert.ok(chasing.speed > normal.speed && chasing.speed < 1.17 * normal.speed)
  assert.ok(easing.speed < normal.speed && easing.speed > 0.94 * normal.speed)
  assert.equal(chasing.cans, normal.cans)
  assert.equal(chasing.stamina, normal.stamina)
})

test('The title ride, Training and a rider waiting on the start line are exempt', () => {
  for (const race of [
    new Race(course, freshProfile(), 3, 'title'),
    new Race(new TrainingField(), freshProfile(), 3),
  ]) {
    race.phase = 'running'
    race.time = 20
    race.player.launched = true
    race.player.position = 50
    race.tick(pedal)
    assert.ok(race.riders.every((r) => r.ai.pressure === 0))
  }
  const race = new Race(course, freshProfile(), 3)
  while (race.time < 9) race.tick(neutral())
  assert.ok(!race.player.launched && race.riders.every((r) => r.ai.pressure === 0))
})
