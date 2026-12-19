import { Euler, Quaternion, Vector3 } from 'three'
import { riderScale } from '../game/barriers.ts'
import { bikeRoll, type Course, type Frame } from '../game/course.ts'
import { smooth } from '../game/math.ts'
import type { Rider } from '../game/rider.ts'
import { foothold, trackWidth } from '../game/stride.ts'
import type { XYZ } from './batch.ts'

const angles = new Euler(0, 0, 0, 'YZX')
const inverse = new Quaternion()
const boot = new Quaternion()
const offset = new Vector3()

// Use actual travel at the tape, where the drivetrain can still be moving.
export function stopWeight(r: Rider) {
  const speed = r.blocked ? r.groundSpeed : r.speed
  if (speed >= 2.8 || r.onFoot === 1 || r.jump || r.crash || r.finish) return 0
  return smooth((2.8 - speed) / 2.7) * (1 - smooth(r.onFoot))
}

// A stopped cyclist straddles the top tube with one shoe unclipped.
export function stopPose(
  course: Course,
  r: Rider,
  f: Frame,
  height: number,
  pitch: number,
  roll: number,
  landing = 0,
) {
  const weight = landing || stopWeight(r)
  if (!weight) return
  const yaw = f.yaw + r.yaw
  const bank = bikeRoll(f, r.yaw)
  // Brace uphill on a bank. When the bike stops nearly parallel to a
  // board, plant the foot on the open side instead of through the plank.
  let side = Math.abs(bank) > 0.12 ? -Math.sign(bank) : Math.cos(yaw) < 0 ? -1 : 1
  if (r.boardHit && r.passedBoard) {
    const gap = r.passedBoard - course.local(r.position)
    if (Math.abs(gap) < 1.55) side = Math.sign(Math.sin(yaw - course.yaw(r.passedBoard)) * gap) || side
  }
  const plant = foothold(course, r, f, (side * 0.68 * riderScale) / trackWidth, -0.19 * riderScale)

  // Transform the sole and its contact normal back into the rider's
  // sloping frame. The same ground sample anchors the contact shadow.
  inverse.setFromEuler(angles.set(roll, -yaw, pitch)).invert()
  boot.setFromEuler(angles.set(plant.roll, -plant.yaw, plant.tilt)).premultiply(inverse)
  angles.setFromQuaternion(boot, 'YZX')
  offset
    .set(plant.x - f.x, plant.y - height, plant.z - f.z)
    .applyQuaternion(inverse)
    .divideScalar(riderScale)
  const ankle: XYZ = [offset.x, offset.y, offset.z]
  offset.set(0, 0.095, 0).applyQuaternion(boot)
  ankle[0] += offset.x
  ankle[1] += offset.y
  ankle[2] += offset.z
  return { side, weight, plant, ankle, roll: angles.x, yaw: angles.y, pitch: angles.z }
}

export type StopPose = NonNullable<ReturnType<typeof stopPose>>
