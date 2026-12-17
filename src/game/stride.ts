import { bikeRoll, bikeSlope, treads, type Course, type Frame } from './course.ts'
import { clamp, smooth } from './math.ts'
import { fieldPlank } from './field.ts'
import { STEP, type Rider } from './rider.ts'

// A stance is measured on the course in metres. The ball of the foot
// stays here as the hips travel past it, including through a turn.
export const reach = 0.74
export const trackWidth = 0.22
export const stance = 1.56

export function foothold(course: Course, r: Rider, f: Frame, side: number, ahead: number) {
  const yaw = f.yaw + r.yaw
  const dx = Math.cos(yaw),
    dz = Math.sin(yaw)
  let x = f.x + dx * ahead - dz * side * trackWidth
  let z = f.z + dz * ahead + dx * side * trackWidth
  // Stay on this route at crossovers. Project from behind so the trailing
  // shoe also finds the correct surface on a bank.
  const p = course.project(r.position - 1.8, x, z)
  const run = course.flightAt(p.position, p.side)
  if (run) {
    const { count, step, cap } = treads(run)
    const s = course.local(p.position)
    const front = run.foot + step * Math.min(count - 1, Math.floor((s - run.foot) / step))
    // Land clear of both the riser and the nosing.
    const at = front + step * clamp((s - front) / step, 0.43, 0.79)
    const tread = course.frame(at, p.side)
    x = tread.x
    z = tread.z
    const y = course.height(front + step) + cap
    return { x, y, z, yaw, tilt: 0, roll: 0 }
  }
  const road = course.frame(p.position, p.side)
  const tilt = Math.atan(bikeSlope(road, yaw - road.yaw))
  return { x, y: road.y, z, yaw, tilt, roll: bikeRoll(road, yaw - road.yaw) }
}

export interface Stride {
  side: number
  distance: number
  length: number
  plant: ReturnType<typeof foothold>
}

export function stepRunner(course: Course, r: Rider, before: Frame) {
  if (!r.onFoot || r.crash || r.jump || r.speed < 0.5) {
    r.stride = undefined
    return false
  }
  const f = course.frame(r.position, r.side)
  if (!r.carry) {
    // The last push launches both boots with the bike during the vault.
    if (r.stride) {
      const { plant } = r.stride
      plant.x += f.x - before.x
      plant.y += f.y - before.y
      plant.z += f.z - before.z
    }
    return false
  }
  if (r.onFoot < 1) return false

  const previous = r.stride
  let distance = 0
  if (previous) {
    previous.distance += Math.hypot(f.x - before.x, f.z - before.z)
    if (previous.distance < previous.length) return false
    distance = previous.distance - previous.length
  }
  const side = previous ? -previous.side : r.id % 2 ? -1 : 1
  plantStep(course, r, f, side, distance)
  return r.speed > 2
}

function plantStep(course: Course, r: Rider, f: Frame, side: number, distance: number) {
  // Adjust the final strides at footfall so the last toe is planted
  // just behind the hips at takeoff. Never slide an existing footprint.
  let length = Math.max(2.25 + 0.03 * r.speed, r.speed / 5.25)
  const approach = hurdleApproach(course, r, f)
  if (approach) {
    const toPlant = approach.distance - approach.runUp + distance - 1.25
    const steps = Math.round(toPlant / length)
    if (steps > 0) length = clamp(toPlant / steps, Math.max(stance + 0.24, 0.76 * length), 1.28 * length)
  }
  r.stride = {
    side,
    distance,
    length,
    plant: foothold(course, r, f, side, reach - distance),
  }
}

export interface Hurdle {
  duration: number
  lead: number
  push?: Stride
  boostKick: number
}

// A runner aims to be over the board at the top of the bound. Measure
// from the hips along the incoming velocity, including on diagonal lines.
// The tyre contact point is too early for a bike on the shoulder.
function hurdleApproach(course: Course, r: Rider, f: Frame) {
  const passedBoard = r.boardHit ? 0 : r.passedBoard
  const across = r.slip + r.slide
  const forward = Math.cos(r.yaw) * r.speed
  const sideways = Math.sin(r.yaw) * r.speed + across
  const yaw = across ? Math.atan2(sideways, forward) : r.yaw
  const board = course.field
    ? fieldPlank({ position: r.position, side: r.side, yaw, passedBoard })?.x
    : course.nextBoard(r.position, passedBoard)
  if (board === undefined || Math.abs(board - course.local(r.position)) > 14) return
  const face = course.frame(board)
  const gap = (face.x - f.x) * Math.cos(face.yaw) + (face.z - f.z) * Math.sin(face.yaw)
  const distance = gap / Math.cos(f.yaw + yaw - face.yaw)
  if (!(distance > 0 && distance < 14)) return
  const speed = Math.hypot(forward, sideways)
  // Leave a running step between close planks even on a hot dismount.
  // A slower approach gets more time to bring the trailing foot over.
  const span = clamp(0.47 * speed, 3.8, 6.6)
  const duration = speed ? Math.min(0.58, span / speed) : 0.58
  return { board, gap, distance, duration, runUp: (speed * duration) / 2 }
}

export function startHurdle(course: Course, r: Rider, f: Frame) {
  if (r.jump || r.pivoting) return false
  const target = hurdleApproach(course, r, f)
  // Tip the front tyre up before it meets the near edge, especially on
  // diagonal lines where the bike is closer to the rail than the runner.
  r.hurdlePrep = target ? smooth((3.7 - Math.abs(target.gap)) / 1.75) : 0
  if (!target || target.distance > target.runUp || r.speed < 0.5) return false
  const { board, duration } = target

  const push = r.stride
  const lead = push ? -push.side : r.id % 2 ? -1 : 1
  r.hurdle = { duration, lead, push, boostKick: 0 }
  r.stride = undefined
  r.passedBoard = board
  r.boardHit = false
  r.jump = 0.01
  return true
}

// Shorter and lower than a bunny hop. Both feet and the bike follow
// this same arc. Touch down on the leading foot with one impact cue.
export function advanceHurdle(course: Course, r: Rider) {
  const h = r.hurdle
  if (!h) return false
  r.airTime += STEP
  const t = Math.min(1, r.airTime / h.duration)
  // Finish lifting the bike even if the player dismounts at the plank.
  r.onFoot = Math.max(r.onFoot, Math.min(1, 3.2 * t))
  const height = 1.05
  r.jump = 4 * height * t * (1 - t)
  r.jumpVelocity = (4 * height * (1 - 2 * t)) / h.duration
  if (t < 1) return false

  r.landing = 0.19
  r.airTime = r.jumpVelocity = 0
  r.speed += h.boostKick
  r.hurdle = undefined
  r.hurdlePrep = 0
  plantStep(course, r, course.frame(r.position, r.side), h.lead, 0)
  return true
}
