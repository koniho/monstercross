import { axleHeight, frontAxle } from '../game/barriers.ts'
import type { Course, Frame } from '../game/course.ts'
import { foothold } from '../game/stride.ts'
import { clamp, mix, smooth, TAU } from '../game/math.ts'
import { barContact, type Rider } from '../game/rider.ts'
import type { XYZ } from './batch.ts'

// The bike rotates around the stopped front hub, independently of the
// rider. The clock is simulation time so pausing also freezes the roll.
export function tumblePose(r: Rider) {
  if (!r.overBars || !r.crash) return
  const elapsed = r.overBars - r.crash
  const contact = barContact(r.overBars)
  const t = elapsed / contact
  // Favour the camera on straight hits. On a glancing hit, roll away
  // from the plank so there's room to plant both feet for the dive.
  const near = Math.cos(r.travelYaw) < 0 ? -1 : 1
  const across = r.boardHit ? Math.sin(r.yaw) * (Math.cos(r.yaw) < 0 ? -1 : 1) : 0
  const side = across * near > 0.1 ? -near : near
  const glancing = smooth((Math.abs(across) - 0.55) / 0.45)
  const sideways = 1.22 + 1.15 * glancing
  // Side-on, the outside pedal reaches the board before the hips do.
  // Rise off it early, before the legs sweep across the plank.
  const lift = (0.57 + 0.42 * glancing) * Math.sin(Math.PI * clamp(t / 0.72, 0, 1))
  // Spend some of the extra recovery on the ground. Stretching every
  // frame equally would make the hardest hit look like slow motion.
  const getUp = mix(contact * 1.36, r.overBars, r.barImpact * 0.32)
  const recovery = clamp((elapsed - getUp) / (r.overBars - getUp), 0, 1)
  // The rear wheel is still almost vertical on impact. The frame
  // topples to the far side a beat after the rider rolls through.
  const topple = smooth((t - 1.19) / 0.48)
  const collect = smooth((recovery - 0.32) / 0.42)
  const roll = -side * 1.4 * topple * (1 - collect)
  const pitch = (-1.51 * smooth(t / 0.88) + 0.58 * topple) * (1 - collect)
  const c = Math.cos(pitch),
    s = Math.sin(pitch)
  // Finish the roll on the far side, tuck the feet under, then spring
  // back over the board. Turn to face the bike before the arms extend.
  const rising = smooth((recovery - 0.02) / 0.4)
  const rotation = -3.86 * smooth(t / 1.36) - (TAU - 3.86) * smooth((recovery - 0.01) / 0.31)
  const release = smooth((t - 0.22) / 0.23) * (1 - smooth((recovery - 0.72) / 0.2))
  const tuck = smooth((t - 0.35) / 0.47) * (1 - rising)
  const push = smooth((recovery - 0.035) / 0.255)
  const dive = smooth((recovery - 0.16) / 0.21) * (1 - smooth((recovery - 0.53) / 0.26))
  const turn = smooth((recovery - 0.47) / 0.27)
  const flight = clamp((recovery - 0.135) / 0.74, 0, 1)
  const arc = 4 * flight * (1 - flight)
  const land = smooth((recovery - 0.79) / 0.21)
  // Roll across the far edge of the board at low speed so the shoulder
  // can land close to the plank without bringing the head back through it.
  const short = Math.max(0, -r.barThrow)
  const twist = 0.24 + 0.88 * short * smooth((t - 0.42) / 0.47)
  // At close range, lift the hands before turning back toward the bike.
  const faceBike = smooth((recovery - 0.035 - short * 0.16) / (0.255 - short * 0.09))
  const yaw = mix(twist * release, Math.PI + 0.2, faceBike)
  const travel = Math.min(1, t / (r.boardHit ? 1.14 - 0.25 * short : 1.25))
  const forward = smooth(travel) + 0.78 * travel * (1 - travel) ** 2
  // Carry the extra travel through the shoulder roll. Reaching full
  // extension after the knees tuck leaves room before the next plank.
  // Cover the extra ground early in the return dive to clear the first.
  const reach = 4.62
  const extra = Math.max(0, r.barThrow) * smooth((t - 0.22) / 1.26) * (1 - smooth(flight / 0.7))
  return {
    bikeX: frontAxle * (1 - c) + axleHeight * s,
    bikeY: axleHeight * (1 - c) - frontAxle * s,
    pitch,
    roll,
    rotation,
    bodyPitch: rotation - 0.8 * dive,
    yaw: -side * mix(yaw, TAU, turn),
    push,
    dive,
    arc,
    land,
    release,
    // Catch the bars just before the feet come back down.
    hands: release * (1 - smooth((recovery - 0.7) / 0.12)),
    tuck,
    // Hip offsets in the bike's local plane.
    x: forward * ((reach - 0.57 * short) * (1 - smooth(flight)) + reach * extra),
    z: side * sideways * smooth(t / 0.98) * (1 - smooth(flight)),
    lift: lift + 1.14 * arc - 0.14 * Math.sin(Math.PI * land),
    ground: smooth((t - 0.57) / 0.66) * (1 - rising),
    brace: smooth((t - 0.38) / 0.34) * (1 - smooth((t - 1) / 0.31)),
    sweep: smooth((t - 1) / 0.64),
    bank: -0.58 * side * smooth((t - 0.86) / 0.48) * (1 - rising),
    rising,
    shoulder: smooth((recovery - 0.72) / 0.28),
    side,
  }
}

type Tumble = NonNullable<ReturnType<typeof tumblePose>>

// At the bottom of a run-up the grade under the rear wheel is almost
// flat. Support the roll on the treads ahead of the bars instead.
export function tumblePlane(course: Course, r: Rider, f: Frame, p: Tumble, tilt: number) {
  const yaw = f.yaw + r.yaw
  const supports = [0, 1, 2.8, 4.7].map((distance) => {
    const tread = foothold(course, r, f, 0, distance)
    const x = (tread.x - f.x) * Math.cos(yaw) + (tread.z - f.z) * Math.sin(yaw)
    return { x, y: tread.y - f.y }
  })
  const base = supports[0]
  const end = supports[supports.length - 1]
  const grade = (end.y - base.y) / Math.max(1, end.x - base.x)
  const rise = Math.max(0, ...supports.map(({ x, y }) => y - grade * x))
  const blend = smooth(p.x / 1.35)
  return { tilt: mix(tilt, Math.atan(grade), blend), height: rise * blend }
}

// Keep the head and jacket clear of the ground while rolling over the
// shoulder. Use the actual build so a taller rider has room to tuck.
export function tumbleHeight(p: Tumble, hip: XYZ, shoulders: XYZ, head: XYZ, size: number) {
  // Match the rig's local roll, then pitch. The nearer shoulder now
  // contacts the ground first, even when the rider faces the other way.
  const roll = Math.sin(p.bank)
  const height = (point: XYZ) => {
    const up = (point[1] - hip[1]) * Math.cos(p.bank) - (point[2] - hip[2]) * roll
    return (point[0] - hip[0]) * Math.sin(p.bodyPitch) + up * Math.cos(p.bodyPitch)
  }
  return Math.max(
    mix(hip[1] + p.lift, 0.43, p.ground),
    0.4 + 0.24 * Math.abs(roll) - height(shoulders),
    0.81 * size - height(head),
  )
}

// Solve the moving hands in the rider's rotating frame. Reach out for
// the dirt, then draw both elbows in as the shoulder takes the impact.
export function braceHand(p: Tumble, hand: XYZ, shoulder: XYZ, sign: number, arm: number, hip: XYZ, y: number) {
  const c = Math.cos(p.bodyPitch),
    s = Math.sin(p.bodyPitch)
  const height = y + (shoulder[0] - hip[0]) * s + (shoulder[1] - hip[1]) * c
  const dx = (1.28 - 0.98 * p.brace - 1.05 * p.sweep) * arm
  const dy = mix((-0.87 + 1.47 * p.sweep - 1.67 * p.rising) * arm, Math.max(0.09 - height, -1.87 * arm), p.brace)
  // Stay on the hoods through the first pitch. Release both hands as
  // the chest clears the stem. The rotation here is around the hip.
  const bx = hand[0] * Math.cos(p.pitch) - hand[1] * Math.sin(p.pitch) + p.bikeX - hip[0] - p.x
  const by = hand[0] * Math.sin(p.pitch) + hand[1] * Math.cos(p.pitch) + p.bikeY - y
  // Lead the return with the hands, then fold the elbows into the catch.
  const reach = mix(c * dx + s * dy, arm * (0.68 + 1.02 * p.dive), p.push)
  const drop = mix(-s * dx + c * dy, arm * (-0.98 + 1.62 * p.dive), p.push)
  hand[0] = mix(hip[0] + c * bx + s * by, shoulder[0] + reach, p.hands)
  hand[1] = mix(hip[1] - s * bx + c * by, shoulder[1] + drop, p.hands)
  hand[2] = mix(hand[2] - p.z, shoulder[2] + sign * (0.19 + 0.24 * p.brace - 0.18 * p.dive), p.hands)
}

export function kickFoot(p: Tumble, ankle: XYZ, hip: XYZ, sign: number, leg: number, height: number) {
  const lead = sign * p.side
  const c = Math.cos(p.rotation),
    s = Math.sin(p.rotation)
  const dx = leg * (1.21 - 1.05 * p.rising + 0.32 * lead)
  const dy = Math.max(0.17 - height, -leg * 1.68)
  const x = mix(leg * (-0.53 + lead * 0.68), c * dx + s * dy, p.sweep)
  const y = mix(leg * (-1.38 - lead * 0.38), -s * dx + c * dy, p.sweep)
  // Trail both feet behind the hips, split them to clear the saddle.
  const trail = mix(x, leg * (-0.31 - 1.03 * p.dive + 0.17 * lead), p.push)
  const fold = mix(y, leg * (-1.36 + 0.32 * p.dive - 0.17 * lead), p.push)
  ankle[0] = mix(ankle[0], hip[0] + trail, p.release)
  // Absorb the catch at the knees without pushing a planted sole into the ground.
  ankle[1] = mix(ankle[1] - Math.min(0, p.lift), hip[1] + fold, p.release)
  ankle[2] = mix(ankle[2], hip[2] + sign * (0.35 + 0.14 * p.tuck), p.release)
}
