import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { timeBeach } from '../scripts/montrose-bench.ts'
import { Course } from '../src/game/course.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, sandContact, fallPose, STEP } from '../src/game/rider.ts'
import { steer } from './steering.ts'

const routes = [new Course(false, 6), new Course(false, 6, true)]
// A fast approach rolls a stride farther before the lift finishes.
const crossing = (steps: number) => ['carry', ...Array(steps).fill('step'), 'mount']

test('Montrose funnels the paved grid onto a rising grass turn, with the bank on Cricket Hill', () => {
  for (const c of routes) {
    assert.equal(c.event.name, 'Montrose Cross')
    for (let s = -10; s <= 10; s++) {
      assert.equal(c.surface(s), 'cobbles')
      assert.ok(c.width(s) >= 6.6 && c.height(s) < 0.01)
    }
    assert.equal(c.surface(c.holeshot), 'grass')
    assert.ok(c.frame(c.holeshot).slope > 0.05)
    assert.ok(c.width(c.holeshot + 6) < c.width(0) - 1)
    assert.ok(Math.abs(c.curvature(c.holeshot, 5)) > 0.05)
    const hill = c.hill!
    const bank = c.traverse
    assert.equal(hill.name, 'Cricket Hill')
    assert.ok(hill.start < bank.start && bank.start < hill.crest)
    assert.ok(hill.crest < bank.end && bank.end < hill.end)
    const high = -2.5 * c.lowSide
    const low = 3 * c.lowSide
    assert.equal(c.surface(hill.crest, high), 'grass')
    assert.equal(c.surface(hill.crest, low), 'mud')
    assert.ok(c.height(hill.crest, high) > c.height(hill.crest, low) + 1.5)
  }
})

test('The open beach and both clear runouts stay on the same ground in reverse', () => {
  const [forward, reverse] = routes
  const { start, end } = forward.beach!
  assert.ok(end - start > 66 && end - start < 68)
  const lake = forward.frame(start + (end - start) * 0.29).z
  const park = forward.frame(start + (end - start) * 0.71).z
  assert.ok(lake < forward.frame(start).z - 2 && park > forward.frame(end).z + 2)
  for (let s = start - 12; s < end + 12; s += 0.5) {
    const mirrored = reverse.length - s
    assert.equal(forward.surface(s), reverse.surface(mirrored))
    assert.ok(Math.abs(forward.frame(s, 2).z - reverse.frame(mirrored, -2).z) < 0.01)
  }
  for (const c of routes) {
    const { start, end } = c.beach!
    const race = new Race(c, freshProfile(), 335)
    assert.ok(race.items.every(({ s }) => s < start - 15 || s > end + 15))
    for (let s = start - 14.5; s < end + 15; s++) {
      assert.equal(c.surface(s), s < start || s >= end ? 'grass' : 'sand')
      assert.ok(Math.abs(c.curvature(s)) < 0.04)
    }
  }
})

test('Riding wins with momentum, shouldering wins after slowing, including the remount', () => {
  for (const c of routes) {
    const fast = timeBeach(c, 16, 'ride')
    const loose = timeBeach(c, 16, 'loose')
    const runFast = timeBeach(c, 16, 'run')
    const slow = timeBeach(c, 6, 'ride')
    const runSlow = timeBeach(c, 6, 'run')
    assert.ok(fast.middle >= 10.8 && fast.middle < fast.entry * 0.78)
    assert.ok(fast.middle > runFast.middle && runSlow.middle > slow.middle)
    assert.equal(fast.entry, runFast.entry)
    assert.equal(slow.entry, runSlow.entry)
    assert.deepEqual(runFast.events, crossing(25))
    assert.deepEqual(runSlow.events, crossing(26))
    for (const onBike of [fast, slow]) assert.deepEqual(onBike.events, [])
    assert.ok(loose.events.includes('crash'))
    for (const split of ['exit', 'total'] as const) {
      assert.ok(fast[split] + 0.4 < runFast[split])
      assert.ok(runFast[split] + 0.5 < loose[split])
      assert.ok(runSlow[split] + 1 < slow[split])
    }
  }
})

test('A slow rider can pedal a packed rut without forced steering or dismounts', () => {
  for (const c of routes) {
    const { start, end } = c.beach!
    const race = new Race(c, freshProfile(), 335)
    const bike = race.player
    Object.assign(bike, { position: start + 5, speed: 6, side: 0 })
    const heading = c.reverse ? 0 : Math.PI
    bike.yaw = Math.atan2(Math.sin(heading - c.yaw(bike.position)), Math.cos(heading - c.yaw(bike.position)))
    // Pack the straight line through the two beach bends with real tyre passes.
    for (let i = 0; i < 3; i++) {
      const tyre = { ...bike }
      for (let n = 0; n < 10 / STEP && tyre.position < end; n++) {
        tyre.stamina = 1
        ride(race, tyre, { ...neutral(), pedal: true, sprint: true })
      }
    }
    race.events.length = 0
    const keys = { ...neutral(), pedal: true }
    for (let i = 0; i < 10 / STEP && bike.position < end - 5; i++) ride(race, bike, keys)
    assert.ok(bike.position >= end - 5 && bike.speed < 10)
    assert.equal(bike.steer, 0)
    assert.ok(Math.cos(c.yaw(bike.position) + bike.yaw - heading) > 0.99999)
    assert.ok(!bike.carry && !bike.crash && !bike.blocked)
    assert.ok(race.events.every((e) => e.kind === 'sprint'))
  }
})

test('Sand falls tip in quietly and cue one thud when the shoulder touches down, even with upgrades', () => {
  for (const wheels of [0, 3]) {
    const c = routes[0]
    const race = new Race(c, freshProfile(), 10)
    race.levels[part.wheels] = wheels
    const bike = race.player
    Object.assign(bike, { position: c.beach!.start + 4, side: 0, speed: 11 })
    ride(race, bike, neutral())
    assert.ok(bike.crash > 1.1)
    assert.equal(bike.stamina, 0.7)
    assert.equal(fallPose(bike), 0)
    assert.equal(race.events.length, 0)
    let elapsed = 0
    while (bike.crash && elapsed < 2) {
      assert.equal(bike.stamina, 0.7)
      ride(race, bike, neutral())
      elapsed += STEP
      if (elapsed < sandContact - STEP / 2) {
        assert.ok(fallPose(bike) < 1)
        assert.equal(race.events.length, 0)
      } else if (elapsed >= sandContact + STEP / 2 && elapsed < sandContact + 0.18) {
        assert.equal(fallPose(bike), 1)
        assert.deepEqual(
          race.events.map((e) => e.kind),
          ['crash'],
        )
      }
    }
    assert.equal(fallPose(bike), 0)
    assert.equal(race.events.length, 1)
    assert.ok(elapsed > 1.1 && elapsed < 1.3)
  }
})

test('Coasting drops a moving rider once, on either line and even during a boost', () => {
  for (const c of routes) {
    const { start, end } = c.beach!
    for (const position of [start + 0.01, (start + end) / 2, end - 1]) {
      for (const side of [0, 2]) {
        const race = new Race(c, freshProfile(), 335)
        const bike = race.player
        race.mud.roll(start, 2, end, 2)
        Object.assign(bike, { position, side, speed: side ? 16 : 6, boost: 0.8, cans: 1 })
        // The same input that stops pedaling cannot jump or spend a can
        // to duck a fall after the wheels have hit the sand.
        ride(race, bike, { ...neutral(), jump: true, boost: true })
        assert.ok(bike.crash > 0 && !bike.boost && !bike.jump && bike.cans === 1)
        assert.equal(bike.sandFallTime, bike.crash)
        for (let i = 0; i < 2 / STEP; i++) ride(race, bike, neutral())
        assert.equal(bike.speed, 0)
        assert.equal(bike.sandFallTime, 0)
        assert.deepEqual(
          race.events.map((e) => e.kind),
          ['crash'],
        )
        const onFoot = { ...neutral(), carry: true }
        for (let i = 0; i < 0.6 / STEP; i++) ride(race, bike, onFoot)
        assert.ok(bike.carry && !bike.crash && bike.speed > 3)
      }
    }
  }
})

test('Coasting in sand during a lift still causes an ordinary sand fall', () => {
  for (const course of routes) {
    const race = new Race(course, freshProfile(), 335)
    const r = race.player
    Object.assign(r, { position: course.beach!.start + 1, side: 0, speed: 12 })
    for (let i = 0; i < 38; i++) ride(race, r, { ...neutral(), carry: true, pedal: true })
    assert.ok(r.onFoot > 0 && r.onFoot < 1 && !r.crash)
    ride(race, r, { ...neutral(), carry: true })
    assert.ok(r.sandFallTime && r.crash && !r.carry && !r.overBars)
  }
})

test('Keep pedaling until the bike is on the shoulder to save a sand crossing', () => {
  for (const c of routes) {
    const { start, end } = c.beach!
    const race = new Race(c, freshProfile(), 335)
    const bike = race.player
    Object.assign(bike, { position: start, side: c.reverse ? -1.85 : 1.85, speed: 16 })
    const keys = { ...neutral(), carry: true }
    for (let i = 0; i < 9 / STEP && bike.position < end; i++) {
      keys.pedal = bike.onFoot < 1
      keys.steer = steer(race)
      ride(race, bike, keys)
    }
    assert.ok(bike.position >= end && bike.carry)
    ride(race, bike, neutral())
    assert.deepEqual(
      race.events.map((e) => e.kind),
      crossing(25),
    )
    assert.ok(!bike.crash && bike.speed > 9)
  }
})

test('The sand rule applies on wheel contact, leaving the flight path and other terrain alone', () => {
  for (const c of routes) {
    const { start, end } = c.beach!
    const race = new Race(c, freshProfile(), 335)
    const bike = race.player
    for (const position of [start - 3, end + 1]) {
      Object.assign(bike, { position, speed: 15 })
      ride(race, bike, neutral())
      assert.ok(!bike.crash && bike.speed > 14)
    }
    Object.assign(bike, { position: start + 4, side: c.reverse ? -1.85 : 1.85, speed: 11 })
    ride(race, bike, { ...neutral(), pedal: true, jump: true })
    assert.ok(bike.jump)
    const takeoff = bike.travelYaw
    for (let i = 0; i < 1 / STEP && bike.jump; i++) {
      ride(race, bike, neutral())
      assert.equal(bike.travelYaw, takeoff)
      if (bike.jump) assert.ok(!bike.crash)
    }
    ride(race, bike, neutral())
    assert.ok(!bike.jump && bike.crash)
  }
  const dunes = new Course(false, 3)
  const race = new Race(dunes, freshProfile(), 335)
  const position = dunes.segments.find((seg) => seg.surface === 'sand')!.start + 1
  Object.assign(race.player, { position, speed: 15 })
  ride(race, race.player, neutral())
  assert.equal(race.player.surface, 'sand')
  assert.equal(race.player.crash, 0)
})

test('Eight starters share the beach, recover on the grass and clear a single holeshot', () => {
  for (const c of routes) {
    const { start, end } = c.beach!
    const p = freshProfile()
    p.races = 10
    p.levels.fill(1)
    const race = new Race(c, p, 335)
    const keys = neutral()
    const runners = new Set<number>()
    const cleared = new Set<number>()
    let crowded = false
    for (let i = 0; i < 40 / STEP && cleared.size < 8; i++) {
      const r = race.player
      keys.pedal = race.phase !== 'ready'
      keys.steer = steer(race)
      keys.jump = !r.jump && c.nextBoard(r.position) - r.position < r.speed * 0.34
      keys.carry = r.position >= start && r.position < end && (r.carry || r.speed < 10)
      race.tick(keys)
      const group = race.riders.filter((a) => a.position >= start && a.position < end)
      if (group.length > 1) crowded = true
      for (const a of group) if (a.carry) runners.add(a.id)
      for (const a of race.riders) {
        if (a.position < end + 8 || cleared.has(a.id)) continue
        assert.ok(!a.blocked && !a.carry && !a.onFoot)
        cleared.add(a.id)
      }
    }
    assert.ok(crowded && runners.has(0) && runners.size < 8)
    assert.equal(cleared.size, 8)
    assert.equal(race.events.filter((event) => event.kind === 'holeshot').length, 1)
  }
})
