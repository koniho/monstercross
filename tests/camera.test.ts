import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { LAPS } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import {
  eyeY,
  eyeZ,
  fixedView,
  frameHill,
  RaceCamera,
  screenOffset,
  raceLens,
  vertical,
  type View,
} from '../src/view/camera.ts'

const screens = [
  { aspect: 390 / 844, touch: true },
  { aspect: 844 / 390, touch: true },
  { aspect: 4 / 3, touch: true },
  { aspect: 16 / 9, touch: false },
  { aspect: 1, touch: false },
]
const courses = stages.flatMap((_, i) => [new Course(false, i), new Course(false, i, true)])

function project(view: View, aspect: number, p: { x: number; y: number; z: number }) {
  return {
    x: 0.5 + (p.x - view.x) / (aspect * view.height),
    y: 0.5 + (vertical * (p.z - (p.y * eyeZ) / eyeY - view.z)) / view.height,
  }
}

test('Every plank is in view before takeoff and the lens holds through all landings in either direction', () => {
  for (const course of courses)
    for (const { aspect, touch } of screens)
      for (const speed of [11, 16, 24]) {
        const race = new Race(course, freshProfile(), 1)
        const cam = new RaceCamera()
        const r = race.player
        Object.assign(r, { launched: true, speed, side: 0 })
        const first = course.boards[0]
        const why = [course.event.name, course.reverse, aspect, speed].join(' ')
        let scale
        for (let gap = Math.min(80, first); gap >= -37; gap -= speed / 60) {
          r.position = first - gap
          const view = cam.update(race, aspect, touch, true, 1 / 60, true)
          if (gap > 9.5) continue
          if (!scale) {
            for (const s of course.boards)
              for (const side of [-1, 0, 1]) {
                const point = screenOffset(
                  view,
                  course.frame(r.position, r.side),
                  course.frame(s, side * course.width(s)),
                )
                const x = 0.5 + point.x / (aspect * view.height),
                  y = 0.5 + point.y / view.height
                assert.ok(x > 0.01 && x < 0.99 && y > 0.06 && y < 0.94, why + ' ' + [x, y])
              }
            scale = view.height
          }
          assert.equal(view.height, scale, why)
        }
      }
})

test('Auto keeps the rider in view, limits zoom rate and holds the lens in each timed release window', () => {
  for (const course of courses)
    for (const { aspect, touch } of screens) {
      const race = new Race(course, freshProfile(), 1)
      const cam = new RaceCamera()
      const r = race.player
      r.launched = true
      const exits = [
        ...course.runUps.map((run) => run.crest),
        ...(course.beach ? [course.beach.end] : []),
        ...(course.bogs.length > 1 ? course.bogs.map((b) => b.end) : []),
      ]
      let last = 0
      for (let s = 0; s < course.length; s += 0.4) {
        r.position = s
        r.speed = 16 + 12 * Math.sin(s / 13)
        r.side = 3 * Math.sin(s * 0.105)
        const view = cam.update(race, aspect, touch, true, 1 / 60, true)
        const { x, y } = project(view, aspect, course.frame(s, r.side))
        assert.ok(x > 0.3 && x < 0.7 && y > 0.31 && y < 0.68)
        if (last) {
          assert.ok(Math.abs(view.height / last - 1) < 0.0065)
          if (exits.some((end) => s >= end - 4 && s < end + 2)) assert.equal(view.height, last)
        }
        last = view.height
      }
    }
})

test('Fixed shows the whole road and remains stationary even during a sprint or jump', () => {
  for (const course of courses)
    for (const { aspect, touch } of screens) {
      const race = new Race(course, freshProfile(), 1)
      const cam = new RaceCamera()
      const fixed = fixedView(race, aspect, touch)
      for (let s = 0; s < course.length; s += 1.5) {
        Object.assign(race.player, { position: s, side: -2, speed: s % 30, jump: s % 2, launched: true })
        const view = cam.update(race, aspect, touch, false, 1 / 30, true)
        assert.deepEqual(view, fixed)
        for (const side of [-1, 1]) {
          const { x, y } = project(view, aspect, course.frame(s, side * course.width(s)))
          assert.ok(x > 0 && x < 1 && y > 0 && y < 1)
          if (course.hill) {
            const tall = touch && aspect < 1
            const gauge = tall ? 0.715 - 205 * Math.min(1 / 935, (2.37 * aspect) / 1440) : touch ? 0.709 : 0.808
            assert.ok(y < gauge, course.event.name + ' inside the fixed-view profile')
          }
        }
      }
    }
})

test('The hill angle pivots on the rider, eases and holds through jumps and remounts', () => {
  for (const course of courses.filter((c) => c.bends.length)) {
    const race = new Race(course, freshProfile(), 1)
    const cam = new RaceCamera()
    const r = race.player
    const { start, crest, end } = course.hill!
    // The Wall and the traverse share a valley and one continuous camera move.
    const entry = course.stage === 1 ? Math.min(start, course.traverse.start) : start
    const exit = course.stage === 1 ? Math.max(end, course.traverse.end) : end
    Object.assign(r, { launched: true, speed: 18, side: 1.9 })
    let previous = 0
    for (let s = entry - 10; s < exit + 15; s += 0.3) {
      Object.assign(r, { position: s, jump: s > start + 18 && s < start + 25 ? 1 : 0 })
      const view = cam.update(race, 1.6, false, true, 1 / 60, true)
      const f = course.frame(s, r.side)
      const { y } = screenOffset(view, f)
      assert.ok(Math.abs(y - (project(view, 1.6, f).y - 0.5) * view.height) < 1e-6)
      const pitch = view.pitch ?? 0
      assert.ok(Math.abs(pitch - previous) <= 1 / 120 + 1e-6)
      if (r.jump || Math.abs(s - crest) < 2) assert.equal(pitch, previous)
      if (Math.abs(s - crest) < 2) {
        assert.equal(pitch, 1)
        assert.ok(Number.isFinite(raceLens(view).distance))
      }
      previous = pitch
    }
    assert.equal(previous, 0)
    r.position = crest
    assert.equal(cam.update(race, 1.6, false, true, 1 / 60, false).pitch, 0)
    assert.deepEqual(cam.update(race, 1.6, false, false, 0, true), fixedView(race, 1.6, false))
  }
})

test('Citadel shows the drop to the muddy gutter both ways and opens up for the switchback', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 1, reverse)
    const race = new Race(course, freshProfile(), 1)
    const r = race.player
    const { start, end } = course.traverse
    for (const { aspect, touch } of screens.filter(({ aspect }) => aspect > 1)) {
      const cam = new RaceCamera()
      Object.assign(r, { launched: true, speed: 15, side: -1.4 * course.lowSide })
      let previous: View | undefined
      for (let s = start - 30; s < end + 30; s += r.speed / 60) {
        r.position = s
        const view = cam.update(race, aspect, touch, true, 1 / 60, true)
        if (previous) assert.ok(Math.abs(view.bearing! - previous.bearing!) < 0.012)
        previous = view
        const at = reverse ? end - s : s - start
        if (at > 46 && at < 55) assert.ok(view.pitch! < 0.45)
        if (at < 20 || at > 26) continue
        const here = course.frame(s, r.side)
        const edge = course.lowSide * course.width(s)
        const high = screenOffset(view, here, course.frame(s, -edge))
        const low = screenOffset(view, here, course.frame(s, edge))
        assert.ok(low.x > high.x)
        assert.ok(low.y - high.y > 0.16 * view.height)
      }
      r.position = reverse ? end - 25 : start + 25
      const still = cam.update(race, aspect, touch, true, 1 / 60, false)
      assert.equal(still.pitch, 0)
      assert.equal(still.bearing, 0)
    }
  }
})

test('CrossVegas looks up the Velodrome bank at the apex and stays overhead in the tunnel', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 7, reverse)
    const race = new Race(course, freshProfile(), 1)
    const deck = course.flyovers.find((span) => span.bank)!
    const highSide = Math.sign(deck.bank!)
    const r = race.player
    for (const { aspect, touch } of screens.filter(({ aspect }) => aspect > 1)) {
      for (const speed of [4, 24]) {
        const cam = new RaceCamera()
        Object.assign(r, { launched: true, speed, side: highSide * 4 })
        let previous: View | undefined
        // Follow the high line through both crossings, in race order.
        const span = Math.ceil(((Math.abs(deck.tunnel! - deck.top) + 3) * 30) / speed)
        for (let i = -span; i <= span; i++) {
          const s = deck.top + (i * speed) / 30
          r.position = s
          const view = cam.update(race, aspect, touch, true, 1 / 30, true)
          if (previous) {
            assert.ok(Math.abs(view.bearing! - previous.bearing!) < 0.01)
            assert.ok(Math.abs(view.pitch! - previous.pitch!) < 0.025)
          }
          previous = view
          if (Math.abs(s - deck.tunnel!) < 2) {
            assert.equal(view.pitch, 0)
            assert.equal(view.bearing, 0)
          }
          if (s < deck.foot || s > deck.end) continue
          const here = course.frame(s, r.side)
          const exit = screenOffset(view, here, course.frame(s + 9))
          assert.ok(Math.max(Math.abs(exit.x) / aspect, Math.abs(exit.y)) < view.height * 0.5)
          if (i !== 0) continue
          const edge = highSide * course.width(s)
          const high = screenOffset(view, here, course.frame(s, edge))
          const low = screenOffset(view, here, course.frame(s, -edge))
          assert.ok(high.x > low.x && low.y - high.y > 0.18 * view.height)
          assert.ok(raceLens(view).sin < 0.43, 'See the bank from below 26 degrees')
        }
        r.position = deck.top
        const still = cam.update(race, aspect, touch, true, 1 / 30, false)
        assert.equal(still.pitch, 0)
        assert.equal(still.bearing, 0)
      }
    }
  }
})

test('Phone Auto comes close on climbs while retaining road ahead during a stall', () => {
  for (const course of courses) {
    if (!course.hill) continue
    const race = new Race(course, freshProfile(), 1)
    const cam = new RaceCamera()
    const { start, crest } = course.hill
    Object.assign(race.player, { launched: true, position: (start + crest) / 2, speed: 0 })
    const view = cam.update(race, 844 / 390, true, true, 1 / 60, true)
    assert.ok(view.height >= 16 && view.height <= 17, course.event.name + ' ' + view.height)
    const player = course.frame(race.player.position, race.player.side)
    const ahead = screenOffset(view, player, course.frame(race.player.position + 9))
    assert.ok(Math.abs(ahead.y) < view.height / 2, course.event.name)
  }
})

test('Hoogerheide and Jingle Cross launch on shallow diagonals with both rows clear of the finish banner', () => {
  for (const course of courses.filter((c) => c.grove || c.sandBarn)) {
    const race = new Race(course, freshProfile(), 335)
    const direction = course.reverse ? -1 : 1
    const here = course.frame(race.player.position, race.player.side)
    for (const { aspect, touch } of screens) {
      if (aspect < 1) continue
      const view = new RaceCamera().update(race, aspect, touch, true, 1 / 60, true)
      const onScreen = (s: number, side: number, lift: number) => {
        const p = course.frame(s, side)
        p.y += lift
        return screenOffset(view, here, p)
      }
      const line = onScreen(0, 0, 0)
      const ahead = onScreen(10, 0, 0)
      assert.ok((ahead.x - line.x) * direction > 9)
      const rise = (line.y - ahead.y) * direction * (course.sandBarn ? -1 : 1)
      assert.ok(rise > 1 && rise < 3)
      // Project the leading edge of the gantry across each helmet.
      const post = onScreen(-0.6, -7, 6)
      const other = onScreen(-0.6, 7, 6)
      for (const rider of race.riders) {
        const head = onScreen(rider.position, rider.side, 2.6)
        const across = (head.y - post.y) / (other.y - post.y)
        const bannerX = post.x + (other.x - post.x) * across
        assert.ok((bannerX - head.x) * direction > 1)
        assert.ok(Math.abs(head.y) < view.height * 0.43)
        assert.ok(Math.abs(head.x) < view.height * aspect * 0.3)
        if (course.sandBarn && touch) {
          assert.ok(head.y > -view.height * 0.35)
          assert.ok(onScreen(rider.position, rider.side, 0).y < view.height * 0.42)
        }
      }
    }
  }
})

test('Mobile Auto centres the start and scales the pullback to the actual plank set', () => {
  const aspect = 844 / 390
  for (const course of courses) {
    const race = new Race(course, freshProfile(), 1)
    const r = race.player
    const camera = new RaceCamera()
    const view = camera.update(race, aspect, true, true, 1 / 60, true)
    const why = course.event.name + (course.reverse ? ' reverse' : ' forward')
    const row = project(view, aspect, course.frame(r.position, r.side))
    assert.ok(Math.abs(row.x - 0.5) < 0.01, why)
    // A set close to the line can already be widening the view.
    if (course.boards[0] > 70) assert.ok(view.height < 18, why)
    Object.assign(r, { position: course.boards[0] - 9, side: 0, launched: true, speed: 16 })
    const set = new RaceCamera().update(race, aspect, true, true, 1 / 60, true)
    const first = course.frame(course.boards[0])
    const last = course.frame(course.boards.at(-1)!)
    const horizontal = Math.abs(last.z - first.z) < 4
    assert.ok(set.height <= (horizontal ? 24 : 33), why + ' ' + set.height)
  }
})

test('The next nine metres stay visible on a phone when riding near either tape', () => {
  const aspect = 844 / 390
  for (const course of courses) {
    const race = new Race(course, freshProfile(), 1)
    for (const lane of [-0.7, 0.7])
      for (const speed of [4, 25]) {
        const camera = new RaceCamera()
        for (let s = 0; s < course.length; s += speed / 30) {
          const side = course.width(s) * lane
          Object.assign(race.player, { position: s, side, speed, launched: true })
          const view = camera.update(race, aspect, true, true, 1 / 30, true)
          const { x, y } = screenOffset(view, course.frame(s, side), course.frame(s + 9))
          assert.ok(
            Math.max(Math.abs(x) / aspect, Math.abs(y)) < view.height * 0.5,
            [course.event.name, course.reverse, s, side, speed].join(' '),
          )
        }
      }
  }
})

test('The hill lens matches the actual projected track and eases back to overhead in either direction', () => {
  for (const course of courses) {
    const race = new Race(course, freshProfile(), 1)
    const r = race.player
    Object.assign(r, { launched: true, speed: 16, side: 0.73 })
    for (const { aspect, touch } of screens) {
      const camera = new PerspectiveCamera(39, aspect)
      const cam = new RaceCamera()
      let peak = 0
      for (let s = 0; s < course.length; s += 0.8) {
        r.position = s
        const here = course.frame(s, r.side)
        const view = cam.update(race, aspect, touch, true, 0.05, true)
        const pitch = view.pitch ?? 0
        peak = Math.max(peak, pitch)
        if (!frameHill(camera, view, here)) continue
        camera.updateMatrixWorld()
        for (const p of [here, course.frame(s + 9, -1.5), course.frame(s - 4, 1.5)]) {
          const clip = new Vector3(p.x, p.y, p.z).project(camera)
          const offset = screenOffset(view, here, p)
          assert.ok(Math.abs((clip.x * aspect * view.height) / 2 - offset.x) < 1e-6)
          assert.ok(Math.abs((clip.y * view.height) / 2 + offset.y) < 1e-6)
        }
      }
      assert.ok(peak >= (course.hill ? 0.56 : 0.1), course.event.name)
      assert.equal(cam.update(race, aspect, touch, true, 0, true).pitch, 0)
      r.position = course.hill?.crest ?? 0
      assert.equal(
        frameHill(camera, cam.update(race, aspect, touch, true, 0.05, false), course.frame(r.position)),
        undefined,
      )
    }
  }
})

test('Air steering, crashes and turning the bars cannot move the lens or steer the rider', () => {
  const race = new Race(new Course(true), freshProfile(), 1)
  const cam = new RaceCamera()
  const r = race.player
  Object.assign(r, { launched: true, speed: 22, position: 48 })
  const view = () => cam.update(race, 1.6, false, true, 1 / 60, true)
  const start = view()
  for (let i = 0; i < 80; i++) {
    Object.assign(r, { speed: 4, jump: i < 40 ? 1 : 0, crash: i >= 40 ? 1 : 0, yaw: i / 20, steer: i % 2 ? 1 : -1 })
    assert.deepEqual(view(), start)
  }
  const before = structuredClone(r)
  view()
  assert.deepEqual(r, before)
})

test('A live switch blends, pause changes instantly, resizing resets the lens and no plank is invented after the finish', () => {
  const race = new Race(new Course(false, 2), freshProfile(), 1)
  const cam = new RaceCamera()
  const get = (auto: boolean, dt = 1 / 60, aspect = 1.6) => cam.update(race, aspect, true, auto, dt, true)
  const moving = get(true)
  const start = get(false)
  const fixed = fixedView(race, 1.6, true)
  assert.ok(moving.height < start.height && start.height < fixed.height)
  for (let i = 0; i < 30; i++) get(false)
  assert.deepEqual(get(false), fixed)
  assert.deepEqual(get(true, 0), moving)
  assert.deepEqual(get(false, 0), fixed)
  // Resize on the approach to the planks, wherever the opening turns put them.
  race.player.position = race.course.boards[0] - 30
  const phone = get(true, 0, 0.46)
  assert.ok(phone.height * 0.46 > 41 && phone.height * 0.46 < 49)
  race.player.position = LAPS * race.course.length - 4
  for (let i = 0; i < 240; i++) get(true, 1 / 60, 0.46)
  assert.ok(get(true, 1 / 60, 0.46).height * 0.46 < 35)
})
