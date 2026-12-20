// Drive every route once. Sample exactly the same wheel positions
// with different camera frame rates, including an occasional dropped frame.
import { strict as assert } from 'node:assert'
import { Course } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { releaseWindow } from '../src/game/physics.ts'
import { carryTime, LAPS, neutral, STEP } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import { RaceCamera, screenOffset } from '../src/view/camera.ts'
import { raceTimeLimit, steer, brakeForBoards, brakeForDescent, tapForBoard } from '../tests/steering.ts'

const screens = [1024 / 900, 844 / 390, 1.32, 16 / 9]
const clocks = [[1], [2], [4], [5], [8], [2, 2, 3, 8, 2, 3]]
let frames = 0,
  hops = 0,
  sets = 0,
  margin = 1
for (const stage of stages.keys())
  for (const reverse of [false, true]) {
    const c = new Course(false, stage, reverse)
    const race = new Race(c, freshProfile(), 135)
    const r = race.player
    const views = clocks.flatMap((clock) =>
      screens.map((aspect) => ({
        clock,
        aspect,
        next: 0,
        frame: 0,
        previous: 0,
        cam: new RaceCamera(),
        height: 0,
        locked: 0,
      })),
    )
    const name = c.event.name + (reverse ? ' reverse' : ' forward')
    for (let k = 0; k < raceTimeLimit(c) / STEP && !r.finish; k++) {
      const s = c.local(r.position)
      const input = neutral()
      const climb = c.runUpAt(s, 16, 2)
      const bog = c.bogAt(s, 2)
      const gate = c.launches.some((pad) => Math.abs(pad - s - 8) < 10)
      input.steer = steer(race, climb ? -1.9 : gate ? c.launchLine(s + 8) : 0)
      input.pedal = true
      // Allow the full lift at riding speed and remount on the yellow steps.
      const lead = Math.max(4.5, r.speed * (carryTime(r) + 0.12))
      input.carry = !!(
        (bog && s < bog.end - 2) ||
        (climb && s >= climb.foot - lead && s < climb.crest && !r.mountQueued && !releaseWindow(c, r))
      )
      input.brake = brakeForBoards(race) || brakeForDescent(race)
      input.action = tapForBoard(race)
      input.boost = r.cans > 0 && s > c.boards[0] - 35 && s < c.boards[0] - 25
      race.tick(input)
      const gap = c.boards[0] - c.local(r.position)
      for (const v of views) {
        if (k < v.next) continue
        const dt = (k - v.previous) * STEP
        v.previous = k
        v.next += v.clock[v.frame++ % v.clock.length]
        const view = v.cam.update(race, v.aspect, v.aspect !== 16 / 9, true, dt, true)
        const here = c.frame(r.position, r.side)
        // Clearance as a fraction of the corresponding screen dimension.
        const clearance = (s: number, side = 0) => {
          const { x, y } = screenOffset(view, here, c.frame(s, side))
          return 0.5 - Math.max(Math.abs(x) / v.aspect, Math.abs(y)) / view.height
        }
        assert.ok(clearance(r.position, r.side) > 0.28, name + ' rider')
        assert.ok(clearance(r.position + 9) > 0, name + ' exit')
        if (r.launched && r.position >= 0 && gap <= 9.5 && gap >= -36) {
          if (!v.locked) {
            v.locked = view.height
            for (const side of [-1, 1])
              margin = Math.min(margin, clearance(c.boards.at(-1)!, side * c.width(c.boards.at(-1)!)))
            assert.ok(margin > 0, name + ' last plank')
            sets++
          }
          assert.equal(view.height, v.locked, name + ' barrier zoom')
        } else v.locked = 0
        if (r.jump && v.height) assert.equal(view.height, v.height, name + ' air zoom')
        if (v.height)
          assert.ok(Math.abs(Math.log(view.height / v.height)) <= 0.38 * dt + 0.00021, name + ' zoom rate')
        v.height = view.height
        frames++
      }
    }
    assert.ok(r.finish, name)
    assert.equal(r.cleanHops, c.boards.length * LAPS, name)
    hops += r.cleanHops
  }
assert.equal(sets, stages.length * 2 * LAPS * screens.length * clocks.length)
console.log({ frames, hops, sets, minimumEdgePercent: Number((margin * 100).toFixed(2)) })
