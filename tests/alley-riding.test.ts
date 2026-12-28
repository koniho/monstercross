import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { upcomingGap } from '../src/game/barriers.ts'
import { Course } from '../src/game/course.ts'
import { TrainingField } from '../src/game/field.ts'
import { signed, TAU } from '../src/game/math.ts'
import { contact } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { available, handupApproach, hopNow, neutral, STEP } from '../src/game/rider.ts'
import { handupFrame, helperScale, offering } from '../src/view/volunteer.ts'
import { dumpster } from '../src/game/shortcut.ts'
import { stages } from '../src/game/stages.ts'
import { TouchControls } from '../src/touch.ts'
import { steer } from './steering.ts'

function solo(course: Course, position = 32) {
  const race = new Race(course, freshProfile(), 719)
  if (!course.field) race.riders.splice(1)
  race.phase = 'running'
  Object.assign(race.player, { position, side: 0, launched: true })
  return race
}

test('Only the city and open training field let the rider turn all the way around', () => {
  for (const track of [
    ...stages.map((_, i) => new Course(false, i)),
    new Course(false, 'alley'),
    new TrainingField(),
  ]) {
    const race = solo(track, track.field ? -24 : 12)
    const r = race.player
    const start = r.position
    const keys = neutral()
    keys.steer = 1
    for (let i = 0; i < 1.25 / STEP; ++i) race.tick(keys)
    assert.ok(r.pivoting)
    assert.ok(Math.abs(r.position - start) < 0.001)
    if (track.alley || track.field) assert.ok(Math.cos(r.yaw) < -0.85)
    else assert.ok(Math.abs(r.yaw) <= Math.PI / 2 + 1e-6)
    keys.steer = 0
    keys.pedal = true
    for (let i = 0; i < 0.68 / STEP; ++i) race.tick(keys)
    if (track.alley || track.field) assert.ok(r.position < start - 1)
    else assert.ok(r.position >= start)
  }
})

test('The stick can make a U-turn, collect a missed drop once and rejoin the same race', () => {
  const course = new Course(false, 'alley')
  const race = solo(course)
  const item = race.items[0]
  const r = race.player
  r.position = item.s + 7
  r.side = item.side
  const stick = new TouchControls()
  const line = course.yaw(r.position)
  for (const angle of [line + Math.PI, line]) {
    stick.point(Math.cos(angle), Math.sin(angle), { vertical: 1, across: 0, bearing: 0 })
    for (let i = 0; i < 3.6 / STEP; ++i) {
      const keys = neutral()
      stick.apply(keys, STEP, course.yaw(r.position) + r.yaw)
      race.tick(keys)
      if (Math.cos(angle - line) < 0 ? r.position < item.s - 6 : r.position > item.s + 6) break
    }
    assert.ok((r.position - item.s) * Math.cos(angle - line) > 5)
    assert.equal(r.cash, 75)
    const keys = neutral()
    keys.brake = true
    for (let i = 0; i < 1 / STEP; i++) race.tick(keys)
  }
  assert.equal(race.events.filter(({ kind }) => kind === 'cash').length, 1)
})

test('Lower Wacker has two Sugar Rush handups clear of obstacles in both directions', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const race = solo(course)
    const donuts = race.items.filter((item) => item.kind === 'donut')
    assert.equal(donuts.length, 2)
    assert.ok(donuts[0].side * donuts[1].side < 0)
    const r = race.player
    for (const item of donuts.sort((a, b) => a.s - b.s)) {
      assert.ok(item.s > course.lower!.entry && item.s < course.lower!.exit)
      assert.ok(handupFrame(course, item).y < -9)
      for (const obstacle of [...course.city!.bins, ...course.city!.oil])
        assert.ok(Math.abs(item.s - obstacle.s) > 12)
      Object.assign(r, { position: item.s - 0.5, side: item.side, speed: 10, launch: 0 })
      race.tick(neutral())
      assert.equal(r.heldItem, item)
      assert.ok(r.launch > 1 && r.speed > 13)
      assert.ok(!available(item, r))
      assert.equal(race.courierDrops(), 0)
    }
  }
})

test('Each shortcut offers one Crossed Heart per rider, on the correct rail in either direction', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    for (const lane of course.cuts) {
      const race = solo(course)
      const r = race.player
      const item = race.items.find((item) => item.alley === lane)!
      assert.equal(item.kind, 'drink')
      r.position = item.s
      const initial = r.cans
      // Riding past at the same race distance on the avenue is not a catch.
      assert.equal(handupApproach(course, item, r), undefined)
      race.tick(neutral())
      assert.equal(r.cans, initial)
      const f = course.frame(item.s, item.side)
      const { along, across } = lane.local(f.x, f.z)
      assert.ok(!lane.onOil(f.x, f.z))
      assert.equal(lane.collide(f, f, 1), undefined)
      if (lane.board) assert.ok(Math.abs(along - lane.length / 2) > 9)
      const ridePast = (direction: number) => {
        const p = lane.world(along - direction * 2.5, across)
        const at = course.project(item.s, p.x, p.z, true)
        Object.assign(r, {
          position: at.position,
          side: at.side,
          yaw: lane.yaw - at.yaw + (direction < 0 ? Math.PI : 0),
          speed: 14,
        })
        for (let i = 0; i < 0.28 / STEP; ++i) race.tick(neutral())
      }
      Object.assign(r, { position: item.s, side: item.side, yaw: lane.yaw - f.yaw })
      for (const drop of race.items.filter((d) => d.courier)) assert.equal(handupApproach(course, drop, r), undefined)
      const pose = offering(race, item, 0, true)
      const token = handupFrame(course, item, pose.z)
      const helper = handupFrame(course, item)
      assert.ok(pose.holder && Math.hypot(token.x - f.x, token.z - f.z) < 0.01)
      assert.ok(Math.abs(lane.local(helper.x, helper.z).across) > lane.halfLane)
      assert.ok(Math.abs(lane.local(helper.x, helper.z).along - along - helperScale * 0.218) < 0.01)
      ridePast(1)
      assert.equal(r.cans, initial + 1)
      assert.equal(r.reachSide, Math.sign(across))
      assert.ok(!available(item, r))
      ridePast(-1)
      assert.equal(r.cans, initial + 1)
      assert.equal(race.events.filter(({ kind }) => kind === 'drink').length, 1)
      assert.equal(race.courierDrops(), 0)
      assert.equal(race.courierTotal, 4)
    }
  }
})

test('Backtracking a whole city lap through all six alleys neither earns gates nor skips hazards', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const race = solo(course)
    const r = race.player
    const keys = neutral()
    const used = new Set()
    let boards = 0
    for (let tick = 0; tick < 190 / STEP && r.position > -course.length; ++tick) {
      const s = course.local(r.position)
      const next = course.local(s - 4.4 - r.speed * 0.33)
      const lane = course.shortcut(s),
        target = course.shortcut(next)
      const go = tick > 2 / STEP
      keys.pedal = go
      keys.steer = go
        ? steer(race, target?.aim(course, next) ?? 0, -1)
        : Math.max(-1, Math.min(1, 3 * signed(Math.PI - r.yaw, TAU)))
      keys.brake = !!lane && s < lane.enter + 19 && s > lane.enter + 8 && r.speed > 15.5
      keys.sprint = go && !keys.brake
      // A backwards lap meets each dog at a different phase.
      const dog = course.city!.crossings.some(({ s: at }) => s >= at && s - at < r.speed * 0.33)
      keys.jump = hopNow(r, upcomingGap(course, r)) || (dog && !r.jump && !r.hopDelay)
      const here = course.frame(r.position, r.side),
        previous = r.passedBoard
      race.tick(keys)
      if (!previous && r.passedBoard) ++boards
      if (lane && r.side * lane.sign > lane.offset - lane.halfLane) used.add(lane)
      const after = course.frame(r.position, r.side)
      assert.ok(Math.hypot(after.x - here.x, after.z - here.z) < 0.31)
      assert.ok(!r.crash && !r.finish, [s, r.speed, r.side, r.passedBoard, r.overBars, reverse, race.time].join(' '))
    }
    assert.equal(r.nextGate, 0)
    assert.equal(r.lap, 0)
    assert.equal(used.size, 6)
    assert.equal(boards, 5)
    assert.ok(r.position <= -course.length)
  }
})

test('Both faces of all eight dumpsters stop wheels, runners and airborne riders, with room to turn away', () => {
  const fwd = new Course(false, 'alley')
  const rev = new Course(false, 'alley', true)
  assert.equal(fwd.cuts.flatMap((c) => c.dumpsters).length, 8)
  for (const cut of fwd.cuts) {
    const other = rev.shortcut(fwd.length - cut.enter)!
    for (const [i, bin] of cut.dumpsters.entries()) {
      assert.equal(other.dumpsters[i].x, bin.x)
      assert.equal(other.dumpsters[i].z, bin.z)
      for (const dir of [-1, 1])
        for (const style of ['ride', 'jump', 'carry']) {
          const start = bin.along - dir * 7.5
          const point = cut.world(start, bin.side)
          const p = fwd.project(cut.enter + (start * (cut.leave - cut.enter)) / cut.length, point.x, point.z, true)
          const race = solo(fwd, p.position)
          const r = race.player,
            k = neutral()
          Object.assign(r, {
            side: p.side,
            yaw: cut.yaw - p.yaw + (dir < 0 ? Math.PI : 0),
            speed: 18,
            groundSpeed: 18,
          })
          if (style === 'carry') {
            r.carry = k.carry = true
            r.onFoot = 1
          }
          k.pedal = true
          k.jump = style === 'jump'
          const where = () => {
            const pos = fwd.frame(r.position, r.side)
            return cut.local(pos.x, pos.z)
          }
          for (let j = 0; j < 1.25 / STEP; j++) {
            race.tick(k)
            k.jump = false
            const a = where()
            assert.ok(dir * (bin.along - a.along) > dumpster.halfLength + 1.65)
          }
          assert.ok(r.groundSpeed < 0.1)
          assert.equal(race.events.filter((e) => e.kind === 'rail').length, 1)
          k.carry = k.pedal = false
          k.brake = true
          k.steer = -dir * Math.sign(bin.side)
          for (let j = 0; j < 0.58 / STEP; j++) race.tick(k)
          k.steer = 0
          k.pedal = true
          k.brake = false
          for (let j = 0; j < 0.58 / STEP; j++) race.tick(k)
          assert.ok(Math.sign(bin.side) * where().across < 0.2)
        }
    }
  }
})

test('Near an inside corner, two bikes on adjacent progress markers still make physical contact', () => {
  const course = new Course(false, 'alley')
  const race = new Race(course, freshProfile(), 719)
  const [a, b] = race.riders
  const cut = course.cuts[1]
  const mid = (cut.start + cut.end) / 2
  Object.assign(a, { position: mid + 10, side: cut.sign * cut.offset })
  Object.assign(b, { position: mid + 6, side: cut.sign * cut.offset })
  contact(race, a, b)
  assert.ok(a.slip * b.slip < 0)
  b.side = 0
  a.slip = b.slip = 0
  contact(race, a, b)
  assert.equal(a.slip, 0)
})

test('Doubling back through the start cannot draft or push an oncoming rider faster', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const race = new Race(course, freshProfile(), 719)
    const [a, b] = race.riders
    Object.assign(a, { position: 2, yaw: Math.PI, side: 0, speed: 19 })
    Object.assign(b, { position: -3, yaw: 0, side: 0, speed: 15 })
    contact(race, a, b)
    assert.equal(a.draft + b.draft, 0)
    a.position = 0.5
    b.position = -0.5
    contact(race, a, b)
    assert.ok(a.speed < 19 && b.speed < 15)
    assert.ok(a.slip * b.slip < 0)
    assert.equal(race.events.filter((e) => e.kind === 'bump').length, 1)
  }
})
