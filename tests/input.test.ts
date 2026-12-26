import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { TrainingField, sandPit } from '../src/game/field.ts'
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

test('R and the left bumper leave touch controls active on the track and in Training', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const buttons = Array.from({ length: 16 }, (_, index) => ({ pressed: index === 4, value: 0 }))
  const navigator = { getGamepads: () => [{ connected: true, buttons, axes: [0, 0] }] }
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  for (const track of [course, new TrainingField()]) {
    const { keys, tap } = setup(0, 0, track)
    const commands: string[] = []
    keys.command = (key) => commands.push(key)
    keys.enableTouch()
    tap('KeyR')
    keys.pollPad()
    assert.deepEqual(commands, [])
    assert.ok(keys.usingTouch)
  }
})

test('D-pad up pedals, but pushing the stick up does not', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  const axes = [0, 0]
  const navigator = { getGamepads: () => [{ connected: true, buttons, axes }] }
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  const { race, keys, key, profile } = setup(0, 0)
  profile.stickAim = false
  // setup() starts out pedalling with W.
  key('KeyW', false)
  keys.consume()
  const pedals = () => {
    keys.pollPad()
    return keys.read(race, 1 / 60).pedal
  }
  assert.equal(pedals(), false)
  buttons[12].pressed = true
  assert.equal(pedals(), true)
  // Held through a restart in Training, it waits for a fresh press.
  keys.resetTrainingKeys()
  assert.equal(pedals(), false)
  buttons[12].pressed = false
  assert.equal(pedals(), false)
  buttons[12].pressed = true
  assert.equal(pedals(), true)
  buttons[12].pressed = false
  axes[1] = -1
  assert.equal(pedals(), false)
})

test('An aimed stick rides toward where it points, like the thumb on a phone', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  const axes = [0, 0]
  const navigator = { getGamepads: () => [{ connected: true, buttons, axes }] }
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  const { race, r, keys, key, profile } = setup(20, 8)
  key('KeyW', false)
  keys.consume()
  const read = (x: number, y: number) => {
    axes[0] = x
    axes[1] = y
    keys.pollPad()
    return keys.read(race, STEP)
  }
  read(0, 0)
  // With aiming off, the stick only steers.
  assert.equal(profile.stickAim, true, 'aiming is the default')
  profile.stickAim = false
  assert.equal(read(1, 0).steer, 1)
  assert.equal(read(1, 0).pedal, false)
  assert.equal(read(0, -1).pedal, false)
  profile.stickAim = true
  read(0, 0)
  const heading = race.course.yaw(r.position) + r.yaw
  for (const turn of [-1, 1]) {
    const input = read(Math.cos(heading + turn), Math.sin(heading + turn))
    assert.ok(input.pedal && input.touchSteering)
    assert.equal(Math.sign(input.steer), turn)
  }
  const straight = read(Math.cos(heading), Math.sin(heading))
  assert.ok(straight.pedal && straight.steer === 0)
  assert.equal(read(0, 0).pedal, false, 'letting go coasts')
  // The brake wins, and a small nudge does nothing.
  buttons[6].pressed = true
  assert.equal(read(1, 0).pedal, false)
  assert.ok(read(1, 0).brake)
  buttons[6].pressed = false
  read(0, 0)
  assert.equal(read(0.2, 0.1).pedal, false)
  // A stick held while a menu closes waits for the center.
  read(1, 0)
  keys.consume()
  assert.equal(read(1, 0).pedal, false)
  read(0, 0)
  assert.equal(read(1, 0).pedal, true)
})

test('Carry is never a free downhill brake. A keyboard or touch lift at speed causes one fall', () => {
  const city = new Course(false, 'alley')
  for (const touch of [false, true])
    for (const slow of [false, true]) {
      const { race, r, keys, key, frames } = setup(city.lower!.start + 3, 18, city)
      frames(65)
      assert.ok(!r.sprint && r.speed > 19.5)
      if (slow) {
        key('KeyS', true)
        frames(25)
        key('KeyS', false)
        assert.ok(r.speed < 16)
      }
      if (touch) {
        keys.enableTouch()
        keys.touch.carry = true
      } else key('KeyK', true)
      frames(24)
      assert.equal(r.carry, slow)
      assert.equal(!!r.crash, !slow)
      assert.equal(r.carrySlide, !slow)
      if (!slow) {
        assert.equal(r.overBars, 0)
        assert.equal(r.stamina, 0.7)
        frames(105)
        assert.ok(r.carry && !r.crash)
        assert.equal(race.events.filter((e) => e.kind === 'crash').length, 1)
      }
    }
})

test('A sprint boost chord spends a can at speed. Releasing J into a fast dismount still crashes', () => {
  const { race, r, key, frames } = setup(43, 19.6)
  r.cans = 1
  key('KeyJ', true)
  key('KeyK', true)
  frames(14)
  assert.ok(!r.carry && r.boost && !r.crash && r.cans === 0)
  key('KeyJ', false)
  frames()
  assert.ok(r.crash && !r.carry && !r.boost)
  assert.equal(race.events.filter((e) => e.kind === 'crash').length, 1)
})

test('Screen steering follows the projected bike on hills, banks and reverse courses', () => {
  for (const i of stages.keys())
    for (const reverse of [false, true]) {
      const track = new Course(false, i, reverse)
      const { r, race, keys, key } = setup(0, 12, track)
      key('KeyW', false)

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

test('Dragging the phone stick from a stop plants a foot until the bike faces the new heading', () => {
  for (const track of [new TrainingField(), course, new Course(false, 0, true)]) {
    for (const delay of [0, 12]) {
      const { keys, key, r, race } = setup(track.field ? -30 : 10, 0, track)
      key('KeyW', false)
      keys.enableTouch()
      const tick = () => race.tick(keys.read(race, STEP))
      const lens = { vertical: 1, across: 0, bearing: 0 }
      const side = delay ? -1 : 1
      const target = track.yaw(r.position) + side * 1.27
      // A real pointer starts centred, even when the thumb is about to turn.
      keys.touch.point(0, 0, lens)
      for (let i = 0; i < delay; i++) tick()
      keys.touch.point(Math.cos(target), Math.sin(target), lens)
      const start = [r.position, r.side, r.spin]
      for (let i = 0; i < 40; i++) tick()
      assert.ok(r.pivoting && r.carry && r.onFoot === 1 && !r.stride, 'expected a planted turn')
      assert.ok(r.yaw * side > 0.3 && r.speed === 0)
      assert.ok(Math.hypot(r.position - start[0], r.side - start[1]) < 1e-8)
      assert.equal(r.spin, start[2])
      for (let i = 0; i < 100; i++) tick()
      assert.ok(!r.carry && !r.pivoting && r.speed > 3)
      assert.ok(Math.cos(track.yaw(r.position) + r.yaw - target) > 0.99)
      assert.deepEqual(
        race.events.filter((e) => e.kind === 'carry' || e.kind === 'mount').map((e) => e.kind),
        ['carry', 'mount'],
      )
    }
  }
})

test('A phone turn away from a wheel pinned against race tape remounts once aligned', () => {
  for (const side of [-1, 1]) {
    const { keys, key, r, race } = setup(4, 3)
    key('KeyW', false)
    keys.enableTouch()
    r.side = side * (course.width(r.position) - 0.76)
    r.yaw = (side * Math.PI) / 2
    const tick = () => race.tick(keys.read(race, STEP))
    const lens = { vertical: 1, across: 0, bearing: 0 }
    keys.touch.point(0, 0, lens)
    for (let i = 0; i < 24; i++) tick()
    assert.ok(r.blocked && r.speed > 1 && r.groundSpeed < 0.12)
    const heading = course.yaw(r.position)
    keys.touch.point(Math.cos(heading), Math.sin(heading), lens)
    for (let i = 0; i < 32; i++) tick()
    assert.ok(r.pivoting && !r.speed)
    for (let i = 0; i < 110; i++) tick()
    assert.ok(!r.carry && r.groundSpeed > 2 && r.position > 5)
    assert.equal(race.events.filter((e) => e.kind === 'carry').length, 1)
  }
})

test('The phone stick keeps a straight start, a rolling turn and a whistle launch on the bike', () => {
  for (const mode of ['straight', 'rolling', 'launch']) {
    const { keys, key, r, race } = setup(5, mode === 'rolling' ? 1 : 0)
    key('KeyW', false)
    keys.enableTouch()
    const lens = { vertical: 1, across: 0, bearing: 0 }
    if (mode === 'launch') r.launched = false
    keys.touch.point(0, 0, lens)
    if (mode !== 'straight') keys.touch.point(0, 1, lens)
    for (let i = 0; i < 28; i++) {
      race.tick(keys.read(race, STEP))
      assert.ok(!r.carry && r.speed > 0)
    }
    if (mode === 'launch') assert.equal(race.launch, 'perfect')
    else if (mode === 'straight') assert.equal(r.steer, 0)
    else assert.ok(r.yaw > 0)
  }
})

test('Lifting the thumb mid-pivot stays on foot until a new pedal or carry press', () => {
  for (const run of [true, false]) {
    const { keys, key, r, race } = setup(-30, 0, new TrainingField())
    key('KeyW', false)
    keys.enableTouch()
    const lens = { vertical: 1, across: 0, bearing: 0 }
    const tick = () => race.tick(keys.read(race, STEP))
    keys.touch.point(-1, 0, lens)
    for (let i = 0; i < 38; i++) tick()
    keys.touch.coast()
    for (let i = 0; i < 50; i++) tick()
    assert.ok(r.carry && r.pivoting && r.speed === 0 && r.steer === 0)
    if (run) keys.touch.carry = true
    else keys.touch.point(0, 0, lens)
    for (let i = 0; i < 24; i++) tick()
    assert.ok(r.carry === run && !r.pivoting && r.speed > 2)
  }
})

test('Screen steering continues through a Brake hold and release', () => {
  const { keys, key, race, profile } = setup()
  key('KeyW', false)
  keys.enableTouch()
  const angle = race.course.yaw(race.player.position) + race.player.yaw - 0.6
  keys.touch.point(Math.cos(angle), Math.sin(angle), { vertical: 1, bearing: 0, across: 0 })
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

test('C and L neither drive the bike, fire shortcuts nor steal touch focus', () => {
  for (const code of ['KeyC', 'KeyL']) {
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

test('Space hops on keydown, never pedals and needs a fresh press for the next hop', () => {
  const { r, race, keys, key, tap, frames, hops } = setup(42)
  key('KeyW', false)
  frames()
  keys.command = () => assert.fail('Space must not trigger a menu command')
  key('Space', true)
  const input = keys.read(race, STEP)
  assert.ok(input.jump && !input.pedal && !input.sprint && !input.boost && !input.carry)
  race.tick(input)
  assert.ok(r.manualHop && r.jump > 0)
  frames(90)
  key('Space', true, true)
  key('Space', true)
  frames(30)
  key('Space', false)
  frames()
  assert.equal(hops(), 1)
  assert.equal(r.jump, 0)
  tap('Space')
  frames()
  assert.equal(hops(), 2)
})

test('Space jumps during a held sprint without consuming a can or interrupting the sprint', () => {
  const { r, key, tap, frames, hops, profile, keys } = setup(42)
  profile.bindings.sprint = 'KeyU'
  assert.equal(keys.label('jump'), 'U')
  assert.equal(keys.hopLead, keyTapLead)
  key('KeyU', true)
  frames(26)
  assert.ok(r.sprint)
  assert.equal(keys.label('jump'), 'Space')
  assert.equal(keys.hopLead, 0)
  tap('Space')
  frames()
  assert.ok(r.manualHop && r.jump > 0)
  frames(90)
  assert.ok(r.sprint && !r.jump && !r.boost)
  assert.equal(r.cans, 1)
  key('KeyU', false)
  frames()
  assert.equal(hops(), 1)
  assert.equal(keys.label('jump'), 'Space')
  tap('KeyU')
  frames()
  assert.equal(keys.label('jump'), 'U')
  assert.equal(keys.hopLead, keyTapLead)
  assert.equal(hops(), 2)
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

test('Late K on a stair cannot dodge a stall or spend a can, even when J is still held', () => {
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
    for (let i = 0; i < 36 && !r.crash; i++) frames(1, -1.8)
    assert.ok(r.overBars && !r.carry && r.cans === 1)
    key('KeyK', false)
    for (let i = 0; i < 180 && r.crash; i++) frames(1, -1.8)
    assert.ok(r.stairCarry && r.onFoot === 1)
    for (let i = 0; i < 380 && r.position < crest + 1; i++) frames(1, -1.8)
    assert.ok(r.position >= crest && !r.carry && !r.perfectMounts)
    assert.equal(hops(), 0)
  }
})

test('Lifting W or the pedal stick in the training sand pit is safe only once the bike is fully up', () => {
  const route = new TrainingField()
  const at = sandPit.start + 7
  for (const mode of ['KeyK', 'stick', 'brake']) {
    for (const when of ['never', 'late', 'early']) {
      const { r, key, frames, keys } = setup(at, 12, route)
      r.side = sandPit.z
      if (mode === 'stick' || mode === 'brake') {
        key('KeyW', false)
        keys.enableTouch()
        keys.touch.point(0, 0, steeringProjection({ height: 1 }))
      }
      frames(4)
      assert.ok(!r.crash && r.speed > 11)
      if (when === 'early') {
        if (mode === 'KeyK') key(mode, true)
        else keys.touch.carry = true
        frames(60)
        assert.equal(r.onFoot, 1)
      }
      if (mode === 'KeyK') {
        key('KeyW', false)
        if (when === 'late') key(mode, true)
      } else {
        keys.touch.carry = when !== 'never'
        if (mode === 'brake') keys.touch.brakeHeld = true
        else keys.touch.coast()
      }
      frames()
      assert.equal(!!r.crash, when !== 'early')
      assert.equal(r.carry, when === 'early')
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

test('Letting go of J in a low-speed hop shoulders the bike on landing', () => {
  const { r, key, frames, tap, hops } = setup(90, 7)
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
    const { r, key, frames, race, hops } = setup(43, 5)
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
  frames(48)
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

test('Space and J can clear every plank in both directions on cue, including the Vegas triple', () => {
  for (const stage of stages.keys()) {
    for (const reverse of [false, true]) {
      const route = new Course(false, stage, reverse)
      for (const delay of [0, 12, 24, 30])
        for (const stroke of ['Space', 0, 3, 9, 12] as const) {
          const { r, race, key, keys, frames, hops } = setup(route.boards[0] - 20, 18, route)
          // Isolate key timing from the loose-sand sprint requirement. Another
          // rider has already cut a rut through the Dune Patrol boards.
          if (route.surface(r.position) === 'sand') race.mud.roll(r.position, 0, route.boards.at(-1)! + 20, 0)
          const code = stroke === 'Space' ? 'Space' : 'KeyJ'
          const ride = (n = 1) => frames(n, 0, true)
          for (const board of route.boards) {
            for (let i = 0; i < 480 && !hopNow(r, boardGap(route, r, board), keys.hopLead); i++) ride()
            assert.ok(board > r.position)
            // The next cue can appear while the rear wheel is still clearing
            // this plank. Start watching as soon as the front wheel clears.
            ride(delay)
            key(code, true)
            ride(stroke === 'Space' ? 16 : stroke)
            key(code, false)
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
