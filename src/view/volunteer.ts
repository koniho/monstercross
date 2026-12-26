import { smooth } from '../game/math.ts'
import type { Course } from '../game/course.ts'
import type { Race } from '../game/race.ts'
import { available, handupApproach, REFILL, type Handup } from '../game/rider.ts'
import type { Batch, XYZ } from './batch.ts'
import { provision } from './handups.ts'

const ink = '#161624',
  skin = '#d68758',
  hiVis = '#ffb41b',
  chalk = '#fff6dc'
const railOffset = 0.41
const palmOffset = 0.218
export const helperScale = 1.22

// Place both the volunteer and the token on the correct side of the
// tape. In a shortcut the two rails belong to the alley, not the avenue.
export function handupFrame(course: Course, item: Handup, reach?: number) {
  const cut = item.alley
  const sign = Math.sign(cut ? cut.drink.side : item.side)
  const offset = reach === undefined ? palmOffset * helperScale : 0
  const side = sign * ((cut?.halfLane ?? course.width(item.s)) + railOffset - (reach ?? 0) * helperScale)
  if (cut) return { ...cut.world(cut.drink.along + offset, side), y: 0, yaw: cut.yaw, sign }
  return { ...course.frame(item.s + offset, side), sign }
}

// The same reach drives the rail, its marker and the close-up. The free arm
// braces over the tape as the offering hand goes out. A catch releases it.
export function offering(race: Race, item: Handup, time: number, motion: boolean) {
  let approach = 0,
    holder = false
  for (const r of race.riders) {
    if ((race.training && r.id) || !available(item, r)) continue
    const approachLine = handupApproach(race.course, item, r)
    if (!approachLine) continue
    const delta = race.training ? Math.hypot(approachLine.gap, approachLine.lateral) : approachLine.gap
    if (delta < -1.2) continue
    holder = true
    if (delta < 18) approach = Math.max(approach, smooth((18 - delta) / 12))
  }
  const released = item.cooldown > 0 ? 1 - smooth((REFILL - item.cooldown) / 0.31) : 0
  const reach = motion ? Math.max(approach, released) : Number(holder)
  const bob = motion ? Math.sin(time * 7 + item.s) * (1 - reach) * 0.075 : 0
  const y = 1.36 + reach * 0.19 + bob
  const z = 0.67 + reach * 1.02
  return { y, z, reach, holder }
}

export function volunteer(b: Batch, item: Handup, pose: ReturnType<typeof offering>, detail = false) {
  const { reach, holder, y, z } = pose
  const side = Math.sign(item.alley?.drink.side ?? item.side)
  const top = item.chase ? '#05d9cf' : hiVis
  const hip = 1.08 - 0.078 * reach
  const lean = 0.13 + 0.53 * reach
  const lift = Math.cos(lean) * 0.8
  const tilt = Math.sin(lean) * 0.8
  const back = 0.17 * reach
  const shoulder = hip + lift
  const chest = back + tilt
  for (const sign of [-1, 1]) {
    const foot: XYZ = [0.24 * sign, 0.096, 0.244 * sign * side]
    const knee: XYZ = [0.21 * sign, 0.538, foot[2] + 0.153 + reach * 0.21]
    b.beam(ink, [sign * 0.116, hip + 0.06, back], knee, 0.159, 'cloth')
    b.beam('#433d52', knee, foot, 0.113, 'calf')
    b.box(ink, foot[0], 0.097, foot[2] + 0.073, 0.215, 0.166, 0.379)
    b.box(chalk, foot[0], 0.033, foot[2] + 0.073, 0.222, 0.057, 0.383)
  }
  b.push(0, hip, back, lean)
  b.part('coat', ink, 0, -0.045, 0, 0.236, 0.86, 0.237, 0, -Math.PI / 2)
  for (const sign of [-1, 1]) {
    b.box(top, sign * 0.152, 0.513, 0.188, 0.124, 0.6, 0.075)
    b.box(chalk, sign * 0.152, 0.365, 0.231, 0.124, 0.071, 0.025)
  }
  b.part('tube', top, 0, 0.183, 0, 0.248, 0.126, 0.242)
  b.pop()

  b.beam(skin, [0, shoulder - 0.129, chest], [0, shoulder + 0.228, chest + 0.169], 0.122)
  b.push(0, shoulder + 0.246, chest + 0.189, 0.082, 0.36 * side)
  b.part('face', skin, 0, 0, 0, 0.647, 0.68, 0.648, 0, -Math.PI / 2)
  b.ball('#6b3421', 0, -0.129, 0.08, 0.166, 0.137, 0.154)
  b.ball(ink, 0, -0.118, 0.217, 0.083, 0.041, 0.035)
  b.ball(chalk, 0, -0.107, 0.239, 0.056, 0.012, 0.019)
  b.box(ink, 0, 0.013, 0.176, 0.354, 0.093, 0.076)
  b.ball(ink, 0, 0.139, -0.029, 0.226, 0.186, 0.255)
  b.ball(top, 0, 0.18, -0.012, 0.232, 0.165, 0.258)
  b.ball(top, 0, 0.129, 0.217, 0.201, 0.035, 0.202, -0.13)
  if (detail) {
    for (const sign of [-1, 1]) {
      b.ball(skin, sign * 0.158, -0.032, -0.017, 0.054, 0.075, 0.053)
      b.part('rim', hiVis, sign * 0.18, -0.098, 0, 0.038, 0.042, 0.094, 0, Math.PI / 2)
      b.box('#80eeff', sign * 0.103, 0.019, 0.218, 0.034, 0.057, 0.009, 0, 0, -0.5)
    }
  }
  b.pop()

  const palm: XYZ = [side * palmOffset, y - 0.037, z - 0.085]
  const elbow: XYZ = [side * (0.48 - 0.157 * reach), shoulder - 0.409 + 0.224 * reach, chest + 0.076 + 0.378 * reach]
  const brace: XYZ = [-side * 0.442, 1.101, 0.382]
  const other: XYZ = [-side * 0.467, shoulder - 0.338, chest - 0.21]
  for (const [sign, joint, hand] of [
    [1, elbow, palm],
    [-1, other, brace],
  ] as const) {
    const root: XYZ = [side * sign * 0.282, shoulder - 0.075, chest]
    b.ball(ink, ...root, 0.139)
    b.beam(ink, root, joint, 0.146, 'upperArm')
    b.beam(skin, joint, hand, 0.111, 'forearm')
    b.ball(skin, ...joint, 0.102)
    b.ball(ink, ...hand, 0.115, 0.094, 0.124)
    if (detail) {
      const band = (t: number): XYZ => [
        joint[0] + t * (hand[0] - joint[0]),
        joint[1] + t * (hand[1] - joint[1]),
        joint[2] + t * (hand[2] - joint[2]),
      ]
      b.beam(ink, band(0.54), band(0.61), 0.112)
      b.beam(top, band(0.77), band(0.91), 0.102)
    }
  }
  if (holder) {
    b.push(side * palmOffset, y, z, -0.1, side * 1.19, side * -0.13, 1.13)
    provision(b, item.kind)
    b.pop()
    b.ball(skin, side * 0.3, y + 0.045, z + 0.012, 0.054, 0.081, 0.05)
  }
}
