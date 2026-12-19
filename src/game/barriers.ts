import { bikeSlope, type Course } from './course.ts'
import { clamp, mix } from './math.ts'
import { fieldPlank } from './field.ts'
import type { Rider } from './rider.ts'

// Local dimensions used to build the fork, tyre knobs and plank in the scene.
// Only the bike is scaled. The lip of the plank is already in world metres.
export const riderScale = 1.09
export const axleHeight = 0.655
export const rearAxle = -0.95
export const frontAxle = 0.985
export const steerPivot = 0.625
export const barAngle = 0.29
export const knobRadius = 0.625
export const knobDepth = 0.069
export const plankDepth = 0.57
const tyreRadius = knobRadius + knobDepth / 2
export const wheelReach = (frontAxle + tyreRadius) * riderScale
export const contactLead = wheelReach + plankDepth / 2

export const hopVelocity = 10.8
export const hopGravity = 34
// Higher hops add a little airtime. A quicker landing leaves more room
// to set up the next lift, which still needs its own tap.
export function hopImpulse(skills: number, mud = false) {
  return (mud ? 6.8 : hopVelocity) + 0.13 * skills
}
export function plankCycle(skills: number) {
  return (2 * hopImpulse(skills)) / hopGravity + 0.18 - 0.019 * skills
}
export function plankPace(course: Course, skills = 0) {
  const boards = course.boards
  if (boards.length < 2) return Infinity
  // A typical lift starts 340 ms ahead of the plank. Budget a further
  // 66 ms for the speed gained on each clean landing before the last.
  return (boards[1] - boards[0] - contactLead) / (plankCycle(skills) - 0.34 + 0.066 * (boards.length - 1))
}

type Pose = Pick<Rider, 'position' | 'side' | 'yaw' | 'steer'>

// Project both axles onto the plank normal. The outside of a bend is
// longer than the centre line and the front tyre rotates with the bars.
export function wheelsAtBoard(course: Course, r: Pose, board: number) {
  const f = course.frame(r.position, r.side)
  const face = course.frame(board, course.boardSide(board))
  const toFace = (face.x - f.x) * Math.cos(face.yaw) + (face.z - f.z) * Math.sin(face.yaw)
  const angle = f.yaw + r.yaw - face.yaw
  const tilt = Math.atan(bikeSlope(f, r.yaw))
  const fork = (steerPivot * Math.cos(tilt) - axleHeight * Math.sin(tilt)) * Math.cos(angle)
  const turn = r.steer * barAngle
  const wheel = Math.cos(angle) * Math.cos(tilt) * Math.cos(turn) - Math.sin(angle) * Math.sin(turn)
  const front = fork + (frontAxle - steerPivot) * wheel
  const rear = (rearAxle * Math.cos(tilt) - axleHeight * Math.sin(tilt)) * Math.cos(angle)
  return {
    front: toFace - riderScale * front,
    back: toFace - riderScale * rear,
    frontRadius: riderScale * tyreRadius * Math.abs(wheel),
    backRadius: riderScale * tyreRadius * Math.abs(Math.cos(tilt) * Math.cos(angle)),
  }
}

// Signed gap to the near face. Blend back into arc distance farther out
// around blind corners.
export function boardGap(course: Course, r: Pose, board: number) {
  if (course.field) {
    if (!Number.isFinite(board)) return Infinity
    const { front, frontRadius } = wheelsAtBoard(course, r, board)
    const dx = Math.cos(r.yaw)
    return (Math.sign(dx) * front - plankDepth / 2 - frontRadius) / Math.max(0.025, Math.abs(dx))
  }
  const along = board - course.local(r.position)
  if (course.alley && Number.isFinite(board) && (Math.abs(along) < 9 || course.boardSide(board))) {
    // In an alley the distance between two spokes can be less than half
    // a metre. Time the hop from the tyre to the actual cross street.
    const { front, frontRadius } = wheelsAtBoard(course, r, board)
    return (Math.cos(r.yaw) < 0 ? -front : front) - plankDepth / 2 - frontRadius
  }
  if (course.alley) return Math.abs(along) - contactLead
  if (along >= 9) return along - contactLead
  const { front, frontRadius } = wheelsAtBoard(course, r, board)
  const gap = front - plankDepth / 2 - frontRadius
  return mix(gap, along - contactLead, clamp((along - 5) / 4, 0, 1))
}

// After the penalty the rider has to clamber over this board. Raise
// the two wheels in turn as the tread rolls around the upper corners.
// The lift is purely visual and never counts as a successful hop.
export function boardLift(course: Course, r: Rider) {
  if (
    !r.boardHit ||
    !r.passedBoard ||
    r.crash ||
    r.carry ||
    r.jump ||
    Math.abs(course.local(r.position) - r.passedBoard) > 4
  )
    return
  const { front, back, frontRadius, backRadius } = wheelsAtBoard(course, r, r.passedBoard)
  function lift(distance: number, radius: number) {
    const d = Math.max(0, Math.abs(distance) - plankDepth * 0.5) / Math.max(0.01, radius)
    return tyreRadius * Math.sqrt(Math.max(0, 1 - d * d))
  }
  const ahead = lift(front, frontRadius)
  const behind = lift(back, backRadius)
  if (!ahead && !behind) return
  const slope = (ahead - behind) / (frontAxle - rearAxle)
  const angle = Math.asin(slope)
  return {
    angle,
    x: axleHeight * slope,
    height: ahead - frontAxle * slope + axleHeight * (1 - Math.cos(angle)),
  }
}

export function upcomingGap(
  course: Course,
  r: Rider,
  board = course.nextBoard(r.position, r.passedBoard, r.side, r.yaw),
) {
  return boardGap(course, r, course.field ? (fieldPlank(r)?.x ?? Infinity) : board)
}
