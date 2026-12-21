import {
  axleHeight as axle,
  barAngle,
  boardLift,
  frontAxle,
  rearAxle,
  knobDepth,
  knobRadius,
  steerPivot,
} from '../game/barriers.ts'
import { clamp, mix, smooth, TAU } from '../game/math.ts'
import { part, roster } from '../game/profile.ts'
import { crankAngle, fallPose, type Rider } from '../game/rider.ts'
import { Batch, type XYZ } from './batch.ts'
import type { Course } from '../game/course.ts'
import { bunnyPose } from './hop.ts'
import { runningPose } from './running.ts'
import { carrySlidePose, slideFoot, slideHand, slideTorso } from './slide.ts'
import { braceHand, kickFoot, tumbleHeight, tumblePose } from './tumble.ts'
import type { DescentPose } from './descent.ts'
import type { StopPose } from './stop.ts'
import { victoryArm, victoryHand, type FinishPose } from './finish.ts'
import { face, jacket, sleeve, trousers } from './courier.ts'
import { crossedHeart, provision } from './handups.ts'

const ink = '#101627',
  rubber = '#15192b',
  metallic = '#9eaab4',
  white = '#fffcdf'
const sides = [-1, 1]

const half = Math.PI * 0.5
export { crankPerWheel } from '../game/rider.ts'
export type Kit = (typeof roster)[number]
const stock = Array<number>(part.drink).fill(0)
const point = (a: XYZ, b: XYZ, t: number): XYZ => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

function wheel(b: Batch, color: string, spin: number, mud: number, levels: number[], detail: boolean) {
  const wheels = levels[part.wheels]
  const width = 1.25 + wheels * 0.091
  const sidewall = mud > 0.46 ? '#4c312c' : rubber
  b.push(0, 0, 0, 0, 0, -spin)
  b.part('tire', sidewall, 0, 0, 0, 1, 1, width)
  if (!b.compact) b.part('rim', ink, 0, 0, 0, 0.358, 0.358, 1.65)
  b.part('rim', wheels >= 3 ? '#ffe17f' : color, 0, 0, 0, 0.394, 0.394, 2.35)
  // Keep the hub and chunky tread at every distance. Four crossed spokes
  // take the place of the individual wires and brake discs on small wheels.
  b.part('disc', b.compact ? metallic : ink, 0, 0, 0, 0.076, 0.34, 0.076, half)
  if (b.compact) {
    for (let i = 0; i < 4; ++i) b.box('#343944', 0, 0, 0, 0.77, 0.031, 0.03, 0, 0, (i * Math.PI) / 4)
  } else {
    b.part('disc', metallic, 0, 0, -0.135, 0.164, 0.028, 0.164, half)
    b.part('disc', ink, 0, 0, -0.155, 0.114, 0.012, 0.114, half)
  }
  const count = detail ? 32 : 14
  for (let i = 0; i < count; ++i) {
    const angle = (i * TAU) / count,
      x = Math.cos(angle),
      y = Math.sin(angle)
    const tooth = mud > 0.14 && ((i * 7) % count) / count < mud ? '#784331' : i % 4 === 0 ? '#262b39' : '#191d30'
    b.box(
      tooth,
      x * knobRadius,
      y * knobRadius,
      0,
      knobDepth,
      detail ? 0.083 : 0.16,
      0.177 * width,
      (i % 2 ? 1 : -1) * 0.33,
      0,
      angle,
    )
    if (b.compact) continue
    if (detail) {
      for (const sign of sides) {
        b.box(tooth, x * 0.565, y * 0.565, sign * 0.12 * width, 0.075, 0.073, 0.081 * width, 0, -sign * 0.75, angle)
        if (i % 2 === 0)
          b.part('tube', i % 8 === 0 ? color : metallic, x * 0.397, y * 0.397, sign * 0.14, 0.02, 0.033, 0.02, half)
        if (i % 16 < 5)
          b.box(
            i % 16 === 0 ? white : color,
            x * 0.51,
            y * 0.51,
            sign * 0.149 * width,
            0.053,
            0.075,
            0.009,
            0,
            0,
            angle,
          )
      }
    }
    if (i % 2 === 0) {
      const sign = i % 4 ? 1 : -1
      if (detail) {
        b.beam(wheels >= 2 ? metallic : ink, [x * 0.36, y * 0.36, 0], [-y * 0.055, x * 0.055, sign * 0.105], 0.008)
        b.beam(ink, [x * 0.36, y * 0.36, 0], [y * 0.055, -x * 0.055, -sign * 0.105], 0.007)
        b.part('tube', ink, x * 0.14, y * 0.14, -0.156, 0.015, 0.018, 0.015, half)
      } else b.beam('#343944', [0, 0, 0], [x * 0.355, y * 0.355, 0], 0.015)
    }
  }
  b.pop()
}

function cockpit(b: Batch, color: string, trim: string, wheels: number, detail: boolean) {
  // The tops run out to the hoods. Each taped hook flares further outward
  // below the brake lever so the lower grip clears the rider's wrist.
  b.beam(ink, [0.6, 1.73, 0], [0.82, 1.81, 0], 0.067)
  b.beam(ink, [0.82, 1.81, -0.41], [0.82, 1.81, 0.41], 0.052)
  const tape = wheels >= 2 ? color : color === roster[0].color ? '#ea3266' : '#24273a'
  for (const side of sides) {
    const path: XYZ[] = [
      [0.82, 1.81, side * 0.21],
      [0.82, 1.81, side * 0.405],
      [0.88, 1.8, side * 0.45],
      [1.06, 1.805, side * 0.47],
      [1.17, 1.72, side * 0.5],
      [1.185, 1.59, side * 0.53],
      [1.11, 1.49, side * 0.56],
      [0.985, 1.46, side * 0.58],
      [0.795, 1.45, side * 0.61],
    ]
    for (let i = 1; i < path.length; i++) {
      b.beam(tape, path[i - 1], path[i], 0.057)
      if (!b.compact) b.ball(tape, ...path[i], 0.057)
    }
    // Project the hood past the bend before dropping the blade. Its
    // forward bow leaves room for fingers between the lever and tape.
    const pivot: XYZ = [1.236, 1.85, side * 0.485]
    const bow: XYZ = [1.359, 1.685, side * 0.52]
    const tip: XYZ = [1.327, 1.504, side * 0.556]
    b.beam(ink, path[3], pivot, 0.065)
    b.beam(ink, pivot, [1.219, 1.957, side * 0.477], 0.063, 'taper')
    b.beam(metallic, pivot, bow, 0.029)
    b.beam(metallic, bow, tip, 0.027)
    if (b.compact) {
      b.ball(trim, ...path[8], 0.074)
      continue
    }
    b.ball(ink, ...pivot, 0.066)
    b.ball(metallic, ...bow, 0.029)
    b.ball(metallic, ...tip, 0.031)
    b.ball(trim, ...path[8], 0.05)
    if (detail) {
      b.ball(metallic, pivot[0], pivot[1], pivot[2] + side * 0.058, 0.021)
      b.beam(color, path[0], [0.82, 1.81, side * 0.25], 0.059)
      b.beam(ink, [0.94, 1.8, side * 0.42], [0.82, 1.42, side * 0.29], 0.012)
      b.beam(ink, [0.82, 1.42, side * 0.29], [0.6, 1.36, 0], 0.012)
    }
  }
}

export function bike(
  b: Batch,
  kit: Kit,
  spin = 0,
  crank = 0,
  steer = 0,
  mud = 0,
  levels = stock,
  detail = false,
  seat = 0,
  hasDrink = true,
  pedalTilt = 0,
) {
  const { color: c, trim } = kit
  const rear: XYZ = [rearAxle, axle, 0],
    bb: XYZ = [-0.155, 0.61, 0],
    join: XYZ = [-0.426, 1.355, 0]
  const head: XYZ = [0.63, 1.665, 0],
    crown: XYZ = [0.708, 1.415, 0]
  b.push(...rear)
  wheel(b, c, spin, mud, levels, detail)
  b.pop()

  // Sloping top tube, oversized down tube, head set and twin stays.
  b.beam(c, join, head, 0.069)
  b.beam(c, bb, crown, 0.093)
  b.beam(c, bb, join, 0.075)
  b.beam(c, crown, head, 0.112)
  b.beam(ink, head, [0.59, 1.79, 0], 0.077)
  b.beam(ink, join, [-0.56 - seat * 0.3, 1.727 + seat, 0], 0.047)
  b.ball(ink, -0.56 - seat * 0.3, 1.72 + seat, 0, 0.297, 0.067, 0.15)
  b.ball(trim, -0.523 - seat * 0.3, 1.69 + seat, 0, 0.276, 0.039, 0.146)
  b.beam(trim, point(bb, crown, 0.57), point(bb, crown, 0.82), 0.095)
  b.beam(ink, point(bb, crown, 0.45), point(bb, crown, 0.5), 0.096)
  b.beam(ink, point(join, head, 0.67), point(join, head, 0.74), 0.071)
  for (const side of sides) {
    const drop: XYZ = [-0.95, axle, 0.21 * side]
    b.beam(c, bb, drop, 0.047)
    b.beam(c, join, drop, 0.038)
    b.ball(ink, ...drop, 0.062)
  }
  b.push(steerPivot, 0, 0, 0, -steer * barAngle)
  b.push(-steerPivot, 0, 0)
  b.push(frontAxle, axle, 0)
  wheel(b, c, spin, mud, levels, detail)
  b.pop()
  for (const side of sides) {
    const fork: XYZ = [frontAxle, axle, 0.236 * side]
    const shoulder: XYZ = [0.742, 1.335, 0.205 * side]
    b.beam(c, crown, shoulder, 0.073)
    b.beam(c, shoulder, fork, 0.071, 'taper')
    b.beam(ink, point(shoulder, fork, 0.18), point(shoulder, fork, 0.32), 0.072)
    b.ball(ink, ...fork, 0.069)
  }
  cockpit(b, c, trim, levels[part.wheels], detail)
  b.pop()
  b.pop()
  const alloy = levels[part.drivetrain] >= 2 ? '#ffbe3e' : metallic
  const size = 0.165 + levels[part.drivetrain] * 0.009
  b.part('disc', ink, bb[0], bb[1], 0.19, size, 0.04, size, half)
  b.part('rim', alloy, bb[0], bb[1], 0.21, size, size, 0.2)
  for (let i = 0; i < (detail ? 6 : 1); i++) {
    const radius = 0.149 - i * 0.016
    b.part('disc', i % 2 ? ink : metallic, rear[0], axle, 0.13 + i * 0.016, radius, 0.018, radius, half)
  }
  b.beam(ink, [-0.95, axle + 0.105, 0.21], [-0.155, 0.61 + size, 0.21], 0.018)
  b.beam(ink, [-0.94, 0.43, 0.21], [-0.155, 0.61 - size, 0.21], 0.018)
  b.beam(ink, [-0.95, axle, 0.21], [-0.94, 0.43, 0.21], 0.036)
  for (const side of sides) {
    const foot = pedal(crank, side)
    b.beam(ink, [bb[0], bb[1], 0.239 * side], foot, 0.038)
    b.box(alloy, foot[0], foot[1], foot[2], 0.16, 0.041, 0.175, 0, 0, pedalTilt)
  }
  if (detail) {
    b.push(0.054, 1.117, 0, 0, 0, -0.676)
    if (hasDrink) crossedHeart(b)
    b.box(ink, 0.052, -0.223, 0, 0.22, 0.023, 0.17)
    b.box(ink, 0.137, -0.059, 0, 0.044, 0.339, 0.094)
    b.part('rim', metallic, 0, -0.112, 0, 0.113, 0.113, 0.179, half)
    b.pop()
    for (let i = 0; i < 6; i++) {
      b.part(
        'tube',
        alloy,
        bb[0] + 0.11 * Math.cos((i * TAU) / 6 + crank),
        bb[1] - 0.11 * Math.sin((i * TAU) / 6 + crank),
        0.214,
        0.023,
        0.02,
        0.023,
        half,
      )
    }
  }
}

function pedal(crank: number, sign: number): XYZ {
  return [-0.155 + Math.cos(crank) * sign * 0.298, 0.61 - Math.sin(crank) * sign * 0.298, 0.308 * sign]
}

// Solve a hinged knee by intersecting two equal-length leg segments in
// the sagittal plane. This keeps each foot locked to its pedal under load.
export function kneePoint(hip: XYZ, foot: XYZ, thigh: number, planted = 0): XYZ {
  const length = Math.max(0.01, Math.hypot(foot[0] - hip[0], foot[1] - hip[1]))
  const across = planted * (foot[2] - hip[2]) * 0.5
  const offset = Math.sqrt(Math.max(0.009, thigh ** 2 - across ** 2 - (length / 2) ** 2)) / length
  return [
    mix(hip[0], foot[0], 0.5) + (hip[1] - foot[1]) * offset,
    mix(hip[1], foot[1], 0.5) + (foot[0] - hip[0]) * offset,
    foot[2] - across,
  ]
}

// Saddle height, segment lengths and torso dimensions vary independently.
// All builds reach the same bars and follow the same two pedal circles.
export const builds = [
  { seat: 0.226, leg: 0.954, arm: 0.611, reach: 0.323, rise: 0.608, width: 0.795, head: 0.532 },
  { seat: 0.042, leg: 0.838, arm: 0.546, reach: 0.27, rise: 0.504, width: 0.877, head: 0.553 },
  { seat: 0.106, leg: 0.872, arm: 0.569, reach: 0.243, rise: 0.56, width: 0.802, head: 0.565 },
  { seat: -0.064, leg: 0.77, arm: 0.542, reach: 0.211, rise: 0.542, width: 1.158, head: 0.649 },
  { seat: 0.105, leg: 0.852, arm: 0.536, reach: 0.298, rise: 0.505, width: 0.84, head: 0.56 },
  { seat: 0.187, leg: 0.921, arm: 0.622, reach: 0.234, rise: 0.64, width: 0.785, head: 0.546 },
  { seat: -0.045, leg: 0.766, arm: 0.52, reach: 0.251, rise: 0.493, width: 0.86, head: 0.564 },
  { seat: 0.132, leg: 0.886, arm: 0.594, reach: 0.28, rise: 0.555, width: 1.014, head: 0.595 },
]

export function cyclist(
  b: Batch,
  r: Rider,
  time: number,
  levels: number[],
  detail = false,
  finish?: FinishPose,
  glance = 0,
  calling = false,
  course?: Course,
  resting = false,
  steps?: DescentPose,
  stop?: StopPose,
) {
  const kit = roster[r.avatar]
  const spill = tumblePose(r)
  const slide = carrySlidePose(r)
  const foot = spill && course?.flightAt(r.position, r.side) ? spill.shoulder : smooth(r.onFoot)
  const { seat, leg, arm, reach: forward, rise, width, head: headSize } = builds[r.avatar]
  const brace = steps?.brace ?? 0
  const sprint = smooth(r.drops) * (1 - foot) * (1 - brace)
  const standing = r.boost || r.remount ? 1 : sprint
  const run = foot ? runningPose(r, leg, course) : undefined
  const pump = run?.pump ?? 0,
    load = run?.weight ?? 0,
    hurdle = run?.tuck ?? 0,
    tip = run?.tip ?? 0,
    climb = run?.climb ?? 0
  const pedalPhase = crankAngle(r)
  const hop = finish || resting || steps ? undefined : bunnyPose(r, builds[r.avatar], course)
  // During each power stroke the frame tips away from the loaded pedal.
  // Counterbalance the upper body while keeping both hands on the drops.
  const drive = sprint * Math.cos(pedalPhase - 0.19)
  const rock = -0.089 * drive
  const idle = 0.029 * Math.sin(time * 3.4 + r.id * 2.76)
  const bob = Math.cos(2 * pedalPhase) * (0.032 + standing * 0.057 - sprint * 0.041) + idle
  const impact = r.landing * 0.8 + (r.queuedHop ? 0.2 : r.hopLoad * 0.17)
  // On the eastbound practice runs the left shoulder keeps the legs
  // visible from the field camera. Stay on it through the remount.
  const carrySide = r.freeRide ? -1 : 1
  const vault = r.carry || spill ? 0 : Math.sin(Math.PI * foot)
  const tuck = clamp(r.jump * 0.155, 0, 0.21)
  const hip: XYZ = [
    mix(-0.485 - seat * 0.26 + standing * 0.232 + sprint * 0.089, run?.hip[0] ?? 0, foot),
    mix(1.864 + seat + standing * 0.107 + sprint * 0.047 + bob - impact - tuck, run?.hip[1] ?? 0, foot) +
      vault * 0.28,
    -carrySide * vault * 0.22 + (run?.hip[2] ?? 0) * foot,
  ]
  hip[2] += -rock * hip[1] + drive * 0.025
  const back = mix(rise - standing * 0.09, rise * 0.37 - bob * 0.54, sprint)
  const shoulders: XYZ = [
    mix(forward + standing * 0.14 + sprint * 0.268, 0.3 + 0.21 * climb + 0.086 * load + 0.2 * hurdle, foot),
    hip[1] + mix(back, 0.75 + seat * 0.54 - 0.09 * climb - 0.04 * load, foot),
    mix(Math.sin(pedalPhase) * (standing - sprint) * 0.071, -pump * 0.055 - r.lean * 0.22, foot),
  ]
  shoulders[2] += -rock * shoulders[1] + drive * 0.067
  shoulders[2] += r.checkSide * Math.sin(r.check * 4 * Math.PI) * 0.31
  hip[0] -= 0.39 * r.throwBike
  shoulders[0] -= 0.29 * r.throwBike
  shoulders[2] += glance * 0.14
  shoulders[1] += Math.abs(glance) * (calling ? 0.2 : 0.1)
  shoulders[1] -= 0.35 * r.throwBike

  if (hop) {
    hip[0] = mix(hip[0], hop.hipX, hop.weight)
    hip[1] = mix(hip[1], hop.hipY, hop.weight)
    shoulders[0] = mix(shoulders[0], hop.shoulderX, hop.weight)
    shoulders[1] = mix(shoulders[1], hop.shoulderY, hop.weight)
  } else if (steps) {
    // Float behind the saddle, keeping both feet and hands anchored.
    // The existing knee and elbow solvers take up each wheel's impact.
    hip[0] = mix(hip[0], -0.61 - 0.13 * steps.legs, brace)
    hip[1] = mix(hip[1], 2.01 + seat - 0.19 * steps.legs, brace)
    shoulders[0] = mix(shoulders[0], forward - 0.085 + 0.105 * steps.arms, brace)
    shoulders[1] = mix(shoulders[1], 2.44 + seat * 0.69 - 0.23 * steps.arms, brace)
  }
  if (resting) {
    // Straddle the top tube with one shoe down and an arm on the hip.
    hip[0] += 0.34
    hip[1] = 1.68
    hip[2] += 0.16
    shoulders[0] = 0.14
    shoulders[1] = 2.61 + idle * 0.45
    shoulders[2] = 0.12
  }
  if (stop) {
    // Slide forward off the saddle and put weight over the supporting
    // leg. Fit the stance to the rider instead of stretching a short leg.
    const { side, weight, ankle } = stop
    const x = -0.11,
      z = side * 0.17
    const reach = (leg * 1.94) ** 2 - (ankle[0] - x) ** 2 - (ankle[2] - z - side * 0.155) ** 2
    const y = ankle[1] + Math.sqrt(Math.max(0, reach))
    hip[0] = mix(hip[0], x, weight)
    hip[1] = mix(hip[1], y, weight)
    hip[2] = mix(hip[2], z, weight)
    shoulders[0] = mix(shoulders[0], forward + 0.15, weight)
    shoulders[1] = mix(shoulders[1], y + rise + 0.24 + idle, weight)
    shoulders[2] = mix(shoulders[2], side * 0.13, weight)
  }
  if (finish) {
    const { amount, win, happy, tired, breath, recoil, fist } = finish
    const x = win ? -0.185 : happy ? 0.19 : tired ? 0.37 : 0.265 + recoil * 0.12
    const y = win
      ? 0.936
      : happy
        ? 0.686
        : tired
          ? 0.257 + 0.073 * breath + Math.max(0, 0.16 - seat) * 0.55
          : 0.555 + fist * 0.107 - recoil * 0.201
    shoulders[0] = mix(shoulders[0], finish.gesture?.move === 'point' ? 0.245 : x, amount)
    shoulders[1] = mix(shoulders[1], hip[1] + (finish.gesture?.chest ?? y), amount)
  }

  // When the front wheel stops dead, the rider goes past the
  // saddle and braces on the near side, clear of the frame in either direction.
  const down = r.sandFallTime && !slide ? fallPose(r) : 0
  const side = down && Math.cos(r.travelYaw) < 0 ? -1 : 1
  hip[0] += 0.49 * down
  shoulders[0] += 0.61 * down
  const crash = slide || r.sandFallTime || r.overBars ? 0 : Math.sin(Math.min(1, r.crash / 0.71) * Math.PI)
  const shake = r.wobble ? Math.sin(r.wobble * 47) * 0.24 : 0
  // On a late dismount pull the front wheel back and up while the
  // frame is still leaving the ground, before it reaches the shoulder.
  const pull = tip * Math.min(1, r.onFoot * 4)
  const riseAngle = Math.min(r.jumpVelocity * 0.036, 0.22)
  const pitch = hop?.pitch ?? (mix(riseAngle, 0.39, pull) + r.wheelie * 0.59) * (1 - foot)
  const roll = mix(r.lean * 0.43 + rock + shake + crash * 1.28, side * 1.49, down) * (1 - foot)
  const plank = course && boardLift(course, r)
  if (spill) {
    // Leave the tyre resting on its sidewall as the frame falls away.
    const fall = Math.sin(spill.roll)
    b.push(0, 0.16 * Math.abs(fall), -axle * fall, spill.roll)
  }
  if (slide) b.push(slide.bikeX, 0.38 * slide.fall, slide.bikeZ, slide.roll + roll * (1 - slide.plant), slide.yaw)
  else
    b.push(
      spill?.bikeX ?? (hop?.x ?? 0) + ((plank?.x ?? 0) - 0.42 * pull) * (1 - foot),
      spill?.bikeY ?? (hop?.y ?? Math.abs(pitch) * 0.86) + down * 0.4 + (plank?.height ?? 0) * (1 - foot),
      0,
      spill ? 0 : roll,
      side * down * 0.31,
      spill?.pitch ?? pitch + (plank?.angle ?? 0) * (1 - foot),
    )
  // Tip the front tyre up clear of the next riser as the stairs steepen.
  // The top tube rests on the shoulder. Lead with the front wheel
  // when setting it back down, then swing the outside leg over the saddle.
  b.push(
    (-0.04 + climb * 0.47 - carrySide * pump * 0.065) * foot + vault * 0.28,
    (shoulders[1] - 1.41 + 0.22 * tip + climb * (0.32 + 2 * (0.954 - leg))) * foot,
    (carrySide * (0.52 + 0.29 * climb) + shoulders[2]) * foot + carrySide * vault * 0.19,
    -carrySide * 0.085 * foot,
    carrySide * foot * (-0.16 - 0.12 * climb),
    (-0.236 + climb * 0.61 - load * 0.055 + carrySide * pump * 0.038 + 0.25 * hurdle + 0.42 * tip) * foot -
      vault * 0.14,
  )
  bike(b, kit, r.spin, pedalPhase, r.steer, r.mud, r.id ? stock : levels, detail, seat, r.cans > 0, hop?.shoe)
  b.pop()
  if (slide) {
    b.pop()
    slideTorso(slide, hip, shoulders, leg)
  }

  const head: XYZ = [
    shoulders[0] + 0.238 + sprint * 0.075,
    shoulders[1] + 0.289 - sprint * 0.067,
    shoulders[2] - drive * 0.029,
  ]
  if (hop) {
    head[0] = mix(head[0], shoulders[0] + hop.headX, hop.weight)
    head[1] = mix(head[1], shoulders[1] + hop.headY, hop.weight)
  }
  if (finish) {
    const { amount, happy, tired, breath } = finish
    head[0] = mix(head[0], shoulders[0] + (happy ? 0.088 : tired ? 0.31 : 0.24), amount)
    head[1] = mix(head[1], shoulders[1] + (happy ? 0.349 : tired ? 0.142 + 0.045 * breath : 0.294), amount)
  }
  let hipHeight = hip[1]
  if (spill) {
    b.pop()
    b.pop()
    head[0] += 0.095 * spill.tuck
    head[1] -= 0.22 * spill.tuck
    hipHeight = tumbleHeight(spill, hip, shoulders, head, headSize)
    b.push(hip[0] + spill.x, hipHeight, hip[2] + spill.z, spill.bank, spill.yaw, spill.bodyPitch)
    b.push(-hip[0], -hip[1], -hip[2])
  }
  b.ball(ink, ...hip, 0.252 * width, 0.211, 0.29 * width)
  jacket(b, r.avatar, hip, shoulders, detail, time, width)
  b.beam(kit.skin, shoulders, [head[0] - 0.065, head[1] - 0.015, head[2]], 0.122 * width)
  let gaze = -glance * 1.03 - r.steer * 0.36 - (detail ? 0.12 + sprint * 0.09 : 0)
  let chin = mix(mix(-0.163 - standing * 0.08, -0.062, sprint), -0.08 + 0.11 * climb - 0.059 * load, foot)
  if (hop) chin = mix(chin, hop.chin, hop.weight)
  else chin += brace * 0.25
  if (spill) chin -= 0.65 * spill.tuck
  if (slide) chin -= 0.32 * slide.kick
  if (finish) {
    gaze = mix(gaze, -finish.side * finish.turn, finish.amount)
    chin = mix(chin, finish.chin, finish.amount)
  }
  const shout = calling ? Math.abs(glance) : 0
  b.push(...head, -rock, gaze, chin + shout * (0.25 + 0.069 * Math.sin(time * 15)), headSize)
  face(b, r.avatar, detail, time, finish, !!spill || sprint > 0.5 || foot > 0.5 || brace > 0.5, shout, {
    speed: r.speed,
  })
  b.pop()
  for (const sign of sides) {
    const shoe = pedal(pedalPhase, sign)
    const tilt = hop?.shoe ?? 0
    if (tilt) {
      shoe[0] -= 0.09 * Math.sin(tilt)
      shoe[1] += 0.09 * Math.cos(tilt)
    } else shoe[1] += 0.09
    const boot = sign > 0 ? run?.right : run?.left
    const ankle = boot ? point(shoe, boot.ankle, foot) : shoe
    if (sign === carrySide) {
      ankle[1] += vault * 0.99
      ankle[0] -= vault * 0.72
    }
    if (sign !== side) {
      ankle[0] = mix(ankle[0], -0.85, down)
      ankle[1] = mix(ankle[1], 0.85, down)
    }
    const dab = Math.max(0, r.footDab * sign) * (1 - foot) * (1 - (stop?.weight ?? 0))
    ankle[0] = mix(ankle[0], 0.23, dab)
    ankle[1] = mix(ankle[1], 0.12, dab)
    ankle[2] += sign * 0.5 * dab
    const planted = stop?.side === sign ? stop.weight : 0
    if (stop && planted) {
      // Swing the boot out around the pedal as the rider pushes away.
      ankle[0] = mix(ankle[0], stop.ankle[0], planted)
      ankle[1] = mix(ankle[1], stop.ankle[1], planted)
      ankle[2] = mix(ankle[2], stop.ankle[2], planted) + sign * 0.12 * Math.sin(planted * Math.PI)
    }
    if (spill) kickFoot(spill, ankle, hip, sign, leg, hipHeight)
    if (slide) slideFoot(slide, ankle, hip, sign, leg)
    const thigh: XYZ = [hip[0], hip[1], 0.155 * sign + hip[2]]
    trousers(
      b,
      r.avatar,
      thigh,
      kneePoint(thigh, ankle, leg, Math.max(planted, slide?.plant ?? 0)),
      ankle,
      detail,
      r.mud,
      width,
      (boot?.pitch ?? 0) * foot +
        tilt +
        (stop?.pitch ?? 0) * planted +
        (slide?.side === sign ? 0.48 * slide.kick : 0),
      (boot?.yaw ?? 0) * foot + (stop?.yaw ?? 0) * planted,
      (boot?.roll ?? 0) * foot + (stop?.roll ?? 0) * planted,
    )
    const shoulder: XYZ = [shoulders[0] - sign * 0.086 * pump * foot, shoulders[1], shoulders[2] + sign * 0.3 * width]
    const hood: XYZ = [1.053 - r.steer * sign * 0.133, 1.893, sign * 0.455 + r.steer * 0.12]
    const grip = point(hood, [1.165 - r.steer * sign * 0.155, 1.559, sign * 0.544 + r.steer * 0.155], sprint)
    grip[0] += Math.sin(sprint * Math.PI) * 0.069
    const hand = point(
      grip,
      sign === carrySide
        ? [
            shoulders[0] + 0.39 - carrySide * 0.064 * pump,
            shoulders[1] - 0.36 + climb * 0.56 + 0.17 * hurdle + 0.48 * tip,
            shoulders[2] + carrySide * (0.57 + 0.28 * climb),
          ]
        : [
            shoulders[0] + arm * (0.36 + carrySide * 1.22 * pump),
            shoulders[1] - arm * (1.04 - carrySide * 0.63 * pump - 0.26 * pump * pump),
            -carrySide * 0.49,
          ],
      foot,
    )
    if (down && sign === side) {
      hand[0] = mix(hand[0], shoulder[0] + arm * 1.6, down)
      hand[1] = mix(hand[1], shoulder[1] + 0.34, down)
      hand[2] = mix(hand[2], side * 0.57, down)
    }
    if (spill) braceHand(spill, hand, shoulder, sign, arm, hip, hipHeight)
    if (slide) slideHand(slide, hand, shoulder, sign, arm)
    const reach = sign === r.reachSide ? Math.max(r.reaching, smooth(r.reach / 0.365)) : 0
    hand[2] += reach * sign * 0.77
    hand[0] -= reach * 0.43
    hand[1] += reach * 0.055
    if (r.reach && r.heldItem && sign === r.reachSide) {
      b.push(
        hand[0],
        hand[1] + 0.097,
        hand[2] + sign * 0.067,
        -0.28 * sign,
        Math.PI * 0.38,
        reach * -0.352,
        1.15 * smooth(r.reach / 0.093),
      )
      provision(b, r.heldItem.kind)
      b.pop()
    }
    if (resting && sign > 0) {
      hand[0] = hip[0] + 0.12
      hand[1] = hip[1] + 0.13
      hand[2] = 0.46
    }
    if (shout && Math.sign(glance) === sign) {
      hand[0] -= shout * 0.45
      hand[1] += shout * (0.78 + 0.22 * Math.sin(time * 14))
      hand[2] += sign * shout * 0.63
    }
    // Other winners salute with both arms. Third keeps the near hand on
    // the brake hood. Second and fourth pound the near hood.
    const salute = finish && !finish.gesture && (finish.win || sign !== finish.side) ? finish.lift : 0
    if (finish && salute) {
      const high = (finish.win ? 1.73 : 1.42) - finish.pump * (finish.win ? 0.27 : 0.51)
      hand[0] = mix(hand[0], shoulder[0] + (sign === finish.side ? -0.11 : 0.372), salute)
      hand[1] = mix(hand[1], shoulder[1] + arm * high, salute)
      hand[2] = mix(hand[2], shoulder[2] + sign * (0.39 + finish.pump * 0.079), salute)
    } else if (finish && sign === finish.side) {
      hand[0] -= finish.fist * 0.162
      hand[1] += finish.fist * 0.503
      hand[2] += sign * finish.fist * 0.116
    }
    const elbow = point(shoulder, hand, 0.51)
    const dx = hand[0] - shoulder[0],
      dy = hand[1] - shoulder[1]
    const length = Math.hypot(dx, dy, hand[2] - shoulder[2])
    const bend = Math.sqrt(Math.max(0.002, arm * arm - (length * length) / 4)) / Math.max(0.12, length)
    elbow[1] -= dx * bend * (1 - salute)
    elbow[0] += mix(dy * bend, -dy * bend, salute)
    elbow[2] += sign * (0.109 + 0.22 * Math.sin(Math.PI * salute) + (finish?.tired ? 0.15 * finish.amount : 0))
    const gesture = finish?.gesture
    if (gesture && finish.lift && (gesture.move !== 'point' || sign !== finish.side)) {
      victoryArm(gesture, sign, finish.lift, arm, shoulder, elbow, hand)
      sleeve(b, r.avatar, sign, shoulder, elbow, hand, detail, gesture.move === 'flap' ? finish.lift : 0)
      if (detail) victoryHand(b, gesture, hand, sign, kit.skin, finish.lift)
    } else sleeve(b, r.avatar, sign, shoulder, elbow, hand, detail)
  }
  if (spill) b.pop()
  if (!slide) b.pop()
}
