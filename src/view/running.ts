import { bikeSlope, type Course } from '../game/course.ts'
import { clamp, mix, signed, smooth, TAU } from '../game/math.ts'
import type { Rider } from '../game/rider.ts'
import { foothold, reach, stance, trackWidth } from '../game/stride.ts'
import type { XYZ } from './batch.ts'

import { riderScale } from '../game/barriers.ts'
export { riderScale }
type Shoe = { ankle: XYZ; pitch: number; yaw: number; roll: number }

function blend(a: Shoe, b: Shoe, t: number): Shoe {
  return {
    ankle: [mix(a.ankle[0], b.ankle[0], t), mix(a.ankle[1], b.ankle[1], t), mix(a.ankle[2], b.ankle[2], t)],
    pitch: mix(a.pitch, b.pitch, t),
    yaw: mix(a.yaw, b.yaw, t),
    roll: mix(a.roll, b.roll, t),
  }
}

// Roll from the heel onto the ball of the boot. Undo the boot transform
// about that pivot, so raising the heel doesn't pull the toe off its mark.
function grounded(x: number, y: number, z: number, yaw: number, tilt: number, roll: number, phase: number): Shoe {
  const heel = 1 - smooth(phase / 0.17)
  const pitch = tilt + 0.115 * heel - 0.93 * smooth((phase - 0.53) / 0.47)
  const along = 0.215 * Math.cos(pitch) + 0.095 * Math.cos(roll) * Math.sin(pitch)
  const across = -0.095 * Math.sin(roll)
  const height = 0.095 * Math.cos(roll) * Math.cos(pitch) - 0.215 * Math.sin(pitch)
  return {
    ankle: [
      x - along * Math.cos(yaw) - across * Math.sin(yaw),
      y + height + 0.035 * heel,
      z + along * Math.sin(yaw) - across * Math.cos(yaw),
    ],
    yaw,
    pitch,
    roll,
  }
}

// One step from touchdown to the other shoe's touchdown. The close-up
// runs on a flat plane, at the same stride phase as the full race.
export function runningPose(r: Rider, leg: number, course?: Course) {
  // Blend out of the actual push-off stride, then into distance zero
  // of the landing stride. Neither boot has a world-space pin in flight.
  const h = r.hurdle
  const arc = h ? r.airTime / h.duration : 0
  const tuck = smooth(arc / 0.28) * smooth((1 - arc) / 0.31)
  const tip = r.carry ? r.hurdlePrep * smooth(1 - arc / 0.5) : 0
  const stride = h && arc < 0.5 ? h.push : r.stride
  const side = stride?.side ?? (h && arc >= 0.5 ? h.lead : r.id % 2 ? -1 : 1)
  const length = stride?.length ?? 2.55
  const d = stride?.distance ?? 0
  const phase = d / length
  const load = Math.min(1, d / stance)
  const flight = Math.max(0, (d - stance) / (length - stance))
  const moving = smooth(r.speed / 4.5)
  const f = course?.frame(r.position, r.side)
  const yaw = f ? f.yaw + r.yaw : 0
  const slope = f ? clamp(bikeSlope(f, r.yaw), -0.8, 0.8) : 0
  const climb = Math.max(0, slope)
  const ground = (sign: number, ahead: number, contact: number, lock = false) => {
    if (!course || !f) return grounded(ahead / riderScale, 0, (sign * trackWidth) / riderScale, 0, 0, 0, contact)
    const p = lock && stride && !h ? stride.plant : foothold(course, r, f, sign, ahead)
    const x = p.x - f.x,
      z = p.z - f.z
    return grounded(
      (x * Math.cos(yaw) + z * Math.sin(yaw)) / riderScale,
      (p.y - f.y) / riderScale,
      (z * Math.cos(yaw) - x * Math.sin(yaw)) / riderScale,
      signed(yaw - p.yaw, TAU),
      p.tilt,
      p.roll,
      contact,
    )
  }
  const legPose = (sign: number): Shoe => {
    const air = (x: number, y: number, pitch: number): Shoe => ({
      ankle: [x * leg, y * leg, 0.225 * sign],
      pitch,
      roll: 0,
      yaw: 0,
    })
    // Keep the heel folded through the first contact on a short bound.
    const heel = h ? smooth((arc - 0.7) / 0.23) : r.landing / 0.19
    const kick = air(-1.36 + 0.14 * heel, 1.26 + 0.14 * heel, -1.19)
    let shoe: Shoe
    if (sign === side) {
      // Stay over one piece of ground, then snap the heel up behind.
      shoe = ground(sign, reach - d, load, true)
      if (flight) {
        // Release the toe in metres. A long airborne bound mustn't pull
        // the trailing leg beyond its reach while the body moves ahead.
        const lift = Math.min(1, (d - stance) / Math.min(1.35, length - stance))
        const pull = 1 - (1 - lift) ** 2
        const sweep = Math.sin(Math.PI * flight)
        shoe = blend(shoe, kick, pull)
        shoe.ankle[0] -= 0.085 * sweep
        shoe.ankle[1] += (0.084 + 0.18 * climb) * sweep
      }
    } else {
      // Fold the lower leg tightly, drive the knee ahead of the wheel,
      // then open the shin and sweep the foot back into ground contact.
      const knee = air(0.24, 1.19 + 0.25 * climb, -0.55)
      if (phase < 0.5) {
        const t = phase * 2
        shoe = blend(kick, knee, t * t * (2 - t))
        const fold = Math.sin(Math.PI * t)
        shoe.ankle[1] += leg * 0.346 * fold
        shoe.pitch -= 0.34 * fold
      } else {
        const t = (phase - 0.5) * 2
        shoe = blend(knee, air(1.085, 0.51 + 0.68 * climb, 0.174), t * (2 - t))
        if (phase > 0.71) {
          const target = ground(sign, reach + length - d, 0)
          shoe = blend(shoe, target, smooth((phase - 0.71) / 0.29))
        }
      }
    }
    if (moving < 1) shoe = blend(ground(sign, 0.13 + 0.11 * sign, 0.4), shoe, moving)
    if (!h) return shoe
    // Drive the leading knee over the cap before unfolding the shin.
    // Keep the trailing heel up until the far edge has passed under it.
    const strideOver =
      sign === h.lead
        ? blend(air(0.48, 1.16, -0.41), air(1.29, 0.56, 0.19), smooth((arc - 0.25) / 0.45))
        : air(-1.27, 1.34 + 0.23 * Math.sin(Math.PI * arc), -1.18)
    return blend(shoe, strideOver, tuck)
  }
  const right = legPose(1),
    left = legPose(-1)
  const yieldKnee = r.landing ? Math.sin((Math.PI * r.landing) / 0.19) : 0
  const weight = Math.sin(Math.PI * load) * moving * (1 - tuck) + 0.42 * yieldKnee
  const pump = mix(Math.cos(Math.PI * (phase + 0.1)) * side * moving, h?.lead ?? 0, tuck)
  const bound = Math.sin(Math.PI * flight) * moving * (1 - tuck)
  const hip: XYZ = [-0.1, leg * (1.73 - 0.24 * weight + 0.23 * bound - 0.09 * tuck), 0.065 * pump]
  if (course?.stairs(r.position, r.side)) hip[1] += 0.29 * climb
  // Let the loaded knee yield rather than stretch the shin on a riser.
  for (const shoe of [left, right]) {
    const [x, y, z] = shoe.ankle
    const spread = (x - hip[0]) ** 2 + (z - hip[2] - 0.155 * (shoe === right ? 1 : -1)) ** 2
    hip[1] = Math.min(hip[1], y + Math.sqrt(Math.max(0, (1.986 * leg) ** 2 - spread)))
  }
  return { left, right, weight, pump, hip, climb, moving, tuck, tip }
}
