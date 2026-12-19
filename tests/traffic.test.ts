import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { wheelReach } from '../src/game/barriers.ts'
import { TAU } from '../src/game/math.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { fountain } from '../src/game/riverfront.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { chaseRadius, dogAt } from '../src/game/traffic.ts'

const routes = [new Course(false, 'alley'), new Course(false, 'alley', true)]
const pedal = { ...neutral(), pedal: true }
function solo(course: Course, position: number, side: number) {
  const race = new Race(course, freshProfile(), 719)
  race.phase = 'running'
  race.riders.splice(1)
  Object.assign(race.player, { launched: true, position, side, speed: 16, groundSpeed: 16 })
  return race
}

test('Riders circle the fountain, then follow the curved drive below street level in either direction', () => {
  const [a, b] = routes
  let ring = 0
  const park = a.park!,
    lower = a.lower!
  for (let s = park.loop; s < park.out; s++) {
    const { x, z } = a.frame(s)
    if (Math.abs(Math.hypot(x - fountain.x, z - fountain.z) - fountain.radius) < 0.03) ring++
  }
  assert.ok(ring > 70, 'at least 250 degrees around the fountain')
  const bank = []
  for (let s = lower.entry; s <= lower.exit; s++) {
    const p = a.frame(s)
    assert.ok(p.y < -7)
    bank.push(p.z)
  }
  assert.ok(Math.max(...bank) - Math.min(...bank) > 22)
  for (let s = park.start; s <= lower.end; s++) {
    const p = a.frame(s, 2.5),
      q = b.frame(b.length - s, -2.5)
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 0.01)
  }
  assert.equal(new Race(new Course(), freshProfile(), 719).traffic, undefined)
})

test('Dogs keep running after a collision. Only the rider goes over the bars and a high hop clears them', () => {
  for (const course of routes) {
    assert.equal(course.city!.crossings.length, 5)
    for (const [i, site] of course.city!.crossings.entries()) {
      assert.ok(site.s >= course.park!.start && site.s <= course.park!.end)
      assert.ok(course.boards.every((board) => Math.abs(board - site.s) > 30))
      const time = (TAU * 2 - site.phase) / site.rate
      const s = dogAt(site, time).s
      const race = solo(course, s - 1, 0),
        r = race.player,
        traffic = race.traffic!
      traffic.update(time, s)
      const before = { ...traffic.dogs[i] }
      assert.ok(Math.abs(before.side) < 0.01 && before.speed > 7)
      ride(race, r, pedal)
      assert.ok(r.crash > 0 && r.overBars > 0)
      assert.equal(r.stamina, 0)
      assert.equal(r.speed, 0)
      assert.deepEqual(traffic.dogs[i], before)
      traffic.update(time + 0.5, s)
      assert.deepEqual(traffic.dogs[i], dogAt(site, time + 0.5))
      assert.ok(Math.abs(traffic.dogs[i].side) > 3)
      const clear = solo(course, s - 1, 0)
      clear.traffic!.update(time, s)
      Object.assign(clear.player, { jump: 1.45, jumpVelocity: 0, airTime: STEP, travelYaw: course.frame(s).yaw })
      ride(clear, clear.player, pedal)
      assert.equal(clear.player.crash, 0)
    }
  }
})

test('Two dogs circle the fountain continuously. Riders can pass wide or hop either dog in both directions', () => {
  for (const course of routes) {
    const s = course.park!.centre - 20
    const race = solo(course, s, 0)
    const t = race.traffic!
    assert.equal(t.chase.length, 2)
    const seen = new Set<number>()
    const initial = structuredClone(t.chase)
    const lap = (TAU * chaseRadius) / t.chase[0].speed
    for (let step = 0; step <= 360; ++step) {
      t.update((step * lap) / 360, s)
      const [a, b] = t.chase
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 5)
      for (const [i, dog] of t.chase.entries()) {
        assert.ok(Math.abs(Math.hypot(dog.x - fountain.x, dog.z - fountain.z) - chaseRadius) < 1e-6)
        const start = initial[i]
        const arc = (TAU * step) / 360
        assert.ok(Math.abs(dog.yaw - start.yaw - arc) < 1e-6)
        const inside = (course.reverse ? -1 : 1) * (fountain.radius - chaseRadius)
        const point = course.frame(s, inside)
        if (seen.has(i) || Math.hypot(point.x - dog.x, point.z - dog.z) > 0.15) continue
        seen.add(i)
        const rider = solo(course, s, inside)
        rider.traffic!.update((step * lap) / 360, s)
        const before = { ...rider.traffic!.chase[i] }
        assert.equal(t.hitsDog(course, race.player), false)
        rider.player.jump = 1.45
        assert.equal(t.hitsDog(course, rider.player), false)
        rider.player.jump = 0
        ride(rider, rider.player, pedal)
        assert.ok(rider.player.overBars > 0)
        assert.deepEqual(rider.traffic!.chase[i], before)
      }
    }
    assert.equal(seen.size, 2)
  }
})

test('Buses pull out slowly on approach, allow passing and start at their stop again on a fresh grid', () => {
  for (const course of routes) {
    assert.equal(course.city!.lines.length, 5)
    for (const i of course.city!.lines.keys()) {
      const race = solo(course, 0, 0),
        t = race.traffic!,
        bus = t.buses[i]
      const start = bus.start,
        time = 100
      for (let s = start - bus.halfLength; s <= bus.stop + bus.halfLength; s++) {
        assert.equal(course.shortcut(s), undefined)
        assert.ok(course.handups.every((drop) => Math.abs(drop - s) > 6))
        if (s >= start && s <= bus.stop) assert.ok(Math.abs(course.frame(s).bend) < 1e-6)
      }
      t.update(time - 1, start - 45)
      assert.equal(bus.depart, undefined)
      t.update(time, start - 30)
      t.update(time + 2, start - 15)
      assert.ok(bus.speed > 2 && bus.speed < 3.5 && bus.s > start && bus.s < start + 6)
      const from = bus.s - bus.halfLength - wheelReach - 0.05
      Object.assign(race.player, {
        position: from,
        side: bus.side,
        speed: 16,
        groundSpeed: 16,
        blocked: 0,
        rail: 0,
        wobble: 0,
      })
      ride(race, race.player, pedal)
      assert.equal(race.player.speed, 0)
      assert.ok(race.player.blocked)
      const passing = solo(course, from, -2.4)
      passing.traffic!.update(time, start - 30)
      for (let n = 0; n < 1.3 / STEP; n++) {
        passing.traffic!.update(time + 2 + n * STEP, start)
        ride(passing, passing.player, pedal)
      }
      assert.ok(passing.player.position > passing.traffic!.buses[i].s + bus.halfLength && !passing.player.blocked)
      t.update(time + 50, bus.stop)
      assert.equal(bus.s, bus.stop)
      assert.equal(bus.speed, 0)
    }
    for (const b of solo(course, 0, 0).traffic!.buses) assert.equal(b.s, b.start)
  }
})

test('Lower Wacker dumpsters block a direct jump in both directions, with room to ride around each one', () => {
  for (const course of routes)
    for (const body of course.city!.bins) {
      const gap = body.halfLength + wheelReach
      for (const dir of [-1, 1]) {
        const from = body.s - dir * (gap + 1.1)
        const race = solo(course, from, body.side)
        const r = race.player
        const yaw = course.frame(from).yaw + (dir < 0 ? Math.PI : 0)
        Object.assign(r, { yaw: dir < 0 ? Math.PI : 0, jump: 1.36, airTime: STEP, travelYaw: yaw })
        for (let n = 0; n < 20 && !r.blocked; n++) ride(race, r, pedal)
        assert.ok(r.blocked && !r.speed, 'solid bin at ' + body.s + ' from ' + dir)
        const bypass = -Math.sign(body.side) * 2.6
        for (let x = -3; x < 3; x += 0.15) {
          const point = course.frame(body.s + x - 0.15, bypass)
          assert.equal(race.traffic!.contact(course, body.s + x, point, bypass, wheelReach), undefined)
        }
      }
    }
})

test('Oil in the tunnel spares straight-line speed and spends one skid on the next loaded turn', () => {
  for (const course of routes)
    for (const spot of course.city!.oil) {
      const race = solo(course, spot.s, spot.side)
      const r = race.player
      ride(race, r, pedal)
      assert.ok(r.oil && r.speed >= 16 && !r.skid)
      assert.equal(course.city!.onOil(spot.s, -spot.side), false)
      // Move off the stain on the same line. Only turning releases it.
      r.position = spot.s + spot.halfLength + 0.1
      ride(race, r, pedal)
      assert.ok(r.oil && !r.skid)
      for (let n = 0; n < 32 && !r.skid; n++) ride(race, r, { ...pedal, steer: -Math.sign(spot.side) })
      assert.ok(!r.oil && r.skid > 0)
      const amount = r.skid
      ride(race, r, pedal)
      assert.ok(!r.oil && r.skid < amount)
    }
})
