import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import type { RaceEvent } from '../src/game/rider.ts'
import { Haptics } from '../src/haptics.ts'

function setup(stage = 0) {
  const pulses: VibratePattern[] = []
  const motor = new Haptics((pattern) => {
    pulses.push(pattern)
    return true
  })
  const race = new Race(new Course(false, stage), freshProfile(), 42)
  race.phase = 'running'
  const p = race.player
  p.speed = 15
  function frame(seconds: number, ...kinds: RaceEvent[]) {
    race.time += seconds
    for (const kind of kinds) race.emit(kind, 0)
    motor.update(race, true)
    race.events.length = 0
  }
  return { race, p, frame, motor, pulses }
}

test('A sand fall has one muted pulse on contact', () => {
  const { p, frame, pulses } = setup(6)
  p.crash = p.sandFallTime = 1.28
  frame(0.4)
  assert.deepEqual(pulses, [])
  frame(0.14, 'crash')
  assert.deepEqual(pulses, [32])
})

test('Only the player kicks the motor. A hit can interrupt the surface, a crash overrides the plank', () => {
  const { race, p, frame, pulses } = setup()
  for (const kind of ['rail', 'bump', 'check', 'plank', 'land', 'crash', 'carry', 'step', 'tread', 'mount'] as const)
    race.emit(kind, 4)
  frame(0)
  assert.deepEqual(pulses, [])
  p.surface = 'cobbles'
  frame(0)
  race.emit('rail', 0, 0.5)
  frame(0.02)
  frame(0.02, 'plank', 'bump', 'crash')
  frame(0.02, 'bump', 'rail')
  assert.deepEqual(pulses, [10, 27, [62, 42, 29]])
  frame(0.4, 'plank', 'bump')
  frame(0.3, 'check')
  assert.deepEqual(pulses.slice(-2), [42, 32])
})

test('No terrain in the air. Landing after a brush with a rival still registers once', () => {
  const { race, p, frame, pulses } = setup()
  p.jump = 1.4
  p.surface = 'water'
  frame(0.04, 'hop', 'air', 'splash')
  frame(0.2, 'bump')
  p.jump = 0
  frame(0.15, 'land', 'skid', 'clean')
  assert.deepEqual(pulses, [17, 23])
  race.emit('land', 0, 0.65)
  frame(0.75)
  assert.equal(pulses.at(-1), 38)
})

test('Downhill treads give short spaced taps and yield to an impact', () => {
  const { p, frame, pulses } = setup()
  p.surface = 'wood'
  frame(0, 'tread')
  frame(0.05, 'tread')
  frame(0.06, 'tread')
  frame(0.01, 'tread', 'rail')
  assert.deepEqual(pulses, [6, 6, 15])
})

test('Shouldering and foot plants replace the tyre rhythm until remount', () => {
  const { p, frame, pulses } = setup()
  p.surface = 'wood'
  p.carry = true
  frame(0, 'carry')
  for (let i = 0; i < 3; i++) {
    p.position += 6.1
    frame(0.19, 'step')
    frame(0.02)
  }
  p.carry = false
  frame(0.09, 'mount')
  assert.deepEqual(pulses, [[14, 54, 25], 9, 9, 9, 18])
})

test('Ground pulses follow distance. Firm lines feel gentler and stops stay quiet', () => {
  const { race, p, frame, pulses } = setup(6)
  p.surface = 'mud'
  p.position = 10
  frame(0)
  frame(1)
  p.position += 4
  frame(0.2)
  p.balance = 1
  p.position += 4
  frame(0.2)
  assert.deepEqual(pulses, [17, 17])
  p.position += 4
  frame(0.2)
  assert.equal(pulses.at(-1), 9)
  p.surface = 'sand'
  p.sandGrip = 1
  frame(0.3)
  p.position += 7
  p.sandGrip = 0
  frame(0.5)
  assert.deepEqual(pulses.slice(-2), [7, 13])
  const count = pulses.length
  p.speed = 0
  p.position += 7
  frame(1)
  p.speed = 14
  p.crash = 0.1
  frame(1)
  p.crash = 0
  p.surface = 'ice'
  frame(1)
  p.surface = 'dirt'
  frame(1)
  assert.equal(pulses.length, count)
})

test('Frame rate cannot flood the motor, and stopping cancels the active pattern only once', () => {
  const { race, p, frame, motor, pulses } = setup()
  p.surface = 'cobbles'
  for (let i = 0; i < 120; i++) {
    p.position += 0.33
    frame(1 / 120)
  }
  assert.ok(pulses.length >= 3 && pulses.length <= 6)
  frame(0.01, 'crash')
  motor.stop()
  motor.stop()
  motor.update(race, false)
  assert.deepEqual(pulses.slice(-2), [[62, 42, 29], 0])
  pulses.length = 0
  race.emit('carry', 0)
  motor.update(race, false)
  race.phase = 'coast'
  motor.update(race, true)
  assert.deepEqual(pulses, [])
})

test('A browser denying vibration cannot interrupt the race', () => {
  const { race } = setup()
  const denied = new Haptics(() => {
    throw new Error('Denied')
  })
  race.emit('land', 0)
  denied.update(race, true)
  assert.equal(denied.available, false)
  denied.update(race, true)
  denied.stop()
})

test('A controller gets longer two-motor pulses, and a thud outlasts the ground', () => {
  const { race, p, motor, pulses } = setup()
  const effects: GamepadEffectParameters[] = []
  let resets = 0
  const pad = {
    playEffect: async (_: string, effect: GamepadEffectParameters = {}) => (
      effects.push(effect),
      'complete' as const
    ),
    reset: async () => (resets++, 'complete' as const),
  }
  const frame = (seconds: number, ...kinds: RaceEvent[]) => {
    race.time += seconds
    for (const kind of kinds) race.emit(kind, 0)
    motor.update(race, true, pad)
    race.events.length = 0
  }
  p.surface = 'cobbles'
  frame(0, 'plank', 'bump')
  assert.deepEqual(effects, [{ duration: 140, strongMagnitude: 0.8, weakMagnitude: 0.45 }])
  // The phone would already be free for the next cobble here.
  p.position += 5
  frame(0.1)
  assert.equal(effects.length, 1)
  p.position += 5
  frame(0.1)
  assert.equal(effects.length, 2)
  assert.ok(effects[1].strongMagnitude! < 0.1 && effects[1].weakMagnitude! > 0.3)
  frame(0.01, 'crash')
  assert.equal(effects.at(-1)!.strongMagnitude, 1)
  motor.stop()
  motor.stop()
  assert.equal(resets, 1)
  assert.deepEqual(pulses, [])
  // Touching the screen hands the pulses back to the phone.
  race.emit('land', 0)
  motor.update(race, true)
  assert.deepEqual(pulses, [23])
})

test('Unplugging a controller during an effect cannot interrupt the race', async () => {
  const { race, motor } = setup()
  const gone = async () => Promise.reject(new Error('Disconnected'))
  race.emit('crash', 0)
  motor.update(race, true, { playEffect: gone, reset: gone })
  motor.stop()
  await new Promise((resolve) => setTimeout(resolve))
})

test('A false start thumps once before the whistle', () => {
  const { race, p, frame, pulses } = setup()
  race.phase = 'ready'
  p.speed = 0
  frame(0)
  assert.deepEqual(pulses, [])
  frame(0, 'early')
  frame(0)
  assert.deepEqual(pulses, [32])
})
