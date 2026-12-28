import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { steer } from './steering.ts'
import { Course } from '../src/game/course.ts'
import { carryLimit, contact, ride, unsafeCarry } from '../src/game/physics.ts'
import { freshProfile, part } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { hopWindow, LAPS, neutral, newRider, STEP } from '../src/game/rider.ts'

const course = new Course()
const controls = { ...neutral(), pedal: true }
const fresh = () => new Race(course, freshProfile(), 2727)

test('Spline closes smoothly and riders on the two crossing decks have vertical clearance', () => {
  const a = course.frame(course.bridge)
  const b = course.frame(course.tunnel)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01)
  assert.ok(a.y - b.y > 5)
  assert.ok(Math.abs(course.yaw(0) - course.yaw(course.length - 0.001)) < 0.001)
  const race = fresh()
  const upper = newRider(0, course.bridge, 0, 0)
  const lower = newRider(2, course.tunnel, 0, 0)
  upper.speed = 25
  lower.speed = 18
  const before = structuredClone([upper, lower])
  contact(race, upper, lower)
  assert.deepEqual([upper, lower], before)
  assert.equal(race.events.length, 0)
})

test('A normal dismount is safe at the bike limit, including upgrades. Only a faster lift costs stamina', () => {
  const city = new Course(false, 'alley')
  for (const upgraded of [false, true])
    for (const extra of [0, 0.001]) {
      const race = new Race(city, freshProfile(), 719)
      if (upgraded) for (const slot of [part.wheels, part.fitness, part.drivetrain]) race.levels[slot] = 2
      const r = newRider(0, 14, 0, 0)
      r.surface = city.surface(r.position, r.side)
      const limit = carryLimit(race, r)
      assert.ok(Math.abs(limit - 16.2 * 1.16 * (upgraded ? 1.016 : 1)) < 1e-9)
      r.speed = limit + extra
      r.cans = 1
      assert.equal(unsafeCarry(race, r), !!extra)
      ride(race, r, { ...controls, carry: true })
      assert.equal(!!r.crash, !!extra)
      assert.equal(r.carrySlide, !!extra)
      assert.equal(r.carry, !extra)
      assert.equal(r.cans, 1)
      if (!extra) {
        r.speed = limit + 4
        ride(race, r, { ...controls, carry: true })
        assert.ok(!r.crash && r.carry)
      }
    }
})

test('The fast lane in Vegas and packed ice raise the safe dismount to their normal riding speeds', () => {
  for (const index of [5, 7]) {
    const c = new Course(false, index)
    const race = new Race(c, freshProfile(), 719)
    let tested = false
    for (let s = 0; s < c.length && !tested; s += 1) {
      for (const side of [-2, -1, 0, 1, 2]) {
        const r = newRider(0, s, side, 0)
        r.surface = c.surface(s, side)
        const ice = r.surface === 'ice'
        if (ice ? c.snowGrip(s, side) < 0.8 : !c.vegas || r.surface !== 'cobbles' || c.asphalt(s, side) < 0.8)
          continue
        const roll = ice ? 1.06 + 0.19 * c.snowGrip(s, side) : 1.16 + (0.44 * c.asphalt(s, side) - 0.15)
        r.speed = 16.2 * roll
        assert.equal(unsafeCarry(race, r), false)
        ride(race, r, { ...controls, carry: true })
        assert.ok(r.carry && !r.crash)
        tested = true
        break
      }
    }
    assert.ok(tested)
  }
})

test('Stopped turns need a foot down. Rolling turns, hops and pedal starts stay on the bike.', () => {
  for (const side of [-1, 1]) {
    const race = fresh()
    const r = newRider(0, 0, 0, 0)
    const turn = { ...neutral(), steer: side }
    for (let i = 0; i < 0.4 / STEP; i++) ride(race, r, turn)
    assert.ok(r.pivoting && r.carry && r.onFoot === 1 && r.yaw * side > 0.54)
    assert.equal(r.position, 0)
    assert.equal(r.side, 0)
    assert.equal(r.spin, 0)
    for (let i = 0; i < 0.5 / STEP; i++) ride(race, r, neutral())
    assert.ok(r.carry && r.pivoting && r.speed === 0 && !r.stride)
    ride(race, r, controls)
    assert.ok(!r.pivoting && !r.carry && r.speed > 0)
    assert.deepEqual(
      race.events.map((e) => e.kind),
      ['carry', 'mount'],
    )
    const bike = newRider(0, 0, 0, 0)
    for (let i = 0; i < 0.3 / STEP; i++) ride(race, bike, { ...turn, pedal: true })
    assert.ok(!bike.carry && bike.yaw * side > 0 && bike.speed > 2)
    ride(race, bike, turn)
    assert.ok(!bike.carry)
    for (let i = 0; i < 0.4 / STEP; i++) ride(race, bike, { ...turn, brake: true, touchSteering: true })
    assert.ok(bike.pivoting && !bike.speed)
    const jumper = newRider(0, 0, 0, 0)
    ride(race, jumper, { ...turn, jump: true })
    ride(race, jumper, turn)
    assert.ok(jumper.jump && !jumper.carry)
  }
})

test('Tape contact preserves the world heading and the rider must still steer through the course', () => {
  for (const start of [-3.88, 62, 90, 120, 153, 228, 258, 295, 326]) {
    const race = fresh()
    const r = newRider(0, start, 0, 0)
    const original = course.frame(start)
    r.speed = 16
    for (let i = 0; i < 9 / STEP; i++) {
      ride(race, r, controls)
      const f = course.frame(r.position, r.side)
      assert.ok(Math.cos(f.yaw + r.yaw - original.yaw) > 0.999999)
      assert.ok(Math.abs(r.side) <= f.width - 0.76 + 0.00001)
    }
    // With no steering the rider can end up running along the tape on the stairs.
    if (course.stairs(r.position, r.side)) assert.ok(r.stairCarry && r.carry && r.speed > 0)
    else assert.ok(race.events.some((e) => e.kind === 'rail'))
    assert.ok(r.position - start < 75)
    if (r.blocked) {
      const steer = -r.blocked
      for (let i = 0; i < 0.8 / STEP && r.blocked; i++) ride(race, r, { ...controls, steer })
      assert.equal(r.blocked, 0, 'Could not steer off tape near ' + start)
    }
  }
})

test('Both rails preserve a graze, scrub a hard impact and let a rider brake or turn out', () => {
  const track = new Course(true)
  for (const side of [-1, 1]) {
    const press = (yaw: number) => {
      const race = new Race(track, freshProfile(), 277)
      const r = race.player
      Object.assign(r, { position: 1.5, side: side * 7.1, yaw: side * yaw, launched: true, speed: 16 })
      for (let i = 0; i < 48; i++) race.tick(controls)
      assert.equal(race.events.filter((e) => e.kind === 'rail').length, 1)
      assert.ok(Math.abs(r.side) <= track.width(r.position) - 0.76 + 1e-6)
      return race
    }
    const brush = press(0.2)
    assert.ok(brush.player.position > 5.7 && brush.player.speed > 12)
    assert.ok(!brush.player.wobble && !brush.player.crash)
    for (let i = 0; i < 60; i++) brush.tick({ ...controls, pedal: false, brake: true })
    assert.equal(brush.player.speed, 0)
    const hard = press(1.14)
    const r = hard.player
    assert.ok(r.speed > 3 && r.speed < 10)
    const start = r.position
    for (let i = 0; i < 77; i++) hard.tick({ ...controls, steer: -side })
    assert.ok(r.position > start + 2 && !r.blocked && r.speed > 8)
    assert.ok(Math.abs(r.side) < 7)
  }
})

test('Elevation, width and off-camber grade ease back onto the lap. Drift only moves tyres sideways', () => {
  const c = new Course()
  const widths = Array.from({ length: 360 }, (_, n) => c.width(n))
  assert.ok(Math.max(...widths) - Math.min(...widths) > 2.8)
  for (const s of [69, 138, 250, 310]) assert.ok(c.height(s) > 2.5)
  for (let s = 0; s < c.length; s += 0.25) {
    assert.ok(Math.abs(c.width(s + 0.01) - c.width(s)) < 0.006)
    assert.ok(1 - Math.abs(c.curvature(s, 0.1)) * (c.width(s) - 0.76) > 0.2)
    for (const sign of [-1, 1]) assert.ok(c.height(s, sign * c.width(s)) >= 0)
  }
  assert.equal(c.camber(c.traverse.start), 0)
  assert.equal(c.camber(c.traverse.end), 0)
  assert.ok(c.traverse.end - c.traverse.start >= 35)
  assert.ok(c.height(132, -4) - c.height(132, 4) > 2.5)
  assert.equal(c.surface(132, -3), 'grass')
  assert.equal(c.surface(132, 3), 'mud')
  const drift = (wet: boolean, side: number) => {
    const race = fresh()
    race.weather = wet ? 'Rain' : 'Clear'
    const r = newRider(0, 127, side, 0)
    r.speed = 13
    for (let i = 0; i < 40; i++) ride(race, r, controls)
    assert.ok(Math.abs(r.yaw + course.yaw(r.position) - course.yaw(127)) < 0.00001)
    return r.slide
  }
  assert.ok(drift(false, 0) > 0)
  assert.ok(drift(true, 0) > drift(false, 0))
  assert.ok(drift(true, 2.55) > drift(true, 0))
})

test('Turning the bike does not bend the flight of a hop or a natural crest jump', () => {
  // The exit from the plank straight is a bend. The crest turns the other way.
  for (const crest of [false, true]) {
    const start = crest ? 68.95 : course.boards[0] + 20
    const race = fresh()
    const riders = [-1, 0, 1].map(() => {
      const r = newRider(0, start, 0, 0)
      r.speed = crest ? 23 : 16
      return r
    })
    const [left, straight, right] = riders
    let ticks = 0
    const initial = course.frame(start)
    do {
      for (const [i, r] of riders.entries()) {
        ride(race, r, { ...controls, jump: !crest && !ticks, steer: crest && !ticks ? 0 : i - 1 })
      }
      // Match the entire trajectory, including the landing point, even
      // as the tangent of the course rotates under the wheels.
      for (const r of [left, right]) {
        assert.equal(r.position, straight.position)
        assert.equal(r.side, straight.side)
        assert.equal(r.jump, straight.jump)
        assert.equal(r.travelYaw, straight.travelYaw)
        if (r.jump) assert.equal(r.speed, straight.speed)
      }
      const f = course.frame(straight.position, straight.side)
      const cross = (f.z - initial.z) * Math.cos(initial.yaw) - (f.x - initial.x) * Math.sin(initial.yaw)
      assert.ok(Math.abs(cross) < 0.00001)
      assert.ok(++ticks < 100)
    } while (straight.jump)
    assert.ok(ticks > 36)
    assert.ok(Math.abs(course.yaw(straight.position) - initial.yaw) > 0.15)
    assert.ok(left.yaw < straight.yaw - 0.3 && right.yaw > straight.yaw + 0.3)
    assert.ok(!straight.skid && !straight.blocked)
    assert.ok(left.skid > 0 && right.skid > 0)
    assert.equal(race.events.filter((e) => e.kind === 'skid').length, 2)
  }
})

test('Landing sideways scrubs speed, slides along the launch line and grips without steering the bike', () => {
  function land(hold: number, rain = false) {
    const race = fresh()
    race.weather = rain ? 'Rain' : 'Clear'
    const r = newRider(0, 219, 0, 0)
    r.speed = 16
    for (let i = 0; i < 100; i++) {
      ride(race, r, { ...controls, jump: i === 0, steer: i < hold ? 1 : 0 })
      if (!r.jump) break
    }
    return { r, race }
  }
  const clean = land(6).r
  const { r, race } = land(36)
  const wide = land(52).r
  assert.ok(!clean.skid && clean.speed === 16)
  assert.ok(r.skid > 0.2 && r.skid < wide.skid && r.skid < land(36, true).r.skid)
  assert.ok(wide.speed > 12 && wide.speed < r.speed && r.speed < clean.speed)
  const facing = course.yaw(r.position) + r.yaw
  const launch = r.travelYaw
  assert.ok(Math.sin(facing - launch) > 0.35)
  ride(race, r, controls)
  assert.ok(Math.cos(r.travelYaw - launch) > 0.995)
  for (let i = 0; i < 60; i++) ride(race, r, controls)
  assert.equal(r.skid, 0)
  assert.ok(Math.cos(course.yaw(r.position) + r.yaw - facing) > 0.99999)
  assert.ok(Math.cos(r.travelYaw - facing) > 0.99999)
  assert.equal(race.events.filter((e) => e.kind === 'skid').length, 1)
})

test('A queued second hop takes the current slide into the air, including sideways momentum', () => {
  const race = fresh()
  const r = newRider(0, 198, 0, 0)
  r.speed = 14
  r.slip = -1.45
  r.slide = 0.55
  const initial = course.frame(r.position, r.side)
  const angle = initial.yaw + Math.atan2(r.slip + r.slide, r.speed)
  ride(race, r, { ...controls, jump: true, steer: 1 })
  assert.ok(Math.cos(r.travelYaw - angle) > 0.999999)
  assert.equal(r.slip, 0)
  assert.equal(r.slide, 0)
  for (let i = 1; i < 90 && r.jump; i++) {
    ride(race, r, { ...controls, jump: i === 66, steer: i < 43 ? 1 : 0 })
  }
  assert.ok(r.skid && r.queuedHop)
  for (let i = 0; i < 10 && !r.jump; i++) {
    const velocity = r.travelYaw
    ride(race, r, controls)
    if (r.jump) {
      assert.ok(Math.cos(r.travelYaw - velocity) > 0.999999)
      assert.ok(Math.sin(course.yaw(r.position) + r.yaw - r.travelYaw) > 0.3)
    }
  }
  assert.ok(r.jump && r.manualHop && !r.skid)
  assert.equal(race.events.filter((e) => e.kind === 'hop').length, 2)
})

test('Shoulder contact, pass-through jumps, drafting and lapped riders use wrapped course distance', () => {
  const race = fresh()
  const a = newRider(0, course.length - 0.3, -0.5, 0)
  const b = newRider(2, 0.1, 0.5, 0)
  a.speed = 24
  b.speed = 15
  a.lateral = 4
  b.lateral = -3
  a.jump = 1.31
  contact(race, a, b)
  assert.equal(a.speed, 24)
  assert.equal(b.lateral, -3)
  a.jump = 0
  contact(race, a, b)
  assert.ok(a.speed < 24 && b.speed > 15)
  assert.ok(a.lateral < 4 && b.lateral > -3)
  assert.ok(a.wobble || b.wobble)
  assert.equal(race.events[0].kind, 'bump')
  a.position = course.length - 6
  contact(race, a, b)
  assert.equal(a.draft, 0.25)
  assert.equal(b.draft, 0)
  a.draft = 0
  b.finish = 20
  contact(race, a, b)
  assert.equal(a.draft, 0)
})

test('Cowbells soften contact without giving extra speed or powering a bog crossing', () => {
  const bump = (bell: number) => {
    const race = fresh()
    const rider = Object.assign(newRider(0, 2, 0, 0), { speed: 16, bell })
    const other = Object.assign(newRider(2, 3, 0, 0), { speed: 11 })
    contact(race, rider, other)
    return rider
  }
  assert.ok(bump(0).wobble > 0)
  assert.equal(bump(3.5).wobble, 0)
  assert.ok(bump(3.5).speed > bump(0).speed)
  for (const position of [2, course.bog.start + 3]) {
    for (const sprint of [false, true]) {
      const pedal = (bell: number) => {
        const race = fresh()
        race.mud.depth.fill(255)
        const r = Object.assign(newRider(0, position, 0, 0), { speed: 14, bell })
        for (let i = 0; i < 80; i++) ride(race, r, { ...controls, sprint })
        return [r.position, r.speed, r.powering, r.stamina]
      }
      assert.deepEqual(pedal(3.5), pedal(0))
    }
  }
})

test('Tires, ruts and wet grip affect the line, air keeps tires clear and water washes off mud', () => {
  const race = fresh()
  const mud = course.segments.find((v) => v.surface === 'mud')!.start + 8
  const step = (rain: boolean, level: number, depth: number) => {
    race.mud.depth.fill(255 * depth)
    race.levels[0] = level
    race.weather = rain ? 'Rain' : 'Clear'
    const r = newRider(0, mud, 0, 0)
    r.speed = 17
    for (let n = 0; n < 35; n++) ride(race, r, { ...controls, steer: 1 })
    return r
  }
  const dry = step(false, 0, 0)
  assert.ok(race.mud.depth.some((v) => v > 0))
  assert.ok(dry.mud > 0)
  assert.ok(step(false, 0, 1).speed > dry.speed)
  assert.ok(step(false, 5, 0).speed > dry.speed)
  assert.ok(step(true, 0, 0).side < dry.side)
  const r = newRider(0, mud, 0, 0)
  r.jump = 1
  race.mud.depth.fill(0)
  ride(race, r, controls)
  assert.equal(r.mud, 0)
  assert.ok(race.mud.depth.every((v) => v === 0))
  dry.position = course.segments.find((v) => v.surface === 'water')!.start + 3
  const grime = dry.mud
  ride(race, dry, controls)
  assert.ok(dry.mud < grime)
  assert.ok(race.events.some((e) => e.kind === 'splash'))
})

test('Tight planks need two timed hops at a controlled speed. A full sprint clips the second, a carry covers both', () => {
  const attempt = (type: string) => {
    const race = fresh()
    race.riders.length = 1
    race.phase = 'running'
    const r = race.player
    const fast = type === 'boost'
    if (fast) race.levels.fill(5)
    Object.assign(r, { launched: true, side: 0, speed: fast ? 32 : 12 })
    r.position = course.boards[0] - (type === 'early' ? hopWindow(r) + 3.5 : fast ? 11 : type === 'carry' ? 8 : 5)
    const [first, second] = course.boards
    let taps = 0,
      landings = 0
    for (let i = 0; i < 850 && r.position < second + 17; i++) {
      const board = course.nextBoard(r.position)
      const tap =
        type !== 'carry' &&
        (i === 0 || (type !== 'single' && board === second && taps === 1 && board - r.position < r.speed * 0.31))
      if (tap) taps++
      race.tick({
        ...controls,
        steer: steer(race),
        action: tap,
        carry: type === 'carry' && r.position < second + 1,
        boost: fast && i === 0,
        sprint: fast,
      })
      if (r.landing > 0 && first < r.position && r.position < second) landings++
    }
    assert.ok(r.position > second + 12)
    if (!fast && type !== 'carry') assert.ok(landings > 0, type + JSON.stringify(race.events.map((e) => e.kind)))
    return race
  }
  const boosted = attempt('boost')
  assert.equal(boosted.player.passedBoard, course.boards[1])
  assert.equal(boosted.events.filter((e) => e.kind === 'plank').length, 1)
  assert.equal(boosted.events.filter((e) => e.kind === 'crash').length, 1)
  for (const type of ['hop', 'early']) {
    const race = attempt(type)
    assert.equal(race.player.cleanHops, 2, type)
    for (const kind of ['hop', 'clean']) assert.equal(race.events.filter((e) => e.kind === kind).length, 2)
    assert.ok(!race.player.boardHit)
  }
  const single = attempt('single')
  assert.equal(single.player.cleanHops, 1)
  assert.equal(single.events.filter((e) => e.kind === 'crash').length, 1)
  assert.ok(single.player.boardHit && !single.player.crash)
  assert.ok(single.player.speed > 12 && !single.player.recovery)
  const carry = attempt('carry')
  assert.ok(!carry.player.boardHit && !carry.player.carry)
  assert.ok(!carry.events.some((e) => e.kind === 'hop' || e.kind === 'bump' || e.kind === 'crash'))
  assert.ok(carry.events.some((e) => e.kind === 'mount'))
})

test('The mud approach is separate from the drag zone, and both follow course edits', () => {
  const c = new Course()
  const s = c.bog.start + c.length
  assert.ok(c.inBog(s - 8, 15))
  assert.ok(!c.inBog(s - 8))
  assert.ok(c.inBog(s + 1))
  assert.ok(!c.inBog(c.bog.end + 1))
  c.segments[c.segment(s + 1)].surface = 'sand'
  assert.ok(!c.hasBog && !c.inBog(s - 8, 15) && !c.inBog(s + 1))
  assert.ok(!new Course(true).hasBog)
})

test('Deep mud favours carrying unless the rider holds the groove and powers through', () => {
  for (const weather of ['Clear', 'Rain'] as const) {
    const rideMud = (mode: string) => {
      const race = fresh()
      race.weather = weather
      race.riders.length = 1
      race.phase = 'running'
      // Lay the line with two passes. The outside option
      // sprints on fresh mud beside it.
      for (let pass = 0; pass < 2; pass++) race.mud.roll(course.bog.start, 0, course.bog.end, 0)
      const r = race.player
      Object.assign(r, {
        position: course.bog.start,
        speed: 16,
        side: mode === 'wide' ? -2 : 0,
        launched: true,
      })
      let k = 0
      const carry = mode === 'run'
      for (let i = 0; i < 8 / STEP && course.inBog(r.position); i++) {
        if (i % 12 === 0) {
          const angle = steer(race, mode === 'wide' ? -2 : 0)
          k = Math.abs(angle) < 0.15 ? 0 : Math.sign(angle)
        }
        race.tick({ ...controls, steer: k, carry, sprint: mode === 'sprint' || mode === 'wide' })
      }
      assert.ok(r.position >= course.bog.end)
      assert.equal(r.carry, carry)
      const time = race.time
      race.tick(controls)
      assert.equal(r.carry, false)
      return time
    }
    const onFoot = rideMud('run')
    assert.ok(rideMud('pedal') > onFoot + 1)
    assert.ok(rideMud('wide') > onFoot + 0.7)
    assert.ok(rideMud('sprint') < onFoot - 0.15)
  }
})

test('A bogged rider can dismount, take a chase donut on foot and remount before the tunnel', () => {
  const race = fresh()
  race.weather = 'Rain'
  race.phase = 'running'
  race.riders.length = 2
  const [r, leader] = race.riders
  const donut = race.items.find((item) => item.chase && item.kind === 'donut')!
  Object.assign(r, { position: course.bog.start + 1, side: donut.side, speed: 13, launched: true })
  Object.assign(leader, { position: course.bog.end + 16, speed: 15, launched: true })
  let running = false
  for (let i = 0; i < 6 / STEP && r.position < course.bog.end + 1; i++) {
    if (r.speed < 9) running = true
    race.tick({
      ...controls,
      steer: steer(race, donut.side),
      sprint: !running,
      carry: running && course.inBog(r.position),
    })
    if (r.heldItem === donut && course.inBog(r.position)) assert.ok(r.carry && r.launch > 0)
  }
  assert.ok(running && r.position > course.bog.end && r.position < course.tunnel)
  assert.equal(r.carry, false)
  assert.equal(race.events.filter((e) => !e.rider && e.kind === 'donut').length, 1)
})

test('A rolling crash takes 30% of the remaining stamina once, even while drafting', () => {
  for (const id of [0, 1]) {
    const race = fresh()
    const attacker = newRider(1 - id, 0, 0.6, 0)
    const victim = newRider(id, 0, -0.6, 0)
    attacker.speed = victim.speed = 14
    attacker.lateral = -16
    victim.draft = victim.wobble = 0.25
    victim.stamina = 0.6
    contact(race, attacker, victim)
    assert.ok(victim.crash && !victim.overBars && !victim.sandFallTime)
    assert.equal(attacker.stamina, 1)
    assert.deepEqual(victim.staminaAtFall, { value: 0.6, duration: victim.crash })
    for (let i = 0; i < 120 && victim.crash; i++) {
      assert.equal(victim.stamina, 0.42)
      contact(race, attacker, victim)
      ride(race, victim, controls)
    }
    assert.equal(victim.crash, 0)
    assert.equal(victim.staminaAtFall, undefined)
    assert.ok(victim.stamina > 0.42 && !victim.exhausted)
  }
})

test('Getting knocked down after clearing a plank cancels the clean landing bonus', () => {
  const race = fresh()
  const at = course.boards[0] + 0.6
  const attacker = newRider(1, at, 0.6, 0)
  const rider = newRider(0, at, -0.6, 0)
  attacker.speed = rider.speed = 14
  attacker.lateral = -16
  rider.wobble = 0.25
  rider.manualHop = rider.hopped = true
  rider.jump = 0.3
  rider.jumpVelocity = -5
  rider.airTime = 0.4
  rider.travelYaw = course.yaw(at)
  contact(race, attacker, rider)
  assert.ok(rider.crash)
  for (let i = 0; i < 20 && rider.jump; i++) ride(race, rider, controls)
  assert.equal(rider.jump, 0)
  assert.equal(rider.cleanHops, 0)
  assert.equal(rider.stamina, 0.7)
  assert.ok(!race.events.some((event) => event.kind === 'clean'))
})

test('A half-lifted bike still stalls on the steps, then the rider recovers fully on foot', () => {
  for (const wheels of [0, 5]) {
    const race = fresh()
    race.levels[part.wheels] = wheels
    const r = newRider(0, course.stairFoot - 1, -2, 0)
    r.speed = 15
    for (let i = 0; i < 40 && !r.crash; i++) ride(race, r, { ...controls, carry: true })
    assert.equal(r.crash, 0.96 * 1.3)
    assert.equal(r.overBars, r.crash)
    assert.ok(r.stamina === 0 && r.exhausted)
    assert.ok(!r.speed && !r.carry && !r.onFoot)
    for (let i = 0; i < 180 && r.crash; i++) ride(race, r, controls)
    assert.ok(!r.crash && !r.overBars && r.carry && r.stairCarry && r.onFoot === 1)
    assert.ok(r.stamina > 0 && r.stamina < 0.01 && r.exhausted)
    assert.equal(race.events.filter((e) => e.kind === 'crash').length, 1)
  }
})

test('Riding the steps drains speed in under a quarter second and tips the rider over exactly at zero', () => {
  for (const speed of [0, 6, 15, 21, 32]) {
    const race = fresh()
    const s = course.stairFoot + 0.01
    const runner = newRider(0, s, -2, 0)
    runner.speed = speed
    runner.boost = 1.1
    for (let n = 0; n < 30 && !runner.crash; ++n) {
      const before = runner.speed
      ride(race, runner, { ...controls, sprint: true, jump: true, boost: true })
      assert.ok(runner.speed === 0 || runner.speed < before)
      assert.equal(!!runner.crash, runner.speed === 0)
      assert.ok(!runner.carry && !runner.sprint && !runner.jump && !runner.queuedHop)
    }
    assert.ok(runner.crash && runner.overBars && !runner.boost)
    assert.equal(runner.barImpact, 0)
    assert.equal(runner.barThrow, 0)
    assert.equal(runner.overBars, 0.96 * 1.3)
    assert.ok(runner.position < s + 2.6 && !runner.carry)
    for (let n = 0; n < 180 && runner.crash; ++n) {
      ride(race, runner, { ...controls, sprint: true })
      if (runner.crash) assert.ok(!runner.carry && !runner.speed)
    }
    assert.equal(runner.cans, 1)
    assert.ok(runner.carry && runner.stairCarry && runner.speed > 0 && !runner.crash)
    assert.deepEqual(
      race.events.map((e) => e.kind),
      ['crash', 'carry'],
    )
    ride(race, runner, { ...controls, boost: true })
    assert.ok(runner.boost && runner.stairCarry && runner.carry && !runner.queuedBoost)
  }
})

test('Any recovery on a step shoulders the bike, including a bump on the last tread', () => {
  for (const side of [-2, 2])
    for (const held of [false, true]) {
      const race = fresh()
      const r = newRider(0, course.stairCrest - 0.04, side, 0)
      r.crash = STEP
      ride(race, r, controls)
      assert.equal(r.stairCarry, side < 0)
      assert.equal(r.carry, side < 0)
      for (let n = 0; n < 40 && r.position <= course.stairCrest; n++) ride(race, r, { ...controls, carry: held })
      assert.ok(r.position > course.stairCrest)
      assert.equal(r.stairCarry, false)
      assert.equal(r.carry, held)
      assert.ok(!r.remount && !r.perfectMounts && !r.mountQueued)
    }
})

test('Cutting across to the ramp ends the stair assist while a clean manual lift avoids the fall', () => {
  const race = fresh()
  const r = newRider(0, course.stairFoot + 1, -0.02, 0)
  r.crash = STEP
  r.yaw = 0.48
  for (let n = 0; n < 48 && r.side < 0; n++) ride(race, r, controls)
  assert.ok(r.side >= 0 && r.position < course.stairCrest)
  assert.ok(!r.stairCarry && !r.carry && !r.remount)
  const clean = newRider(0, course.stairFoot - 7, -2, 0)
  clean.speed = 16
  for (let n = 0; n < 1.5 / STEP && clean.position < course.stairFoot + 2; n++) {
    ride(race, clean, { ...controls, carry: true })
    assert.ok(!clean.crash && !clean.stairCarry)
  }
  assert.ok(clean.carry && clean.onFoot === 1 && clean.position >= course.stairFoot + 2)
})

test('Sprint drains and recovers, boost consumes one can, throw adds distance only at the final line', () => {
  const race = fresh()
  const r = newRider(0, 0, 0, 0)
  ride(race, r, { ...controls, boost: true })
  assert.equal(r.cans, 0)
  assert.ok(r.speed > 3 && r.speed < 5)
  for (let n = 0; n < 0.5 / STEP; n++) ride(race, r, controls)
  assert.ok(r.speed > 16 && r.boost > 0)
  for (let n = 0; n < 3.5 / STEP; n++) ride(race, r, { ...controls, sprint: true })
  assert.ok(r.exhausted && !r.sprint)
  assert.equal(r.boost, 0)
  for (let n = 0; n < 3 / STEP; n++) ride(race, r, controls)
  assert.ok(!r.exhausted && r.stamina > 0.32)
  r.position = LAPS * course.length - 4
  assert.equal(r.throwBike, 0)
  ride(race, r, { ...controls, sprint: true })
  assert.ok(r.throwBike > 0)
})

test('Turn-in, turn-out and countersteering ease on stock bikes for the player and rivals', () => {
  const race = new Race(new Course(true), freshProfile(), 7)
  for (const id of [0, 1, 7]) {
    for (const sign of [-1, 1]) {
      const r = newRider(id, 6, 0, 0)
      r.speed = 16
      const step = (steer: number, count: number) => {
        for (let n = 0; n < count; n++) {
          ride(race, r, { ...controls, steer: steer * sign })
          assert.ok(Math.abs(r.steer) <= 1)
        }
        return r.steer * sign
      }
      const first = step(1, 1)
      assert.ok(first > 0 && first < 0.03)
      const tap = step(1, 11)
      assert.ok(tap > 0.46 && tap < 0.65)
      step(0, 60)
      assert.ok(r.yaw * sign > 0.15 && r.yaw * sign < 0.34)
      const heading = race.course.yaw(r.position) + r.yaw
      step(0, 20)
      assert.ok(Math.abs(heading - race.course.yaw(r.position) - r.yaw) < 0.00001)
      assert.ok(Math.abs(r.steer) < 0.002)
      assert.ok(step(1, 36) > 0.92)
      const release = step(0, 6)
      assert.ok(release > 0.52 && release < 0.87)
      assert.ok(step(0, 19) < 0.12)
      step(1, 40)
      assert.ok(step(-1, 9) < 0)
      const before = r.yaw * sign
      step(-1, 9)
      assert.ok(r.yaw * sign < before)
    }
  }
})

test('The whole starter field is slower than a built bike. Racing with no upgrades limits rival progression', () => {
  const p = freshProfile()
  const oval = new Course(true)
  const first = new Race(oval, p, 1)
  p.races = 20
  const emptyShop = new Race(oval, p, 1)
  p.levels.fill(5)
  const late = new Race(oval, p, 1)
  assert.equal(first.difficulty, 0)
  assert.ok(emptyShop.difficulty < 1)
  for (const id of [0, 1, 6, 7]) {
    const cruise = (race: Race) => {
      const r = newRider(id, 0, 0, 0)
      for (let n = 0; n < 300; n++) {
        r.position = 3
        ride(race, r, controls)
        if (n === 59) assert.ok(r.speed < (race === first ? 8 : 13))
      }
      return r.speed
    }
    assert.ok(cruise(first) < 16.3)
    if (id === 0) assert.ok(Math.abs(cruise(late) / cruise(first) - 1.04) < 0.001)
    else assert.ok(cruise(late) > cruise(first) * 1.29)
  }
})

test('Upgrades affect acceleration, steering, and speed in the next race only', () => {
  const profile = freshProfile()
  const stock = new Race(course, profile, 11)
  profile.levels.fill(5)
  const tuned = new Race(course, profile, 11)
  assert.equal(stock.levels[1], 0)
  const a = newRider(0, -14, 0, 0),
    b = newRider(0, -14, 0, 0)
  for (let n = 0; n < 63; n++) {
    ride(stock, a, { ...controls, steer: 1 })
    ride(tuned, b, { ...controls, steer: 1 })
  }
  assert.ok(b.speed > a.speed && b.side > a.side)
  for (let n = 0; n < 3 / STEP; n++) {
    a.position = b.position = -14
    a.side = b.side = 0
    ride(stock, a, controls)
    ride(tuned, b, controls)
  }
  assert.ok(Math.abs(b.speed / a.speed - 1.04) < 0.001)
})

// Hold the same line, leave a full lift before the first step and time the
// full flyover section. No artificial pose, timer or speed changes during it.
function crossBridge(entry: number, route: 'steps' | 'ramp' | 'manual' | 'ride', releaseAt = -100, boostAt = -100) {
  const race = fresh()
  const direction = route === 'ramp' ? 1 : -1
  const r = race.player
  Object.assign(r, {
    position: course.stairFoot - (route === 'manual' ? 16.9 : 10.5),
    side: 2 * direction,
    speed: entry,
  })
  let boosted = false,
    min = entry,
    time = 0
  while (time < 5.5 && r.position < course.stairCrest + 16) {
    const toCrest = course.stairCrest - course.local(r.position)
    const up = toCrest < releaseAt,
      boost = toCrest < boostAt
    ride(race, r, {
      ...controls,
      steer: steer(race, 2 * direction),
      brake: route === 'manual' && r.speed > 16 && !r.carry && !up,
      carry: route === 'manual' && (r.carry || r.speed <= 16) && !up,
      sprint: !up && (route === 'ramp' || route === 'steps'),
      boost: boost && !boosted,
    })
    boosted = boost
    min = Math.min(min, r.speed)
    time += STEP
  }
  return { time, min, r, events: race.events.map((e) => e.kind) }
}

test('Approach speed never turns climbing into a sprint. Release on yellow rewards the remount', () => {
  for (const speed of [16, 22, 26, 30]) {
    const ramp = crossBridge(speed, 'ramp')
    assert.ok(!ramp.events.includes('carry') && ramp.time < 4)
    assert.ok(ramp.min > 9 && ramp.min < 10, 'The uphill ramp should check a sprint but beat a stair carry')
    for (const route of ['steps', 'ride'] as const) {
      const stopped = crossBridge(speed, route)
      assert.equal(stopped.min, 0)
      assert.ok(stopped.r.position > course.stairCrest && !stopped.r.carry && !stopped.r.perfectMounts)
      assert.deepEqual(
        stopped.events.filter((e) => ['crash', 'carry', 'mount'].includes(e)),
        ['crash', 'carry', 'mount'],
      )
    }
    const late = crossBridge(speed, 'manual', -4)
    for (const release of [4, 0.3, -1]) {
      const good = crossBridge(speed, 'manual', release)
      assert.ok(good.min >= 7.5 && good.min < 8 && good.time < late.time)
      assert.equal(good.r.perfectMounts, 1)
      assert.equal(good.events.filter((kind) => kind === 'mount').length, 1)
      assert.ok(!good.events.includes('hop'))
      assert.ok(!good.r.carry && !good.r.onFoot)
      assert.equal(good.r.cans, 1)
    }
  }
})

test('Letting go low on the stairs causes one fall, a drink on the climb or over the crest boosts exactly once', () => {
  const early = crossBridge(22, 'manual', 8)
  assert.equal(early.events.filter((event) => event === 'crash').length, 1)
  assert.ok(early.r.position > course.stairCrest && !early.r.carry)
  assert.equal(early.r.perfectMounts, 0)
  const chained = crossBridge(22, 'manual', 3, 2.1)
  assert.equal(chained.r.cans, 0)
  assert.equal(chained.r.perfectMounts, 1)
  assert.ok(chained.events.indexOf('mount') < chained.events.indexOf('boost'))
  assert.equal(chained.events.filter((kind) => kind === 'boost').length, 1)
  const running = crossBridge(22, 'manual', 3, 11)
  assert.equal(running.r.cans, 0)
  assert.equal(running.events.filter((kind) => kind === 'boost').length, 1)
  assert.ok(running.events.indexOf('carry') < running.events.indexOf('boost'))
  assert.ok(running.events.indexOf('boost') < running.events.indexOf('mount'))
  assert.ok(running.time + 0.35 < crossBridge(22, 'manual', 3).time)
  assert.equal(running.r.perfectMounts, 1)
})

test('A sprint into the adjacent line wins lateral space without spending a boost or braking', () => {
  const run = (dir: number, reverse: boolean, soft = false, sprint = true) => {
    const race = fresh()
    const a = newRider(0, 71, 0, 0),
      b = newRider(3, 71.22, 1.45 * dir, 0)
    a.speed = b.speed = 19
    a.sprint = sprint
    a.steer = dir * 0.92
    a.lateral = dir * 4.5
    if (soft) {
      race.weather = 'Rain'
      a.surface = b.surface = 'mud'
    }
    if (reverse) contact(race, b, a)
    else contact(race, a, b)
    return { a, b, race }
  }
  for (const dir of [-1, 1]) {
    const { a, b, race } = run(dir, false)
    const swap = run(dir, true)
    assert.deepEqual([a, b], [swap.a, swap.b])
    assert.equal(a.speed, 19)
    assert.equal(a.cans, 1)
    assert.ok(a.stamina < 1 && a.check && a.checkSide === dir)
    assert.ok(!a.wobble && b.wobble && !b.crash && b.lateral * dir > 4)
    assert.equal(race.events[0].kind, 'check')
    contact(race, a, b)
    assert.equal(race.events.length, 1)
    const messy = run(dir, false, true)
    assert.ok(messy.a.wobble && !messy.b.wobble && !messy.a.crash)
    assert.equal(messy.race.events[0].kind, 'bump')
    const pass = run(dir, false, false, false)
    assert.equal(pass.a.stamina, 1)
    assert.ok(pass.b.lateral * dir < b.lateral * dir)
    assert.equal(pass.a.check, 0)
  }
})
