import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Course } from '../src/game/course.ts'
import { stages } from '../src/game/stages.ts'
import { buy, freshProfile, part, playable } from '../src/game/profile.ts'
import { ride } from '../src/game/physics.ts'
import { FINISH_RATE, Race } from '../src/game/race.ts'
import { LAPS, neutral, STEP } from '../src/game/rider.ts'
import { finishPose, victoryArm } from '../src/view/finish.ts'
import { builds } from '../src/view/bike.ts'
import type { XYZ } from '../src/view/batch.ts'
import { raceTimeLimit, steer, brakeBeforeCarry, brakeForBoards, tapForBoard } from './steering.ts'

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
    assert.ok(forward.hasBridge)
    assert.ok(forward.hasSteps)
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
        assert.equal(route.stairs(route.stairFoot + 1, 1), [1, 3, 6, 7].includes(i) || (i === 4 && !route.reverse))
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
      const wooded = forward.grove && s >= forward.grove.start && s <= forward.grove.end
      assert.ok(a.width >= (wooded ? 2.6 : 3.7) && a.y >= -0.001)
      near(Math.cos(a.yaw - b.yaw), -1)
      assert.equal(forward.surface(s, 2.6), reverse.surface(t, -2.6))
      assert.equal(forward.inBog(s), reverse.inBog(t))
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
      for (let k = 0; k < raceTimeLimit(course) / STEP && race.phase !== 'done'; k++) {
        const s = course.local(r.position)
        keys.pedal = race.phase !== 'ready'
        keys.sprint = r.speed > 6
        keys.carry = course.shoulderZone(s, r.side, 8) || (course.inBog(s, 1) && i > 0)
        keys.brake = brakeForBoards(race)
        keys.jump = tapForBoard(race)
        keys.boost = r.cans > 0 && s > 54 && s < 67
        keys.steer = steer(race, course.runUpAt(s, 10, 5) ? 1.3 : 0)
        brakeBeforeCarry(race, keys)
        race.tick(keys)
        if (race.phase === 'coast') {
          if (!locked) {
            locked = r.finish
            place = race.place
          }
          assert.equal(r.finish, locked)
          assert.equal(race.place, place)
          seconds += race.finishShot ? STEP / FINISH_RATE : STEP
        }
        assert.ok(Number.isFinite(r.side + r.position + r.speed))
      }
      near(seconds, 3.42 + (place === 1 ? 1.5 : 0), 0.03)
      assert.equal(race.phase, 'done')
      assert.equal(new Set(race.results).size, 8)
      assert.ok(r.cleanHops >= 4)
      assert.equal(race.events.filter((e) => e.kind === 'last' && !e.rider).length, 1)
      let previous = 0
      for (const id of race.results) {
        const rider = race.riders[id]
        assert.equal(rider.lap, LAPS)
        assert.equal(rider.splits.length, LAPS)
        assert.ok(rider.finish >= previous && rider.finish < raceTimeLimit(course))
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

test('Only a winning finish gets the courier’s own gesture, independent of the podium', () => {
  assert.deepEqual(
    playable.map((id) => finishPose(1, 2.6, 1, id).gesture?.move),
    ['flap', 'point', 'flex'],
  )
  assert.equal(finishPose(1, 2.6, 1).gesture, undefined)
  for (const id of playable) {
    for (let place = 2; place <= 8; place++) {
      assert.deepEqual(finishPose(place, 2, 1, id), finishPose(place, 2, 1))
    }
  }
})

function posedArm(id: number, sign: number, t: number) {
  const { gesture, lift, chin } = finishPose(1, t, -sign, id)
  const { arm, width } = builds[id]
  const top: XYZ = [0, 0, 0.3 * width * sign]
  const elbow: XYZ = [0.22, -0.48, sign * 0.42]
  const hand: XYZ = [0.76, -0.57, sign * 0.46]
  victoryArm(gesture!, sign, lift, arm, top, elbow, hand)
  const length = (a: XYZ, b: XYZ) => Math.hypot(...a.map((v, i) => v - b[i]))
  near(length(top, elbow), arm)
  near(length(elbow, hand), arm)
  return { elbow, hand, chin }
}

test('Trackstand flaps opposite arms and Jett looks up at her pointing hand from either side', () => {
  for (const sign of [-1, 1]) {
    const first = posedArm(0, sign, 0.9)
    const second = posedArm(0, sign, 1.35)
    assert.ok(first.hand[1] * sign > 0.55 && second.hand[1] * sign < -0.55)
    assert.ok(first.hand[2] * sign > 0.3 && second.hand[2] * sign > 0.3)
    const point = posedArm(1, sign, 1.2)
    assert.ok(point.chin > 0.8 && point.hand[1] > 0.85 && point.hand[0] > 0.42)
    assert.ok(point.hand[2] * sign > 0.3)
  }
})

test('Bonk flexes down, flexes up, crosses his forearms in front of his chest, then opens wide', () => {
  for (const sign of [-1, 1]) {
    const low = posedArm(3, sign, 1)
    assert.ok(low.hand[1] < low.elbow[1] - 0.4 && low.hand[2] * sign > 0.45)
    const flex = posedArm(3, sign, 2)
    assert.ok(flex.hand[1] > flex.elbow[1] + 0.4)
    assert.ok(Math.abs(flex.hand[2]) < Math.abs(flex.elbow[2]) - 0.14)
    const cross = posedArm(3, sign, 3)
    assert.ok(cross.hand[2] * sign < -0.15 && cross.elbow[2] * sign > 0.15)
    assert.ok(cross.hand[0] > 0.3)
    const wide = posedArm(3, sign, 4.4)
    assert.ok(wide.hand[2] * sign > 1.2 && wide.hand[1] > 0.3)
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
    const r = race.player
    Object.assign(r, { position: from, side: 0, speed })
    const keys = { ...neutral(), pedal: true, steer, sprint }
    for (let i = 0; i < seconds / STEP; i++) {
      keys.jump = slot === part.skills && i === 0
      ride(race, r, keys)
    }
    return {
      speed: r.speed,
      angle: r.yaw + track.yaw(r.position) - track.yaw(from),
      legs: r.stamina,
      height: r.jump,
      cans: race.player.cans,
    }
  }
  function improves(name: string, metric: (bought: boolean) => number) {
    assert.ok(metric(true) > metric(false), name)
  }
  improves('mud grip', (paid) => measure(part.wheels, paid, 11, 0.85, 0, false, mud, mud.bog.start + 1).speed)
  improves('wheel acceleration', (paid) => measure(part.wheels, paid, 0, 0.8).speed)
  improves('turning', (paid) => measure(part.wheels, paid, 16, 0.29, 1).angle)
  improves('acceleration', (paid) => measure(part.drivetrain, paid, 0, 0.8).speed)
  improves('stamina', (paid) => measure(part.fitness, paid, 15, 2.5, 0, true).legs)
  improves('hop height', (paid) => measure(part.skills, paid, 15, 0.32).height)
  assert.equal(measure(part.drink, true, 0, 0).cans - measure(part.drink, false, 0, 0).cans, 1)
})

test('Wheels improve acceleration without raising cruising speed or shortening recovery', () => {
  const course = new Course()
  const flat = new Course(true)
  const p = freshProfile()
  p.races = 20
  p.cash = 1200
  let previousSpeed = 0
  const pedal = { ...neutral(), pedal: true }
  for (let level = 0; level <= 5; ++level) {
    if (level) assert.ok(buy(p, part.wheels))
    const start = new Race(flat, p, 42)
    const rider = start.player
    Object.assign(rider, { position: 0, side: 0 })
    for (let i = 0; i < 0.5 / STEP; ++i) ride(start, rider, pedal)
    assert.ok(rider.speed > previousSpeed)
    previousSpeed = rider.speed
    for (let i = 0; i < 3 / STEP; ++i) ride(start, rider, pedal)
    near(rider.speed, 16.2, 0.001)

    const race = new Race(course, p, 42)
    near(race.difficulty, 0.9 + 0.25 * level)
    const r = race.player
    race.phase = 'running'
    race.riders.length = 1
    Object.assign(r, { position: course.boards[0] - 3, side: 0, speed: 21, launched: true })
    for (let i = 0; i < 30 && !r.crash; ++i) race.tick(neutral())
    assert.ok(r.boardHit)
    near(r.crash, 0.76 * 1.3 * 2.5)
    near(r.recovery, r.crash + 0.7)
  }
  assert.equal(p.cash, 0)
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
