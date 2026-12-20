// A separate stress test, excluded from the design score. This driver reacts
// at 5 Hz, approximates turns with a thumb stick, and deliberately misses
// the first hop. It can see the centre of the track but ignores bonuses.
import { strict as assert } from 'node:assert'
import { boardGap } from '../src/game/barriers.ts'
import { Course } from '../src/game/course.ts'
import { Race } from '../src/game/race.ts'
import { releaseWindow, unsafeCarry } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { neutral, STEP, hopNow, packedSandGrip, sandContact, barContact, carryTime } from '../src/game/rider.ts'
import { TouchControls } from '../src/touch.ts'
import { raceTimeLimit, steer, brakeForBoards, brakeForDescent } from '../tests/steering.ts'
import { stages } from '../src/game/stages.ts'

const seeds = [2147, 5891, 99]
const reaction = Math.round(0.2 / STEP)
const tap = Math.round(0.1 / STEP)

function simulate(course: Course, seed: number) {
  const profile = freshProfile()
  profile.round = course.stage
  const race = new Race(course, profile, seed)
  const touch = new TouchControls()
  const r = race.player
  let sprinting = false,
    lastBoard = 0,
    release = -1,
    brakeUntil = -1,
    near = 0,
    samples = 0,
    pinned = 0,
    maxPin = 0
  let hitTick = -1,
    soundTick = -1,
    contactDelay = 0
  for (let k = 0; k < (raceTimeLimit(course) + 10) / STEP && !r.finish; k++) {
    if (k === release) touch.releaseHop()
    if (race.time > 0.35 && k % reaction === 0) {
      const s = course.local(r.position)
      const aim = course.runUpAt(s, 10, 5) ? 1.25 : 0
      const turn = steer(race, aim)
      const dx = (Math.sign(turn) * Math.round(Math.sqrt(Math.abs(turn)) * 8)) / 8
      touch.drag(dx, -1)
      // Dab the separate Brake button on approach. The thumb stays up.
      if ((lastBoard || r.lap) && (brakeForBoards(race) || brakeForDescent(race)))
        brakeUntil = k + Math.round(0.067 / STEP)
      const bog = course.bogAt(s, 2)
      // Leave a thumb correction plus the full lifting time before the first riser.
      const lead = Math.max(4.5, r.speed * (carryTime(r) + reaction * STEP))
      touch.carry =
        (course.shoulderZone(s, r.side, lead) && !r.mountQueued && !releaseWindow(course, r)) ||
        (!!bog && s < bog.end - 1)
      if (touch.carry && unsafeCarry(race, r)) {
        touch.carry = false
        brakeUntil = k + reaction
      }
      const board = course.nextBoard(s, r.passedBoard)
      const serial = course.boards.length * r.lap + course.boards.indexOf(board)
      // Hold the sprint button through loose sand, letting go in time
      // to tap for the planks. Deliberately hit the first at speed.
      const sprint =
        !touch.carry &&
        course.surface(s) === 'sand' &&
        r.sandGrip < packedSandGrip &&
        (serial === 0 || board - s > 12)
      if (sprint !== sprinting) {
        if (sprint) touch.pressHop(false)
        else touch.releaseHop()
        sprinting = sprint
      }
      if (serial > lastBoard && hopNow(r, boardGap(course, r, board))) {
        touch.pressHop(false)
        release = k + tap
        lastBoard = serial
      }
      if (race.time >= 2) {
        samples++
        if (race.riders.some((a) => a.id && !a.finish && Math.abs(a.position - r.position) <= 12)) near++
      }
    }
    touch.brakeHeld = k < brakeUntil
    const input = neutral()
    touch.apply(input, STEP)
    const start = race.events.length
    race.tick(input)
    // Falls have a timed ground contact. Pack and handup events
    // can arrive between a board strike and the sound of the landing.
    for (let i = start; i < race.events.length; i++) {
      const event = race.events[i]
      if (event.rider) continue
      if (event.kind === 'plank' && hitTick === -1) {
        hitTick = k
        contactDelay = r.overBars ? barContact(r.overBars) : r.sandFallTime ? sandContact : 0
      }
      if (event.kind === 'crash' && hitTick >= 0 && soundTick < 0) soundTick = k
    }
    pinned = r.blocked ? pinned + 1 : 0
    maxPin = Math.max(maxPin, pinned)
  }
  const events = race.events.filter((e) => !e.rider)
  // A slow approach causes a stumble. Check the actual first contact
  // instead of counting an unrelated fall later in the race.
  const first = events.findIndex((e) => e.kind === 'plank')
  assert.ok(first >= 0, `Missed plank had no impact on stage ${course.stage}, seed ${seed}`)
  const collision = events[first].value > 11 ? 'crash' : 'bump'
  if (contactDelay) {
    assert.equal(collision, 'crash')
    assert.ok(Math.abs(soundTick - hitTick - contactDelay / STEP) <= 1, 'Expected the thud at ground contact')
  } else assert.equal(events[first + 1]?.kind, collision)
  return {
    collision,
    finish: r.finish,
    place: race.place,
    hops: r.cleanHops,
    crashes: events.filter((e) => e.kind === 'crash').length,
    rails: events.filter((e) => e.kind === 'rail').length,
    near: near / samples,
    pinned: maxPin * STEP,
  }
}

console.log(
  'Course / direction    Seconds   Place   Clean hops   Crashes   Tape hits   Longest rub   Rival within 12m',
)
for (const [stage, info] of stages.entries())
  for (const reverse of [false, true]) {
    const course = new Course(false, stage, reverse)
    const label = info.name + (reverse ? ' R' : ' F')
    const runs = seeds.map((seed) => simulate(course, seed))
    const summary = (measure: (r: (typeof runs)[number]) => number, digits = 0) => {
      const values = runs.map(measure)
      const lo = Math.min(...values).toFixed(digits),
        hi = Math.max(...values).toFixed(digits)
      return lo === hi ? lo : lo + '–' + hi
    }
    console.log(
      label.padEnd(20),
      summary((r) => r.finish, 1).padEnd(10),
      summary((r) => r.place).padEnd(7),
      summary((r) => r.hops).padEnd(12),
      summary((r) => r.crashes).padEnd(9),
      summary((r) => r.rails).padEnd(11),
      summary((r) => r.pinned, 2).padEnd(13),
      summary((r) => 100 * r.near) + '%',
    )
    assert.ok(
      runs.some((r) => r.collision === 'crash'),
      label + ' needs a full-speed crash trial',
    )
    for (const [i, r] of runs.entries()) {
      const message = label + ' seed ' + seeds[i] + ' ' + JSON.stringify(r)
      assert.ok(r.finish > 0 && r.finish < raceTimeLimit(course), message)
      assert.ok(r.hops >= 4, message)
      assert.ok(r.pinned < 1.5, message)
    }
  }
