import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { preview } from '../src/game/preview.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile } from '../src/game/profile.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { lots } from '../src/view/downtown.ts'
import { steer, tapForBoard } from './steering.ts'

test('The map, both bridge decks and every shortcut line up in either direction', () => {
  const fwd = new Course(false, 'alley')
  const back = new Course(false, 'alley', true)
  assert.equal(fwd.cuts.length, 3)
  assert.equal(preview('alley').cuts.length, 3)
  assert.equal(fwd.river.length, 2)
  for (const course of [fwd, back]) {
    for (const crossing of course.river) {
      const { x, z, y } = course.frame(crossing)
      assert.ok(Math.abs(Math.abs(x) - 35) < 0.05 && Math.abs(z) < 0.05 && y > 1.8)
    }
    assert.equal(course.surface(course.boards[0]), 'dirt')
  }
  for (const cut of fwd.cuts) {
    for (let i = 0; i <= 48; ++i) {
      const s = cut.start + ((cut.end - cut.start) * i) / 48
      const t = back.length - s
      const reverse = back.shortcut(t)!
      const at = fwd.frame(s, cut.sign * cut.band(s).line)
      const other = back.frame(t, reverse.sign * reverse.band(t).line)
      assert.ok(Math.hypot(at.x - other.x, at.z - other.z) < 0.001)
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
    assert.ok(branch.max + 5 < main.min)
    assert.ok(branch.max - branch.min > 3)
  }
})

// Drive from the grid to the finish with ordinary rider inputs. Track
// metres over the ground separately from progress along the main road.
function lap(reverse: boolean, takeCuts: boolean, pack: boolean) {
  const course = new Course(false, 'alley', reverse)
  const race = new Race(course, freshProfile(), 719)
  if (!pack) race.riders.splice(1)
  const r = race.player
  const keys = neutral()
  let distance = 0
  const routes = race.riders.map(() => new Set<number>())
  for (let tick = 0; tick < 80 / STEP && !r.finish; tick++) {
    const next = r.position + 4.4 + r.speed * 0.33
    const cut = course.shortcut(next)
    keys.pedal = race.phase !== 'ready'
    keys.steer = steer(race, takeCuts && cut ? cut.sign * cut.band(next).line : 0)
    keys.jump = tapForBoard(race)
    const here = course.frame(r.position, r.side)
    race.tick(keys)
    race.events.length = 0
    const after = course.frame(r.position, r.side)
    const step = Math.hypot(after.x - here.x, after.z - here.z)
    assert.ok(step < 0.5, 'Shortcut entry and exit must not warp the bike')
    distance += step
    if (!pack) assert.equal(r.blocked, 0)
    for (const rider of race.riders) {
      const branch = course.shortcut(rider.position)
      if (branch && Math.abs(rider.side) > 8) routes[rider.id].add(branch.start)
    }
  }
  assert.ok(r.finish > 0 && r.splits.length === 1)
  assert.equal(routes[0].size, takeCuts ? 3 : 0)
  return { time: r.finish, distance, rivals: routes.slice(1) }
}

test('All three cuts save physical distance and time without skipping a gate or rubbing the tape', () => {
  for (const reverse of [false, true]) {
    const street = lap(reverse, false, false)
    const lanes = lap(reverse, true, false)
    assert.ok(street.distance - lanes.distance > 43)
    assert.ok(street.time - lanes.time > 1.8)
  }
})
test('Rivals split between the main road and the alleys', () => {
  for (const reverse of [false, true]) {
    const { rivals } = lap(reverse, true, true)
    assert.equal(new Set(rivals.flatMap((route) => [...route])).size, 3)
    assert.ok(rivals.some((route) => route.size < 3))
  }
})

test('A sprint into the nose of an alley divider never snaps the bike sideways', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const fork = course.cuts[0]
    for (const aim of [0.48, 0.5, 0.524, 0.548, 0.57]) {
      const race = new Race(course, freshProfile(), 719)
      race.riders.splice(1)
      const r = race.player
      const keys = neutral()
      for (let tick = 0; tick < 20 / STEP && r.position < fork.end; tick++) {
        const next = r.position + 4.4 + r.speed * 0.33
        const cut = course.shortcut(next)
        keys.pedal = race.phase !== 'ready'
        keys.sprint = true
        keys.steer = steer(race, cut ? aim * cut.sign * cut.band(next).line : 0)
        const before = course.frame(r.position, r.side)
        race.tick(keys)
        const after = course.frame(r.position, r.side)
        assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.3)
      }
      assert.ok(r.position >= fork.end)
    }
  }
})
