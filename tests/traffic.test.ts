import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { wheelReach } from '../src/game/barriers.ts'
import { TAU } from '../src/game/math.ts'
import { door, doorContact } from '../src/game/parked.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { fountain } from '../src/game/riverfront.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { chaseRadius, dogAt } from '../src/game/traffic.ts'
import { steer } from './steering.ts'

const routes = [new Course(false, 'alley'), new Course(false, 'alley', true)]
const pedal = { ...neutral(), pedal: true }
function solo(course: Course, position: number, side: number) {
  const race = new Race(course, freshProfile(), 719)
  race.phase = 'running'
  race.riders.splice(1)
  Object.assign(race.player, { launched: true, position, side, speed: 16, groundSpeed: 16 })
  return race
}

test('Dogs cut across the current leader, commit to that line and vary their run by race', () => {
  for (const course of routes) {
    let error = 0,
      passive = 0
    const paths = new Set<number>()
    for (const [i, site] of course.city!.crossings.entries()) {
      for (let n = 0; n < 12; n++) {
        const time = 78 + n * 0.53
        const side = n % 2 ? -1.7 : 1.7
        const before = site.s - 34
        const results = []
        for (const id of [0, 1]) {
          const race = new Race(course, freshProfile(), 719 + n * 941)
          const t = race.traffic!
          const first = race.riders[id]
          Object.assign(first, { position: before, speed: 16, yaw: 0, side })
          t.update(time, before, race.riders)
          assert.deepEqual(t.dogs[i], dogAt(site, time))
          // One leader swerves after the dog commits. Neither rider is tracked again.
          if (id) first.side *= -1
          let last = { ...t.dogs[i] }
          for (let frame = 1; frame <= 255; frame++) {
            first.position = before + (16 * frame) / 120
            t.update(time + frame / 120, first.position, race.riders)
            const next = t.dogs[i]
            assert.ok(Math.hypot(next.s - last.s, next.side - last.side) < 0.16, 'no teleport')
            last = { ...next }
          }
          results.push(last)
        }
        assert.deepEqual(results[0], results[1])
        paths.add(Math.round(100 * (results[0].s - site.s)))
        error += Math.abs(results[0].side - side)
        passive += Math.abs(dogAt(site, time + 34 / 16).side - side)
      }
    }
    assert.ok(paths.size > 16)
    assert.ok(error < passive * 0.5, 'dogs should intercept the lead line more often than a fixed loop')
  }
})

test('Parked cars after Lower Wacker signal before opening, leave a passing lane and close for a waiting rider', () => {
  for (const course of routes) {
    const city = course.city!
    assert.equal(city.parking.length, 5)
    for (const [index, spot] of city.parking.entries()) {
      const { s, side } = spot
      assert.ok(s > course.lower!.end && s < course.length - 28)
      assert.ok(!course.shortcut(s) && city.lines.every((line) => s < line.start - 10 || s > line.stop + 10))
      const race = solo(course, s - 20, 0),
        t = race.traffic!,
        car = t.cars[index],
        r = race.player
      assert.ok(Math.abs(side) + car.halfWidth <= course.width(s))
      t.update(10, r.position, race.riders)
      assert.ok(car.blink && car.angle === 0)
      t.update(10.5, r.position, race.riders)
      assert.equal(car.angle, 0)
      t.update(10.7, r.position, race.riders)
      assert.ok(car.angle > 0 && car.angle < door.angle)
      t.update(11, r.position, race.riders)
      assert.equal(car.angle, door.angle)
      assert.ok(doorContact(car, r, s))
      r.yaw = Math.PI
      assert.ok(doorContact(car, r, s))
      r.side = -Math.sign(side) * 1.5
      assert.ok(!doorContact(car, r, s))
      r.side = r.yaw = 0
      t.update(12.1, r.position, race.riders)
      assert.ok(!car.blink && !car.angle && !doorContact(car, r, s))
    }
  }
})

test('A moving rider gets doored on the inside line, can brake to wait or pass wide at speed', () => {
  for (const course of routes)
    for (const [i, car] of course.city!.parking.entries())
      for (const line of ['inside', 'wide', 'wait']) {
        const side = line === 'wide' ? -1.5 * Math.sign(car.side) : Math.sign(car.side) * 0.65
        const race = solo(course, car.s - 12, side)
        const r = race.player
        r.speed = r.groundSpeed = 12
        for (let frame = 0; frame < 650 && !r.crash && r.position < car.s + 3; frame++)
          race.tick(
            line === 'wait' && race.time < 2
              ? { ...neutral(), brake: true }
              : { ...neutral(), pedal: race.time > 0.6, steer: steer(race, side, 1, false) },
          )
        assert.ok(race.traffic!.cars[i].signal !== undefined || race.time > 3.2)
        if (line === 'inside') assert.ok(r.crash && r.overBars, 'door at ' + car.s)
        else assert.ok(!r.crash && r.position >= car.s + 3, line + ' at ' + car.s)
      }
})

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
    assert.equal(course.city!.dogRuns.length, 10)
    for (const [i, site] of course.city!.dogRuns.entries()) {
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

test('Four dogs circle the fountain continuously. Riders can pass wide or hop each dog in both directions', () => {
  for (const course of routes) {
    const s = course.park!.centre - 20
    const race = solo(course, s, 0)
    const t = race.traffic!
    assert.equal(t.chase.length, 4)
    const seen = new Set<number>()
    const initial = structuredClone(t.chase)
    const lap = (TAU * chaseRadius) / t.chase[0].speed
    for (let step = 0; step <= 360; ++step) {
      t.update((step * lap) / 360, s)
      for (const [i, dog] of t.chase.entries()) {
        for (const other of t.chase.slice(i + 1)) assert.ok(Math.hypot(dog.x - other.x, dog.z - other.z) > 5)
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
    assert.equal(seen.size, 4)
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
