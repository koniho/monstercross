import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.ts'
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
          near(view.laneOffset!, across)
          frameHill(camera, view, here)
          camera.updateMatrixWorld(true)
          if (reference) near(camera.position.distanceTo(reference), 0)
          else reference = camera.position.clone()
          const forward = camera.getWorldDirection(new Vector3())
          forward.y = 0
          forward.normalize()
          near(forward.x, Math.cos(cut.yaw))
          near(forward.z, Math.sin(cut.yaw))
          for (const p of [
            here,
            centre,
            { x: centre.x + 9 * forward.x, y: centre.y + 1, z: centre.z + 9 * forward.z },
          ]) {
            const ndc = new Vector3(p.x, p.y, p.z).project(camera)
            const offset = screenOffset(view, here, p)
            near(offset.x, 0.5 * ndc.x * view.height * aspect)
            near(offset.y, -0.5 * ndc.y * view.height)
            assert.ok(Math.abs(ndc.x) < 0.8 && Math.abs(ndc.y) < 0.9)
          }
          // The same stick projection as the hill camera. Straight up
          // always follows the alley, independent of the handlebar angle.
          const stick = new TouchControls()
          stick.point(0, -1, steeringProjection(view, here))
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

test('Each shortcut gets one rear view, with the junction back in street view before the turn', () => {
  for (const reverse of [false, true]) {
    const course = new Course(false, 'alley', reverse)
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
