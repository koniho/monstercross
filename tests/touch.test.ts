import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { TouchControls } from '../src/touch.ts'
import { steer } from './steering.ts'

function read(touch: TouchControls) {
  const input = neutral()
  touch.apply(input, STEP)
  return input
}

function setup(position = 42, speed = 14) {
  const race = new Race(new Course(), freshProfile(), 593)
  race.riders.length = 1
  race.phase = 'running'
  const r = race.player
  Object.assign(r, { launched: true, position, speed, side: 0 })
  const touch = new TouchControls()
  touch.drag(0, 0)
  function frames(n = 1) {
    for (let k = 0; k < n; k++) race.tick(read(touch))
  }
  return { race, r, touch, frames }
}

test('Thumb stick has a neutral steering band, fine analog control, a brake dead band and simultaneous full lock', () => {
  const t = new TouchControls()
  t.drag(-0.16, 0.55)
  assert.deepEqual(read(t), { ...neutral(), touchSteering: true, pedal: true })
  t.drag(-0.5, 0.1)
  const partial = read(t)
  assert.ok(partial.pedal && partial.steer > -0.5 && partial.steer < -0.2)
  t.drag(0.5, 0.64)
  const turning = read(t)
  assert.equal(turning.steer, -partial.steer)
  assert.ok(turning.brake && !turning.pedal && turning.brakePressure! > 0.3 && turning.brakePressure! < 0.7)
  t.drag(0.1, 0.37)
  assert.equal(read(t).brake, true)
  t.drag(1, 0.48)
  assert.equal(read(t).brake, false)
  t.drag(1, 0.25)
  assert.deepEqual(read(t), { ...neutral(), touchSteering: true, steer: 1, pedal: true })
  t.drag(-2, 4)
  assert.deepEqual(read(t), { ...neutral(), touchSteering: true, steer: -1, brake: true, brakePressure: 1 })
  t.coast()
  assert.deepEqual(read(t), neutral())
})

test('A long swipe unwinds close to the rim and never turns the opposite way on return', () => {
  // Landscape phone. Full lock is about 45 CSS pixels from first contact.
  const radius = 390 * 0.37 * 0.31
  for (const side of [-1, 1]) {
    const t = new TouchControls()
    const drag = (pixels: number) => {
      t.drag((side * pixels) / radius, 0.5)
      const input = read(t)
      assert.ok(input.pedal && !input.brake)
      return side * input.steer
    }
    assert.ok(drag(7) === 0)
    const slight = drag(10)
    assert.ok(slight > 0 && slight < 0.05)
    assert.equal(drag(45), 1)
    assert.equal(drag(110), 1)
    const easing = drag(95)
    assert.ok(easing > 0.7 && easing < 0.8)
    for (const pixels of [60, 40, 20, 0]) assert.ok(drag(pixels) === 0)
    assert.equal(drag(-45), -1)
    drag(110)
    t.coast()
    assert.equal(drag(45), 1)
  }
})

test('Dragging reaches a turn and unwinds sooner while keys and gamepad retain their response', () => {
  const { touch, r, frames } = setup()
  touch.drag(1, 0)
  frames(6)
  assert.ok(r.steer > 0.5 && r.steer < 0.6)
  frames(36)
  assert.equal(r.steer, 1)
  touch.drag(0, 0)
  frames(9)
  assert.ok(r.steer > 0 && r.steer < 0.1)
  frames(20)
  assert.equal(r.steer, 0)

  for (const steer of [1, -0.6]) {
    const { race, r } = setup()
    for (let i = 0; i < 6; i++) race.tick({ ...neutral(), pedal: true, steer })
    const original = steer * (1 - (1 + 18 * 6 * STEP) * Math.exp(-18 * 6 * STEP))
    assert.ok(Math.abs(r.steer - original) < 1e-10)
  }
})

test('A deeper pull slows the bike more, full pull matches a key brake and overrides a sprint', () => {
  const speeds = [0, 0.6, 0.8, 1].map((y) => {
    const { touch, frames, r } = setup()
    touch.pressHop(false)
    frames(33)
    assert.ok(r.sprint)
    touch.drag(0, y)
    frames(18)
    assert.equal(r.sprint, y === 0)
    return r.speed
  })
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] < speeds[i - 1])
  const { race, frames, touch, r } = setup()
  touch.pressHop(false)
  frames(33)
  for (let i = 0; i < 18; i++) race.tick({ ...neutral(), brake: true })
  assert.equal(r.speed, speeds.at(-1))
})

test('Hop launches once, short taps hop on release, holds sprint without a hop, cancellation does neither', () => {
  const t = new TouchControls()
  t.pressHop(true)
  assert.equal(read(t).action, true)
  t.releaseHop()
  assert.deepEqual(read(t), neutral())
  for (const span of [0, 12, 25, 32, 60]) {
    const { touch, frames, r, race } = setup()
    touch.pressHop(false)
    frames(span)
    assert.ok(!r.jump)
    assert.equal(r.sprint, span >= 32)
    touch.releaseHop()
    frames()
    assert.ok(!r.sprint)
    assert.equal(r.manualHop, span < 32)
    frames(90)
    assert.equal(race.events.filter((e) => e.kind === 'hop').length, span < 32 ? 1 : 0)
  }
  t.pressHop(false)
  t.releaseHop(true)
  assert.deepEqual(read(t), neutral())
})

test('A swipe at a plank spends one can without jumping, even if the finger crosses the threshold twice', () => {
  for (const cans of [0, 1, 2]) {
    const { touch, frames, r, race } = setup(new Course().boards[0] - 5)
    r.cans = cans
    touch.pressHop(false)
    frames(4)
    touch.swipeUp()
    frames()
    touch.swipeUp()
    touch.releaseHop()
    frames(2)
    assert.equal(r.cans, Math.max(cans - 1, 0))
    assert.equal(race.events.filter((e) => e.kind === 'boost').length, Math.min(1, cans))
    assert.ok(!r.jump && !r.queuedHop && !r.sprint)
  }
  const t = new TouchControls()
  t.drag(0, 1)
  t.pressHop(false)
  t.swipeUp()
  t.releaseHop()
  assert.ok(!read(t).boost)
  t.drag(0, 0)
  assert.deepEqual(read(t), { ...neutral(), touchSteering: true, pedal: true })
})

test('Carry is held independently of steering, lifting it remounts and clearing drops all pending actions', () => {
  const { touch, r, frames } = setup()
  touch.carry = true
  touch.drag(0.42, 0)
  frames(34)
  assert.ok(r.carry && r.steer > 0)
  touch.carry = false
  frames()
  assert.ok(!r.carry && r.steer > 0 && touch.driving)
  touch.pressHop(false)
  touch.swipeUp()
  touch.carry = true
  touch.clear()
  touch.releaseHop()
  assert.deepEqual(read(touch), neutral())
})

test('Two separate Hop taps while pedaling can clear the two planks', () => {
  const course = new Course()
  const { touch, r, race } = setup(course.boards[0] - 12, 17)
  let taps = 0,
    release = 0
  for (let i = 0; i < 600 && (r.position < course.boards[1] || r.jump > 0); i++) {
    const input = neutral()
    if (release && i === release) touch.releaseHop()
    if (taps < 2 && course.boards[taps] - r.position < r.speed * 0.47) {
      touch.pressHop(false)
      taps++
      release = i + 12
    }
    touch.apply(input, STEP)
    input.steer = steer(race)
    race.tick(input)
  }
  assert.equal(taps, 2)
  assert.equal(r.cleanHops, 2)
  assert.equal(r.cans, 1)
})
