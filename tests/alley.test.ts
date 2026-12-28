import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { lowerWacker, riverStreets } from '../src/game/stages.ts'
import { preview, previewArrow } from '../src/game/preview.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile } from '../src/game/profile.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { startHurdle } from '../src/game/stride.ts'
import { kerbCarBody, kerbCars } from '../src/view/alley.ts'
import { lots } from '../src/view/downtown.ts'
import { steer, tapForBoard } from './steering.ts'

test('Alley Cat picker arrows follow lap distance through the city and across the stripe in both directions', () => {
  const map = preview('alley')
  const frames = 720
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const step = (course.length * map.scale) / frames
    let prev = previewArrow(map, 0, reverse)
    for (let i = 1; i <= frames + 1; i++) {
      const arrow = previewArrow(map, i / frames, reverse)
      const f = course.frame((course.length * i) / frames)
      const x = (f.x - map.centerX) * map.scale
      const y = (f.z - map.centerZ) * map.scale
      assert.ok(Math.hypot(arrow.x - x, arrow.y - y) < 0.05)
      assert.ok(Math.cos(arrow.angle - f.yaw) > 0.7)
      // A square corner shortens the chord, but never stalls or jumps a block.
      const moved = Math.hypot(arrow.x - prev.x, arrow.y - prev.y)
      assert.ok(moved > step * 0.65 && moved < step * 1.05)
      assert.ok(Math.cos(arrow.angle - prev.angle) > 0.9)
      prev = arrow
    }
  }
})

test('The map, both bridge decks and every shortcut line up in either direction', () => {
  const fwd = new Course(false, 'alley')
  const back = new Course(false, 'alley', true)
  const map = preview('alley')
  assert.equal(fwd.length, 3071)
  assert.equal(map.lapMetres, fwd.length)
  assert.equal(fwd.cuts.length, 6)
  assert.equal(map.cuts.length, fwd.cuts.length)
  for (const [x, z, u, v] of map.cuts) assert.ok(x === u || z === v)
  assert.equal(fwd.bends.length, 38)
  // Include the uninterrupted run through the finish line.
  const lengths = fwd.bends.map((s, i) => s - (fwd.bends[i - 1] ?? fwd.bends.at(-1)! - fwd.length))
  assert.ok(Math.min(...lengths) >= 30)
  // Only the park walk and Lower Wacker have curves between junctions.
  assert.equal(lengths.filter((v) => v > 150).length, 2)
  let bends = 0
  for (let i = 0; i < map.path.length; i += 2) {
    const j = (i + 2) % map.path.length
    if (map.path[i] === map.path[j] || map.path[i + 1] === map.path[j + 1]) continue
    const x = map.path[i] / map.scale + map.centerX,
      z = map.path[i + 1] / map.scale + map.centerZ
    assert.ok((x >= -145 && x <= -32 && z >= -145 && z <= -90) || (x >= -94 && x <= 74 && z >= 19 && z <= 49))
    bends++
  }
  assert.ok(bends > 96)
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
    assert.ok(end - start > lowerWacker.end - lowerWacker.start + 25)
    assert.equal(exit - entry, 192)
    assert.equal(course.frame(middle).z, 20)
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
      assert.equal(cut.onOil(spot.x, spot.z), true)
      assert.equal(opposite.onOil(spot.x, spot.z), true)
      const dry = -(spot.side + Math.sign(spot.side) * (cut.halfLane - 1.36))
      assert.equal(cut.onOil(spot.x - dry * Math.sin(cut.yaw), spot.z + dry * Math.cos(cut.yaw)), false)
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

test('Cars parked at the kerb touch neither a building nor the racing tape nor each other', () => {
  const footprints = kerbCars.map(({ x, z, angle }) => {
    const cos = Math.abs(Math.cos(angle)),
      sin = Math.abs(Math.sin(angle))
    const { halfLength: l, halfWidth: w } = kerbCarBody
    return { x, z, halfX: l * cos + w * sin, halfZ: l * sin + w * cos }
  })
  const course = new Course(false, 'alley')
  for (const [i, car] of footprints.entries()) {
    const gap = (x: number, z: number, halfX = 0, halfZ = 0) =>
      Math.max(Math.abs(car.x - x) - car.halfX - halfX, Math.abs(car.z - z) - car.halfZ - halfZ)
    const at = `car at ${car.x}, ${car.z}`
    // The plinth stands 0.33 m proud of each wall.
    for (const [x, z, w, d] of lots) assert.ok(gap(x, z, w / 2 + 0.33, d / 2 + 0.33) > 0.25, `${at} is in a building`)
    for (const other of footprints.slice(i + 1))
      assert.ok(gap(other.x, other.z, other.halfX, other.halfZ) > 0.25, `${at} is in another car`)
    for (let s = 0; s < course.length; s += 0.25) {
      const cut = course.shortcut(s)
      const sides = [-course.width(s), 0, course.width(s)]
      if (cut) {
        const { near, far } = cut.band(s)
        sides.push(cut.sign * near, cut.sign * far)
      }
      for (const side of sides) {
        const p = course.frame(s, side)
        assert.ok(gap(p.x, p.z) > 0.5, `${at} is on the course`)
      }
    }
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

test('Oil coats grounded tyres without slowing the bike or spoiling small corrections between spills', () => {
  const run = (line: 'dry' | 'oil' | 'hop' | 'carry') => {
    const course = new Course(false, 'alley')
    const lane = course.cuts[2]
    const spot = lane.slicks[0]
    // The control run takes the identical line on a clean road.
    if (line === 'dry') lane.slicks.length = 0
    const race = new Race(course, freshProfile(), 719)
    race.riders.splice(1)
    race.phase = 'running'
    const r = race.player
    const keys = neutral()
    const start = course.project((lane.start + lane.end) / 2 - 14, spot.x, spot.z)
    r.position = start.position
    r.side = start.side
    r.yaw = lane.yaw - start.yaw
    const here = course.frame(r.position, r.side)
    assert.equal(lane.onOil(here.x, here.z), line !== 'dry')
    r.launched = keys.pedal = true
    r.speed = r.groundSpeed = 18
    if (line === 'hop') r.jump = 0.75
    if (line === 'carry') {
      r.carry = keys.carry = true
      r.onFoot = 1
    }
    for (let i = 0; i < 60; ++i) {
      keys.steer = i < 8 ? 0.1 : i < 16 ? -0.1 : 0
      race.tick(keys)
      assert.equal(r.blocked, 0)
      assert.equal(r.oil, line === 'oil')
      assert.equal(r.skid, 0)
      if (line === 'hop' || line === 'carry') break
    }
    return [r.position, r.speed, r.yaw, r.slide, r.scrub]
  }
  assert.deepEqual(run('oil'), run('dry'))
  run('hop')
  run('carry')
})

test('A faster turn on oily tyres slides farther. Braking before the turn helps in both directions', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const lane = course.cuts.find((cut) => cut.slicks.length)!
    const turn = (speed: number) => {
      const race = new Race(course, freshProfile(), 719)
      race.riders.splice(1)
      race.phase = 'running'
      const r = race.player
      r.position = lane.leave - 9
      r.side = lane.sign * lane.band(r.position).line
      r.yaw = lane.yaw - course.yaw(r.position)
      r.speed = r.groundSpeed = speed
      r.oil = r.launched = true
      const keys = neutral()
      keys.pedal = true
      race.tick(keys)
      assert.ok(r.oil && !r.skid)
      let drift = 0
      for (let tick = 0; tick < 2 / STEP; tick++) {
        keys.steer = tick < 44 ? lane.sign : 0
        race.tick(keys)
        const angle = r.travelYaw - course.yaw(r.position) - r.yaw
        drift += Math.abs(Math.sin(angle)) * r.speed * STEP
      }
      assert.equal(race.events.filter((e) => e.kind === 'skid').length, 1)
      assert.ok(!r.oil && !r.skid)
      return drift
    }
    assert.ok(turn(21) > turn(9) + 1)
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
    oilSkids = 0
  const routes = race.riders.map(() => new Set<number>())
  // Traffic can delay the pack until after the winner's roll-out.
  // Observe the ticks Race runs to finish those riders as well.
  const tickRace = race.tick.bind(race)
  race.tick = (input) => {
    tickRace(input)
    for (const rider of race.riders) {
      const branch = course.shortcut(rider.position)
      if (branch && rider.side * branch.sign > branch.offset - branch.halfLane) routes[rider.id].add(branch.start)
    }
  }
  for (let tick = 0; tick < 220 / STEP && (!r.finish || (pack && race.phase === 'coast')); tick++) {
    const next = r.position + 4.4 + r.speed * 0.33
    const cut = course.shortcut(next)
    keys.pedal = race.phase !== 'ready'
    const lane = course.shortcut(r.position)
    const park = r.position >= course.park!.start - 12 && r.position < course.park!.end + 4
    keys.steer = steer(race, takeCuts && cut ? cut.aim(course, next, route === 'dry') : 0, 1, !park)
    keys.brake = !!lane && takeCuts && r.position > lane.leave - 19 && r.position < lane.leave - 8 && r.speed > 15.5
    keys.sprint = !keys.brake
    // Hop the dog entering the path, not its partner turning around on the grass.
    const dog =
      park &&
      race.traffic!.dogs.some(
        ({ s, side }, i) =>
          Math.abs(side) <= course.width(s) &&
          s > r.position &&
          (s + course.city!.dogRuns[i].s) / 2 - r.position < r.speed * 0.32,
      )
    keys.jump = ((!lane || route !== 'missed') && tapForBoard(race)) || (dog && !r.jump && !r.hopDelay)
    const falling = r.crash
    const oiled = r.oil
    const here = course.frame(r.position, r.side)
    race.tick(keys)
    if (!falling && r.crash) crashes++
    if (oiled && !r.oil && r.skid) {
      oilSkids++
      assert.ok(lane && Math.abs(lane.leave - r.position) < 14)
      assert.ok(r.scrub > 0.45 && race.events.some((event) => event.kind === 'skid' && !event.rider))
    }
    race.events.length = 0
    const after = course.frame(r.position, r.side)
    const step = Math.hypot(after.x - here.x, after.z - here.z)
    assert.ok(step < 0.5, 'Shortcut entry and exit must not warp the bike')
    distance += step
    if (!pack && (route === 'street' || route === 'dry')) assert.equal(r.blocked, 0)
  }
  assert.ok(r.finish > 0 && r.splits.length === 1)
  if (pack) assert.equal(race.results.length, 8)
  assert.equal(routes[0].size, takeCuts ? course.cuts.length : 0)
  return { time: r.finish, distance, crashes, oilSkids, rivals: routes.slice(1) }
}

test('A clean line saves time, oil sends you wide once per exit and missing all four hops costs the shortcut advantage', () => {
  for (const reverse of [false, true]) {
    const street = lap(reverse, 'street')
    const clean = lap(reverse, 'dry')
    const slick = lap(reverse, 'slick')
    const missed = lap(reverse, 'missed')
    assert.ok(street.distance - clean.distance > 250)
    assert.equal(street.crashes + clean.crashes + slick.crashes, 0)
    assert.equal(street.oilSkids + clean.oilSkids, 0)
    assert.equal(slick.oilSkids, 4)
    assert.ok(slick.distance - clean.distance > 10)
    assert.equal(missed.crashes, 4)
    assert.ok(street.time - clean.time > 10)
    assert.ok(slick.time > clean.time)
    assert.ok(missed.time > street.time)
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
          // Once committed, follow the passable line around the steel
          // bins instead of aiming straight through the centre of one.
          keys.steer = steer(race, cut ? fraction * cut.aim(course, next) : 0)
          const before = course.frame(r.position, r.side)
          race.tick(keys)
          const after = course.frame(r.position, r.side)
          assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.3)
        }
        assert.ok(r.position >= fork.end)
      }
  }
})
