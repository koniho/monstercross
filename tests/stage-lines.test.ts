import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { ride, bogReleaseWindow } from '../src/game/physics.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile, playable } from '../src/game/profile.ts'
import { LAPS, neutral, newRider, STEP } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import { brakeBeforeCarry, steer } from './steering.ts'

const keys = { ...neutral(), pedal: true }
const both = [false, true]
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b)

function rider(at: number, side: number, speed = 16) {
  const bike = newRider(0, at, side, 0)
  bike.speed = speed
  return bike
}

test('Course markings and moving wind fronts stay in the same world position in reverse', () => {
  for (const i of stages.keys()) {
    const a = new Course(false, i),
      b = new Course(false, i, true)
    for (const at of a.launches) {
      const opposite = b.length - at
      assert.ok(b.launches.includes(opposite))
      close(a.launchLine(at), -b.launchLine(opposite))
    }
    a.bogs.forEach(({ start, end }, k) => {
      close(start, b.length - b.bogs.at(-1 - k)!.end)
      close(end, b.length - b.bogs.at(-1 - k)!.start)
    })
    for (let at = 0.3; at < a.length; at += 1.3) {
      const opposite = b.length - at
      close(a.gust(at, 2.1), b.gust(opposite, 2.1))
      close(a.snowLine(at), -b.snowLine(opposite))
      assert.equal(a.inBog(at), b.inBog(opposite))
    }
  }
})

test('Citadel has one continuous wall and a faster high line on both approaches', () => {
  for (const reverse of both) {
    const c = new Course(false, 1, reverse)
    assert.ok(c.height(c.stairCrest) >= 31.99)
    for (let d = -32; d < -1; d++) {
      assert.ok(c.height(c.stairCrest + d) < c.height(c.stairCrest + d + 1))
      assert.ok(c.height(c.stairCrest - d) < c.height(c.stairCrest - d - 1))
    }
    const at = c.traverse.start + 15
    const race = new Race(c, freshProfile(), 12)
    const high = rider(at, -c.lowSide * 2.2)
    const low = rider(at, c.lowSide * 2.8)
    for (let i = 0; i < 12; i++) {
      ride(race, high, keys)
      ride(race, low, keys)
    }
    assert.ok(high.speed > low.speed + 0.7)
  }
})

test('Jingle Cross bell gates reward one grounded pass, in either direction, without spending a drink', () => {
  for (const reverse of both) {
    const c = new Course(false, 2, reverse)
    assert.equal(c.launches.length, 6)
    for (const pad of c.launches) {
      const side = c.launchLine(pad)
      const race = new Race(c, freshProfile(), 2)
      const on = rider(pad - 0.04, side),
        off = rider(pad - 0.04, 0),
        over = rider(pad - 0.04, side)
      const cans = on.cans
      ride(race, on, keys)
      ride(race, off, keys)
      ride(race, over, { ...keys, jump: true })
      assert.ok(on.boost && on.speed > off.speed + 2)
      assert.ok(!off.boost && !over.boost)
      assert.equal(on.cans, cans)
      for (let i = 0; i < 15; i++) ride(race, on, keys)
      assert.equal(race.events.filter((e) => e.kind === 'boost' && e.value === 1).length, 1)
    }
  }
})

test('Crosswind varies over time, flips sides, and drops in the packed line without touching the bars', () => {
  let direction = 0
  for (const reverse of both) {
    const c = new Course(false, 3, reverse)
    const s = (c.boards[0] + c.boards[1]) / 2
    const times = Array.from({ length: 100 }, (_, i) => i / 10).sort((a, b) => c.gust(s, a) - c.gust(s, b))
    const lane = reverse ? -1.8 : 1.8
    const shift = (time: number, offset: number) => {
      const race = new Race(c, freshProfile(), 2)
      race.time = time
      for (let pass = 0; pass < 2; pass++) race.mud.roll(s - 3, lane, s + 3, lane)
      const r = rider(s, offset)
      ride(race, r, keys)
      assert.equal(r.steer, 0)
      close(c.yaw(r.position) + r.yaw, c.yaw(s))
      return r.slide
    }
    const out = lane > 0 ? -2.8 : 2.8
    const gust = shift(times.at(-1)!, out)
    assert.ok(Math.abs(gust) > 2 * Math.abs(shift(times[0], out)))
    assert.ok(Math.abs(gust) > 2 * Math.abs(shift(times.at(-1)!, lane)))
    if (reverse) assert.equal(Math.sign(gust), -direction)
    direction = Math.sign(gust)
  }
})

test('Each Blackwater bog rewards a real carry and release in the yellow box. Tapping at the exit gets no kick', () => {
  for (const reverse of both) {
    const c = new Course(false, 4, reverse)
    assert.equal(c.bogs.length, 3)
    for (const bog of c.bogs) {
      assert.equal(c.bogAt(bog.start - 2, 5), bog)
      assert.equal(c.inBog(bog.start - 2), false)
      const race = new Race(c, freshProfile(), 3)
      const runner = rider(bog.end - 14, 0, 12)
      const tap = rider(bog.end - 3.5, 0, 12)
      for (let n = 0; n < 160 && runner.position < bog.end - 2; n++) ride(race, runner, { ...keys, carry: true })
      for (let n = 0; n < 28; n++) ride(race, tap, { ...keys, carry: true })
      assert.ok(bogReleaseWindow(c, runner))
      assert.ok(!bogReleaseWindow(c, tap))
      ride(race, runner, keys)
      ride(race, tap, keys)
      assert.ok(!runner.carry && !tap.carry)
      assert.equal(runner.perfectMounts, 1)
      assert.equal(tap.perfectMounts, 0)
      assert.ok(runner.speed > tap.speed + 3)
    }
  }
})

test('Only the inner 95 cm of each Frostbite snow line gives full grip, in both directions', () => {
  for (const reverse of both) {
    const c = new Course(false, 5, reverse)
    for (const segment of c.segments.filter((s) => s.surface === 'ice')) {
      const at = segment.start + 2
      const lane = c.snowLine(at)
      for (const side of [-1, 1]) {
        close(c.snowPack(at, lane + side * 0.95), 1)
        close(c.snowPack(at, lane + side * 1.86), 0)
        close(c.snowGrip(at, lane + side * 0.475), 1)
        close(c.snowGrip(at, lane + side * 0.7025), 0.5)
        close(c.snowGrip(at, lane + side * 0.93), 0)
      }
      const race = new Race(c, freshProfile(), 2)
      const straight = [rider(at, lane), rider(at, lane + 0.95)]
      for (const r of straight) ride(race, r, keys)
      close(straight[0].speed, straight[1].speed)
      const snow = rider(at, lane),
        edge = rider(at, lane + (lane > 0 ? -0.95 : 0.95)),
        blue = rider(at, lane > 0 ? -2.6 : 2.6)
      for (const r of [snow, edge, blue]) {
        r.steer = 0.8
        for (let n = 0; n < 6; n++) ride(race, r, { ...keys, steer: 0.8 })
      }
      assert.ok(Math.abs(edge.slide) > Math.abs(snow.slide) + 0.22)
      assert.ok(Math.abs(blue.slide) > Math.abs(snow.slide) + 0.22)
      assert.ok(snow.speed > blue.speed + 0.45)
    }
  }
})

test('All eight upgraded riders finish every new route, including both directions of each stage', () => {
  for (let i = 1; i < stages.length; i++)
    for (const reverse of both) {
      const c = new Course(false, i, reverse)
      const profile = freshProfile()
      profile.avatar = playable[(i + Number(reverse)) % playable.length]
      profile.round = i
      profile.races = 19
      profile.levels.fill(3)
      const race = new Race(c, profile, 81 + i)
      const r = race.player
      const input = neutral()
      // Keep the upgraded pack at the pace required on the longest original circuit.
      const limit = 140 * Math.max(1, c.length / 655)
      for (let tick = 0; race.phase !== 'done' && tick < (limit + 5) / STEP; tick++) {
        const s = c.local(r.position)
        input.pedal = race.phase !== 'ready'
        input.carry = c.inBog(s) || c.shoulderZone(s, r.side)
        input.jump = !r.jump && c.nextBoard(s) - s < r.speed * 0.32
        input.steer = steer(race, c.runUpAt(s, 10, 5) ? 1.7 : 0)
        input.brake = r.speed > 15 && Math.abs(c.curvature(s + 4, 5)) > 0.12
        // Use Fitness on straights and through sand, then slow down before lifting.
        input.sprint = !input.brake && !input.carry && (c.surface(s) === 'sand' || Math.abs(input.steer) < 0.2)
        brakeBeforeCarry(race, input)
        race.tick(input)
      }
      assert.equal(race.phase, 'done')
      assert.equal(race.results.length, 8)
      assert.ok(race.riders.every((bike) => bike.splits.length === LAPS && bike.finish > 0 && bike.finish < limit))
    }
})
