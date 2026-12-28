import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { steer, brakeForBoards, tapForBoard } from './steering.ts'
import { Course } from '../src/game/course.ts'
import { freshProfile, playable, roster, weatherCycle } from '../src/game/profile.ts'
import { finishCrowd } from '../src/game/atmosphere.ts'
import { Race } from '../src/game/race.ts'
import { available, HOLESHOT_PRIZE, LAPS, neutral, STEP } from '../src/game/rider.ts'

const county = new Course()
const idle = neutral()
const pedal = { ...idle, pedal: true }

function start(seed = 532, round = 0) {
  const profile = freshProfile()
  profile.races = round
  const race = new Race(county, profile, seed)
  while (race.phase === 'ready') race.tick(idle)
  return race
}

test('A steering-only start waits for the whistle, then lifts the bike without a launch bonus', () => {
  const race = new Race(county, freshProfile(), 900)
  const r = race.player
  const start = r.position
  const left = { ...idle, steer: -1 }
  while (race.phase === 'ready') {
    assert.ok(!r.carry && !r.launched)
    race.tick(left)
  }
  while (race.time < 0.5) race.tick(left)
  assert.ok(!r.carry && !r.launched)
  while (race.time < 0.85) race.tick(left)
  assert.ok(r.pivoting && r.carry && r.yaw < -0.22)
  assert.equal(r.position, start)
  assert.equal(race.launch, undefined)
  assert.equal(r.launch, 0)
  race.tick(pedal)
  assert.ok(!r.carry && r.speed > 0)
})

test('Whistle varies. Only the first reaction counts, with a delay for jumping the gun', () => {
  const early = new Race(county, freshProfile(), 900)
  assert.notEqual(early.whistle, new Race(county, freshProfile(), 271).whistle)
  assert.ok(early.whistle >= 1.35 && early.whistle <= 2.53)
  const start = early.player.position
  while (early.time < 0.45) early.tick(pedal)
  assert.equal(early.launch, 'early')
  assert.equal(early.player.position, start)
  assert.equal(early.events.filter((e) => e.kind === 'early').length, 1)
  while (early.time < 0.7) early.tick(pedal)
  assert.ok(early.player.position > start)
  for (const [time, expected] of [
    [0.12, 'perfect'],
    [0.34, 'good'],
    [0.74, 'late'],
  ] as const) {
    const race = new Race(county, freshProfile(), 579)
    while (race.time < time) race.tick(time < 0.55 ? { ...idle, steer: 1 } : idle)
    race.tick(pedal)
    assert.ok(!race.player.carry && !race.events.some((e) => e.rider === 0 && e.kind === 'carry'))
    assert.equal(race.launch, expected)
    assert.ok(race.player.launched)
    assert.equal(race.holeshot, -1)
  }
})

test('Pedaling before the whistle drops the rider beside the bike for the same time whenever it happens', () => {
  const run = (from: number) => {
    const race = new Race(county, freshProfile(), 900)
    const r = race.player
    const { position, side, stamina, cans } = r
    let fell = -1,
      up = -1,
      clock = 0
    while (!r.launched) {
      race.tick(clock >= from ? pedal : idle)
      clock += STEP
      if (r.crash && fell < 0) fell = clock
      if (fell >= 0 && up < 0 && !r.crash) up = clock
      assert.ok(clock < 5)
      if (r.launched) break
      assert.equal(r.position, position)
      assert.equal(r.side, side)
    }
    assert.ok(!r.crash && !r.carrySlide && !r.staminaAtFall)
    assert.deepEqual([r.stamina, r.cans, r.launch], [stamina, cans, 0])
    assert.deepEqual(
      race.events
        .filter((e) => !e.rider && ['early', 'crash', 'perfect', 'good', 'late'].includes(e.kind))
        .map((e) => e.kind),
      ['early'],
    )
    // Then ride off normally, before the first bend.
    while (race.time < 2) race.tick(pedal)
    assert.ok(r.speed > 8 && !r.recovery && !r.carrySlide)
    return { fell, down: up - fell, start: clock - race.whistle }
  }
  const { whistle } = new Race(county, freshProfile(), 900)
  const soon = run(0.6),
    last = run(whistle - 0.05)
  assert.ok(Math.abs(soon.down - 0.95) < 0.02 && Math.abs(last.down - 0.95) < 0.02)
  // Never back in time for a clean start, even with a long wait to recover.
  assert.ok(soon.start > 0.55 && last.start > 0.85)
  // A second tap left over from the menu is not a false start.
  const race = new Race(county, freshProfile(), 900)
  while (race.phase === 'ready') race.tick(race.waiting < 0.2 ? pedal : idle)
  assert.equal(race.launch, undefined)
  assert.equal(race.player.crash, 0)
  race.tick(pedal)
  assert.equal(race.launch, 'perfect')
})

test('An overtaken rider who crossed the first gate earlier in the tick wins the holeshot once', () => {
  const race = start()
  const [a, b] = race.riders
  // B is slower and crosses first. A is farther ahead when the tick ends.
  Object.assign(a, { side: 2, position: county.holeshot - 0.1, speed: 26, launched: true })
  Object.assign(b, { side: -2, position: county.holeshot - 0.02, speed: 11, launched: true })
  race.tick(pedal)
  assert.ok(a.position > b.position)
  assert.equal(race.holeshot, 1)
  assert.equal(b.cash, HOLESHOT_PRIZE)
  assert.equal(a.cash, 0)
  for (let k = 0; k < 100; k++) race.tick(pedal)
  assert.equal(race.events.filter((e) => e.kind === 'holeshot').length, 1)
})

test('The finish is invalid without every ordered checkpoint, including both flyover branches', () => {
  const race = start()
  const r = race.player
  assert.ok(county.gates.includes(county.bridge))
  assert.ok(county.gates.includes(county.tunnel))
  r.launched = true
  for (const s of [county.tunnel, county.gates.at(-1)!, county.length]) {
    r.position = s - 0.01
    r.speed = 14
    race.tick(pedal)
  }
  assert.equal(r.lap, 0)
  assert.equal(r.nextGate, 0)
  assert.equal(r.finish, 0)
  assert.deepEqual(r.splits, [])
})

test('Each handup is shared, moves to the opposite side and cannot be stolen twice in one lap', () => {
  for (const kind of ['cash', 'drink', 'waffle', 'donut', 'bell'] as const) {
    const race = start()
    const item = race.items.find((v) => v.kind === kind)!
    const r = race.player
    Object.assign(r, { position: item.s, side: item.side, stamina: 0.18, launched: true })
    const side = item.side
    race.tick(pedal)
    assert.equal(item.side, side)
    assert.ok(item.taken)
    assert.ok(!available(item, r))
    assert.ok(r.reach && r.reachSide === Math.sign(side))
    assert.ok(race.events.some((e) => e.kind === kind && e.rider === 0))
    if (kind === 'cash') assert.equal(r.cash, 75)
    if (kind === 'drink') assert.equal(r.cans, 2)
    if (kind === 'waffle') {
      assert.equal(r.stamina, 1)
      assert.ok(r.staminaPickup && r.staminaPickup.from < 0.19 && !r.staminaPickup.age)
    } else assert.equal(r.staminaPickup, undefined)
    if (kind === 'donut') assert.ok(r.speed >= 4)
    if (kind === 'bell') {
      assert.equal(r.bell, 3.5)
      assert.equal(r.boost, 0)
    }
    item.cooldown = 0
    assert.ok(!available(item, r))
    r.lap++
    const fresh = race.items.find((v) => v.s === item.s)!
    assert.equal(fresh.side, -side)
    assert.ok(available(fresh, r))
    assert.ok(!available(item, race.riders[2]))
  }
})

test('A full rack leaves the Crossed Heart for a rival until a boost frees a slot', () => {
  const race = start()
  const r = race.player
  const drink = race.items.find((item) => item.kind === 'drink')!
  Object.assign(r, { cans: 5, position: drink.s - 0.33, side: drink.side, launched: true })
  race.tick(pedal)
  assert.equal(r.cans, 5)
  assert.equal(drink.cooldown, 0)
  assert.ok(available(drink, race.riders[1]))
  race.tick({ ...pedal, boost: true })
  assert.ok(r.boost > 0)
  assert.equal(r.cans, 5)
  assert.ok(drink.cooldown > 0)
})

test('All three selectable riders yield a unique pack of eight and keep upgrades on the human', () => {
  assert.deepEqual(
    playable.map((id) => roster[id].name),
    ['Trackstand', 'Jett', 'Bonk'],
  )
  const markers = ['#ffcf21', '#ff38a0', '#f87516']
  playable.forEach((avatar, i) => {
    const p = freshProfile()
    p.avatar = avatar
    p.levels[1] = 2
    const race = new Race(county, p, 33)
    assert.equal(race.kit(0), roster[avatar])
    assert.equal(race.name(0), 'You')
    assert.equal(race.markerColor, markers[i])
    assert.equal(race.riders.length, 8)
    assert.equal(new Set(race.riders.map((r) => r.avatar)).size, 8)
    assert.equal(race.levels[1], 2)
  })
})

test('Chase handups are on the opposite rail, refuse leaders, refill and work for riders a lap down', () => {
  for (const [catcher, late] of [
    [0, 4],
    [2, 0],
  ]) {
    const race = start()
    const chasers = race.items.filter((v) => v.chase)
    assert.deepEqual(
      chasers.map((v) => v.kind),
      ['drink', 'donut', 'waffle'],
    )
    for (const chase of chasers) {
      const before = race.items.filter((v) => !v.chase && v.s < chase.s).at(-1)!
      assert.equal(Math.sign(chase.side), -Math.sign(before.side))
      assert.ok(Math.abs(Math.abs(chase.side) + 1.65 - county.width(chase.s)) < 0.001)
      assert.ok(chase.s - before.s > 11)
    }
    const can = chasers[0],
      lead = race.riders[1],
      first = race.riders[catcher],
      second = race.riders[late]
    Object.assign(lead, { launched: true, position: can.s, side: can.side })
    race.tick(pedal)
    assert.equal(lead.cans, 1)
    assert.equal(can.taken, 0)
    lead.position += 18
    Object.assign(first, { position: can.s, side: can.side, launched: true, stamina: 0.22 })
    race.tick(pedal)
    assert.equal(first.cans, 2)
    assert.equal(first.heldItem, can)
    assert.ok(first.staminaPickup)
    assert.equal(first.stamina, first.staminaPickup.from + 0.34)
    assert.ok(!available(can, second))
    for (let i = 0; i < 70; i++) race.tick(pedal)
    assert.ok(available(can, second))
    assert.ok(!available(can, first))
    lead.position += county.length
    lead.lap = 1
    Object.assign(second, { position: can.s, side: can.side, launched: true })
    race.tick(pedal)
    assert.equal(second.cans, 2)
    assert.equal(second.heldItem, can)
  }
})

test('Final straight reacts to an AI sprint, builds for a bunch and resets for the human', () => {
  const race = start(),
    [p, a, b] = race.riders
  const line = county.length * LAPS
  const move = (r: typeof p, left: number) =>
    Object.assign(r, { position: line - left, lap: LAPS - 1, speed: 17, launched: true })
  move(a, 61)
  assert.equal(finishCrowd(race), 0)
  move(a, 42)
  const roll = finishCrowd(race)
  a.sprint = true
  const solo = finishCrowd(race)
  assert.ok(solo > roll)
  move(b, 44).boost = 1.1
  assert.ok(finishCrowd(race) > solo)
  race.time = 70
  a.finish = b.finish = race.time
  assert.equal(finishCrowd(race), 1)
  race.time += 4
  assert.equal(finishCrowd(race), 0)
  move(p, 7).sprint = true
  assert.ok(finishCrowd(race) > solo)
  for (const r of race.riders) move(r, 3).sprint = true
  assert.equal(finishCrowd(race), 1)
})

function run(seed: number, round: number, attack: boolean) {
  const race = start(seed, round)
  // Retain the original handling comparison on the same physical course.
  race.weather = weatherCycle[round % 3]
  const r = race.player
  const keys = { ...pedal }
  let seen = new Set<string>()
  let enteredCoast = false
  for (let frame = 0; frame < 125 / STEP && race.phase !== 'done'; frame++) {
    const s = county.local(r.position)
    keys.brake = attack && brakeForBoards(race)
    keys.pedal = race.time >= 0.14
    keys.carry = county.stairs(s, r.side)
    keys.sprint = attack && r.speed > 4
    keys.action = attack && tapForBoard(race)
    keys.boost = attack && s > 55 && s < 65 && !r.boost
    keys.steer = steer(race, attack ? 0.95 * Math.sign(county.curvature(s + 6, 6)) : 0)
    race.tick(keys)
    if (race.phase === 'coast') enteredCoast = true
    if (frame % 36 === 0)
      for (const bike of race.riders) {
        assert.ok(Number.isFinite(bike.position + bike.speed + bike.side + bike.stamina))
        assert.ok(bike.speed >= 0 && bike.stamina >= 0 && bike.stamina <= 1)
        assert.ok(Math.abs(bike.side) <= county.width(bike.position) + 0.02)
      }
    seen.add(r.surface)
  }
  assert.ok(enteredCoast)
  assert.equal(race.phase, 'done')
  assert.equal(race.weather, weatherCycle[round % 3])
  assert.equal(race.results.length, 8)
  assert.equal(new Set(race.results).size, 8)
  assert.equal(race.results.indexOf(0) + 1, race.place)
  assert.equal(race.events.filter((e) => e.kind === 'finish').length, 1)
  assert.ok(race.holeshot >= 0)
  assert.equal(seen.size, 6)
  let previous = 0
  for (const id of race.results) {
    const rider = race.riders[id]
    assert.ok(rider.finish >= previous)
    assert.ok(rider.finish > 40 && rider.finish < 125)
    assert.equal(rider.lap, LAPS)
    assert.equal(rider.splits.length, LAPS)
    const bells = race.events.filter((e) => e.rider === id && e.kind === 'last')
    assert.deepEqual(
      bells.map((e) => e.value),
      [rider.splits[LAPS - 2]],
      'one bell per rider at the penultimate split',
    )
    assert.ok(rider.splits.every((t) => t > 10 && t < 45))
    assert.ok(Math.abs(rider.finish - rider.splits.reduce((a, b) => a + b, 0)) < 1e-8)
    previous = rider.finish
  }
  assert.ok(r.position > county.length * LAPS + 4)
  const time = race.time
  race.tick(pedal)
  assert.equal(race.time, time)
  return race
}

test('Three weather conditions on Cowbell County, every AI finishes all laps. Line choice and hops beat coasting', () => {
  const easy = run(768, 0, false)
  const fast = run(768, 0, true)
  assert.ok(easy.player.finish - fast.player.finish > 4)
  assert.ok(fast.place < easy.place)
  assert.equal(fast.player.cleanHops, 6)
  for (const round of [1, 2, 11]) run(801 + round, round, true)
  const repeat = run(768, 0, true)
  assert.deepEqual(repeat.results, fast.results)
  assert.equal(repeat.player.finish, fast.player.finish)
})
// Two matching grids use the same starts and controls. The only difference
// is whether the rider makes a line change for a marked chase handup.
test('A late starter can recover time and places by taking the chase line', () => {
  function rideLine(seed: number, line: boolean) {
    const race = start(seed)
    const player = race.player
    const keys = neutral()
    let grabs = 0
    while (!player.finish && race.time < 125) {
      const s = county.local(player.position)
      keys.pedal = race.time > 13
      // Both take the reliable route through the bog and remount at its exit.
      // Allow a full stock lift on the approach to either staircase.
      keys.carry = county.inBog(s) || (player.side < 0 && !!county.runUpAt(s, 7))
      keys.sprint = player.speed > 6
      keys.boost = s > 84 && s < 94 && !player.boost && player.cans > 0
      keys.steer = steer(race)
      if (line) {
        const offer = race.items.find(
          (item) => item.chase && item.s > s && item.s < s + 20 && available(item, player),
        )
        if (offer) keys.steer = steer(race, offer.side * 0.82)
      }
      race.tick(keys)
      for (const e of race.events) if (!e.rider && player.heldItem?.chase && e.kind === player.heldItem.kind) grabs++
      race.events.length = 0
    }
    assert.ok(player.finish)
    return { time: player.finish, place: race.place, grabs }
  }
  let seconds = 0,
    places = 0,
    grabs = 0
  // A crash now empties the rider's sprint reserve. Average across more
  // grids so one collision in traffic doesn't decide the places check.
  const races = 64
  for (let i = 0; i < races; i++) {
    const seed = 413 + i * 5900
    const middle = rideLine(seed, false),
      chase = rideLine(seed, true)
    seconds += middle.time - chase.time
    places += middle.place - chase.place
    grabs += chase.grabs - middle.grabs
  }
  assert.ok(grabs / races > 3)
  assert.ok(seconds / races > 1)
  assert.ok(places / races > 0.5)
})
