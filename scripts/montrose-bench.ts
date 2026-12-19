import { Course } from '../src/game/course.ts'
import { ride } from '../src/game/physics.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral, STEP } from '../src/game/rider.ts'
import { steer } from '../tests/steering.ts'

// All three choices start mounted, two metres before the sand. Time the
// full-width exit stripe, then include six metres of the firm runout so
// the clock doesn't stop partway through swinging a leg over the saddle.
export function timeBeach(course: Course, speed: number, mode: 'ride' | 'run' | 'loose', profile = freshProfile()) {
  const { start, end } = course.beach!
  const race = new Race(course, profile, 335)
  const r = race.player
  // Three previous riders followed this test line. It is absent in fresh sand.
  const side = course.reverse ? -1.9 : 1.9
  if (mode === 'ride') for (let i = 0; i < 3; i++) race.mud.roll(start, side, end, side)
  Object.assign(r, { position: start - 2, speed, side, launched: true })
  let entry = 0,
    middle = 0,
    exit = 0
  const keys = { ...neutral(), pedal: true }
  while (r.position < end + 6 && race.time < 25) {
    const before = r.position
    keys.carry = mode === 'run' && before >= start && before < end
    keys.steer = steer(race, side)
    ride(race, r, keys)
    race.time += STEP
    if (before < start && r.position >= start) entry = r.speed
    if (!middle && r.position >= (start + end) / 2) middle = r.speed
    if (before < end && r.position >= end) exit = race.time
  }
  if (!exit || r.position < end + 6 || r.onFoot || r.carry) throw Error('Did not clear the beach on wheels')
  const events = race.events.map((cue) => cue.kind)
  return { entry, middle, exit, total: race.time, events }
}

if (import.meta.main) {
  for (const reverse of [false, true]) {
    const course = new Course(false, 6, reverse)
    for (const speed of [16, 6]) {
      for (const mode of ['ride', 'run', 'loose'] as const) {
        const { entry, middle, exit, total } = timeBeach(course, speed, mode)
        console.log(
          reverse ? 'Reverse' : 'Forward',
          mode.padEnd(5),
          speed + ' m/s approach',
          entry.toFixed(1) + ' m/s entry',
          middle.toFixed(1) + ' m/s at midpoint',
          exit.toFixed(2) + ' s to stripe',
          total.toFixed(2) + ' s through runout',
        )
      }
    }
  }
}
