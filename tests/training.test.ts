import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { TrainingField, fence, fieldExit, planks, sandPit, practiceHill } from '../src/game/field.ts'
import { exitSight } from '../src/game/exitRoute.ts'
import { turnLine, turnTape, onTape } from '../src/game/turns.ts'
import { drills, throughExit, type Drill } from '../src/game/training.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile, roster } from '../src/game/profile.ts'
import { STEP, neutral, type Controls } from '../src/game/rider.ts'
import { coachLine } from '../src/game/coach.ts'
import type { Session } from '../src/game/session.ts'
import { TouchControls } from '../src/touch.ts'
import { RaceCamera, raceLens, screenOffset, steeringProjection, vertical } from '../src/view/camera.ts'
import { boardGap } from '../src/game/barriers.ts'
import { carryLimit } from '../src/game/physics.ts'
import { approach, coachApproach } from './training-field.ts'

function field(drill?: Drill) {
  const course = new TrainingField()
  const race = new Race(course, freshProfile(), 93)
  const r = race.player,
    t = race.training!,
    c = t.coach
  if (drill) approach(race, drill)
  function ride(seconds: number, controls: Partial<Controls> = { pedal: true }) {
    const input = { ...neutral(), ...controls }
    for (let i = 0; i < Math.round(seconds / STEP); i++) race.tick(input)
  }
  return { r, t, c, race, course, ride }
}

function guidance(drill: Drill, touch: boolean, speed = 0) {
  const { race, r } = field()
  coachApproach(race, drill)
  // Keep the high-speed dismount check clear of the approaching plank.
  if (drill === 'carry') r.side = 8
  r.speed = speed
  const input = { usingTouch: touch, usingPad: false, label: () => '-', hopLead: 0, hopPending: false }
  const session = { race, input, profile: freshProfile(), trainingKeyboard: !touch } as unknown as Session
  return { race, r, input, session, line: () => coachLine(session) }
}

test('Mika describes a pointing stick the way she describes the phone control', () => {
  const said = (touch: boolean, pointing: boolean) => {
    const lines = (['pedal', 'steer'] as const).map((drill) => {
      const { session, input, line } = guidance(drill, touch)
      const label = (k: string) => (k === 'pedal' ? (touch ? 'Pedal' : 'RT') : 'Carry')
      Object.assign(input, { usingPad: !touch, pointing, label })
      Object.assign(session, { trainingKeyboard: false })
      const riding = line().tip
      Object.assign(session, { waitingForPedal: true })
      return [riding, line().tip]
    })
    return lines.flat()
  }
  const phone = said(true, false)
  assert.ok(phone.some((tip) => tip.startsWith('Point Pedal')))
  assert.deepEqual(
    said(false, true),
    phone.map((tip) => tip.replace('Pedal', 'the left stick')),
  )
  assert.ok(said(false, false).some((tip) => tip.startsWith('Tilt the left stick')))
  assert.ok(said(false, false).some((tip) => tip.includes('RT')))
})

test('Mobile guidance follows the current drill and speed and stays out of keyboard play', () => {
  const expected: Record<Drill, ReturnType<typeof coachLine>['guide']> = {
    pedal: 'stick',
    steer: 'stick',
    brake: 'stick',
    sprint: 'hop',
    hop: 'hop',
    skid: 'stick',
    carry: 'carry',
    plank: 'stick',
    double: 'stick',
    sand: 'sand',
    handup: 'stick',
    boost: 'boost',
    turns: 'stick',
    hill: 'stick',
  }
  for (const { id } of drills) {
    const { input, line } = guidance(id, true)
    assert.equal(line().guide, expected[id], id)
    input.usingTouch = false
    assert.equal(line().guide, undefined, id)
  }
  assert.equal(guidance('brake', true, 6).line().guide, 'brake')
  assert.equal(guidance('turns', true, 6).line().guide, 'turn')
  const { race, r, line } = guidance('carry', true)
  r.speed = carryLimit(race, r) + 1
  assert.equal(line().guide, 'brake')
  race.tick({ ...neutral(), carry: true })
  assert.match(line().tip, /Brake first/)
  assert.equal(line().guide, undefined)
  const sand = guidance('sand', true)
  sand.r.speed = carryLimit(sand.race, sand.r) + 1
  assert.equal(sand.line().guide, 'hop')
  sand.r.exhausted = true
  assert.equal(sand.line().guide, 'brake')
})

test('First-ride keyboard cues follow the action needed now, including timing and safe dismounts', () => {
  const expected: Record<Drill, ReturnType<typeof coachLine>['keys']> = {
    pedal: ['pedal'],
    steer: ['left', 'right'],
    brake: ['pedal'],
    sprint: ['sprint'],
    hop: ['jump'],
    skid: ['pedal'],
    carry: ['carry'],
    plank: ['pedal'],
    double: ['pedal'],
    sand: ['sprint', 'carry'],
    handup: ['pedal'],
    boost: ['sprint', 'carry'],
    turns: ['pedal'],
    hill: ['pedal'],
  }
  for (const { id } of drills) {
    const { session, line } = guidance(id, false)
    assert.deepEqual(line().keys, expected[id], id)
    assert.equal(line().guide, undefined)
    assert.equal(coachLine({ ...session, trainingKeyboard: false } as Session).keys, undefined)
  }
  assert.deepEqual(guidance('turns', false, 6).line().keys, ['brake', 'right'])
  const skid = guidance('skid', false, 6)
  assert.deepEqual(skid.line().keys, ['jump'])
  skid.r.manualHop = true
  skid.r.jump = 1
  assert.deepEqual(skid.line().keys, ['left', 'right'])
  const { race, r, line } = guidance('carry', false)
  r.speed = carryLimit(race, r) + 1
  assert.deepEqual(line().keys, ['brake'])
})

test('Mika keeps pointing to the exit after the last drill, even if the rider keeps practicing', () => {
  const { t, r, race, ride } = field('hill')
  const input = { usingTouch: true, usingPad: false, label: () => '-' }
  const session = { race, input, profile: freshProfile(), introTraining: true } as unknown as Session
  for (const { id } of drills) if (id !== 'hill') t.done.add(id)
  assert.ok(!t.guideExit)
  for (let i = 0; i < 600 && !t.guideExit; i++) ride(STEP)
  assert.ok(t.guideExit && t.celebrate)
  assert.match(coachLine(session).tip, /arrow to the exit/)
  ride(1.5, { brake: true })
  assert.match(coachLine(session).tip, /start your season/)
  const practice = { ...session, introTraining: false } as Session
  // Contextual calls for the tents or the hill must not hide the way out.
  Object.assign(r, { position: -23, side: -29 })
  assert.match(coachLine(practice).title, /exit/i)
  assert.match(coachLine(practice).tip, /title/)
  assert.equal(coachLine(practice).guide, undefined)
  ride(0.85)
  ride(0.18, { brake: true })
  assert.ok(t.guideExit)
  assert.match(coachLine(practice).title, /exit/i)
})

test('The exit pointer aims past the gate on a clear approach and never flips back at a post', () => {
  for (const sign of [-1, 1]) {
    for (const [offset, distance] of [
      [8, 22],
      [4, 3],
      [5.55, 0.2],
    ]) {
      const x = fieldExit.x + sign * offset
      const z = fieldExit.z + distance
      const aim = exitSight(x, z)
      assert.ok(aim.z < z)
      const intercept = z + ((fieldExit.x - x) * (aim.z - z)) / (aim.x - x)
      assert.ok(intercept < fieldExit.z - 3, [x, z, intercept].join(', '))
    }
  }
})

test('Following the exit pointer with the stick gets around the tape and planks without a jump', () => {
  for (const [position, side, yaw] of [
    [-54, -19, -Math.PI / 2],
    [-22, 8, 0],
    [53, 3, 0],
    [45, -11, Math.PI],
    [21, 30, 0],
    [5, -29, 0],
    [31, -29, Math.PI],
  ]) {
    const { r, course, race } = field()
    Object.assign(r, { position, side, yaw, travelYaw: yaw })
    const stick = new TouchControls()
    const camera = new RaceCamera()
    for (let tick = 0; tick < 15 / STEP && !throughExit(r); tick++) {
      const view = camera.update(race, 844 / 390, true, true, STEP, true)
      if (tick % 12 === 0) {
        const here = course.frame(r.position, r.side)
        const target = exitSight(here.x, here.z)
        const start = screenOffset(view, here)
        const aim = screenOffset(view, here, course.frame(target.x, target.z))
        const angle = Math.atan2(aim.y - start.y, aim.x - start.x)
        stick.point(Math.cos(angle), Math.sin(angle), steeringProjection(view, here))
      }
      const input = neutral()
      stick.apply(input, STEP, r.yaw)
      race.tick(input)
      assert.ok(!r.crash && r.blocked !== onTape && r.surface !== 'sand')
    }
    assert.ok(throughExit(r), [position, side].join(', '))
  }
})

test('The Training gate ignores near misses, stationary turns and rides along the handup fence', () => {
  const { r } = field()
  const { x, z, half } = fieldExit
  Object.assign(r, { position: x, side: z + 1.35, travelYaw: -Math.PI / 2 })
  assert.ok(!throughExit(r))
  r.groundSpeed = 12
  for (const yaw of [0, Math.PI, Math.PI / 2]) {
    r.travelYaw = yaw
    assert.ok(!throughExit(r))
  }
  r.travelYaw = -Math.PI / 2
  for (const edge of [x - half, x + half]) {
    r.position = edge
    assert.ok(!throughExit(r))
  }
  r.position = x
  r.travelYaw = -Math.PI / 3
  assert.ok(throughExit(r))
  r.crash = 1
  assert.ok(!throughExit(r))
})

test('A shallow diagonal ride through either side of the gate clears the rail', () => {
  for (const direction of [-1, 1]) {
    const { r, race } = field()
    const yaw = direction > 0 ? -Math.PI / 6 : (-5 * Math.PI) / 6
    Object.assign(r, { position: fieldExit.x - direction * 5, side: fieldExit.z + 3, yaw, speed: 12 })
    for (let i = 0; i < 120 && !throughExit(r); i++) race.tick({ ...neutral(), pedal: true })
    assert.ok(throughExit(r) && !r.blocked)
    assert.ok(r.side < -fence.z + 1.25)
  }
})

test('Foot pivots hold position and do not pass the carry drill until the player actually runs', () => {
  const { r, ride, t, race } = field('carry')
  const start = [r.position, r.side]
  ride(0.55, { steer: -1 })
  assert.ok(r.pivoting && r.carry && !r.stride)
  assert.deepEqual([r.position, r.side], start)
  ride(0.4, {})
  assert.ok(r.carry && !t.readyToMount && !t.done.has('carry'))
  ride(0.9, { carry: true })
  assert.ok(r.carry && !r.pivoting && t.readyToMount)
  ride(0.3, { pedal: true })
  assert.ok(!r.carry && t.done.has('carry'))
  assert.deepEqual(
    race.events.filter((e) => e.kind === 'carry' || e.kind === 'mount').map((e) => e.kind),
    ['carry', 'mount'],
  )
})

test('Steering away from a stopped wheel at either fence lifts once even while pressing the pedal', () => {
  for (const d of [-1, 1]) {
    const { r, ride, race } = field()
    Object.assign(r, { position: d * (fence.x - 1.75), yaw: d > 0 ? 0 : Math.PI, side: 5, speed: 3 })
    ride(0.65)
    assert.ok(r.blocked && r.groundSpeed < 0.01 && !r.carry)
    ride(0.1, { pedal: true, steer: 1 })
    assert.ok(r.carry && r.pivoting)
    ride(0.96, { pedal: true, steer: 1 })
    assert.ok(!r.blocked && !r.carry && r.speed > 2)
    assert.deepEqual(
      race.events.filter((e) => e.kind === 'carry' || e.kind === 'mount').map((e) => e.kind),
      ['carry', 'mount'],
    )
  }
})

test('The field has no line, laps, race clock limit or payout. Only the coach comes along.', () => {
  const { r, t, c, race, course, ride } = field()
  assert.deepEqual(race.riders, [r, c])
  assert.equal(roster[c.avatar].name, 'Mika')
  assert.equal(course.boards.length, 0)
  assert.equal(race.photographer, undefined)
  assert.equal(t.done.size, 0)
  assert.equal(race.phase, 'running')
  r.side = 8
  r.yaw = r.travelYaw = Math.PI
  ride(1)
  assert.ok(r.position < -21)
  assert.ok(Math.abs(Math.sin(r.yaw)) < 1e-8 && Math.cos(r.yaw) < 0)
  ride(24)
  assert.ok(r.blocked && r.position >= -fence.x)
  ride(1.35, { pedal: true, steer: -1 })
  assert.ok(r.position > -fence.x + 2 || Math.abs(r.side - 8) > 4)
  for (let i = 0; i < 280; i++) {
    ride(0.6, { pedal: true, steer: Math.sin(i * 0.36), sprint: i % 5 === 0 })
    assert.equal(c.speed, 0)
    for (const p of [c, r]) {
      assert.ok(p.position > -fence.x && p.position < fence.x && Math.abs(p.side) < fence.z)
      assert.ok(Number.isFinite(p.yaw + p.speed + p.spin))
    }
  }
  assert.equal(race.phase, 'running')
  assert.equal(r.lap, 0)
  assert.equal(r.finish, 0)
  assert.equal(r.cash, 0)
  assert.deepEqual(race.results, [])
})

test('Training starts with the first pedal stroke and no race whistle or false start', () => {
  const { r, race, ride, t } = field()
  assert.equal(race.phase, 'running')
  assert.ok(r.launched && !race.launch && !race.time)
  ride(STEP)
  assert.ok(r.speed > 0)
  ride(race.whistle + 0.2)
  assert.ok(t.done.has('pedal'))
  assert.equal(race.launch, undefined)
  assert.ok(!race.events.some((e) => e.kind === 'go' || e.kind === 'early'))
})

test('Mika starts on grass, clear of the rider and visible on the left', () => {
  const { r, c, race, course } = field()
  assert.equal(course.surface(c.position, c.side), 'grass')
  assert.ok(Math.hypot(c.position - r.position, c.side - r.side) >= 10)
  for (const [w, h] of [
    [1440, 810],
    [844, 390],
    [568, 320],
    [1024, 950],
  ]) {
    const view = new RaceCamera().update(race, w / h, w !== 1440, true, 1 / 60, true)
    if (w === 844 || w === 568) assert.ok(view.height >= 16 && view.height < 19)
    const here = course.frame(r.position, r.side)
    for (const y of [0, 3.55]) {
      const pt = screenOffset(view, here, { ...course.frame(c.position, c.side), y })
      const x = 0.5 + pt.x / ((view.height * w) / h)
      const z = 0.5 + pt.y / view.height
      assert.ok(x > 0.045 && x < 0.44 && z > 0.2 && z < 0.82, [w, x, z].join(' '))
    }
  }
})

test('The camera follows the rider even when Mika is behind, ahead or out of frame', () => {
  const { race, r, c, course, ride } = field('sprint')
  const camera = new RaceCamera()
  let offscreen = false
  for (let i = 0; i < 520; i++) {
    ride(1 / 30, { pedal: true, sprint: i < 150, steer: i > 195 ? Math.sin(i / 35) : 0 })
    const view = camera.update(race, 844 / 390, true, true, 1 / 30, true)
    const player = course.frame(r.position, r.side)
    const rider = screenOffset(view, player)
    assert.ok(Math.abs(rider.x) < (0.14 * view.height * 844) / 390 && Math.abs(rider.y) < 0.09 * view.height)
    const coach = screenOffset(view, player, course.frame(c.position, c.side))
    if (Math.abs(coach.x) > (0.5 * view.height * 844) / 390) offscreen = true
  }
  assert.ok(offscreen)
})

test('Training looks diagonally down the practice lanes and eases back to a fixed overhead view', () => {
  const { r, race, course } = field('double')
  const camera = new RaceCamera()
  const frame = (auto: boolean) => camera.update(race, 16 / 9, false, auto, 1 / 60, true)
  const start = frame(true)
  const lens = raceLens(start)
  assert.ok(lens.sin > 0.42 && lens.sin < 0.6 && lens.side < -0.3 && Number.isFinite(lens.distance))
  const here = course.frame(r.position, r.side)
  const there = screenOffset(start, here, course.frame(r.position + 6, r.side))
  const center = screenOffset(start, here)
  assert.ok(there.x > center.x && there.y < center.y)
  r.travelYaw = r.yaw = Math.PI
  assert.deepEqual(raceLens(frame(true)), lens)
  let last = lens
  for (let i = 0; i < 30; i++) {
    const next = raceLens(frame(false))
    assert.ok(next.sin >= last.sin && next.sin - last.sin < 0.025)
    assert.ok(next.bearing >= last.bearing && next.bearing - last.bearing < 0.03)
    last = next
  }
  assert.ok(Math.abs(last.sin - vertical) < 1e-6 && last.distance === Infinity && last.bearing === 0)
})

test('Either approach to the hill slows a stock bike, opens the view and leaves room to brake', () => {
  for (const reverse of [false, true])
    for (const phone of [false, true]) {
      const { r, race, t, ride, course } = field('hill')
      const camera = new RaceCamera()
      const frame = () => camera.update(race, phone ? 844 / 390 : 16 / 9, phone, true, 1 / 60, true)
      if (reverse) {
        r.side *= -1
        r.yaw = r.travelYaw = -r.yaw
      }
      const initial = frame()
      let view = initial
      let approach = 0,
        climb = Infinity,
        downhill = 0,
        peak = 0
      for (let tick = 0; tick < 360 && !t.done.has('hill'); tick++) {
        ride(2 * STEP)
        const point = course.frame(r.position, r.side)
        const previous = view
        view = frame()
        assert.ok(Math.abs(previous.height - view.height) < 0.1)
        assert.ok(Math.abs(previous.pitch! - view.pitch!) < 0.012)
        const offset = screenOffset(view, point)
        assert.ok(Math.abs(offset.y) < 0.14 * view.height && Math.abs(offset.x) < 0.23 * view.height)
        const z = r.side * (reverse ? -1 : 1)
        if (z > practiceHill.run) approach = Math.max(approach, r.speed)
        if (z > 0 && point.y > 2) climb = Math.min(climb, r.speed)
        if (z < 0) downhill = Math.max(downhill, r.speed)
        peak = Math.max(peak, point.y)
        if (Math.abs(z) < 1) {
          assert.ok(view.pitch! < 0.4 && view.height > initial.height * 1.16)
          assert.ok(!t.done.has('hill'))
        }
      }
      assert.ok(peak > practiceHill.height - 0.01)
      assert.ok(approach > 14 && climb < approach * 0.65 && downhill > approach + 2)
      assert.ok(t.done.has('hill'))
      ride(0.8, { brake: true })
      assert.ok(!r.blocked && !r.speed && !r.crash)
      for (let i = 0; i < 120; i++) view = frame()
      assert.ok(Math.abs(view.pitch! - initial.pitch!) < 0.01)
      assert.ok(Math.abs(view.height - initial.height) < 0.2)
    }
})

test('A thumb aimed along the hill stays on the ridge as the camera rises, in either direction', () => {
  for (const dir of [-1, 1])
    for (const error of [-0.05, 0, 0.05]) {
      const { race, r, course, t } = field('hill')
      r.side = -29 * dir
      r.yaw = r.travelYaw = (dir * Math.PI) / 2
      const cam = new RaceCamera()
      const stick = new TouchControls()
      const view = () => cam.update(race, 844 / 390, true, true, 1 / 60, true)
      const initial = view()
      const here = course.frame(r.position, r.side)
      const a = screenOffset(initial, here)
      const b = screenOffset(initial, here, course.frame(r.position, r.side + dir * 2))
      const angle = Math.atan2(b.y - a.y, b.x - a.x) + error
      for (let i = 0; i < 6 / STEP && !t.done.has('hill'); i += 2) {
        const lens = steeringProjection(view(), course.frame(r.position, r.side))
        stick.point(Math.cos(angle), Math.sin(angle), lens)
        for (let j = 0; j < 2; j++) {
          const input = neutral()
          stick.apply(input, STEP, r.yaw)
          race.tick(input)
        }
        assert.ok(Math.abs(r.position - practiceHill.x) < 3.5)
      }
      assert.ok(t.done.has('hill') && !r.blocked && !r.crash)
    }
})

test('Starting at the summit, cutting across or carrying over it does not finish the riding drill', () => {
  for (const mode of ['summit', 'side', 'carry']) {
    const { r, t, ride } = field('hill')
    if (mode === 'summit') r.side = 0
    if (mode === 'side') r.position += 8
    ride(6, { pedal: true, carry: mode === 'carry' })
    assert.ok(!t.done.has('hill'))
  }
})

test('Screen steering aims at a point on the ground throughout the camera change', () => {
  for (const frames of [0, 13, 30]) {
    for (let i = 0; i < 8; i++) {
      const { r, race, course } = field('hop')
      const camera = new RaceCamera()
      let view = camera.update(race, 390 / 844, true, true, 1 / 60, true)
      for (let n = 0; n < frames; n++) view = camera.update(race, 390 / 844, true, false, 1 / 60, true)
      const lens = steeringProjection(view)
      const target = (i * Math.PI) / 4
      const p = course.frame(r.position, r.side)
      const a = screenOffset(view, p)
      const b = screenOffset(view, p, course.frame(p.x + 3 * Math.cos(target), p.z + 3 * Math.sin(target)))
      const thumb = new TouchControls()
      thumb.point(b.x - a.x, b.y - a.y, lens)
      r.yaw = r.travelYaw = target - 1.38
      for (let tick = 0; tick < 1.15 / STEP; tick++) {
        const input = neutral()
        thumb.apply(input, STEP, r.yaw)
        race.tick(input)
      }
      assert.ok(Math.cos(target - r.yaw) > 0.99, 'missed bearing ' + i + ' at frame ' + frames)
    }
  }
})

test('Mika watches from one spot across sprints, jumps, carries, tight turns and stops', () => {
  const { c, ride } = field()
  const parked = structuredClone(c)
  assert.equal(c.footDab, 1)
  for (let i = 0; i < 4; i++) {
    ride(1.1, { pedal: true, sprint: true })
    ride(STEP, { pedal: true, jump: true })
    ride(1, { pedal: true, steer: 1 })
    ride(0.85, { carry: true, steer: -1 })
    ride(1.4, { brake: true })
    ride(4, {})
    assert.deepEqual(c, parked)
  }
})

function steerBends({ r, ride, t }: ReturnType<typeof field>, reverse = false) {
  const points = reverse ? turnLine.slice().reverse() : turnLine
  if (reverse) {
    r.position = points[0].x + 7
    r.side = points[0].z
    r.yaw = r.travelYaw = Math.PI
  }
  let i = 0
  for (let step = 0; step < 300 && !t.done.has('turns'); step++) {
    const distance = (j: number) => Math.hypot(points[j].x - r.position, points[j].z - r.side)
    while (i + 1 < points.length && distance(i + 1) < distance(i)) i++
    const target = points[Math.min(i + 6, points.length - 1)]
    const dx = target.x - r.position,
      dz = target.z - r.side
    const angle = Math.atan2(dz, dx) - r.yaw
    const steer = Math.min(1, Math.max(-1, 2 * Math.sin(angle)))
    ride(0.05, { pedal: r.speed < 12, brake: r.speed > 13, steer })
  }
  assert.ok(t.done.has('turns'), JSON.stringify([i, r.position, r.side, r.yaw, t.turns, r.blocked]))
}

test('Riding the hairpins in either direction clears the drill without relying on tape', () => {
  for (const reverse of [true, false]) {
    const f = field('turns')
    steerBends(f, reverse)
    assert.equal(f.t.last, 'turns')
    assert.ok(!f.race.events.some((e) => e.kind === 'rail'))
  }
})

test('Going straight into the first bend scrubs speed, never steers, and earns no shortcut', () => {
  const { r, ride, t, race } = field('turns')
  ride(5)
  assert.equal(r.blocked, onTape)
  assert.equal(r.yaw, 0)
  assert.ok(r.position < Math.max(...turnTape[0].map((p) => p.x)))
  assert.equal(race.events.filter((e) => e.kind === 'rail').length, 1)
  assert.equal(t.done.has('turns'), false)
  const onFoot = field('turns')
  onFoot.ride(6, { pedal: true, carry: true })
  assert.equal(onFoot.t.turns.direction, 0)
  assert.equal(onFoot.t.done.has('turns'), false)
})

test('All Training skills have a playable run-in and are awarded for doing the actions', () => {
  const run = field()
  const { t, r, ride, race } = run
  assert.equal(drills.length, 14)
  for (const drill of drills) {
    // Isolate the run-ins while keeping one continuous drill record.
    Object.assign(r, field(drill.id).r)
    ride(0.25, {})
    assert.equal(t.done.has(drill.id), false, drill.id)
    switch (drill.id) {
      case 'hill':
        ride(4.4)
        ride(0.5, { brake: true })
        break
      case 'turns':
        steerBends(run)
        break
      case 'pedal':
        ride(1)
        break
      case 'steer':
        ride(0.68, { pedal: true, steer: 0.65 })
        break
      case 'brake':
        ride(0.96)
        ride(0.3, { brake: true })
        break
      case 'sprint':
        ride(0.9, { pedal: true, sprint: true })
        break
      case 'hop':
        ride(0.75)
        ride(STEP, { jump: true, pedal: true })
        break
      case 'skid':
        ride(1)
        ride(STEP, { jump: true, pedal: true })
        ride(0.68, { pedal: true, steer: 1 })
        break
      case 'carry':
        ride(1, { carry: true })
        ride(0.3)
        break
      case 'plank':
        ride(1.55)
        ride(STEP, { pedal: true, jump: true })
        ride(0.78)
        break
      case 'double':
        ride(1.6)
        ride(STEP, { pedal: true, jump: true })
        ride(0.81)
        ride(STEP, { pedal: true, jump: true })
        ride(0.8)
        break
      case 'sand':
        ride(7, { carry: true, pedal: true })
        break
      case 'handup':
        ride(1.68)
        break
      case 'boost':
        ride(0.45)
        ride(STEP, { pedal: true, boost: true })
        break
    }
    assert.ok(
      t.done.has(drill.id),
      drill.id + ' ' + JSON.stringify([r.position, r.speed, r.surface, r.carry, race.events.map((e) => e.kind)]),
    )
  }
  assert.equal(t.done.size, drills.length)
  assert.ok(t.guideExit)
  assert.equal(t.nextDrill, undefined)
})

test('A carried hop locks the incoming line through the landing, even on a diagonal or in reverse', () => {
  for (const direction of [0.34, Math.PI - 0.34]) {
    const { race, r, t, ride } = field('carry')
    const dx = Math.cos(direction),
      dz = Math.sin(direction)
    r.position = planks[0].x - 10 * dx
    r.side = -10 * dz
    r.yaw = direction
    const run = { carry: true, pedal: true }
    for (let i = 0; i < 2 / STEP && !r.jump; i++) ride(STEP, run)
    assert.ok(r.hurdle && r.jump && !r.manualHop && !r.stride)
    const {
      position,
      side,
      speed,
      cans,
      travelYaw,
      hurdle: { lead },
    } = r
    let ticks = 0
    while (r.jump) {
      assert.ok(++ticks <= 60)
      // Steer and brake hard in the air. Drink, then release carry early.
      ride(STEP, { carry: ticks < 6, steer: 1, brake: true, boost: ticks === 2 })
      assert.equal(r.carry, true)
      assert.equal(r.travelYaw, travelYaw)
      assert.ok(Math.abs(r.position - position - dx * speed * ticks * STEP) < 1e-8)
      assert.ok(Math.abs(r.side - side - dz * speed * ticks * STEP) < 1e-8)
      if (Math.abs(r.position - planks[0].x) < 0.32) assert.ok(r.jump > 0.9)
      if (r.jump) assert.ok(!r.stride && r.speed === speed)
      if (ticks >= 2) assert.ok(r.boost && r.cans === cans - 1)
    }
    assert.ok(!r.hurdle && !r.skid && r.landing && r.speed > speed)
    assert.ok((r.position - planks[0].x) * dx > 1.6)
    assert.ok(Math.abs(Math.sin(r.yaw - travelYaw)) > 0.25)
    assert.equal(r.stride?.side, lead)
    assert.equal(r.stride?.distance, 0)
    ride(STEP)
    assert.ok(!r.carry && t.done.has('carry'))
    for (const task of ['skid', 'hop', 'plank', 'double'] as const) assert.ok(!t.done.has(task))
    const cues = race.events.map((e) => e.kind)
    assert.deepEqual(cues.slice(cues.indexOf('hurdle')), ['hurdle', 'boost', 'land', 'mount'])
  }
})

test('Carrying over both practice planks gives the rider two bounds while Mika stays put', () => {
  const { r, c, t, ride, race } = field('double')
  const clears = new Set<number>()
  for (let i = 0; i < 5.5 / STEP; i++) {
    ride(STEP, { carry: true })
    if (r.hurdle) assert.ok(r.carry && !r.stride && !r.manualHop)
    assert.ok(!c.carry && !c.hurdle && !c.jump && !c.speed)
    for (const board of planks.slice(1)) {
      if (Math.abs(r.position - board.x) > 0.18) continue
      assert.ok(r.jump > 0.9 && r.hurdle)
      clears.add(board.x)
    }
  }
  assert.equal(clears.size, 2)
  const feet = race.events.map((e) => e.kind).filter((k) => ['step', 'hurdle', 'land'].includes(k))
  assert.match(feet.join(' '), /step hurdle land (step )+hurdle land step/)
  assert.ok(!t.done.has('hop') && !t.done.has('double'))
})

test('The front tread meets the plank in both directions. The ends stay open and carrying works.', () => {
  for (const dx of [1, -1]) {
    const { r, race, t, ride, course } = field('plank')
    function approach(z: number) {
      Object.assign(r, field('plank').r)
      race.events.length = 0
      r.yaw = r.travelYaw = dx > 0 ? 0 : Math.PI
      r.position = planks[0].x - 21 * dx
      r.side = z
    }
    approach(0)
    for (let i = 0; i < 3 / STEP && !r.crash; i++) ride(STEP)
    assert.ok(r.crash && r.boardHit)
    assert.ok(Math.abs(boardGap(course, r, planks[0].x)) < 0.001)
    assert.ok(!t.done.has('plank'))
    // Committing too late in either direction still catches the front tyre.
    approach(0)
    r.speed = 16
    r.position = planks[0].x - 3.5 * dx
    for (let i = 0; i < 0.32 / STEP && !r.crash; i++) ride(STEP, { pedal: true, carry: true })
    assert.ok(r.overBars && r.boardHit && !r.hurdle)
    assert.ok(Math.abs(boardGap(course, r, planks[0].x)) < 0.001)
    for (const carry of [true, false]) {
      approach(carry ? 0 : 7)
      ride(3.6, { pedal: true, carry })
      assert.ok(!race.events.some((e) => e.kind === 'plank' || e.kind === 'clean'))
      assert.equal(race.events.filter((e) => e.kind === 'hurdle').length, Number(carry))
      assert.ok((r.position - planks[0].x) * dx > 1)
      assert.ok(!t.done.has('plank'))
    }
  }
})

test('After a plank crash Mika cues the pedal and the rider rolls on from the impact', () => {
  const { race, r, ride, t } = field('plank')
  for (let i = 0; i < 3 / STEP && !r.crash; i++) ride(STEP)
  assert.ok(r.crash && r.boardHit && t.done.has('pedal'))
  const input = { usingTouch: false, usingPad: false, label: () => '-' }
  const session = { race, input, profile: freshProfile(), trainingKeyboard: true } as unknown as Session
  assert.deepEqual(coachLine(session).keys, ['pedal'])
  input.usingTouch = true
  assert.equal(coachLine(session).guide, 'stick')
  assert.doesNotMatch(coachLine(session).tip, /retry|restart|\bLB\b/i)
  const impact = r.position
  ride(r.crash + 0.1)
  assert.ok(!r.crash && r.speed > 0 && r.position >= impact && r.position < planks[0].x)
  ride(1)
  assert.ok(r.position > planks[0].x && !r.boardHit)
  assert.ok(t.done.has('pedal') && !t.done.has('plank'))
})

test('Responding to both of Mika’s calls clears the pair with a 75 ms key tap, Space, touch or gamepad', () => {
  for (const device of ['keys', 'space', 'touch', 'pad']) {
    for (const lag of [0.14, 0.22, 0.285]) {
      const { r, race, t, ride } = field('double')
      const input = {
        usingPad: device === 'pad',
        usingTouch: device === 'touch',
        label: () => '-',
        hopLead: device === 'keys' ? 0.075 : 0,
        hopPending: false,
      }
      const session = { race, input, profile: freshProfile() } as unknown as Session
      let jumpAt = Infinity
      let calls = 0
      for (let time = 0; time < 3.7; time += STEP) {
        if (jumpAt === Infinity && coachLine(session).title === 'Hop now!') {
          assert.equal(coachLine(session).guide, device === 'touch' ? 'hop' : undefined)
          calls++
          jumpAt = time + lag + (device === 'keys' ? 0.075 : 0)
        }
        const jump = time >= jumpAt
        if (jump) jumpAt = Infinity
        ride(STEP, { pedal: true, jump })
      }
      assert.equal(calls, 2, device + ' ' + lag)
      assert.equal(r.cleanHops, 2, device + ' ' + lag)
      assert.ok(t.done.has('double') && !r.crash)
    }
  }
})

test('Screen input points the rider on all eight bearings, without an instant turn or a brake on the downstroke', () => {
  const thumb = new TouchControls()
  const lens = steeringProjection({ height: 1 })
  for (let i = 0; i < 8; i++) {
    const { race, r } = field('hop')
    const tick = () => {
      const input = neutral()
      thumb.apply(input, STEP, r.yaw)
      assert.ok(input.pedal && !input.brake)
      race.tick(input)
    }
    const target = (i * Math.PI) / 4
    const base = target - 1.38
    r.yaw = r.travelYaw = base
    thumb.point(Math.cos(target), Math.sin(target) * vertical, lens)
    tick()
    assert.ok(Math.cos(r.yaw - base) > Math.cos(0.03))
    for (let j = 0; j < 1.15 / STEP; j++) tick()
    assert.ok(Math.cos(target - r.yaw) > 0.99, 'missed bearing ' + i)
    thumb.point(0.06, 0.06, lens)
    tick()
    assert.equal(thumb.steer, 0)
    thumb.coast()
  }
  // An about-face is ambiguous. Preserve the chosen direction across
  // sub-pixel jitter, then reset it on lifting a finger.
  for (const y of [0.02, -0.02, 0.03]) {
    thumb.point(-1, y, lens)
    thumb.apply(neutral(), STEP, 0)
    assert.ok(thumb.steer > 0.9)
  }
  thumb.clear()
  thumb.point(-1, -0.03, lens)
  thumb.apply(neutral(), STEP, 0)
  assert.ok(thumb.steer < -0.9)
})

test('Mika acknowledges a boost even when the same effort completes the sprint', () => {
  const { t, ride } = field('boost')
  ride(0.08, { pedal: true, sprint: true })
  ride(STEP, { pedal: true, sprint: true, boost: true })
  ride(0.3, { pedal: true, sprint: true })
  assert.ok(t.done.has('boost') && t.done.has('sprint'))
  assert.equal(t.last, 'boost')
  assert.ok(t.celebrate > 0)
})

test('An on-foot Crossed Heart gains ground through the sand and counts in Training without a remount', () => {
  const trial = (boost: boolean) => {
    const { r, ride, t, race } = field('sand')
    r.position = sandPit.start + 2
    r.speed = 10
    ride(0.35, { carry: true, pedal: true })
    assert.ok(r.carry && r.surface === 'sand')
    ride(STEP, { carry: true, boost })
    assert.equal(t.done.has('boost'), boost)
    assert.equal(r.cans, boost ? 1 : 2)
    ride(1, { carry: true })
    assert.ok(r.carry && !r.crash && !r.jump && !r.sprint)
    assert.equal(
      race.events.some((e) => e.kind === 'mount'),
      false,
    )
    return r
  }
  const normal = trial(false),
    fast = trial(true)
  assert.ok(fast.position - normal.position > 2.5 && fast.boost)
})

test('Coasting in sand crashes. Sprinting all the way across counts either way.', () => {
  const { r, ride, t } = field('sand')
  ride(1.6)
  assert.equal(r.surface, 'sand')
  ride(0.53, {})
  assert.ok(r.crash || r.sandFallTime)
  assert.ok(!t.done.has('sand'))
  for (const dx of [1, -1]) {
    const { r, ride, t } = field('sand')
    r.position = dx === 1 ? sandPit.start - 14 : sandPit.end + 14
    r.yaw = r.travelYaw = dx === 1 ? 0 : Math.PI
    r.side = sandPit.z
    ride(1.35)
    ride(5, { pedal: true, sprint: true })
    assert.ok(t.done.has('sand'))
  }
})

test('Only the rider takes handups. They refresh off-site, and an empty practice rack refills.', () => {
  const { r, t, c, race, ride } = field('handup')
  const item = race.items[0]
  c.position = item.s
  c.side = item.side
  ride(0.04, {})
  assert.equal(item.taken, 0)
  r.position = item.s
  r.side = item.side
  ride(1.4, {})
  assert.equal(r.cans, 3)
  assert.ok(item.taken && t.done.has('handup'))
  r.position += 6
  ride(STEP, {})
  assert.equal(item.taken, 0)
  r.position -= 6
  ride(STEP, {})
  assert.equal(r.cans, 4)
  r.cans = 1
  ride(STEP, { pedal: true, boost: true })
  assert.equal(r.cans, 0)
  assert.ok(t.done.has('boost'))
  r.side = 5
  ride(6)
  assert.equal(r.cans, 1)
})
