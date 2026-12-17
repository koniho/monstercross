import {
  axleHeight,
  frontAxle,
  hopGravity,
  hopVelocity,
  knobDepth,
  knobRadius,
  plankDepth,
  rearAxle,
  riderScale,
  wheelsAtBoard,
} from '../game/barriers.ts'
import type { Course } from '../game/course.ts'
import { clamp, mix, smooth } from '../game/math.ts'
import type { Rider } from '../game/rider.ts'

type Build = { seat: number; leg: number; arm: number; reach: number; rise: number }

// The same movement fits a short hop out of the bog. Time it from the
// takeoff impulse, independent of frame rate, downhill speed and cadence.
export function bunnyPose(r: Rider, build: Build, course?: Course) {
  const flying = r.manualHop && r.jump > 0
  if ((!flying && (!r.landing || r.jump || r.hopCrank === undefined)) || r.crash || r.carry || r.onFoot) return
  const impulse = flying ? r.jumpVelocity + hopGravity * r.airTime : hopVelocity
  if (impulse <= 0) return
  const t = flying ? clamp((r.airTime * hopGravity) / (2 * impulse), 0, 1) : 1
  const land = flying ? 0 : 1 - r.landing / 0.19
  const settle = smooth((land - 0.33) / 0.67)
  const weight = smooth(t / 0.1) * (1 - settle)

  // Lift the front wheel from a low crouch, drive up off the rear axle
  // and push the bars forward to bring the rear tyre underneath the rider.
  const pull = smooth(t / 0.13) * 0.23 + smooth((t - 0.067) / 0.201) * 0.285
  const scoop = smooth((t - 0.284) / 0.33)
  const catchWheel = smooth((t - 0.629) / 0.31)
  let pitch =
    (pull * (1 - scoop) - 0.111 * scoop * (1 - catchWheel)) * clamp(impulse / hopVelocity, 0, 1) +
    0.121 * catchWheel * (1 - smooth(land / 0.33))
  // Stage already lifts the rider by r.jump. Pivot around the rear axle
  // while it's planted, then hand the motion back to the ballistic arc.
  const wheelbase = frontAxle - rearAxle
  const jump = r.jump / riderScale
  const delta = Math.sin(pitch) * wheelbase
  let rear = jump * smooth((t - 0.128) / 0.405) + Math.max(0, -delta)
  // A tap right against the rail can still score at speed. Clear each
  // corner on a successful pass, even if the normal wind-up was too late.
  if (
    course &&
    r.passedBoard &&
    !r.boardHit &&
    (r.hopped || !flying) &&
    Math.abs(course.local(r.position) - r.passedBoard) < 3
  ) {
    const { front, back, frontRadius, backRadius } = wheelsAtBoard(course, r, r.passedBoard)
    function clearance(distance: number, radius: number, margin: number) {
      const d = front < back ? distance : -distance
      const edge = t < 0.43 ? d : Math.max(d, -d - margin)
      const offset = clamp((edge - plankDepth / 2) / Math.max(radius, 0.01), 0, 1)
      return (knobRadius + knobDepth / 2) * Math.sqrt(1 - offset ** 2)
    }
    // The front hub swings back slightly as the frame rotates about the rear axle.
    const ahead = Math.max(rear + delta, clearance(front, frontRadius, 0.18))
    rear = Math.max(rear, clearance(back, backRadius, 0))
    pitch = Math.asin(clamp((ahead - rear) / wheelbase, -1, 1))
  }
  const sine = Math.sin(pitch),
    cosine = Math.cos(pitch)
  const lift = rear - jump
  const x = axleHeight * sine + rearAxle * (1 - cosine)
  const y = lift - rearAxle * sine + axleHeight * (1 - cosine)

  // Hip and shoulder positions are in bike coordinates. The boots and
  // hands stay on their pivots while the elbows and knees fold around them.
  const { seat, leg, arm, reach, rise } = build
  const drive = smooth((t - 0.059) / 0.218) * (1 - smooth((t - 0.331) / 0.27))
  const tuck = smooth((t - 0.36) / 0.245) * (1 - smooth((t - 0.664) / 0.276))
  const catchLegs = smooth((t - 0.705) / 0.25) * (1 - smooth(land / 0.4))
  const torso = Math.hypot(reach + 0.485 + seat * 0.26, rise)
  const hipX = mix(-0.537 + 0.469 * drive + 0.235 * catchLegs, 1.053 - 1.846 * arm - torso, tuck)
  const low = 1.782 + seat
  const hipY = mix(low, 0.7 + leg * 1.884, drive) + (0.338 - seat * 0.15) * catchLegs - 0.041 * tuck
  const angle = 0.289 + 0.322 * drive - 0.16 * tuck + 0.074 * catchLegs
  // Keep the shoulders within arm's reach even for the short builds.
  const dx = 1.053 - hipX,
    dy = 1.893 - hipY
  const distance = Math.hypot(dx, dy)
  const limit =
    Math.atan2(dy, dx) +
    Math.acos(clamp((torso ** 2 + distance ** 2 - (1.94 * arm) ** 2) / (2 * distance * torso), -1, 1))
  const lean = Math.min(angle, limit)
  return {
    weight,
    pitch,
    x,
    y,
    hipX,
    hipY,
    shoulderX: hipX + torso * Math.cos(lean),
    shoulderY: hipY + torso * Math.sin(lean),
    headX: 0.239 * cosine + 0.26 * sine,
    headY: 0.26 * cosine - 0.239 * sine - 0.139 * tuck,
    chin: -0.186 - pitch - 0.245 * tuck,
    shoe: -pitch * 0.93 - 0.155 * tuck,
  }
}
