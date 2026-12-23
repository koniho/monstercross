import { clamp, smooth } from './math.ts'
import type { Race } from './race.ts'

// A fixed source at the start/finish tape. A nearby switchback can hear
// the bell even if there is half a lap left to ride.
export function lineBellGain({ course, player }: Race) {
  const line = course.frame(0)
  const here = course.frame(player.position, player.side)
  const dx = here.x - line.x,
    dz = here.z - line.z
  const across = clamp(dz * Math.cos(line.yaw) - dx * Math.sin(line.yaw), -line.width, line.width)
  const distance = Math.hypot(
    dx + across * Math.sin(line.yaw),
    here.y + player.jump - line.y,
    dz - across * Math.cos(line.yaw),
  )
  const falloff = Math.max(0, distance - 3) / 14
  return 0.04 + 0.96 / (1 + falloff ** 2)
}

// The loudest bank runs the length of the steps. Use the physical
// staircase in both directions, never the flyovers or the finish mix.
export function bowlCrowd({ course, player, phase }: Race) {
  if (!course.bowl || phase !== 'running') return 0
  const { foot, crest } = course.hillSteps[0]
  const s = course.local(player.position)
  const at = (s - crest) * (course.reverse ? -1 : 1)
  const climb = at + Math.abs(crest - foot)
  return smooth((climb + 18) / 21) * (0.76 + 0.24 * smooth((climb - 3) / 16)) * (1 - smooth((at - 4) / 34))
}

// Count the whole field on the finishing straight. One bounded response
// keeps a bunch sprint from firing eight overlapping crowd recordings.
export function finishCrowd(race: Race) {
  if (race.course.practice || race.phase === 'ready' || race.phase === 'done') return 0
  const line = race.course.length * race.course.laps
  let intensity = 0,
    sprinters = 0
  for (const r of race.riders) {
    if (r.finish) {
      intensity = Math.max(intensity, 1 - smooth((race.time - r.finish) / 1.65))
      continue
    }
    const left = line - r.position
    if (r.lap !== race.course.laps - 1 || left > 58 || r.crash || r.speed < 4) continue
    const sprint = r.sprint || r.boost > 0 || r.throwBike > 0
    if (sprint) sprinters++
    const closeness = smooth(1 - left / 58)
    intensity = Math.max(intensity, 0.12 + 0.44 * closeness + (sprint ? 0.34 : 0) + (r.id ? 0 : 0.08))
  }
  return clamp(intensity + Math.max(0, sprinters - 1) * 0.063, 0, 1)
}

// Use distance along the course, so riders under the flyover don't set
// off spectators on the deck. Build anticipation and linger in their wake.
export function crowdAt(race: Race, s: number, finish = finishCrowd(race)) {
  const grid = 1 - smooth((Math.abs(race.course.gap(s, 0)) - 10) / 26)
  let excitement = grid * (race.phase === 'ready' ? 0.53 : finish)
  if (race.phase !== 'ready') {
    for (const r of race.riders) {
      if (r.finish) continue
      const passed = race.course.gap(r.position, s)
      const distance = Math.abs(passed)
      const range = passed < 0 ? 16 : 22
      if (distance > range) continue
      const charge = r.id === 0 ? 1 : r.sprint || r.boost ? 0.78 : 0.62
      excitement = Math.max(excitement, charge * (1 - smooth((distance - 2) / (range - 2))))
    }
  }
  return 0.18 + 0.82 * excitement
}
