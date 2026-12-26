import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.ts'
import { signed, TAU } from '../src/game/math.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { TouchControls } from '../src/touch.ts'
import { frameHill, RaceCamera, screenOffset, steeringProjection } from '../src/view/camera.ts'

function near(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b)
}

test('Reduce Motion keeps a legible fixed scale from the start through all six alleys and Lower Wacker', () => {
  const course = new Course(false, 'alley')
  const race = new Race(course, freshProfile(), 719)
  const r = race.player
  for (const touch of [true, false]) {
    const follow = new RaceCamera()
    const view = () => follow.update(race, touch ? 844 / 390 : 16 / 9, touch, false, 1 / 60, false)
    r.position = r.side = r.speed = 0
    const grid = view()
    assert.ok(grid.height >= 20 && grid.height <= (touch ? 30 : 50))
    for (let s = 0; s < course.length; s += 2) {
      r.position = s
      r.side = course.shortcut(s)?.aim(course, s) ?? 0
      r.speed = s % 25
      const v = view()
      assert.equal(v.laneOffset, undefined)
      assert.equal(v.height, grid.height)
      assert.equal(v.pitch, grid.pitch)
      assert.equal(v.bearing, grid.bearing)
      const offset = screenOffset(v, course.frame(s, r.side))
      near(offset.x, 0)
      near(offset.y, 0)
    }
  }
})

test('The lens stays on the alley axis even when the rider swerves, hops or spins', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const race = new Race(course, freshProfile(), 719)
    const r = race.player
    Object.assign(r, { launched: true, speed: 18 })
    for (const cut of course.cuts)
      for (const touch of [false, true]) {
        const aspect = touch ? 844 / 390 : 16 / 9
        const camera = new PerspectiveCamera(40, aspect, 0.1, 500)
        const follow = new RaceCamera()
        r.position = (cut.start + cut.end) / 2
        const centre = course.frame(r.position, cut.sign * cut.offset)
        let reference: Vector3 | undefined
        for (const across of [0, 1.8, -1.8]) {
          r.side = cut.sign * cut.offset + across
          r.yaw = across * 1.5
          r.jump = Math.abs(across)
          const here = course.frame(r.position, r.side)
          const view = follow.update(race, aspect, touch, true, 1 / 60, true)
          const direction = cut.frontView ? -1 : 1
          near(view.laneOffset!, across * direction)
          frameHill(camera, view, here)
          camera.updateMatrixWorld(true)
          if (reference) near(camera.position.distanceTo(reference), 0)
          else reference = camera.position.clone()
          const forward = camera.getWorldDirection(new Vector3())
          forward.y = 0
          forward.normalize()
          near(forward.x, direction * Math.cos(cut.yaw))
          near(forward.z, direction * Math.sin(cut.yaw))
          for (const p of [
            here,
            centre,
            { x: centre.x + 9 * forward.x * direction, y: centre.y + 1, z: centre.z + 9 * forward.z * direction },
          ]) {
            const ndc = new Vector3(p.x, p.y, p.z).project(camera)
            const offset = screenOffset(view, here, p)
            near(offset.x, 0.5 * ndc.x * view.height * aspect)
            near(offset.y, -0.5 * ndc.y * view.height)
            assert.ok(Math.abs(ndc.x) < 0.8 && Math.abs(ndc.y) < 0.9)
          }
          // Southbound lanes run towards the bottom of the screen.
          const stick = new TouchControls()
          stick.point(0, -direction, steeringProjection(view, here))
          for (const error of [0, -0.2, 0.2]) {
            const keys = neutral()
            stick.apply(keys, STEP, cut.yaw + error)
            near(Math.sign(keys.steer), -Math.sign(error))
            assert.ok(keys.pedal)
          }
        }
      }
  }
})

test('The front camera shows a second of road at sprint speed, including both edges of the lane', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const race = new Race(course, freshProfile(), 719)
    const r = race.player
    for (const cut of course.cuts) {
      if (!cut.frontView) continue
      Object.assign(r, {
        position: (cut.start + cut.end) / 2,
        side: cut.sign * cut.offset,
        speed: 20,
        launched: true,
      })
      const here = course.frame(r.position, r.side)
      for (const [w, h, touch] of [
        [1280, 720, false],
        [844, 390, true],
        [390, 844, true],
      ] as const) {
        const view = new RaceCamera().update(race, w / h, touch, true, 1 / 60, true)
        near(view.alleyBlend!, 1)
        for (const edge of [-cut.halfLane, cut.halfLane]) {
          const ground = cut.world(cut.length / 2 + r.speed, edge)
          const p = screenOffset(view, here, { ...ground, y: here.y })
          // Leave the bottom strip for stamina and the sides for thumbs.
          assert.ok(Math.abs(p.x) < ((view.height * w) / h) * 0.38)
          assert.ok(p.y > 0 && p.y < view.height * 0.43)
        }
      }
    }
  }
})

test('Each shortcut gets one fixed view, with the junction back in street view before the turn', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    assert.deepEqual(
      course.cuts.flatMap((cut, i) => (cut.frontView ? [i + 1] : [])),
      reverse ? [4, 5] : [5, 6],
    )
    const race = new Race(course, freshProfile(), 719)
    const r = race.player
    Object.assign(r, { launched: true, speed: 20 })
    const follow = new RaceCamera()
    const view = (auto = true, motion = true) => follow.update(race, 844 / 390, true, auto, 1 / 60, motion)
    for (const cut of course.cuts) {
      let entries = 0,
        exits = 0,
        rear = false
      for (let s = cut.start; s <= cut.end; s += 0.25) {
        r.position = s
        r.side = 0
        assert.equal(view().laneOffset, undefined)
        r.side = cut.aim(course, s)
        const p = course.frame(s, r.side)
        const { along } = cut.local(p.x, p.z)
        const active = view().laneOffset !== undefined
        if (active !== rear) {
          if (active) {
            entries++
            assert.ok(along > 6 && along < 8)
          } else {
            exits++
            const left = cut.length - along
            assert.ok(left >= 15 && left <= 17)
          }
        }
        rear = active
      }
      assert.equal(entries, 1)
      assert.equal(exits, 1)
      r.position = (cut.start + cut.end) / 2
      r.side = cut.sign * cut.offset
      assert.equal(view(true, false).laneOffset, undefined)
      assert.equal(new RaceCamera().update(race, 16 / 9, false, false, 0, true).laneOffset, undefined)
    }
  }
})

test('Doubling back eases out of the rear view only when the rider actually moves', () => {
  const course = new Course(false, 'alley')
  const race = new Race(course, freshProfile(), 719)
  const r = race.player
  for (const lane of course.cuts) {
    const follow = new RaceCamera()
    const mid = (lane.start + lane.end) / 2
    Object.assign(r, { launched: true, position: mid, side: lane.sign * lane.offset, speed: 0, yaw: 0 })
    const update = () => follow.update(race, 844 / 390, true, true, 1 / 60, true)
    near(update().alleyBlend!, 1)
    for (let i = 0; i < 60; i++) {
      r.yaw += Math.PI / 60
      near(update().alleyBlend!, 1)
    }
    let prev = 1
    r.speed = 15
    for (let i = 0; i < 76; i++) {
      r.position -= 0.35
      r.side = lane.sign * lane.band(r.position).line
      const t = update().alleyBlend ?? 0
      assert.ok(t <= prev && prev - t < 0.045)
      prev = t
    }
    near(prev, 0)
  }
})

test('The street view eases both ways on the short arc and settles for the hop', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
    const race = new Race(course, freshProfile(), 719)
    const r = race.player
    Object.assign(r, { launched: true, speed: 20 })
    for (const cut of course.cuts) {
      const p = course.frame(cut.enter)
      for (const touch of [false, true]) {
        const aspect = touch ? 844 / 390 : 16 / 9
        const follow = new RaceCamera()
        const camera = new PerspectiveCamera(40, aspect, 0.1, 500)
        r.position = cut.enter
        r.side = 0
        const update = () => follow.update(race, aspect, touch, true, 1 / 60, true)
        const street = update()
        const turn = signed(((cut.frontView ? 1 : -1) * Math.PI) / 2 - cut.yaw - street.bearing!, TAU)
        let prev = street
        let previousFoot = screenOffset(prev, p)
        // Travel in physical metres, including the rotating spokes at
        // each mouth. At race speed a frame is a third of a metre.
        for (let tick = 1; tick <= cut.length * 3; tick++) {
          const along = tick / 3
          const next = course.project(r.position, p.x + along * Math.cos(cut.yaw), p.z + along * Math.sin(cut.yaw))
          r.position = next.position
          r.side = next.side
          const here = course.frame(r.position, r.side)
          const view = update()
          const t = view.alleyBlend ?? 0
          const dt = t - (prev.alleyBlend ?? 0)
          assert.ok(along < cut.length / 2 ? dt >= 0 : dt <= 0)
          assert.ok(Math.abs(dt) < 0.035)
          if (along < 6 || along > cut.length - 16) near(t, 0)
          if (Math.abs(along - cut.length / 2) < 3) near(t, 1)
          near(view.bearing!, street.bearing! + turn * t)
          assert.ok(Math.abs(view.pitch! - prev.pitch!) < 0.025)
          assert.ok(Math.abs(Math.log(view.height / prev.height)) < 0.055)
          frameHill(camera, view, here)
          camera.updateMatrixWorld(true)
          const foot = screenOffset(view, here)
          const point = new Vector3(here.x, here.y, here.z).project(camera)
          near(point.x, (2 * foot.x) / (aspect * view.height))
          near(point.y, (-2 * foot.y) / view.height)
          assert.ok(Math.abs(point.x) < 0.4 && Math.abs(point.y) < 0.6)
          assert.ok(Math.abs(foot.x / view.height - previousFoot.x / prev.height) < 0.05)
          assert.ok(Math.abs(foot.y / view.height - previousFoot.y / prev.height) < 0.05)
          prev = view
          previousFoot = foot
        }
      }
    }
  }
})
