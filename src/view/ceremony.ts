import { mix, smooth } from '../game/math.ts'
import { roster } from '../game/profile.ts'
import type { Batch, XYZ } from './batch.ts'
import { builds, kneePoint } from './bike.ts'
import { face, jacket, sleeve, trousers } from './courier.ts'
import { finishPose } from './finish.ts'
import { stepHeights } from './podium.ts'

// The same coordinates anchor the structures, feet and shared hands. Each
// rider faces the camera, so local +X is depth and +Z points to screen left.
export function podiumPose(id: number, rank: number, time: number) {
  const build = builds[id]
  const side = [0, -1, 1][rank]
  const x = side * 3.58
  const height = stepHeights[rank]
  const rise = smooth((time - 0.12 * (2 - rank)) / 0.53)
  const y = height * (rise + 0.052 * Math.sin(Math.PI * rise) ** 2 * rise)
  const scale = 1.79 - (build.leg - 0.86) * 1.05
  const beat = Math.sin(time * 2.65 + 1.17 * id)
  const lean = 0.025 * Math.sin(time * 1.66 + rank) + side * 0.105
  const hip: XYZ = [0, 0.095 + 1.959 * build.leg + beat * 0.009, lean * 0.53]
  const shoulders: XYZ = [0.034, hip[1] + 0.82 + build.seat * 0.44 + beat * 0.011, lean]
  return { id, rank, side, x, y, scale, hip, shoulders, build, time, beat }
}

type Pose = ReturnType<typeof podiumPose>
const grip = 0.087

function shoulder(pose: Pose, sign: number): XYZ {
  const [x, y, z] = pose.shoulders
  return [x, y + 0.046, z + sign * 0.3 * pose.build.width]
}

// The joined hands finish lifting after both outside arms are up.
export function podiumRaise(time: number) {
  return smooth((time - 0.48) / 0.61)
}

// Find the upper intersection of the two riders' reach circles. Different
// builds can share a grip without stretching the shorter rider's arm.
export function clasp(a: Pose, b: Pose) {
  const side = b.side
  const first = shoulder(a, -side)
  const other = shoulder(b, side)
  // The grip is between the two palms. Offset the circles by half the
  // grip width so the wrists end on the near side of the clasp.
  const ax = a.x - a.scale * first[2] + side * grip
  const ay = a.y + a.scale * first[1]
  const dx = b.x - b.scale * other[2] - side * grip - ax
  const dy = b.y + b.scale * other[1] - ay
  const distance = Math.hypot(dx, dy)
  const ra = a.build.arm * a.scale * 1.965
  const rb = b.build.arm * b.scale * 1.965
  const along = (ra * ra - rb * rb + distance ** 2) / (2 * distance)
  const raise = podiumRaise(a.time)
  const high = Math.sqrt(Math.max(0, ra * ra - along * along))
  const lift = mix(-0.67, high * (0.982 + 0.017 * Math.cos(4.1 * a.time + side)), raise)
  return { x: ax + (dx * along - side * dy * lift) / distance, y: ay + (dy * along + side * dx * lift) / distance }
}

export function podiumArm(pose: Pose, sign: number, link?: ReturnType<typeof clasp>) {
  const { id, time, scale, build, rank } = pose
  const top = shoulder(pose, sign)
  const up = smooth((time - 0.35 - rank * 0.08) / 0.47)
  const wave = 0.23 * Math.sin(time * 3.9 + id)
  const reach = build.arm * 1.87
  const angle = mix(-1.23, (rank === 1 ? 1.09 : 0.72) + wave, up)
  const hand: XYZ = link
    ? [0.128 / scale, (link.y - pose.y) / scale, (pose.x - link.x - sign * grip) / scale]
    : [0.12, top[1] + reach * Math.sin(angle), top[2] + sign * reach * Math.cos(angle)]
  const dy = hand[1] - top[1],
    dz = hand[2] - top[2]
  const d = Math.max(0.01, Math.hypot(dy, dz))
  const bend = Math.sqrt(Math.max(0, build.arm ** 2 - (d ** 2 + (hand[0] - top[0]) ** 2) / 4))
  const elbow: XYZ = [
    (top[0] + hand[0]) / 2,
    top[1] + dy / 2 - (Math.abs(dz) * bend) / d,
    top[2] + dz / 2 + (sign * dy * bend) / d,
  ]
  return { top, elbow, hand, wave }
}

function salute(b: Batch, pose: Pose, sign: number, link?: ReturnType<typeof clasp>) {
  const { id } = pose
  const { top, elbow, hand, wave } = podiumArm(pose, sign, link)
  sleeve(b, id, sign, top, elbow, hand, true)
  const skin = roster[id].skin
  b.push(...hand, link ? 0 : sign * (0.24 + wave), 0, 0)
  if (link) {
    b.ball(skin, 0.048, 0.034, sign * 0.036, 0.065, 0.079, 0.067)
  } else {
    // A raised fist, V sign or open wave, in the rider's fingerless gloves.
    const gesture = id % 3
    b.ball(skin, 0.071, 0.01, -sign * 0.075, 0.04, 0.066, 0.043)
    for (let i = 0; i < 4; i++) {
      const spread = sign * (i - 1.5)
      const length = gesture === 2 || (gesture === 1 && i < 2) ? [0.136, 0.168, 0.136, 0.091][i] : 0.02
      const end: XYZ = [
        0.026,
        0.044 + length,
        spread * 0.043 + length * (gesture === 1 ? sign * (i - 0.5) * 0.64 : spread * 0.22),
      ]
      b.beam(skin, [0.033, 0.042, spread * 0.042], end, 0.026)
      b.ball(skin, ...end, 0.025)
    }
  }
  b.pop()
}

export function ceremony(b: Batch, avatars: number[], time: number) {
  const poses = avatars.map((id, rank) => podiumPose(id, rank, time))
  const left = clasp(poses[0], poses[1])
  const right = clasp(poses[0], poses[2])
  for (const pose of poses) {
    const { id, rank, x, y, scale, side, hip, shoulders, beat } = pose
    const { leg, width, head } = pose.build
    b.push(x, y, 0, 0, -Math.PI / 2, 0, scale)
    for (const sign of [-1, 1]) {
      const ankle: XYZ = [0.058 * sign, 0.095, sign * (0.206 + width * 0.083)]
      const thigh: XYZ = [0, hip[1], hip[2] + 0.155 * sign]
      b.ball('#261c2a', ankle[0] + 0.051, 0.007, ankle[2], 0.285, 0.009, 0.132)
      trousers(b, id, thigh, kneePoint(thigh, ankle, leg, 1), ankle, true, 0, width, 0, -sign * 0.23)
      const link = side === 0 ? (sign > 0 ? left : right) : sign === side ? (side < 0 ? left : right) : undefined
      salute(b, pose, sign, link)
    }
    b.ball('#201c2a', ...hip, 0.252 * width, 0.211, 0.29 * width)
    jacket(b, id, hip, shoulders, true, time, width)
    const center: XYZ = [0.11, shoulders[1] + 0.365, shoulders[2] + side * 0.02]
    b.beam(roster[id].skin, shoulders, [center[0] - 0.063, center[1] - 0.024, center[2]], 0.127 * width)
    const gaze = -side * 0.16 + 0.105 * Math.sin(time * 1.78 + id)
    b.push(...center, beat * 0.057 - side * 0.07, gaze, 0.051 + 0.045 * beat, head)
    face(b, id, true, time, finishPose(rank ? 3 : 1, 1.65 + 0.67 * beat, side || 1), false, 0)
    b.pop()
    b.pop()
  }
  return poses
}
