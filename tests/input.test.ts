import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { stages } from '../src/game/stages.ts'
import { hopNow, STEP } from '../src/game/rider.ts'
import { boardGap } from '../src/game/barriers.ts'
import { keyTapLead, Input } from '../src/input.ts'
import { RaceCamera, screenOffset, steeringProjection } from '../src/view/camera.ts'
import { brakeForBoards, steer } from './steering.ts'

const course = new Course()

// Exercise the keyboard event listeners and fixed-step simulation together.
// The game itself only sees key presses, never a synthetic successful hop.
function setup(start = 201, speed = 14, track = course) {
  const profile = freshProfile()
  const race = new Race(track, profile, 319)
  race.riders.length = 1
  race.phase = 'running'
  const r = race.player
  Object.assign(r, { launched: true, position: start, side: 0, speed })
  const target = new EventTarget()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  let keys: Input
  try {
    Object.defineProperty(globalThis, 'window', { value: target, configurable: true })
    keys = new Input(profile)
    keys.racing = true
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
  let ms = 0
  function key(code: string, down: boolean, repeat = false, at?: number) {
    const event = Object.assign(new Event(down ? 'keydown' : 'keyup'), { code, repeat })
    Object.defineProperty(event, 'timeStamp', { value: at ?? ms })
    target.dispatchEvent(event)
  }
  const tap = (code: string) => {
    key(code, true)
    key(code, false)
  }
  function frames(n = 1, aim = 0, brake = false) {
    for (let i = 0; i < n; i++) {
      const input = keys.read(race, STEP)
      input.steer = steer(race, aim)
      if (brake) input.brake = brakeForBoards(race)
      race.tick(input)
      ms += STEP * 1000
    }
  }
  const hops = () => race.events.filter((e) => e.kind === 'hop').length
  key('KeyW', true)
  return { r, race, key, tap, frames, hops, keys, profile }
}

test('Screen steering follows the projected bike on hills, banks and reverse courses', () => {
  for (const i of stages.keys())
    for (const reverse of [false, true]) {
      const track = new Course(false, i, reverse)
      const { r, race, keys, key, profile } = setup(0, 12, track)
      key('KeyW', false)
      profile.steering = 'screen'
      keys.enableTouch()
      // Sample the full course. Aim along the projected tangent while
      // approaching it from both sides, then point straight ahead.
      for (let s = 0; s < track.length; s += 13) {
        r.position = s
        const here = track.frame(s)
        const ahead = { x: here.x + Math.cos(here.yaw), y: here.y + here.slope, z: here.z + Math.sin(here.yaw) }
        for (const auto of [false, true]) {
          const view = new RaceCamera().update(race, 844 / 390, true, auto, STEP, true)
          const a = screenOffset(view, here)
          const b = screenOffset(view, here, ahead)
          const angle = Math.atan2(b.y - a.y, b.x - a.x)
          keys.touch.point(Math.cos(angle), Math.sin(angle), steeringProjection(view, here))
          for (const yaw of [-0.55, 0, 0.55]) {
            r.yaw = yaw
            const input = keys.read(race, STEP)
            assert.ok(input.pedal && !input.brake)
            assert.ok(
              Math.abs(input.steer + Math.sign(yaw)) < 0.01,
              [track.event.name, reverse, s, auto, yaw, input.steer].join(' '),
            )
          }
        }
      }
    }
})

test('Rider steering continues through a Brake hold and release', () => {
  const { keys, key, race, profile } = setup()
  key('KeyW', false)
  profile.steering = 'rider'
  keys.enableTouch()
  keys.touch.drag(-0.6, -1)
  keys.touch.brakeHeld = true
  const braking = keys.read(race, STEP)
  assert.ok(braking.brake && !braking.pedal && braking.steer < 0)
  assert.equal(braking.brakePressure, 1)
  keys.touch.brakeHeld = false
  const rolling = keys.read(race, STEP)
  assert.ok(rolling.pedal && !rolling.brake && rolling.steer < 0)
})

test('Switching from Screen steering to keyboard leaves the keys in charge', () => {
  const { keys, key, race, profile } = setup()
  key('KeyW', false)
  profile.steering = 'screen'
  keys.enableTouch()
  keys.touch.point(0, 1, steeringProjection({ height: 1 }))
  keys.touch.brakeHeld = true
  const braking = keys.read(race, STEP)
  assert.ok(braking.brake && !braking.pedal)
  key('KeyA', true)
  key('KeyW', true)
  const keyboard = keys.read(race, STEP)
  assert.ok(keyboard.pedal && !keyboard.brake && !keyboard.touchSteering)
  assert.equal(keyboard.steer, -1)
})

test('Space, C and L neither drive the bike, fire shortcuts nor steal touch focus', () => {
  for (const code of ['Space', 'KeyC', 'KeyL']) {
    const { r, keys, key, tap, frames, hops } = setup(43, 0)
    key('KeyW', false)
    keys.enableTouch()
    keys.command = () => assert.fail('Unexpected command from ' + code)
    keys.unlock = () => assert.fail('Unexpected audio unlock from ' + code)
    tap(code)
    frames()
    key(code, true)
    frames(60)
    key(code, false)
    frames()
    assert.equal(keys.usingTouch, true)
    assert.equal(r.speed, 0)
    assert.equal(hops(), 0)
    assert.ok(!r.sprint && !r.carry && !r.boost)
  }
})

test('Holding W alone pedals without sprinting, hopping or draining stamina', () => {
  const { r, key, frames, hops, race } = setup(43, 0)
  for (let i = 0; i < 12; i++) {
    key('KeyW', true, true)
    frames(12)
    assert.ok(!r.sprint && !r.jump && r.stamina === 1)
  }
  assert.ok(r.speed > 8)
  assert.equal(hops(), 0)
  assert.ok(!race.events.some((event) => event.kind === 'sprint'))
})

test('K gets you up the stairs, even when J is still held from the sprint into them', () => {
  const { foot, crest } = course.runUps[0]
  for (const sprint of [true, false]) {
    const { r, key, frames, hops } = setup(foot - 10, 16)
    r.side = -1.8
    if (sprint) key('KeyJ', true)
    for (let i = 0; i < 155 && r.position < foot; i++) frames(1, -1.8)
    frames(1, -1.8)
    assert.ok(!r.carry && r.speed > 0 && r.position > foot && r.position < foot + 2.5)
    key('KeyK', true)
    frames(1, -1.8)
    assert.ok(r.carry && r.cans === 1 && !r.boost)
    if (sprint) key('KeyJ', false)
    for (let i = 0; i < 320 && r.position < crest - 2; i++) frames(1, -1.8)
    assert.ok(r.carry && r.position >= crest - 2)
    key('KeyK', false)
    frames(60, -1.8)
    assert.ok(!r.carry && r.perfectMounts === 1)
    assert.equal(hops(), 0)
  }
})

test('Lifting W or the pedal stick drops the rider in Montrose sand unless Carry is already down', () => {
  const route = new Course(false, 6)
  const at = route.beach!.start + 20
  for (const mode of ['KeyK', 'stick', 'brake']) {
    for (const save of [false, true]) {
      const { r, key, frames, keys } = setup(at, 12, route)
      r.side = route.sandLine(at)
      if (mode === 'stick' || mode === 'brake') {
        key('KeyW', false)
        keys.enableTouch()
        keys.touch.drag(0, -1)
      }
      frames(4)
      assert.ok(!r.crash && r.speed > 11)
      if (mode === 'KeyK') {
        key('KeyW', false)
        if (save) key(mode, true)
      } else {
        keys.touch.carry = save
        if (mode === 'brake') keys.touch.brakeHeld = true
        else keys.touch.coast()
      }
      frames()
      assert.equal(!!r.crash, !save)
      assert.equal(r.carry, save)
    }
  }
})

test('A J tap hops on the very first tick after release, even between ticks', () => {
  for (const duration of [0, 4, 12, 20]) {
    const { r, key, frames, hops, race } = setup(42)
    key('KeyJ', true)
    frames(duration)
    if (duration) assert.ok(r.hopLoad && !r.jump && !r.sprint)
    key('KeyJ', false)
    frames()
    assert.ok(r.jump > 0 && !r.sprint && !r.boost)
    frames(90)
    assert.equal(hops(), 1)
    assert.equal(r.jump, 0)
    assert.equal(r.cans, 1)
    assert.ok(!race.events.some((e) => e.kind === 'sprint'))
  }
})

test('J pedals immediately and holds a sprint, K carries only while held', () => {
  const { r, key, frames, hops, keys, race } = setup(43)
  key('KeyW', false)
  key('KeyJ', true)
  assert.ok(keys.read(race, STEP).pedal)
  frames(26)
  assert.ok(r.sprint && !r.jump && !r.boost)
  key('KeyJ', false)
  frames(42)
  assert.ok(!r.sprint && !r.jump && hops() === 0)
  key('KeyK', true)
  frames(42)
  assert.ok(r.carry)
  key('KeyK', false)
  frames()
  assert.ok(!r.carry)
})

test('J + K hands control to the remaining key in either order, with no hop or second drink', () => {
  for (const first of ['KeyJ', 'KeyK']) {
    const second = first === 'KeyJ' ? 'KeyK' : 'KeyJ'
    for (const gap of [0, 1, 3, 5]) {
      for (const reverse of [true, false]) {
        const { key, frames, r, hops, race } = setup(90)
        r.cans = 3
        key(first, true)
        frames(gap)
        key(second, true)
        if (gap) {
          frames()
          assert.ok(r.boost > 0)
          for (let i = 0; i < 9; i++) {
            key(first, true, true)
            key(second, true, true)
            frames(21)
          }
        }
        const remaining = reverse ? first : second
        key(reverse ? second : first, false)
        if (gap) {
          frames()
          assert.equal(r.sprint, remaining === 'KeyJ')
          assert.equal(r.carry, remaining === 'KeyK')
          frames(35)
        }
        key(remaining, false)
        frames()
        assert.equal(r.cans, 2)
        assert.equal(hops(), 0)
        assert.ok(!r.queuedHop && !r.carry && !r.sprint)
        assert.deepEqual(
          race.events.filter((e) => ['boost', 'carry', 'mount', 'sprint'].includes(e.kind)).map((e) => e.kind),
          gap === 0 ? ['boost'] : remaining === 'KeyJ' ? ['boost', 'sprint'] : ['boost', 'carry', 'mount'],
        )
      }
    }
  }
})

test('Letting go of J in flight shoulders the bike as soon as the wheels land', () => {
  const { r, key, frames, tap, hops } = setup(90)
  tap('KeyJ')
  frames(8)
  assert.ok(r.jump)
  key('KeyJ', true)
  key('KeyK', true)
  frames(4)
  key('KeyJ', false)
  frames()
  assert.ok(r.jump && !r.carry && r.boost)
  frames(90)
  assert.ok(!r.jump && r.carry && !r.sprint && !r.queuedHop)
  assert.equal(hops(), 1)
})

test('Only overlapping keys spend a can. A second J tap is never a boost', () => {
  for (const delay of [0, 3, 14, 25]) {
    const { key, tap, frames, r, hops } = setup(43)
    tap('KeyJ')
    frames(delay)
    tap('KeyJ')
    frames(40)
    assert.equal(hops(), 1)
    assert.ok(!r.boost && r.cans === 1)
    key('KeyK', true)
    frames(3)
    assert.ok(!r.boost && r.cans === 1)
  }
})

test('Remapped chords, a direct boost and carry, and an empty rack all respect their own controls', () => {
  const { keys, key, tap, race } = setup(43)
  const read = () => keys.read(race, STEP)
  assert.equal(keys.label('boost'), 'J+K')
  tap('KeyC')
  assert.ok(!read().carry)
  tap('KeyK')
  assert.ok(read().carry)
  tap('ShiftLeft')
  assert.ok(read().boost)
  keys.bindings.sprint = 'KeyU'
  keys.bindings.carry = 'KeyI'
  assert.equal(keys.label('boost'), 'U+I')
  key('KeyU', true)
  tap('KeyI')
  key('KeyU', false)
  assert.ok(read().boost)
  assert.ok(!read().boost)
  key('KeyI', true)
  tap('KeyU')
  key('KeyI', false)
  keys.consume()
  assert.ok(!read().boost)
  race.player.cans = 0
  key('KeyI', true)
  tap('KeyU')
  const empty = read()
  race.tick(empty)
  assert.ok(empty.carry && !empty.jump && !race.player.boost && !race.player.jump && race.player.carry)
  keys.release()
  assert.ok(!read().carry)
})

test('Switch straight from a boosted run to a sprint or from a boosted sprint to a run', () => {
  for (const held of ['KeyJ', 'KeyK']) {
    const { r, key, frames, race, hops } = setup(43)
    key('KeyW', false)
    key(held, true)
    frames(40)
    const next = held === 'KeyJ' ? 'KeyK' : 'KeyJ'
    key(next, true)
    frames(4)
    assert.ok(r.boost && !r.cans)
    assert.equal(r.carry, held === 'KeyK')
    assert.equal(r.sprint, held === 'KeyJ')
    key(held, false)
    frames()
    assert.equal(r.carry, next === 'KeyK')
    assert.equal(r.sprint, next === 'KeyJ')
    frames(36)
    key(next, false)
    frames()
    assert.ok(!r.carry && !r.sprint && !r.queuedHop)
    assert.equal(hops(), 0)
    assert.equal(race.events.filter((e) => e.kind === 'boost').length, 1)
  }
})

test('With K held, J boosts on that tick and keeps the bike on the shoulder until K comes up', () => {
  const { r, key, frames, race, hops } = setup(43, 10.5)
  key('KeyW', false)
  key('KeyK', true)
  frames(36)
  assert.ok(r.carry && r.onFoot === 1 && !r.boost)
  const speed = r.speed
  r.cans = 2
  key('KeyJ', true)
  frames()
  assert.ok(r.carry && r.boost && r.speed > speed + 2.9)
  assert.equal(r.cans, 1)
  key('KeyJ', true, true)
  frames(8)
  key('KeyJ', false)
  frames(90)
  assert.ok(r.carry && r.boost && r.speed > speed + 2.5 && !r.sprint)
  assert.equal(hops(), 0)
  assert.equal(race.events.filter((e) => e.kind === 'mount').length, 0)
  key('KeyK', false)
  frames()
  assert.ok(!r.carry && r.boost && !r.jump && !r.queuedHop)
  frames(105)
  assert.equal(r.cans, 1)
  assert.equal(race.events.filter((e) => e.kind === 'boost').length, 1)
})

test('A slow render preserves the stance held before the other key came down', () => {
  for (const [held, pressed] of [
    ['KeyJ', 'KeyK'],
    ['KeyK', 'KeyJ'],
  ]) {
    const { r, keys, key, race } = setup(43)
    key(held, true, false, 1000)
    key(pressed, true, false, 1210)
    key(pressed, false, false, 1240)
    race.tick(keys.read(race, STEP, 1250))
    assert.equal(r.carry, held === 'KeyK')
    assert.equal(r.sprint, held === 'KeyJ')
    assert.ok(r.boost && !r.jump && !r.cans)
  }
})

test('Consuming a held chord at a menu cancels both halves', () => {
  const { keys, key, race } = setup(43)
  key('KeyJ', true)
  key('KeyK', true)
  keys.consume()
  const input = keys.read(race, STEP)
  assert.ok(!input.carry && !input.sprint && !input.jump && !input.boost)
})

test('An active sprint can boost with K, then release and tap J immediately for a hop', () => {
  const { r, key, frames, tap, hops } = setup(43)
  key('KeyJ', true)
  frames(25)
  assert.ok(r.sprint)
  const speed = r.speed
  key('KeyK', true)
  frames()
  assert.ok(r.boost && r.sprint && !r.carry && r.speed > speed + 2.9)
  key('KeyK', false)
  frames()
  assert.ok(r.sprint && !r.carry && !r.cans)
  key('KeyJ', false)
  frames(2)
  tap('KeyJ')
  frames()
  assert.equal(hops(), 1)
  assert.ok(r.jump && !r.sprint && !r.carry)
})

test('A slow frame uses event time to distinguish a J tap, a sprint and a K-first chord', () => {
  const { keys, key, race } = setup(43)
  key('KeyJ', true, false, 1000)
  key('KeyJ', false, false, 1040)
  assert.ok(keys.read(race, STEP, 1400).jump)
  key('KeyJ', true, false, 1500)
  key('KeyJ', false, false, 1700)
  assert.ok(!keys.read(race, STEP, 1900).jump)
  key('KeyK', true, false, 2000)
  for (let i = 0; i < 18; i++) assert.ok(!keys.read(race, STEP, 2020).carry)
  key('KeyJ', true, false, 2042)
  const chord = keys.read(race, STEP, 2210)
  assert.ok(chord.boost && !chord.jump && !chord.carry)
})

test('Holding J never repeats. Release and tap again to hop out of a sprint', () => {
  const { r, key, frames, hops, tap } = setup(43)
  key('KeyJ', true)
  for (let i = 0; i < 12; i++) {
    key('KeyJ', true, true)
    frames(9)
  }
  assert.ok(r.sprint && !r.jump && !r.boost && !hops())
  key('KeyJ', false)
  frames(2)
  tap('KeyJ')
  frames(32)
  assert.ok(r.jump && r.manualHop && !r.sprint && !r.boost)
  assert.equal(hops(), 1)
})

test('A J tap can be queued before landing, but carrying takes priority', () => {
  const { r, tap, frames, hops, key } = setup(48)
  tap('KeyJ')
  frames(54)
  assert.ok(r.jump && r.jumpVelocity < 0)
  tap('KeyJ')
  frames()
  assert.ok(r.queuedHop > 0 && r.jumpVelocity < 0)
  frames(26)
  assert.ok(r.manualHop && r.jump > 0 && r.queuedHop === 0)
  assert.equal(hops(), 2)
  frames(85)
  key('KeyK', true)
  frames(42)
  tap('KeyJ')
  frames(10)
  key('KeyK', false)
  frames(80)
  assert.ok(!r.jump && !r.carry)
  assert.equal(hops(), 2)
})

test('The keyboard cue leaves time to tap for every plank in both directions, including the Vegas triple', () => {
  for (const stage of stages.keys()) {
    for (const reverse of [false, true]) {
      const route = new Course(false, stage, reverse)
      for (const delay of [0, 12, 24, 30])
        for (const stroke of [0, 3, 9, 12]) {
          const { r, key, frames, hops } = setup(route.boards[0] - 20, 18, route)
          const ride = (n = 1) => frames(n, 0, true)
          for (const board of route.boards) {
            for (let i = 0; i < 480 && !hopNow(r, boardGap(route, r, board), keyTapLead); i++) ride()
            assert.ok(board > r.position)
            // The next cue can appear while the rear wheel is still clearing
            // this plank. Start watching as soon as the front wheel clears.
            ride(delay)
            key('KeyJ', true)
            ride(stroke)
            key('KeyJ', false)
            for (let i = 0; i < 300 && r.passedBoard !== board && !r.crash; i++) ride()
            assert.ok(
              r.passedBoard === board && !r.boardHit && !r.crash,
              route.event.name + ' delay ' + delay + ' stroke ' + stroke,
            )
          }
          ride(90)
          assert.equal(hops(), route.boards.length)
          assert.equal(r.cleanHops, route.boards.length)
        }
    }
  }
})

test('A hop follows the remapped sprint key. Menu changes and blur cancel pending taps', () => {
  const { r, keys, tap, key, frames, hops } = setup(43)
  keys.bindings.sprint = 'KeyX'
  assert.equal(keys.label('jump'), 'X')
  key('KeyX', true)
  frames(10)
  keys.consume()
  key('KeyX', false)
  frames(35)
  tap('KeyJ')
  frames(35)
  key('KeyX', true)
  frames(5)
  keys.release()
  key('KeyX', false)
  frames(35)
  assert.equal(hops(), 0)
  tap('KeyX')
  frames(32)
  assert.ok(r.manualHop)
  assert.equal(hops(), 1)
})
