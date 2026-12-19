import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { lowerWacker, riverStreets } from '../src/game/stages.ts'
import { preview } from '../src/game/preview.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile } from '../src/game/profile.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { startHurdle } from '../src/game/stride.ts'
import { lots } from '../src/view/downtown.ts'
import { steer, tapForBoard } from './steering.ts'

test('The map, both bridge decks and every shortcut line up in either direction', () => {
  const fwd = new Course(false, 'alley')
  const back = new Course(false, 'alley', true)
  const map = preview('alley')
  assert.ok(Math.abs(fwd.length / 718 - 4) < 0.05)
  assert.equal(map.lapMetres, fwd.length)
  assert.equal(fwd.cuts.length, 6)
  assert.equal(map.cuts.length, fwd.cuts.length)
  for (const [x, z, u, v] of map.cuts) assert.ok(x === u || z === v)
  assert.equal(fwd.bends.length, 30)
  assert.equal(map.path.length, (fwd.bends.length + 1) * 2)
  for (let i = 0; i < map.path.length; i += 2) {
    const j = (i + 2) % map.path.length
    assert.ok(map.path[i] === map.path[j] || map.path[i + 1] === map.path[j + 1])
  }
  assert.equal(fwd.river.length, 2)
  for (const course of [fwd, back]) {
    for (const corner of course.bends) {
      const a = course.frame(corner - 3)
      const b = course.frame(corner)
      const d = course.frame(corner + 3)
      assert.ok((b.x - a.x) * (d.x - b.x) + (b.z - a.z) * (d.z - b.z) === 0)
      assert.equal(Math.abs(b.x - a.x) + Math.abs(b.x - d.x), 3)
      assert.equal(Math.abs(b.z - a.z) + Math.abs(b.z - d.z), 3)
    }
    for (const [i, crossing] of course.river.entries()) {
      const { x, z, y } = course.frame(crossing)
      assert.ok(Math.abs(x - riverStreets[i]) < 0.05 && Math.abs(z) < 0.05 && y > 1.8)
    }
    const { start, entry, middle, exit, end } = course.lower!
    assert.ok(start < entry && entry < middle && middle < exit && exit < end)
    assert.equal(end - start, lowerWacker.end - lowerWacker.start)
    assert.equal(exit - entry, lowerWacker.exit - lowerWacker.entry)
    assert.equal(course.frame(middle).z, lowerWacker.z)
    assert.equal(course.height(start), 0)
    assert.equal(course.height(end), 0)
    assert.ok(course.height(entry) < -7 && course.height(middle) < -11 && course.height(exit) < -7)
    assert.ok(course.frame(start + 25).slope < -0.15 && course.frame(end - 25).slope > 0.15)
    assert.equal(course.surface(course.boards[0]), 'dirt')
  }
  for (const cut of fwd.cuts) {
    const opposite = back.shortcut(fwd.length - cut.enter)!
    assert.equal(fwd.length - cut.enter, opposite.leave)
    assert.equal(opposite.sign, -cut.sign)
    assert.ok(cut.board || cut.slicks.length)
    assert.equal(opposite.board, cut.board ? back.length - cut.board : undefined)
    for (const [i, spot] of cut.slicks.entries()) {
      const twin = opposite.slicks[i]
      assert.equal(twin.x, spot.x)
      assert.equal(twin.z, spot.z)
      assert.equal(cut.gunk(spot.x, spot.z), 1)
      assert.equal(opposite.gunk(spot.x, spot.z), 1)
      const dry = -(spot.side + Math.sign(spot.side) * (cut.halfLane - 1.36))
      assert.equal(cut.gunk(spot.x - dry * Math.sin(cut.yaw), spot.z + dry * Math.cos(cut.yaw)), 0)
    }
    for (let i = 0; i <= 48; ++i) {
      const s = cut.start + ((cut.end - cut.start) * i) / 48
      const t = back.length - s
      const reverse = back.shortcut(t)!
      const at = fwd.frame(s, cut.sign * cut.band(s).line)
      const other = back.frame(t, reverse.sign * reverse.band(t).line)
      assert.ok(Math.hypot(at.x - other.x, at.z - other.z) < 0.001)
      if (s > cut.enter && s < cut.leave) assert.ok(Math.abs(cut.local(at.x, at.z).across) < 0.001)
      const projected = fwd.project(s - 0.15, at.x, at.z)
      assert.ok(Math.abs(projected.position - s) < 0.001)
      assert.ok(Math.abs(projected.side - cut.sign * cut.band(s).line) < 0.001)
    }
  }
})

test('All building footprints leave the racing tape clear and each block has a solid island', () => {
  const c = new Course(false, 'alley')
  for (let s = 0; s < c.length; s += 0.25) {
    const cut = c.shortcut(s)
    const offsets = [-c.width(s), c.width(s)]
    if (cut) {
      const { near, far } = cut.band(s)
      offsets.push(cut.sign * near, cut.sign * far)
    }
    for (const side of offsets) {
      const p = c.frame(s, side)
      for (const [x, z, w, d] of lots) {
        assert.ok(Math.abs(x - p.x) > w * 0.5 + 0.33 || Math.abs(z - p.z) > d * 0.5 + 0.33)
      }
    }
  }
  for (const cut of c.cuts) {
    const s = (cut.start + cut.end) / 2
    const branch = cut.limits(s, cut.sign * cut.band(s).line, c.width(s), 0.76)
    const main = cut.limits(s, 0, c.width(s), 0.76)
    assert.ok(branch.max + 5 < main.min || branch.min > main.max + 5)
    assert.ok(branch.max - branch.min > 3)
  }
})

test('A runner bounds over each alley rail but never hurdles it on the parallel street', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    for (const cut of course.cuts) {
      if (!cut.board) continue
      const race = new Race(course, freshProfile(), 719)
      const r = race.player
      Object.assign(r, { position: cut.board - 1.8, side: 0, yaw: 0, carry: true, speed: 10, launched: true })
      assert.equal(startHurdle(course, r, course.frame(r.position, r.side)), false)
      r.side = cut.sign * cut.offset
      assert.equal(startHurdle(course, r, course.frame(r.position, r.side)), true)
      assert.equal(r.passedBoard, cut.board)
    }
  }
})

// Drive from the grid to the finish with ordinary rider inputs. Track
// metres over the ground separately from progress along the main road.
function lap(reverse: boolean, route: 'street' | 'dry' | 'slick' | 'missed', pack = false) {
  const takeCuts = route !== 'street'
  const course = new Course(false, 'alley', reverse)
  const race = new Race(course, freshProfile(), 719)
  if (!pack) race.riders.splice(1)
  const r = race.player
  const keys = neutral()
  let distance = 0,
    crashes = 0,
    slips = 0
  const routes = race.riders.map(() => new Set<number>())
  for (let tick = 0; tick < 220 / STEP && !r.finish; tick++) {
    const next = r.position + 4.4 + r.speed * 0.33
    const cut = course.shortcut(next)
    keys.pedal = race.phase !== 'ready'
    const lane = course.shortcut(r.position)
    keys.steer = steer(race, takeCuts && cut ? cut.aim(course, next, route === 'dry') : 0)
    keys.brake = !!lane && takeCuts && r.position > lane.leave - 19 && r.position < lane.leave - 8 && r.speed > 15.5
    keys.sprint = !keys.brake
    keys.jump = (!lane || route !== 'missed') && tapForBoard(race)
    const falling = r.crash
    const here = course.frame(r.position, r.side)
    race.tick(keys)
    if (!falling && r.crash) crashes++
    if (lane?.gunk(here.x, here.z) && r.scrub > 0.45) slips++
    race.events.length = 0
    const after = course.frame(r.position, r.side)
    const step = Math.hypot(after.x - here.x, after.z - here.z)
    assert.ok(step < 0.5, 'Shortcut entry and exit must not warp the bike')
    distance += step
    if (!pack) assert.equal(r.blocked, 0)
    for (const rider of race.riders) {
      const branch = course.shortcut(rider.position)
      if (branch && rider.side * branch.sign > branch.offset - branch.halfLane) routes[rider.id].add(branch.start)
    }
  }
  assert.ok(r.finish > 0 && r.splits.length === 1)
  assert.equal(routes[0].size, takeCuts ? course.cuts.length : 0)
  return { time: r.finish, distance, crashes, slips, rivals: routes.slice(1) }
}

test('A clean line saves time on all six shortcuts. Hitting the mess and missing the hops costs more than going around', () => {
  for (const reverse of [false, true]) {
    const street = lap(reverse, 'street')
    const clean = lap(reverse, 'dry')
    const slick = lap(reverse, 'slick')
    const missed = lap(reverse, 'missed')
    assert.ok(street.distance - clean.distance > 250)
    assert.equal(street.crashes + clean.crashes + slick.crashes, 0)
    assert.equal(street.slips, 0)
    assert.ok(slick.slips > clean.slips + 50)
    assert.equal(missed.crashes, 4)
    assert.ok(street.time - clean.time > 10)
    assert.ok(slick.time - clean.time > 4)
    assert.ok(missed.time - street.time > 4)
  }
})
test('Rivals split between the main road and the alleys', () => {
  for (const reverse of [false, true]) {
    const { rivals } = lap(reverse, 'dry', true)
    assert.equal(new Set(rivals.flatMap((route) => [...route])).size, 6)
    assert.ok(rivals.some((route) => route.size < 3))
  }
})

test('A sprint into the nose of an alley divider never snaps the bike sideways', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    for (const fork of course.cuts)
      for (const aim of [0.48, 0.5, 0.524, 0.548, 0.57]) {
        const race = new Race(course, freshProfile(), 719)
        race.riders.splice(1)
        const r = race.player
        const keys = neutral()
        race.phase = 'running'
        r.position = fork.start - 13
        r.side = 0
        r.speed = r.groundSpeed = 21
        r.launched = true
        r.travelYaw = course.yaw(r.position)
        let rubbing = 0
        for (let tick = 0; tick < 22 / STEP && r.position < fork.end; tick++) {
          const next = r.position + 4.4 + r.speed * 0.33
          const cut = course.shortcut(next)
          keys.pedal = race.phase !== 'ready'
          keys.sprint = true
          // Aim straight at the building, hold against the new kerb for
          // a fifth of a second, then steer into the street we landed on.
          if (r.blocked) rubbing += STEP
          const fraction = rubbing > 0.2 ? Number(r.side * fork.sign > course.width(r.position)) : aim
          keys.steer = steer(race, cut ? fraction * cut.sign * cut.band(next).line : 0)
          const before = course.frame(r.position, r.side)
          race.tick(keys)
          const after = course.frame(r.position, r.side)
          assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.3)
        }
        assert.ok(r.position >= fork.end)
      }
  }
})
