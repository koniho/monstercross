import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { MudTracks } from '../src/game/mud.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile } from '../src/game/profile.ts'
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
    assert.equal(field.mud.revision > 0, rolling, mode)
    assert.equal(field.mud.strength(at + 1, 1.8) > 0.3, rolling, mode)
    assert.equal(field.mud.strength(at + 1, 0), 0)
    assert.equal(r.balance, 0, 'no grip from current pass')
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
