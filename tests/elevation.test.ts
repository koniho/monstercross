import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { rideAI } from '../src/game/ai.ts'
import { Course, treads, type Flyover, type Flight } from '../src/game/course.ts'
import { TrainingField } from '../src/game/field.ts'
import { ride } from '../src/game/physics.ts'
import { preview } from '../src/game/preview.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { newRider, neutral, STEP } from '../src/game/rider.ts'
import { brabantPoint, hoogerheideStage, stages } from '../src/game/stages.ts'
import { bridgeOpacity } from '../src/view/flyover.ts'
import { steer } from './steering.ts'

const tracks = stages.flatMap((_, i) => [new Course(false, i), new Course(false, i, true)])
const near = (a: number, b: number, limit = 1e-6) => assert.ok(Math.abs(a - b) < limit, a + ' differs from ' + b)

test('The picker shows the same lap length, peaks and climbs as the forward or reverse race', () => {
  for (const c of tracks) {
    const { peak, profile, lapMetres } = preview(c.stage)
    assert.equal(lapMetres, Math.round(c.length))
    assert.equal(peak, [8, 32, 30, 12, 14.2, 23, 14.4, 14.5][c.stage])
    let top = 0
    for (let s = 0; s < c.length; s += 0.1) top = Math.max(top, c.height(s))
    near(peak, top - c.height(0), 0.051)
    for (let j = 0; j < profile.length; j += 2) {
      const s = (profile[j] / 50) * c.length
      near(profile[j + 1], c.height(c.reverse ? c.length - s : s) - c.height(0), 0.001)
    }
  }
})

test('Jingle Cross bends past the silos and straightens before the original plank lane', () => {
  const c = new Course(false, 2)
  // Track the bends in world space so turning the camera or the entire
  // venue cannot substitute for a new route through the fairgrounds.
  const [first, second] = c.boards
  const atSilos = c.frame(21)
  assert.ok(atSilos.x > 50 && atSilos.bend > 0.06)
  assert.ok(c.frame(44).bend < -0.04)
  assert.ok(first > 55)
  for (let s = first - 7; s <= second; s += 0.5) {
    near(c.frame(s).x, 37.2, 0.15)
    assert.ok(Math.abs(c.curvature(s)) < 0.02)
  }
  near(c.frame(first).z, 11.4, 0.1)
  near(c.frame(second).z, 20.9, 0.1)
})

test('Jingle Cross keeps three hill passes, the low mud line and the sand barn in both directions', () => {
  for (const reverse of [false, true]) {
    const c = new Course(false, 2, reverse)
    assert.equal(c.hill?.name, 'Mount Krumpit')
    const { start: base, crest, end: valley } = c.hill!
    const summit = c.frame(crest)
    near(summit.x, -48.7, 0.01)
    near(summit.z, -66.6, 0.01)
    near(summit.y, 30, 0.01)
    assert.ok(crest - base > 70 && valley - crest > 70)
    assert.ok(summit.y - c.height(base) > 28)
    for (let s = base + 0.5; s < valley - 0.5; s += 0.5) {
      const slope = c.frame(s).slope
      assert.ok(Math.abs(slope) < 0.65)
      if (Math.abs(crest - s) > 0.5) assert.equal(slope > 0, s < crest)
      for (const side of [-c.width(s), 0, c.width(s)]) {
        assert.equal(c.flightAt(s, side), undefined)
        assert.equal(c.shoulderZone(s, side), false)
      }
    }
    assert.ok(c.sandBarn)
    const { start, end } = c.sandBarn
    assert.ok(end - start > 12)
    const roof = c.frame((start + end) / 2)
    for (let at = start + 0.1; at < end; at += 0.25) {
      // Allow the bend into the barn, keeping both tapes inside the doorposts.
      assert.ok(Math.abs(c.frame(at).z - roof.z) + c.width(at) < 5.2)
      assert.equal(c.surface(at), 'sand')
      near(c.height(at), 0)
    }
    assert.equal(c.flyovers.length, 2)
    const crossing = c.flyovers.find((f) => f.tunnel !== undefined)
    assert.ok(crossing?.tunnel)
    assert.ok(Math.abs(crossing.tunnel - (reverse ? start : end)) < 12)
    assert.equal(c.launches.length, 6)
    const traverse = (c.traverse.start + c.traverse.end) / 2
    assert.ok(Math.abs(c.camber(traverse)) > 0.28)
    assert.equal(c.surface(traverse, c.width(traverse) * c.lowSide * 0.8), 'mud')
    assert.equal(c.surface(traverse, -c.width(traverse) * c.lowSide * 0.8), 'grass')
    let climbs = 0,
      high = false
    for (let at = 0; at < c.length; at += 0.5) {
      const ridge = c.height(at) > 6
      if (ridge && !high) climbs++
      high = ridge
    }
    assert.equal(climbs, 3)
  }
})

test('Hoogerheide winds through five gaps around the Twelve Apostles and climbs 36 steps both ways', () => {
  for (const reverse of [false, true]) {
    const c = new Course(false, hoogerheideStage, reverse)
    const { grove } = c
    assert.ok(grove)
    const tree = c.frame(grove.tree, reverse ? -7.92 : 7.92)
    const root = brabantPoint(3.5, 31.7)
    assert.ok(Math.hypot(tree.x - root.x, tree.z - root.z) < 0.08)

    let gaps = 0
    let tight = false
    let changes = 0
    let direction = 0
    const widths = []
    for (let s = grove.start; s < grove.end; s += 0.25) {
      const f = c.frame(s)
      widths.push(f.width * 2)
      if (f.width < 3 && !tight) gaps++
      tight = f.width < 3
      // Keep the inside tape clear of the centre of curvature at every turn.
      assert.ok(Math.abs(f.bend) * f.width < 0.91)
      if (Math.abs(f.bend) > 0.04 && Math.sign(f.bend) !== direction) {
        if (direction) changes++
        direction = Math.sign(f.bend)
      }
    }
    assert.equal(gaps, 5)
    assert.ok(changes >= 7)
    assert.ok(Math.min(...widths) < 5.4 && Math.max(...widths) > 8)
    const run = c.runUps.find((flight) => flight.name === 'Stairway to Heaven')
    assert.ok(run)
    assert.equal(treads(run).count, 36)
    const down = c.descents.find((d) => d.name === run.name)!
    assert.equal(treads(down).count, 36)
    for (const side of [-3, 3]) {
      assert.ok(c.stairs(run.foot + 2, side))
      assert.ok(!c.stairs(down.foot - 2, side))
    }
  }
})

test('Hoogerheide adds distance around the pits, through the woods and on the ridge as well as in the mud', () => {
  const c = new Course(false, hoogerheideStage)
  assert.ok(c.grove && c.hill)
  near(c.length, 655, 3)
  assert.ok(c.grove.start > 135)
  assert.ok(c.grove.end - c.grove.start > 188)
  assert.ok(c.length - c.hill.start > 125)
  const mud = c.segments.findIndex((s) => s.surface === 'mud')
  const start = c.segments[mud].start
  const end = c.segments[mud + 1].start
  assert.ok(end - start >= 50 && c.length - (end - start) >= 595)
  let turns = 0
  let direction = 0
  for (let s = start; s < end; s += 0.25) {
    const bend = c.curvature(s)
    if (Math.abs(bend) < 0.04 || Math.sign(bend) === direction) continue
    turns++
    direction = Math.sign(bend)
  }
  assert.ok(turns >= 4)
})

test('The first bend below the Hoogerheide stairs falls toward the muddy outside in both directions', () => {
  for (const reverse of [false, true]) {
    const c = new Course(false, hoogerheideStage, reverse)
    const run = c.runUps.find((r) => r.name === 'Stairway to Heaven')!
    const down = c.descents.find((d) => d.name === run.name)!
    for (let s = run.foot; s <= down.foot; s += 0.25) near(c.camber(s), 0)
    const bank = c.traverses.find((b) => b.start > down.foot && b.end <= c.hill!.end)
    assert.ok(bank && bank.start - down.foot < 17)
    const apex = (bank.start + bank.end) / 2
    const { slope, bend, camber } = c.frame(apex)
    assert.ok(slope < -0.1 && Math.abs(bend) > 0.05)
    assert.ok(Math.abs(camber) >= 0.23 && bend * camber > 0)
    const inside = Math.sign(bend) * 3
    assert.ok(c.height(apex, inside) - c.height(apex, -inside) > 1.35)
    assert.equal(c.surface(apex, inside), 'grass')
    assert.equal(c.surface(apex, -inside), 'mud')
    near(c.camber(bank.start), 0)
    near(c.camber(bank.end), 0)

    const race = new Race(c, freshProfile(), 335)
    const rider = race.player
    Object.assign(rider, { position: apex, side: 0, speed: 12, yaw: 0 })
    for (let tick = 0; tick < 0.1 / STEP; tick++) ride(race, rider, neutral())
    assert.ok(rider.slide * Math.sign(bend) < -0.15, 'Coasting at the apex should pull the bike outward')
  }
})

test('CrossVegas banks the outside rail and keeps the full velodrome rideable both ways', () => {
  for (const reverse of [false, true]) {
    const c = new Course(false, 7, reverse)
    const bank = c.flyovers.find((deck) => deck.bank)!
    const stairs = c.flyovers.find((deck) => deck.fullStairs)!
    assert.equal(bank.name, 'Velodrome')
    assert.equal(stairs.name, 'High Roller')
    assert.ok(bank.tunnel && stairs.tunnel && Math.abs(bank.tunnel - stairs.tunnel) > 50)
    const outside = -Math.sign(c.curvature(bank.top)) * c.width(bank.top)
    const low = c.height(bank.top, -outside)
    assert.ok(c.height(bank.top, outside) - low > 3.5)
    assert.ok(low - c.height(bank.tunnel) > 5)
    near(c.camber(bank.foot), 0)
    near(c.camber(bank.end), 0)
    for (let s = bank.foot; s < bank.end; s += 0.5) {
      assert.ok(!c.flightAt(s, -2) && !c.flightAt(s, 2))
      near(c.camber(s), c.camber(bank.top) * (c.height(s) / bank.height), 0.001)
    }
    const race = new Race(c, freshProfile(), 335)
    const r = race.player
    Object.assign(r, { position: bank.foot - 2, side: 0, launched: true, speed: 16 })
    const keys = { ...neutral(), pedal: true, sprint: true }
    for (let tick = 0; tick < 8 / STEP && r.position < bank.end + 1; tick++) {
      keys.steer = steer(race)
      ride(race, r, keys)
      assert.ok(!r.carry && !r.crash && !r.jump)
    }
    assert.ok(r.position > bank.end)
  }
})

test('Full-width stair climbs cover both lanes. Split flights keep the right ramp', () => {
  assert.equal(new Course(true).runUps.length, 0)
  for (const c of tracks) {
    assert.equal(c.flyovers.length, [2, 1, 2, 1, 2, 1, 1, 2][c.stage])
    assert.equal(c.runUps.length, [2, 2, 2, 2, c.reverse ? 2 : 3, 2, 2, 1][c.stage])
    for (const run of c.runUps) {
      const middle = (run.foot + run.crest) / 2
      assert.ok(run.crest - run.foot >= 10)
      assert.ok(c.height(run.crest) - c.height(run.foot) > 2.4)
      assert.ok(c.shoulderZone(run.foot - 3, -1))
      const full = ['The Wall', 'Sand Ladder', 'De Bult', 'High Roller', 'Stairway to Heaven'].includes(run.name)
      for (const side of [-c.width(middle), -1, 0, 1, c.width(middle)]) {
        const stairs = full || side < 0
        assert.equal(c.stairs(middle, side), stairs, run.name)
        assert.equal(c.shoulderZone(run.foot - 3, side), stairs, run.name)
        assert.equal(c.flightAt(middle, side), stairs ? run : undefined, run.name)
      }
      assert.equal(c.runUpAt(middle + c.length), run)
      assert.ok(c.boards.every((s) => s < run.foot - 14 || s > run.crest + 14))
    }
    for (const deck of c.flyovers) {
      assert.ok(deck.foot < deck.crest && deck.crest < deck.lip && deck.lip < deck.drop && deck.drop < deck.end)
      assert.ok(deck.height >= 5.25)
      for (let s = deck.foot + 0.1; s < deck.end; s += 0.4) {
        assert.equal(c.surface(s), 'wood')
        assert.equal(c.deckAt(s + 2 * c.length), deck)
        if (s < deck.crest) assert.ok(c.frame(s).slope >= -0.001)
        if (s > deck.drop) assert.ok(c.frame(s).slope <= 0.001)
      }
      near(c.height(deck.top), deck.height)
      if (deck.tunnel === undefined) continue
      const a = c.frame(deck.top),
        b = c.frame(deck.tunnel)
      near(a.x, b.x, 0.005)
      near(a.z, b.z, 0.005)
      assert.ok(a.y - b.y >= 5.2)
      assert.ok(Math.abs(Math.sin(a.yaw - b.yaw)) > 0.8)
      assert.ok(Math.abs(c.gap(deck.tunnel, deck.top)) > 50)
    }
  }
})

test('The two mountain passes sustain a long climb, then descend through opposing bends', () => {
  for (const c of tracks.filter((course) => course.bends.length)) {
    const { start, crest, end } = c.hill!
    const [a, b] = c.bends
    near(crest, c.stairCrest)
    near(c.height(crest), c.stage === 1 ? 32 : 23, 0.01)
    assert.ok(crest - start > 95 && end - crest > 95)
    assert.ok(Math.abs(a - crest) > 10 && b - a > 18)
    assert.ok(c.curvature(a) * c.curvature(b) < -0.008)
    for (let s = start + 0.5; s < crest - 0.4; s += 0.35) assert.ok(c.frame(s).slope > 0)
    for (let s = crest + 0.4; s < end - 0.4; s += 0.35) assert.ok(c.frame(s).slope < 0)
    // The upper and lower rails both have to fit on the mini-map.
    const map = preview(c.stage)
    for (let s = 0; s < c.length; s += 1)
      for (const sign of [-1, 1]) {
        const f = c.frame(s, sign * c.width(s))
        assert.ok(Math.abs((f.x - map.centerX) * map.scale) < 59)
        assert.ok(Math.abs((f.z - map.centerZ) * map.scale) < 32)
      }
  }
})

// Hold the surface, turns and approach constant to isolate the grade.
function uphillSpeed(grade: number, effort: 'pedal' | 'sprint' | 'boost' | 'coast' | 'jump' = 'pedal', id = 0) {
  const field = new TrainingField()
  const frame = field.frame.bind(field)
  field.frame = (x, z) => ({ ...frame(x, z), slope: grade })
  const race = new Race(field, freshProfile(), 335)
  const rider = newRider(id, -42, 0, 0)
  Object.assign(rider, { launched: true, speed: 16, cans: 1 })
  const keys = { ...neutral(), pedal: effort !== 'coast', sprint: effort === 'sprint' }
  const duration = effort === 'jump' ? 0.1 : 1
  for (let i = 0; i < duration / STEP; i++) {
    keys.boost = i === 0 && effort === 'boost'
    keys.jump = i === 0 && effort === 'jump'
    ride(race, rider, keys)
  }
  if (effort === 'jump') assert.ok(rider.jump > 0)
  return rider.speed
}

test('The whole field loses momentum as the pitch steepens, with room to sprint and boost', () => {
  for (let id = 0; id < 8; id++) {
    const flat = uphillSpeed(0, 'pedal', id)
    const roll = uphillSpeed(0.1, 'pedal', id)
    const wall = uphillSpeed(0.35, 'pedal', id)
    assert.ok(flat > roll && roll > wall && wall < flat * 0.8 && wall > 5)
  }
  const pedal = uphillSpeed(0.35)
  const sprint = uphillSpeed(0.35, 'sprint')
  assert.ok(sprint > pedal + 1.5 && uphillSpeed(0.35, 'boost') > sprint)
  assert.ok(uphillSpeed(0.35, 'coast') < uphillSpeed(0, 'coast') * 0.6)
  near(uphillSpeed(0.35, 'jump'), uphillSpeed(0, 'jump'))
})

test('Coasting feels 1.5 times normal uphill gravity without increasing the downhill assist', () => {
  const flat = uphillSpeed(0, 'coast')
  const grade = 0.2
  const gravity = (9.81 * grade) / Math.hypot(1, grade)
  near(flat - uphillSpeed(grade, 'coast'), 1.85 * gravity * 1.5)
  near(uphillSpeed(-grade, 'coast') - flat, grade * 8)
})

test('Both approaches give a stock rider time to read the mountain and make a move before the stairs', () => {
  for (const c of tracks.filter((course) => course.bends.length)) {
    const race = new Race(c, freshProfile(), 335)
    const r = race.player
    const { start, crest, end } = c.hill!
    Object.assign(r, { position: start, speed: 16, launched: true })
    const keys = { ...neutral(), pedal: true }
    let up = 0,
      down = 0
    while (r.position < end && up + down < 28) {
      const ahead = r.position + 4.4 + 0.33 * r.speed
      const line = c.runUpAt(ahead, 9, 2) ? -1.8 : c.surface(ahead) === 'ice' ? c.snowLine(ahead) : 0
      keys.steer = steer(race, line)
      keys.carry = r.position > c.stairFoot - 4.5 && r.position < crest - 2 && r.side < 0
      if (r.position < crest) up += STEP
      else down += STEP
      ride(race, r, keys)
    }
    assert.ok(r.position >= end && up > 6 && down > 4.8, [c.event.name, c.reverse, up, down].join(' '))
    assert.ok(!r.crash && r.perfectMounts === 1)
  }
})

test('Frostbite leaves a strip of land between the switchback and the lodge ice lane', () => {
  for (const c of tracks.filter((c) => c.stage === 5)) {
    const high = [],
      low = []
    for (let s = 0; s < c.length; s += 0.5) {
      const f = c.frame(s)
      if (f.y > 10) high.push(f)
      if (f.y < 2 && c.surface(s) === 'ice') low.push(f)
    }
    assert.ok(high.length && low.length)
    for (const a of high)
      for (const b of low) {
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) - a.width - b.width > 1.5)
      }
  }
})

test('The lower route fades each crossing, with a smooth approach and exit on every lap', () => {
  for (const c of tracks) {
    for (const deck of c.flyovers) {
      const at = (s: number) => bridgeOpacity(c, deck, s)
      for (let lap = 0; lap < 3; lap++) {
        const offset = lap * c.length
        for (let s = deck.foot; s <= deck.end; s++) assert.equal(at(offset + s), 1)
        if (deck.tunnel === undefined) {
          for (let s = 0; s < c.length; s += 2) assert.equal(at(offset + s), 1)
          continue
        }
        const under = offset + deck.tunnel
        const faint = at(under)
        assert.ok(faint > 0 && faint < 0.4)
        for (const sign of [-1, 1]) {
          let previous = faint
          for (let i = 1; i <= 100; i++) {
            const next = at(under + sign * i * 0.25)
            assert.ok(next >= previous && next - previous < 0.04)
            previous = next
          }
          assert.equal(previous, 1)
        }
        for (const other of c.flyovers) if (other !== deck) assert.equal(bridgeOpacity(c, other, under), 1)
      }
    }
  }
})

test('Each ordinary and catch-up volunteer has room to stand away from the decks and planks', () => {
  for (const c of tracks) {
    const race = new Race(c, freshProfile(), 32)
    const items = race.items.slice().sort((a, b) => a.s - b.s)
    assert.equal(items.length, 10)
    for (const [i, item] of items.entries()) {
      assert.ok(!c.deckAt(item.s, 2) && !c.underBridge(item.s, 9))
      assert.ok(c.boards.every((s) => Math.abs(s - item.s) >= 4))
      if (i > 0) assert.ok(item.s - items[i - 1].s >= 11.99)
    }
    if (c.hasBog) assert.ok(c.inBog(items.find((a) => a.kind === 'donut' && a.chase)!.s))
  }
})

function timeClimb(course: Course, run: Flight, how: 'run' | 'ride' | 'ramp', side = how === 'ramp' ? 2.85 : -2.25) {
  const race = new Race(course, freshProfile(), 3)
  const r = race.player
  Object.assign(r, {
    position: run.foot - 6,
    side,
    speed: how === 'ramp' ? 9.5 : how === 'run' ? 16 : 17,
    launched: true,
  })
  let ticks = 0
  // Allow a second for a tumble and recovery on the longest climb.
  const limit = how === 'ride' ? 6 : 5
  while (r.position < run.crest + 4 && ticks++ < limit / STEP) {
    ride(race, r, {
      ...neutral(),
      pedal: true,
      sprint: how === 'ramp' && course.surface(r.position) === 'sand',
      // Tight inside ramps need a brake check to stay clear of the first steps.
      brake: how === 'ramp' && r.speed > 9 && Math.abs(course.curvature(r.position + 1)) > 0.085,
      carry: how === 'run' && r.position < run.crest - 2,
      steer: steer(race, side),
    })
  }
  if (how === 'ride') {
    const sequence = race.events.filter((e) => ['crash', 'carry', 'mount'].includes(e.kind)).map((e) => e.kind)
    assert.deepEqual(sequence, ['crash', 'carry', 'mount'], run.name)
    assert.ok(!r.stairCarry, run.name)
  }
  assert.ok(
    r.position >= run.crest + 4,
    [
      run.name,
      course.reverse,
      how,
      run.foot,
      run.crest,
      r.position,
      r.side,
      r.speed,
      r.carry,
      r.stepsRun,
      r.mountQueued,
    ].join(' '),
  )
  assert.equal(r.perfectMounts, how === 'run' ? 1 : 0, run.name)
  assert.ok(!r.carry)
  return ticks
}

test('Even a boosted hop meets the rising treads before the top of a full flight', () => {
  for (const c of tracks) {
    const run = c.runUps.find((flight) => flight.fullStairs)
    if (!run) continue
    const p = freshProfile()
    p.levels.fill(5)
    for (const side of [-2, 0, 2]) {
      const race = new Race(c, p, 335)
      const r = race.player
      Object.assign(r, { position: run.foot - 0.5, side, launched: true, speed: 32, boost: 1 })
      for (let tick = 0; tick < 2 / STEP && !r.crash && r.position < run.crest; tick++) {
        ride(race, r, { ...neutral(), pedal: true, sprint: true, jump: tick === 0, steer: steer(race, side) })
      }
      assert.ok(
        race.events.some((e) => e.kind === 'hop'),
        run.name,
      )
      assert.ok(r.crash && r.overBars && r.position < run.crest, run.name)
    }
  }
})

test('Rivals who normally take the ramp shoulder before a full flight and ride away over the crest', () => {
  for (const c of tracks) {
    const run = c.runUps.find((flight) => flight.fullStairs)
    if (!run) continue
    const race = new Race(c, freshProfile(), 3)
    for (const id of [1, 4, 7]) {
      const r = race.riders[id]
      Object.assign(r, { position: run.foot - 13, side: 1.8, launched: true, speed: 15 })
      race.time = 5
      for (let n = 0; n < 6 / STEP && r.position < run.crest + 2; n++) {
        const keys = rideAI(r, [r], c, race.mud, [], race.time, () => 0.5, 1)
        ride(race, r, keys)
        race.time += STEP
        if (c.stairs(r.position, r.side)) assert.equal(r.onFoot, 1, run.name)
        assert.ok(!r.crash, run.name)
      }
      assert.ok(r.position > run.crest && !r.carry, run.name)
    }
  }
})

test('A missed dismount forces a recovery and a timed remount wins on either side of a full climb', () => {
  for (const c of tracks)
    for (const run of c.runUps) {
      const fast = timeClimb(c, run, 'run')
      const slow = timeClimb(c, run, 'ride')
      assert.ok(fast < slow, [run.name, c.reverse, fast, slow].join(' '))
      if (run.fullStairs) {
        for (const side of [0, 2.25]) {
          const carry = timeClimb(c, run, 'run', side)
          const ride = timeClimb(c, run, 'ride', side)
          assert.ok(carry < ride, [run.name, c.reverse, side, carry, ride].join(' '))
        }
      } else assert.ok(timeClimb(c, run, 'ramp') < slow, run.name)
    }
})

function launch(c: Course, deck: Flyover, brake: boolean) {
  const race = new Race(c, freshProfile(), 8)
  const r = newRider(0, deck.lip - 0.025, 0, 0)
  r.speed = 21
  const from = c.frame(r.position),
    to = c.frame(r.position + 9)
  r.yaw = Math.atan2(to.z - from.z, to.x - from.x) - from.yaw
  ride(race, r, { ...neutral(), pedal: true, sprint: true, brake })
  assert.equal(r.deckAir, !brake && !deck.bank, deck.name)
  if (brake || deck.bank) return
  const direction = r.travelYaw
  let ticks = 0
  while (r.jump && ticks++ < 1 / STEP) {
    ride(race, r, { ...neutral(), steer: ticks < 7 ? 0.8 : 0 })
    near(r.travelYaw, direction)
    assert.equal(r.blocked, 0)
    assert.ok(!r.manualHop)
  }
  assert.ok(ticks * STEP > 0.2 && ticks * STEP < 0.85)
  assert.ok(!r.jump && !r.deckAir && r.landing)
  assert.equal(race.events.filter((e) => e.kind === 'air').length, 1)
  assert.equal(race.events.filter((e) => e.kind === 'land').length, 1)
}

test('Sprint launches use the takeoff heading and land on the sloping deck. Braking suppresses the launch', () => {
  for (const c of tracks)
    for (const deck of c.flyovers) {
      launch(c, deck, false)
      launch(c, deck, true)
    }
})
