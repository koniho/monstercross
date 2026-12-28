import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { MudTracks } from '../src/game/mud.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile, part } from '../src/game/profile.ts'
import { neutral, newRider, STEP } from '../src/game/rider.ts'
import { ride } from '../src/game/physics.ts'
import { rideAI } from '../src/game/ai.ts'
import { steer } from './steering.ts'

const swamp = new Course(false, 4)
const { start, end } = swamp.bogs[1]
const at = (start + end) / 2
const race = () => new Race(swamp, freshProfile(), 335)

test('Fresh mud has no preferred path. Repeated tyre passes deepen branches independently for this race only', () => {
  const field = race()
  const m = field.mud
  assert.equal(m.revision, 0)
  assert.equal(m.best(at, 0), undefined)
  for (let x = -4; x < 4; x += 0.25) assert.equal(m.strength(at, x), 0)
  m.roll(start, 0, at, -2)
  m.roll(at, -2, end, -2)
  m.roll(start, 0, at, 2)
  m.roll(at, 2, end, 2)
  const fork = at + 6
  const light = m.strength(fork, 2)
  assert.ok(light > 0.34 && light < 0.45)
  assert.equal(m.strength(fork, 0), 0)
  assert.ok(m.best(fork, 1)! > 1.7)
  assert.ok(m.best(fork, -1)! < -1.7)
  m.roll(at + swamp.length, -2, end + swamp.length, -2)
  assert.ok(m.strength(fork, -2) > 0.6)
  assert.ok(m.best(fork, 1)! < -1.7)
  assert.equal(m.strength(fork + swamp.length * 2, 2), light)
  const restart = race()
  assert.equal(restart.mud.best(fork, 0), undefined)
  assert.equal(restart.mud.strength(fork, -2), 0)
})

test('A slow pass and a fast pass press the same path, even as the course widens. Parking and dry ground leave no marks', () => {
  const a = new MudTracks(swamp)
  const b = new MudTracks(swamp)
  const x = (s: number) => (4 * (s - start)) / (end - start) - 2.5
  const dry = swamp.boards[0]
  a.roll(dry, -1, dry + 5, 1)
  for (let i = 0; i < 120; i++) a.roll(at, 0, at, 0)
  assert.equal(a.revision, 0)
  a.roll(start, x(start), end, x(end))
  for (let s = start; s < end;) {
    const to = Math.min(end, s + 0.031)
    b.roll(s, x(s), to, x(to))
    s = to
  }
  assert.ok(a.revision > 100)
  assert.equal(a.revision, b.revision)
  assert.deepEqual(a.depth, b.depth)
})

test('Riding the same world path backwards puts the rut under the opposite wheel offset', () => {
  for (const stage of [0, 1, 4]) {
    const c = new Course(false, stage)
    const rev = new Course(false, stage, true)
    const a = new MudTracks(c),
      b = new MudTracks(rev)
    for (const { start, end } of c.bogs) {
      a.roll(start, -2, end, 1)
      b.roll(c.length - end, -1, c.length - start, 2)
      for (let s = start; s < end; s += 0.37) {
        const x = -2 + (3 * (s - start)) / (end - start)
        for (const gap of [-1.25, -0.54, 0, 0.76, 1.1])
          assert.ok(Math.abs(a.strength(s, x + gap) - b.strength(c.length - s, -x - gap)) < 0.0001)
      }
    }
  }
})

test('Only rolling tyres mark the mud. Walking, airborne wheels and crashes leave it untouched', () => {
  for (const mode of ['carry', 'lifting', 'jump', 'crash', 'player', 'rival']) {
    const field = race()
    const r = newRider(mode === 'rival' ? 3 : 0, at, 1.8, 0)
    r.speed = 13
    if (mode === 'crash') r.crash = 0.6
    if (mode === 'carry') Object.assign(r, { carry: true, onFoot: 1 })
    for (let i = 0; i < 0.24 / STEP; i++) {
      ride(field, r, {
        ...neutral(),
        pedal: true,
        carry: mode === 'carry' || mode === 'lifting',
        jump: mode === 'jump' && i === 0,
      })
    }
    assert.ok(r.position > at + 0.8)
    const rolling = mode === 'player' || mode === 'rival' || mode === 'lifting'
    assert.equal(r.tyreMud > 0, rolling, mode)
    assert.equal(field.mud.revision > 0, rolling, mode)
    assert.equal(field.mud.strength(at + 1, 1.8) > 0.3, rolling, mode)
    assert.equal(field.mud.strength(at + 1, 0), 0)
    assert.equal(r.balance, 0, 'no grip from current pass')
  }
})

test('Blackwater limits sprinting even with a full bike, but a packed racing line still pays', () => {
  const first = swamp.segments.find((s) => s.surface === 'mud')!.start
  function speed(level: number, sprint: boolean, packed = false) {
    const profile = freshProfile()
    profile.levels.fill(level)
    const field = new Race(swamp, profile, 335)
    if (packed) field.mud.depth.fill(255)
    const r = Object.assign(field.player, { position: first, side: 0, launched: true, speed: 17 })
    for (let i = 0; i < 1 / STEP; i++) ride(field, r, { ...neutral(), pedal: true, sprint, steer: steer(field) })
    assert.ok(r.surface === 'mud' && !swamp.inBog(r.position) && !r.blocked)
    return r.speed
  }
  for (const level of [0, 5]) {
    const cruise = speed(level, false)
    const sprint = speed(level, true)
    assert.ok(sprint > cruise && sprint < cruise + 1.5 && sprint < 16)
    assert.ok(speed(level, false, true) > sprint)
  }
})

test('Skills carry more speed through a fresh Blackwater bog than Wheels do', () => {
  function throughBog(wheels: number, skills: number) {
    const profile = freshProfile()
    profile.levels[part.wheels] = wheels
    profile.levels[part.skills] = skills
    const field = new Race(swamp, profile, 335)
    const r = Object.assign(field.player, { position: start + 1, side: 0, speed: 11 })
    for (let i = 0; i < 0.85 / STEP; ++i) ride(field, r, { ...neutral(), pedal: true })
    assert.ok(swamp.inBog(r.position) && !r.blocked && !r.crash)
    return r.speed
  }
  const wheels = throughBog(5, 0)
  const skills = throughBog(0, 5)
  assert.ok(throughBog(0, 0) < wheels && wheels < skills && skills < throughBog(5, 5))
})

test('Fast turns slide wide in loose mud. Gentle steering, early braking and a rut protect the line', () => {
  const first = swamp.segments.find((s) => s.surface === 'mud')!.start
  function bend(speed: number, turn: number, { packed = false, sprint = false, brake = false } = {}) {
    const field = race()
    if (packed) field.mud.depth.fill(255)
    const r = Object.assign(field.player, { position: first + 1, side: 0, speed, launched: true })
    if (brake) {
      for (let i = 0; i < 0.55 / STEP && r.speed > 7; i++) ride(field, r, { ...neutral(), brake: true })
      assert.ok(r.speed <= 7)
    }
    let longest = 0
    for (let i = 0; i < 0.4 / STEP; i++) {
      ride(field, r, { ...neutral(), pedal: !brake, brake, sprint, steer: turn })
      longest = Math.max(longest, r.skid)
    }
    assert.ok(!r.crash && !r.oil)
    assert.equal(field.events.filter((e) => e.kind === 'skid').length, longest ? 1 : 0)
    return longest
  }
  assert.equal(bend(15, 0.1), 0)
  assert.equal(bend(15, 1, { brake: true }), 0)
  assert.equal(bend(15, 0.36, { packed: true }), 0)
  const moderate = bend(15, 0.36)
  const fast = bend(15, 1)
  assert.ok(moderate > 0 && fast > moderate)
  assert.ok(fast > bend(11, 1))
  assert.ok(bend(15, 1, { sprint: true }) > fast)
})

test('Mud carries into the next turn in either direction, then wears off or washes off in water', () => {
  function exitBend(turn: number, dirty: boolean) {
    const field = race()
    const r = Object.assign(field.player, {
      position: dirty ? end - 0.2 : end + 0.1,
      speed: 15,
      launched: true,
      side: 0,
    })
    for (let i = 0; i < 0.4 / STEP; i++) ride(field, r, { ...neutral(), pedal: true, steer: turn })
    assert.equal(r.surface, 'cobbles')
    assert.equal(r.skid > 0, dirty)
    assert.equal(field.events.filter((e) => e.kind === 'skid').length, dirty ? 1 : 0)
    return r.side * turn
  }
  for (const turn of [-1, 1]) assert.ok(exitBend(turn, false) - exitBend(turn, true) > 1)

  for (const water of [false, true]) {
    const field = race()
    const exit = water ? swamp.segments.find((s) => s.surface === 'water')!.start : swamp.bogs.at(-1)!.end
    const r = Object.assign(field.player, { position: exit - 0.1, speed: 14, launched: true, side: 0 })
    const pedal = { ...neutral(), pedal: true }
    ride(field, r, pedal)
    assert.equal(r.tyreMud, 1)
    ride(field, r, pedal)
    assert.equal(r.tyreMud === 0, water)
    if (!water) for (let i = 0; i < 1.3 / STEP; i++) ride(field, r, pedal)
    assert.equal(r.tyreMud, 0)
    for (let i = 0; i < 0.2 / STEP; i++) ride(field, r, { ...pedal, steer: 1 })
    assert.ok(!r.skid && !field.events.some((e) => e.kind === 'skid'))
  }
})

test('The same rival changes its plan when other riders lay a different rut', () => {
  function plan(side?: number) {
    const field = race()
    const r = newRider(2, at - 5, 0, 0)
    r.speed = 15
    if (side !== undefined) for (let n = 0; n < 3; n++) field.mud.roll(start, side, end, side)
    rideAI(r, [r], swamp, field.mud, [], 2, () => 0.5, 1)
    return r.ai.target
  }
  const left = plan(-1.25),
    right = plan(1.25)
  assert.ok(left < -0.6 && right > 0.6, [left, right].join(', '))
  assert.notEqual(plan(), right)
})

test('Carrying wins on fresh swamp mud. A sprint on a repeated line wins back the time', () => {
  for (const weather of ['Clear', 'Rain'] as const) {
    const crossing = (passes: number, carry: boolean) => {
      const field = race()
      field.weather = weather
      const r = field.player
      for (let i = 0; i < passes; i++) field.mud.roll(start, 1.4, end, 1.4)
      Object.assign(r, { position: start, side: 1.4, speed: 15, launched: true })
      let ticks = 0
      while (r.position < end - 2 && ticks++ < 12 / STEP) {
        ride(field, r, { ...neutral(), pedal: true, sprint: !carry, carry, steer: steer(field, 1.4) })
        if (!passes) assert.equal(r.balance, 0)
      }
      assert.ok(r.position >= end - 2)
      return ticks * STEP
    }
    const clean = crossing(0, false),
      soft = crossing(1, false),
      run = crossing(0, true),
      packed = crossing(2, false)
    assert.ok(clean > soft && soft > run && run > packed, [weather, clean, soft, run, packed].join(' '))
  }
})
