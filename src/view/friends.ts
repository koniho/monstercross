import * as T from 'three'
import {
  biteAt,
  biteCut,
  highFiveAt,
  leapCut,
  leaps,
  patCut,
  pats,
  raiseAt,
  toastCut,
  toasts,
  type Celebration,
} from '../game/celebration.ts'
import { roster } from '../game/lineup.ts'
import { mix, smooth, TAU, wrap } from '../game/math.ts'
import { builds, kneePoint } from './bike.ts'
import { face, jacket, sleeve, trousers } from './courier.ts'
import { finishPose } from './finish.ts'
import { medalHand, medalRadius, swapAt } from './medals.ts'
import type { Batch, XYZ } from './batch.ts'
import { stepHeights } from './podium.ts'
import { printHeight, printWidth } from './stock.ts'

// Seat the three points leaders on the front edges of their own steps.
// Friends gather in twos on either side, with one leaning in from the back.
// Coordinates are x, depth, angle from facing the lens.
const places = [
  [0, 1.14, 0.02],
  [-3.58, 1.11, 0.23],
  [3.58, 1.07, -0.25],
  [6.02, 1.79, -0.27],
  [8.09, 0.98, -0.73],
  [-8.53, 0.79, 0.62],
  [-6.13, 1.53, 0.04],
  [1.78, -1.47, 0.01],
]
export const seats = stepHeights.map((y, rank) => ({ x: places[rank][0], y, rank }))
const bell = (t: number, center: number, width: number) => 1 - smooth(Math.abs(t - center) / width)
const signs = [1, -1]
const up = new T.Vector3(0, 1, 0)

// Share across the gap between the actual shoulders, including depth.
// The two people at either end stand at an angle to one another.
function pairAngle([a, b]: readonly number[]) {
  return Math.atan2(places[a][1] - places[b][1], places[b][0] - places[a][0])
}

// One jump, in seconds from takeoff: sink, fly, then absorb the landing.
const airTime = 0.6
function jump(t: number, height: number) {
  const air = t > 0 && t < airTime ? (4 * t * (airTime - t)) / airTime ** 2 : 0
  const sink = Math.max(bell(t, -0.09, 0.2), 0.8 * bell(t, airTime + 0.09, 0.19))
  return { hop: height * air, sink, air }
}

// Everyone bounces to their own beat, then finds the same one for the last
// jumps. Blend neighbouring jumps so one landing loads up the next.
function bounce(rank: number, id: number, t: number) {
  const period = 0.98 + 0.05 * ((id * 3) % 5)
  const beat = wrap(t + rank * 0.37, period) - 0.24
  // Keep the medals steady for the close-ups. The others carry on behind.
  const own =
    t < leapCut ? smooth((t + 0.5) / 0.4) * (rank < seats.length ? 1 - smooth((t - biteCut + 0.55) / 0.45) : 1) : 0
  const height = 0.42 + 0.06 * (id % 3)
  const jumps = [
    ...[beat, beat - period, beat + period].map((at) => ({ ...jump(at, height), amount: own })),
    ...leaps.map((at) => ({ ...jump(t - at, 0.86), amount: 1 })),
  ]
  return {
    hop: jumps.reduce((n, { hop, amount }) => n + hop * amount, 0),
    air: jumps.reduce((n, { air, amount }) => n + air * amount, 0),
    sink: jumps.reduce((n, { sink, amount }) => Math.max(n, sink * amount), 0),
    turn: leaps.reduce((n, at) => n + spins(rank, at) * smooth((t - at) / airTime), 0),
  }
}
// The two outside riders throw in a full spin on every other jump.
const spins = (rank: number, at: number) =>
  leaps.indexOf(at) % 3 === 1 && (rank === 4 || rank === 5) ? (rank === 4 ? -TAU : TAU) : 0

type Gesture = 'rest' | 'five' | 'cheer' | 'pat' | 'hold' | 'flex' | 'wipe'
type Arm = {
  sign: number
  top: XYZ
  hand: XYZ
  gesture: Gesture
  amount: number
  grip?: { paper: T.Euler; side: number; point: number }
}
type Leg = { thigh: XYZ; knee: XYZ; ankle: XYZ; toe: number }

// All joint positions are in the rider's own frame. Contact is solved in
// world space so different leg lengths and step heights cannot break a grip.
export class Friend {
  id: number
  x: number
  y = 0
  z: number
  yaw: number
  scale: number
  build: (typeof builds)[number]
  hip: XYZ
  shoulders: XYZ
  time: number
  beat: number
  laugh: number
  jaw: number
  glance: number
  nod: number
  tilt: number
  seated: boolean
  // Height of the soles above the ground or the step.
  hop = 0
  legs: Leg[] = []
  arms: Arm[] = []

  constructor(id: number, rank: number, party: Celebration, motion: boolean, reacting: boolean) {
    const { pair, sharing, age } = party.shot
    const { leg, width, seat } = (this.build = builds[id])
    const partying = party.partyPose(motion)
    const t = (this.time = partying ?? (motion ? party.time : highFiveAt))
    const [x, z, yaw] = places[rank]
    this.id = id
    this.x = x
    this.z = z
    const sitting = (this.seated = rank < seats.length && partying === undefined)
    const scale = (this.scale = 1.79 - (leg - 0.86) * 1.05)
    const beat = (this.beat = Math.sin(t * 2.7 + id * 1.67))
    const reading = sharing && (rank === pair[0] || rank === pair[1])
    const peeking = sharing && rank === 7 && pair[1] === 2
    const toward = rank === pair[0] ? 1 : -1
    const photoAge = motion ? age : 2.9
    const lookDown = reading || peeking ? 1 - smooth((photoAge - 2.1 - (toward > 0 ? 0.25 : 0)) / 0.58) : 0
    // A laugh starts in the shoulders. Offset the reply and the two
    // shorter breaths so a whole group never bobs on the same beat.
    const after = party.laughAge(rank, motion)
    const ripple = reacting ? 0 : bell(after, 0.42, 0.55) + 0.54 * bell(after, 1.21, 0.4)
    const breath = Math.sin(after * 17 + id * 0.61)
    const laugh = (this.laugh = ripple * (0.84 + 0.16 * breath))
    this.jaw = 0.12 + 0.12 * beat + ripple * (0.55 + 0.31 * breath)
    const recoil = rank === 3 && partying === undefined ? pats.reduce((n, at) => n + bell(t, at + 0.08, 0.15), 0) : 0
    const quiet = partying === undefined
    const close = motion && quiet ? smooth(party.closingAge / 0.94) : 0
    const huddle = quiet ? close + 1 - smooth((t - 0.42) / 1.23) : 0
    const turn =
      rank === 3 && quiet ? smooth((t - patCut - 0.48) / 0.81) - smooth((t - patCut - 2.7) / 0.84) + close * 0.79 : 0
    const forward =
      (sitting ? 0.124 : rank === 7 ? 0.36 + huddle * 0.19 : 0.061) +
      lookDown * 0.13 -
      laugh * (rank === 7 ? 0.044 : 0.121) +
      recoil * 0.081
    const lean = reading
      ? -toward * (sitting ? 0.095 : 0.034)
      : rank === 4
        ? 0.142
        : rank === 7
          ? -0.068 * (1 - huddle)
          : 0
    // Standing pairs are shoulder to shoulder. Turn the head more than
    // the body so the outside hand comes across the chest to the print.
    const turnIn = (sitting ? 0.46 : 0.21) - lookDown * 0.12
    this.yaw = reading ? pairAngle(pair) + toward * turnIn : yaw + turn * 0.6
    this.hip = [0, sitting ? seats[rank].y / scale + 0.204 : 0.095 + 1.92 * leg + 0.012 * beat, lean * 0.32]
    const spine = 0.82 + seat * 0.44
    this.shoulders = [
      forward,
      this.hip[1] +
        Math.sqrt(spine ** 2 - forward ** 2 - lean ** 2) +
        0.012 * beat +
        laugh * (0.036 + 0.035 * breath) -
        recoil * 0.041,
      lean + 0.021 * beat,
    ]
    const follow = smooth(Math.sin(t * 1.4 - 1.9) + 0.5)
    const gaze = [
      -0.79 + 1.63 * close,
      0.71,
      -0.61 - close * 0.29,
      -0.27 + turn * 1.08,
      -0.44,
      0.51,
      -0.81,
      0.66 - 1.15 * follow,
    ][rank]
    const exchange = toward * (1.24 - 0.68 * lookDown - turnIn)
    this.glance = (reading ? exchange : peeking ? 0.1 : gaze) + 0.091 * Math.sin(t * 2.19 + id)
    this.nod =
      (rank === 7 ? -0.16 + 0.18 * follow : rank === 1 ? 0.14 : -0.035) -
      lookDown * 0.49 +
      laugh * (0.32 + 0.095 * breath) +
      beat * 0.042 -
      recoil * 0.081
    this.tilt = 0.049 * Math.sin(t * 2.61 + rank) + laugh * (id % 2 ? 0.085 : -0.094)
    for (const sign of signs) {
      const thigh: XYZ = [0, this.hip[1], this.hip[2] + sign * 0.155]
      let ankle: XYZ, knee: XYZ
      let toe = 0
      if (sitting) {
        const swing = Math.sin(t * (2.2 + rank * 0.38) + id + sign * 1.72)
        const spread = 0.169 + 0.024 * sign
        // Let the winner's feet dangle. Lower steps have feet tucked
        // slightly under the knees. Neither shin goes through the block.
        const drop = leg * (0.25 - rank * 0.086)
        knee = [Math.sqrt(leg ** 2 - spread ** 2 - drop ** 2), thigh[1] - drop, thigh[2] + sign * spread]
        const dx = leg * (0.12 + swing * 0.135)
        ankle = [knee[0] + dx, Math.max(0.107, knee[1] - Math.sqrt(leg ** 2 - dx ** 2)), knee[2]]
        toe = -0.17 + swing * 0.12
      } else {
        ankle = [sign * (rank % 2 ? 0.13 : -0.074), 0.095, sign * (0.19 + width * 0.091)]
        knee = kneePoint(thigh, ankle, leg, 1)
      }
      this.legs.push({ thigh, knee, ankle, toe })
      const [sx, sy, sz] = this.shoulders
      const top: XYZ = [sx, sy + 0.046, sz + sign * width * 0.3]
      const hipHand = (rank + sign + 2) % 3 === 0
      const hand: XYZ = sitting
        ? [knee[0] * 0.64, mix(thigh[1], knee[1], 0.64) + 0.197, knee[2] - sign * 0.043]
        : hipHand
          ? [0.28, this.hip[1] + 0.179, sign * width * 0.37]
          : [sx + 0.107 + beat * 0.056, top[1] - this.build.arm * 1.91, top[2] + sign * 0.16]
      // Rest the free hand next to the hip, behind the print.
      if (reading && sign === -toward) {
        if (sitting) hand[0] = 0.16
        hand[2] = sign * 0.37
      }
      this.arms.push({ top, sign, hand, gesture: 'rest', amount: 0 })
    }
  }

  // Stand up, bounce and wave. The podium riders move to the middle of
  // their steps so there is room to land.
  revel(rank: number, t: number) {
    const { leg, arm: length } = this.build
    const { hop, sink, air, turn } = bounce(rank, this.id, t)
    const drop = 0.34 * sink + 0.05
    if (rank < seats.length) {
      this.z = 0.2
      this.y = seats[rank].y
      this.yaw = [0.02, 0.17, -0.17][rank]
      // Lean across the gap for the toasts.
      const reach = (at: number) => smooth((t - at + 0.72) / 0.42) - smooth((t - at - 0.3) / 0.42)
      const [first, second] = toasts.map(reach)
      this.x += rank === 0 ? 0.42 * (second - first) : rank === 1 ? 0.5 * first : -0.5 * second
    }
    this.hop = hop
    this.y += hop
    this.yaw += turn
    const rise = -drop + 0.03 * this.beat
    this.hip[1] += rise
    this.shoulders[1] += rise
    this.shoulders[0] = 0.05 + 0.24 * sink - 0.05 * air
    this.nod += 0.17 * air - 0.12 * sink + 0.08
    this.glance = [0, 0.35, -0.35, -0.45, -0.5, 0.5, 0.45, -0.1][rank] + 0.22 * Math.sin(t * 2.7 + this.id * 2)
    this.jaw += 0.3 + 0.35 * air
    for (const [i, sign] of signs.entries()) {
      const limb = this.legs[i]
      limb.thigh = [0, this.hip[1], this.hip[2] + sign * 0.155]
      const tuck = air * (sign === (this.id % 2 ? 1 : -1) ? 0.62 : 0.3)
      limb.ankle = [limb.ankle[0] - tuck * 0.66, 0.095 + tuck * 0.55, limb.ankle[2] + sign * 0.05]
      limb.knee = kneePoint(limb.thigh, limb.ankle, leg, 1)
      limb.toe = -0.5 * air
      const arm = this.arm(sign)
      arm.top = [this.shoulders[0], this.shoulders[1] + 0.046, this.shoulders[2] + sign * this.build.width * 0.3]
      // Fling the arms up on the way off the ground.
      const wave = 0.34 + 0.24 * Math.sin(t * 8.7 + rank * 1.3 + sign)
      const up = 0.76 + 0.24 * air - 0.62 * sink
      const reach = length * 1.88
      arm.hand = [
        arm.top[0] + 0.21 * reach,
        arm.top[1] + reach * 0.93 * Math.cos(wave) * up,
        arm.top[2] + sign * reach * Math.sin(wave + 0.3 * (1 - up)),
      ]
      arm.gesture = 'cheer'
      arm.amount = 1
    }
  }

  // Bring a hand to a point, stopping where the arm runs out.
  carry(sign: number, target: T.Vector3, amount = 1) {
    const arm = this.arm(sign)
    this.reach(sign, target, amount, 'rest')
    const span = new T.Vector3(...arm.hand).sub(new T.Vector3(...arm.top))
    span.clampLength(0, this.build.arm * 1.95)
    arm.hand = span.add(new T.Vector3(...arm.top)).toArray()
  }

  get mouth() {
    const lips = new T.Vector3(0.5, -0.2, 0)
      .multiplyScalar(this.build.head)
      .applyEuler(new T.Euler(this.tilt, this.glance, this.nod, 'YZX'))
      .add(new T.Vector3(...this.head))
    return this.world(lips.toArray())
  }

  world([forward, up, side]: XYZ) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    return new T.Vector3(
      this.x + this.scale * (s * forward - c * side),
      this.y + up * this.scale,
      this.z + this.scale * (c * forward + s * side),
    )
  }
  arm(sign: number) {
    return this.arms[sign > 0 ? 0 : 1]
  }
  elbow(arm: Arm) {
    const { sign, top, hand, gesture, amount } = arm
    const wrist = new T.Vector3(...hand)
    const direction = wrist.clone().sub(new T.Vector3(...top))
    const span = direction.length()
    direction.normalize()
    // Intersect two equal reach spheres, then choose the elbow on the
    // outside of the torso. Keep a little bend even with the arms raised.
    const bend = Math.sqrt(Math.max(0.001, this.build.arm ** 2 - span ** 2 / 4))
    // Bring the elbows forward for the print and out beside the head
    // for the flex. The wipe leads with the wrist, keeping the elbow low.
    const pole = new T.Vector3(-0.46, -1, sign * 0.74)
    if (arm.grip) pole.x += amount * 0.87
    // Sweep behind the paper instead of taking the elbow through it.
    if (gesture === 'flex') {
      pole.lerp(new T.Vector3(0.1, -0.08, sign), amount)
      pole.x -= 6.6 * amount * (1 - amount)
    }
    if (gesture === 'wipe') {
      pole.lerp(new T.Vector3(0.13, -0.45, sign * 0.79), amount)
      pole.y += 3 * amount * (1 - amount)
    }
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    return wrist.addScaledVector(direction, -span * 0.5).addScaledVector(pole, bend)
  }
  get head(): XYZ {
    return [this.shoulders[0] + 0.091, this.shoulders[1] + 0.365, this.shoulders[2]]
  }
  reach(sign: number, target: T.Vector3, amount: number, gesture: Gesture) {
    const { hand } = this.arm(sign)
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    const x = (target.x - this.x) / this.scale,
      z = (target.z - this.z) / this.scale
    hand[0] = mix(hand[0], s * x + c * z, amount)
    hand[1] = mix(hand[1], (target.y - this.y) / this.scale, amount)
    hand[2] = mix(hand[2], s * z - c * x, amount)
    Object.assign(this.arm(sign), { gesture, amount })
  }
}

function highFive(left: Friend, right: Friend, time: number) {
  const delta = time - highFiveAt
  const raised = smooth((delta + 0.86) / 0.61) - smooth((delta - 0.43) / 0.73)
  if (!raised) return
  const a = left.world(left.arm(-1).top)
  const b = right.world(right.arm(1).top)
  const contact = a.lerp(b, 0.5)
  const apart = 0.105 + 0.63 * (1 - bell(delta, 0, delta < 0 ? 0.26 : 0.35))
  contact.y += 0.78 + 0.17 * bell(delta, 0, 0.32)
  contact.z += 0.57
  for (const [rider, side] of [
    [left, -1],
    [right, 1],
  ] as const) {
    const goal = contact.clone()
    goal.x += side * apart
    rider.reach(side, goal, raised, 'five')
  }
}

function backPat(receiver: Friend, friend: Friend, t: number, closing: number) {
  const rest = smooth((closing - 1.16) / 0.71)
  const reach = smooth((t - patCut) / 0.51) - smooth((t - patCut - 1.74) / 0.56) + rest
  if (reach <= 0) return
  const shoulder = receiver.arm(-1).top
  const lift = 1 - Math.max(rest, ...pats.map((at) => bell(t, at, 0.21)))
  const target = receiver.world([shoulder[0] - 0.046, shoulder[1] + 0.169 + 0.166 * lift, shoulder[2] - 0.061])
  friend.reach(1, target, reach, 'pat')
}

// The last joke travels from one side of the group to the other. A
// quick knuckle tap on the left, then eighth drapes an arm over each
// neighbour. Hold the embrace into the first wide shot of the next loop.
function huddle(friends: Friend[], t: number, closing: number) {
  const bump = smooth(closing / 0.49) - smooth((closing - 0.86) / 0.66)
  if (bump) {
    const [a, b] = [friends[5], friends[6]]
    const middle = a.world(a.arm(-1).top).lerp(b.world(b.arm(1).top), 0.5)
    middle.y -= 0.59
    middle.z += 0.89
    const distance = 0.53 - 0.36 * bell(closing, 0.71, 0.29)
    for (const [rider, sign] of [
      [a, -1],
      [b, 1],
    ] as const) {
      const point = middle.clone()
      point.x += sign * distance
      rider.reach(sign, point, bump, 'rest')
    }
  }
  const reach = smooth((closing - 0.25) / 0.78) + 1 - smooth((t - 0.33) / 0.92)
  if (!reach) return
  for (const [neighbour, sign] of [
    [friends[0], 1],
    [friends[2], -1],
  ] as const) {
    const [x, y, z] = neighbour.arm(-sign).top
    const shoulder = neighbour.world([x - 0.137, y + 0.132, z - sign * 0.054])
    friends[7].reach(sign, shoulder, reach, 'pat')
  }
}

// The winner checks the gold is real, laughs, then shows it to everybody.
function testGold(p: Friend, t: number) {
  const taste = smooth((t - biteCut - 0.55) / 0.55) - smooth((t - biteAt - 0.4) / 0.36)
  const raise = smooth((t - raiseAt + 0.42) / 0.46)
  p.glance = mix(p.glance * 0.3, -0.08, taste)
  p.nod = mix(-0.2, 0.05, taste) * (1 - raise) + 0.24 * raise - 0.16 * bell(t, biteAt + 0.12, 0.14)
  p.jaw = mix(0.35, 1.5 - 1.2 * smooth((t - biteAt + 0.05) / 0.12), taste) + raise
  const lips = p.mouth
  const front = p.world([p.shoulders[0] + 0.62, p.shoulders[1] - 0.33, p.shoulders[2] + 0.24])
  // The hand sits beside the rim, which only just reaches the teeth.
  const goal = front.lerp(lips.add(new T.Vector3(-0.26 - medalRadius * 0.46, -0.36, 0.1)), taste)
  const arm = p.arm(1)
  const top = p.world(arm.top)
  goal.lerp(top.add(new T.Vector3(-0.12, p.build.arm * 1.93 * p.scale, 0.42)), raise)
  p.carry(1, goal)
  const fist = p.world([p.hip[0] + 0.24, p.hip[1] + 0.2, p.build.width * -0.42])
  fist.lerp(p.world([p.shoulders[0] + 0.3, p.shoulders[1] + 0.72, -0.62]), raise)
  p.carry(-1, fist)
}

// Two hands meet above the gap, with the medals swinging underneath.
function toast(left: Friend, right: Friend, t: number, at: number) {
  const amount = smooth((t - at + 0.86) / 0.42) - smooth((t - at - 0.46) / 0.4)
  if (amount <= 0) return
  const middle = left.world(left.arm(-1).top).lerp(right.world(right.arm(1).top), 0.5)
  middle.y += 0.86
  middle.z += 0.78
  for (const [rider, sign, side] of [
    [left, -1, -1],
    [right, 1, 1],
  ] as const) {
    const goal = middle.clone()
    goal.x += side * (medalRadius + 0.02)
    rider.carry(sign, goal, amount)
  }
}

function medalParty(friends: Friend[], t: number) {
  for (const [rank, p] of friends.entries()) p.revel(rank, t)
  for (const rank of [0, 1, 2]) {
    const p = friends[rank]
    const sign = medalHand(rank, t)
    // A closed fist around the ribbon, high enough to clear everyone's head.
    const [x, y, z] = p.arm(sign).top
    const sway = 0.13 * Math.sin(t * 5.1 + rank * 1.9)
    const lift = p.build.arm * (1.86 - 0.5 * (p.hop ? 0 : 0.25))
    p.carry(sign, p.world([x + 0.34, y + lift, z + sign * (0.52 + sway)]))
  }
  if (t >= biteCut && t < toastCut) testGold(friends[0], t)
  if (t >= toastCut && t < leapCut) {
    toast(friends[1], friends[0], t, toasts[0])
    toast(friends[0], friends[2], t, toasts[1])
    // Swap hands overhead between the two.
    const swap = bell(t, swapAt, 0.24)
    if (swap) {
      const p = friends[0]
      const over = p.world([p.shoulders[0] + 0.3, p.shoulders[1] + p.build.arm * 1.7, p.shoulders[2]])
      for (const sign of signs) p.carry(sign, over, swap)
    }
  }
  // Point the open cans over the podium.
  for (const [rank, sign] of [
    [3, 1],
    [6, -1],
  ]) {
    const p = friends[rank]
    const [x, y, z] = p.arm(sign).top
    const shake = 0.05 * Math.sin(t * 31)
    p.carry(sign, p.world([x + 0.42, y + 0.5 + shake, z + sign * 0.52]))
  }
}

export const cardWidth = 1.38
export const cardHeight = (cardWidth * printHeight) / printWidth

function passPrint(a: Friend, b: Friend, age: number, reverse: boolean, angle: number) {
  const side = reverse ? -1 : 1
  const offer = smooth(age / 0.72)
  const share = smooth((age - 0.92) / 0.72)
  // Lower the print as the camera catches the reaction. Keep it clear
  // of the shorter rider's elbow on the two lower steps.
  const lower = smooth((age - 2.25) / 0.7)
  const take = smooth((age - 3.32) / 0.91)
  const left = a.world(a.arm(-1).top)
  const right = b.world(b.arm(1).top)
  const center = new T.Vector3().lerpVectors(left, right, 0.5)
  center.add(
    new T.Vector3(
      side * (0.41 * (offer - 1) + 0.3 * take),
      -0.38 - (1 - offer) * 0.34 - lower * 0.17 - take * 0.09 + 0.045 * Math.sin(age * 4),
      (a.seated ? 1.09 - 0.25 * lower : 1.2 + 0.095 * lower) + 0.14 * share - 0.05 * take,
    ).applyAxisAngle(up, angle),
  )
  // The print starts flat in one palm, tips up, then travels into the other.
  const tilt = new T.Euler(
    reverse ? -1.37 + 0.27 * share - take * 0.35 : -1.34 + 0.94 * share - 0.82 * lower - take * 0.13,
    angle + (reverse ? Math.PI : 0) + side * (0.41 - 0.28 * offer - 0.08 * share - 0.32 * take),
    side * (-0.19 + 0.11 * offer + 0.16 * take),
    'YXZ',
  )
  // Reach across the chest with the outside arm. The print keeps the
  // same two contact points even when the camera looks over their backs.
  for (const [rider, edgeSign] of [
    [a, -1],
    [b, 1],
  ] as const) {
    const armSign = -edgeSign
    const paperSide = side * edgeSign
    const holder = paperSide === -1
    const grasp = holder ? 1 - smooth((age - 3.64) / 0.55) : smooth((age - 0.32) / 0.7)
    // Let go around the edge before pointing. Otherwise the fingers
    // behind the print have to pass straight through it.
    const release = holder ? 0 : bell(age, 1.99, 0.6)
    const point = smooth((release - 0.23) / 0.77)
    const edge = new T.Vector3(
      paperSide * (cardWidth / 2 + 0.117 + 0.137 * bell(release, 0.2, 0.2) - 0.15 * point),
      -0.153 + 0.236 * release,
      0.005 + 0.21 * smooth((release - 0.09) / 0.23),
    )
    rider.reach(armSign, edge.applyEuler(tilt).add(center), grasp, 'hold')
    rider.arm(armSign).grip = { paper: tilt, side: paperSide, point }
  }
  return { center, tilt, angle, reverse }
}

// Raise the free hand in an arc, leaving the other one on the print.
function lift(p: Friend, sign: number, target: XYZ, amount: number, gesture: 'flex' | 'wipe') {
  if (amount <= 0) return
  const arm = p.arm(sign)
  const hand = arm.hand
  const arc = 4 * amount * (1 - amount)
  // For a wipe, bring the glove up beside the head before crossing
  // the face. A direct path folds the wrist into its own shoulder.
  const wipe = gesture === 'wipe'
  hand[0] = mix(hand[0], target[0], amount) - (wipe ? 0 : 0.1 * arc)
  hand[1] = mix(hand[1], target[1], amount) + (wipe ? 0.55 * arc : 0)
  hand[2] = mix(hand[2], target[2], amount) + sign * (wipe ? 0.6 : 0.11) * arc
  arm.gesture = gesture
  arm.amount = amount
}

function flex(p: Friend, sign: number, t: number) {
  const strength = smooth(t / 0.49) - smooth((t - 1.36) / 0.53)
  const pump = bell(t, 0.58, 0.29) + 0.6 * bell(t, 1.09, 0.23)
  // Chin up, glance at the bicep, then look back to the other rider.
  p.nod += 0.18 * strength - 0.29 * bell(t, 0.64, 0.36)
  p.glance -= sign * 0.35 * bell(t, 0.64, 0.36)
  const [x, y, z] = p.arm(sign).top
  const length = p.build.arm
  lift(
    p,
    sign,
    [x + 0.17, y + length * (0.78 + 0.13 * pump), z + sign * length * (0.62 - 0.17 * pump)],
    strength,
    'flex',
  )
}

function wipe(p: Friend, sign: number, t: number) {
  const dip = smooth(t / 0.41) - smooth((t - 1.37) / 0.55)
  const shake = Math.sin(11.4 * t) * bell(t, 0.54, 0.56)
  p.glance = mix(p.glance, sign * (0.54 * shake - 0.08), dip)
  p.nod -= dip * 0.15 + 0.065 * bell(t, 1.08, 0.44)
  p.tilt += sign * (0.09 * dip + 0.08 * shake)
  // Sweep the back of the glove across the moving brow. Caps and the
  // visor project further forward than a bare forehead.
  const reach = smooth((t - 0.37) / 0.42) - smooth((t - 1.39) / 0.48)
  const sweep = smooth((t - 0.78) / 0.62)
  const brim = p.id === 0 || p.id === 3 || p.id === 6
  const brow = new T.Vector3(brim ? 0.635 : 0.47, brim ? 0.31 : 0.224, sign * mix(-0.24, 0.35, sweep))
    .multiplyScalar(p.build.head)
    .applyEuler(new T.Euler(p.tilt, p.glance, p.nod, 'YZX'))
    .add(new T.Vector3(...p.head))
  lift(p, sign, brow.toArray(), reach, 'wipe')
}

export function gather(party: Celebration, motion: boolean) {
  const { pair, sharing, reverse, age } = party.shot
  const reply = motion ? party.response : undefined
  const friends = party.avatars.map((id, rank) => new Friend(id, rank, party, motion, rank === reply?.rank))
  const t = motion ? party.time : highFiveAt
  const partying = party.partyPose(motion)
  if (partying !== undefined) {
    medalParty(friends, partying)
    const shout = motion && party.voice
    if (shout) friends[shout.rank].jaw += 1.2 * bell(shout.age, 0.3, 0.4)
  } else if (!sharing) {
    highFive(friends[1], friends[0], t)
    backPat(friends[3], friends[4], motion ? t : patCut + 0.84, motion ? party.closingAge : -1)
    if (motion) huddle(friends, t, party.closingAge)
  }
  const card = sharing
    ? passPrint(friends[pair[0]], friends[pair[1]], motion ? age : 2.9, motion && reverse, pairAngle(pair))
    : undefined
  if (reply) {
    const { rank, sign, kind, age } = reply
    const rider = friends[rank]
    if (kind === 'flex') flex(rider, sign, age)
    if (kind === 'wipe') wipe(rider, sign, age)
    const voice = party.voice
    if (voice?.cheer) {
      const shout = smooth(voice.age / 0.12) - smooth((voice.age - 0.43) / 0.39)
      rider.jaw += 1.38 * shout
      rider.nod += 0.16 * shout
    } else if (voice) rider.jaw += bell(voice.age, kind === 'flex' ? 0.21 : 0.32, 0.39)
  }
  const chat = motion && party.conversation
  if (chat) {
    const look = smooth(chat.t / 0.48) * smooth((chat.end - chat.t) / 0.5)
    for (const [i, rank] of chat.pair.entries()) {
      const rider = friends[rank]
      rider.glance = mix(rider.glance, signs[i] - rider.yaw, 0.78 * look)
    }
    if (chat.line) {
      const { rank, other, age } = chat.line
      const speaker = friends[rank]
      speaker.jaw += bell(age, 0.35, 0.35) * (0.48 + 0.27 * Math.sin(age * 25 + speaker.id))
      friends[other].nod -= 0.08 * bell(age, 0.5, 0.2)
    }
  }
  return { friends, card }
}

function holdPhoto(b: Batch, rider: Friend, arm: Arm) {
  const { paper, side, point } = arm.grip!
  // Work in the plane of the print. A thumb holds down the near edge,
  // fingers curl behind it. The index finger briefly points at the shot.
  const rotation = new T.Euler(paper.x, paper.y - rider.yaw + Math.PI / 2, paper.z, 'YXZ').reorder('YZX')
  b.push(...arm.hand, rotation.x, rotation.y, rotation.z, arm.amount)
  const skin = roster[rider.id].skin
  const joint: XYZ = [-side * 0.071, 0.024 - 0.034 * point, 0.051]
  const thumb: XYZ = [-side * (0.118 - 0.049 * point), 0.051 - 0.094 * point, 0.026 + 0.03 * point]
  b.beam(skin, [-side * 0.025, -0.009, 0.038], joint, 0.034)
  b.ball(skin, ...joint, 0.032)
  b.beam(skin, joint, thumb, 0.03, 'taper')
  b.ball(skin, ...thumb, 0.026)
  for (let i = 0; i < 4; i++) {
    const index = i === 0
    const y = 0.044 - i * 0.033
    const tip: XYZ = [
      -side * (0.125 + (index ? 0.069 : -0.052) * point - i * 0.008),
      y + (index ? 0.021 : -0.014) * point,
      -0.031 - (index ? 0.077 : 0.042) * point,
    ]
    b.beam(skin, [-side * 0.036, y, -0.053], tip, 0.022)
    b.ball(skin, ...tip, 0.022)
  }
  b.pop()
}

function drawArm(b: Batch, rider: Friend, arm: Arm) {
  const { sign, top, hand, gesture, amount } = arm
  const { id } = rider
  const elbow = rider.elbow(arm)
  sleeve(b, id, sign, top, elbow.toArray(), hand, true, arm.grip ? amount : 0)
  if (gesture === 'rest' || gesture === 'flex' || gesture === 'wipe' || amount < 0.01) return
  if (arm.grip) return holdPhoto(b, rider, arm)
  const skin = roster[id].skin
  const cheer = gesture === 'cheer'
  const up = cheer || gesture === 'five'
  // Palms meet across the frame for a high five, and face the crowd to cheer.
  b.push(...hand, 0, cheer ? Math.PI / 2 : up ? -rider.yaw : 0, 0)
  if (cheer) {
    const thumb: XYZ = [-sign * 0.15, 0.085, 0.02]
    b.beam(skin, [-sign * 0.04, 0.02, 0.02], thumb, 0.027)
    b.ball(skin, ...thumb, 0.027)
  }
  if (up)
    b.ball(id === 3 ? skin : id === 6 ? roster[id].color : '#141326', 0, 0.053, sign * 0.018, 0.091, 0.078, 0.046)
  for (let i = 0; i < 4; i++) {
    const spread = (i - 1.5) * 0.041
    const length = amount * [0.167, 0.181, 0.16, 0.128][i]
    const end: XYZ = up ? [spread * 1.24, length + 0.054, sign * 0.043] : [length, -0.04, spread]
    b.beam(skin, up ? [spread, 0.09, sign * 0.021] : [0.024, 0, spread], end, 0.024 * amount)
    b.ball(skin, ...end, 0.024 * amount)
  }
  b.pop()
}

export function drawFriend(b: Batch, p: Friend) {
  const { id, hip, shoulders, scale, time, build, beat } = p
  const { head, width } = build
  b.push(p.x, p.y, p.z, 0, p.yaw - Math.PI / 2, 0, scale)
  for (const [i, limb] of p.legs.entries()) {
    const { thigh, knee, ankle, toe } = limb
    if (!p.seated) b.ball('#251627', ankle[0] + 0.051, 0.007 - p.hop / scale, ankle[2], 0.29, 0.01, 0.134)
    trousers(b, id, thigh, knee, ankle, true, 1, width, toe, -signs[i] * 0.19)
  }
  for (const arm of p.arms) drawArm(b, p, arm)
  b.ball('#201c2a', ...hip, 0.252 * width, 0.211, 0.29 * width)
  jacket(b, id, hip, shoulders, true, time, width)
  const center = p.head
  b.beam(roster[id].skin, shoulders, [center[0] - 0.063, center[1] - 0.024, center[2]], 0.127 * width)
  b.push(...center, p.tilt, p.glance, p.nod, head)
  const smile = finishPose(3, 1.5 + 0.32 * beat, 1)
  smile.jaw = p.jaw
  face(b, id, true, time, smile, false, 0, { laugh: p.laugh })
  b.pop()
  b.pop()
}
