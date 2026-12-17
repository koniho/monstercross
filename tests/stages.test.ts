import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Course } from '../src/game/course.ts'
import { stages } from '../src/game/stages.ts'
import { buy, freshProfile } from '../src/game/profile.ts'
import { ride } from '../src/game/physics.ts'
import { FINISH_RATE, Race } from '../src/game/race.ts'
import { LAPS, neutral, newRider, STEP } from '../src/game/rider.ts'
import { finishPose } from '../src/view/finish.ts'
import { steer, brakeForBoards, tapForBoard } from './steering.ts'

function near(a: number, b: number, tolerance = 1e-6) {
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < tolerance, a + ' differs from ' + b)
}

test('Eight original layouts and weather types. The reverse route retraces the same terrain, rails and obstacles', () => {
  assert.equal(stages.length, 8)
  assert.equal(new Set(stages.map((s) => s.weather)).size, stages.length)
  const lengths = new Set<number>()
  for (const i of stages.keys()) {
    const forward = new Course(false, i)
    const reverse = new Course(false, i, true)
    lengths.add(forward.length)
    near(forward.length, reverse.length)
    assert.equal(forward.hasBridge, ![4, 6].includes(i))
    assert.equal(forward.hasSteps, ![4, 6].includes(i))
    assert.equal(forward.hasBog, [0, 1, 4].includes(i))
    for (const route of [forward, reverse]) {
      assert.equal(route.handups.length, 7)
      assert.equal(route.boards.length, i === 7 ? 3 : 2)
      route.boards.slice(1).forEach((at, j) => near(at - route.boards[j], i === 7 ? 9.75 : 9.5))
      for (const list of [route.handups, route.gates, route.boards]) {
        let prev = 0
        for (const s of list) {
          assert.ok(s > prev && s < route.length)
          prev = s
        }
      }
      if (route.hasSteps) {
        assert.ok(route.height(route.stairCrest) > route.height(route.stairFoot))
        assert.ok(route.stairs(route.stairFoot + 1, -1))
        assert.ok(!route.stairs(route.stairFoot + 1, 1))
      }
    }
    for (const key of ['boards', 'handups', 'gates'] as const) {
      forward[key].forEach((at, n) => near(at, reverse.length - reverse[key].at(-1 - n)!))
    }
    for (let s = 0.1; s < forward.length; s += 0.5) {
      const t = forward.length - s
      const a = forward.frame(s, 2.6),
        b = reverse.frame(t, -2.6)
      near(a.x, b.x)
      near(a.z, b.z)
      near(a.y, b.y)
      near(a.camber, -b.camber)
      near(a.slope, -b.slope)
      near(a.width, b.width)
      assert.ok(a.width >= 3.7 && a.y >= -0.001)
      near(Math.cos(a.yaw - b.yaw), -1)
      assert.equal(forward.surface(s, 2.6), reverse.surface(t, -2.6))
      assert.equal(forward.inBog(s), reverse.inBog(t))
      if (forward.surface(s) === 'sand') near(forward.sandLine(s), -reverse.sandLine(t))
    }
  }
  assert.equal(lengths.size, stages.length)
})

for (const [i, stage] of stages.entries()) {
  test(stage.name + ' finishes both ways with eight riders, three split times each and a timed rollout', () => {
    for (const reverse of [false, true]) {
      const course = new Course(false, i, reverse)
      const p = freshProfile()
      p.round = i
      const race = new Race(course, p, 335)
      assert.equal(race.weather, stage.weather)
      const r = race.player
      const keys = neutral()
      let locked = 0,
        place = 0,
        seconds = 0
      for (let k = 0; k < 140 / STEP && race.phase !== 'done'; k++) {
        const s = course.local(r.position)
        keys.pedal = race.phase !== 'ready'
        keys.sprint = r.speed > 6
        keys.carry = course.stairs(s, r.side) || (course.inBog(s, 1) && i > 0)
        keys.brake = brakeForBoards(race)
        keys.jump = tapForBoard(race)
        keys.boost = r.cans > 0 && s > 54 && s < 67
        keys.steer = steer(race, course.runUpAt(s, 10, 5) ? 1.3 : 0)
        race.tick(keys)
        if (race.phase === 'coast') {
          if (!locked) {
            locked = r.finish
            place = race.place
          }
          assert.equal(r.finish, locked)
          assert.equal(race.place, place)
          seconds += STEP / FINISH_RATE
        }
        assert.ok(Number.isFinite(r.side + r.position + r.speed))
      }
      near(seconds, 2 + 0.58 / FINISH_RATE, 0.025)
      assert.equal(race.phase, 'done')
      assert.equal(new Set(race.results).size, 8)
      assert.ok(r.cleanHops >= 4)
      assert.equal(race.events.filter((e) => e.kind === 'last' && !e.rider).length, 1)
      let previous = 0
      for (const id of race.results) {
        const rider = race.riders[id]
        assert.equal(rider.lap, LAPS)
        assert.equal(rider.splits.length, LAPS)
        assert.ok(rider.finish >= previous && rider.finish < 140)
        near(
          rider.finish,
          rider.splits.reduce((a, b) => a + b, 0),
        )
        previous = rider.finish
      }
    }
  })
}

test('The winner celebrates, close calls pound the bars and the back of the field slumps', () => {
  for (let place = 1; place <= 8; place++) {
    const pose = finishPose(place, 2.13, -1)
    assert.equal(pose.win, place === 1)
    assert.equal(pose.happy, place === 1 || place === 3)
    assert.equal(pose.angry, place === 2 || place === 4)
    assert.equal(pose.tired, place > 4)
    if (pose.happy) assert.ok(pose.lift > 0.9)
    if (pose.angry) assert.ok(pose.fist > 0.6 && finishPose(place, 2.37, 1).recoil > 0.6)
    if (pose.tired) assert.ok(pose.chin < -0.3)
  }
})

test('Each shop purchase changes an observable metric for the very next start', () => {
  const flat = new Course(true),
    mud = new Course()
  function measure(
    slot: number,
    bought: boolean,
    speed: number,
    seconds: number,
    steer = 0,
    sprint = false,
    track = flat,
    from = 0,
  ) {
    const p = freshProfile()
    p.cash = 500
    if (bought) assert.ok(buy(p, slot))
    const race = new Race(track, p, 5566)
    const r = newRider(0, from, 0, 0)
    r.speed = speed
    const keys = { ...neutral(), pedal: true, steer, sprint }
    for (let i = 0; i < seconds / STEP; i++) ride(race, r, keys)
    return {
      speed: r.speed,
      angle: r.yaw + track.yaw(r.position) - track.yaw(from),
      legs: r.stamina,
      cans: race.player.cans,
    }
  }
  function stats(paid: boolean) {
    return [
      measure(0, paid, 11, 0.85, 0, false, mud, mud.bog.start + 1).speed,
      measure(1, paid, 0, 0.8).speed,
      measure(2, paid, 15, 2.5, 0, true).legs,
      measure(3, paid, 15, 2.5).speed,
      measure(4, paid, 16, 0.29, 1).angle,
      measure(5, paid, 0, 0).cans,
    ]
  }
  const stock = stats(false),
    upgraded = stats(true)
  upgraded.forEach((value, i) => assert.ok(value > stock[i], 'slot ' + i))
  assert.equal(upgraded[5] - stock[5], 1)
})

test('A rider pushed back onto the last Drawbridge step shoulders again, even after an earlier run', () => {
  for (const reverse of [false, true]) {
    const c = new Course(false, 1, reverse)
    const race = new Race(c, freshProfile(), 777)
    const crest = c.runUps.find((run) => run.name === 'Drawbridge')!.crest
    race.phase = 'running'
    race.time = 70
    const r = race.riders[5]
    Object.assign(r, { position: crest - 0.45, side: -0.22, stepsRun: 8, carry: false, speed: 0, launched: true })
    for (let i = 0; i < 2 / STEP && r.position < crest + 2; i++) race.tick(neutral())
    assert.ok(r.position >= crest + 2)
    assert.ok(race.events.some((e) => e.rider === 5 && e.kind === 'carry'))
  }
})
