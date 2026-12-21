import { mix, smooth } from '../game/math.ts'
import type { Rider } from '../game/rider.ts'
import type { XYZ } from './batch.ts'

// The first foot slips out in front. The frame fishtails away while
// the rider slides past it, then both settle into the stopped pose.
export function carrySlidePose(r: Rider) {
  if (!r.carrySlide || !r.crash || !r.staminaAtFall) return
  const t = 1 - r.crash / r.staminaAtFall.duration
  const side = Math.cos(r.travelYaw) < 0 ? -1 : 1
  const plant = smooth(t / 0.2) * (1 - smooth((t - 0.76) / 0.24))
  const fall = smooth((t - 0.12) / 0.35) * (1 - smooth((t - 0.67) / 0.31))
  const kick = smooth((t - 0.16) / 0.35) * (1 - smooth((t - 0.62) / 0.24))
  const sweep = smooth((t - 0.04) / 0.39) * (1 - smooth((t - 0.64) / 0.32))
  const slide = smooth((t - 0.15) / 0.51) * (1 - smooth((t - 0.68) / 0.29))
  return {
    side,
    plant,
    fall,
    kick,
    land: smooth((t - 0.7) / 0.3),
    hipX: -0.18 + 0.73 * slide,
    hipZ: side * (0.49 + 0.6 * slide),
    // Lay the frame down on the outside bar, rear wheel first.
    roll: -side * 1.36 * fall,
    yaw: -side * (0.88 * sweep + 0.11 * Math.sin(t * Math.PI * 4) * plant),
    bikeX: 0.36 * sweep - 0.27 * slide,
    bikeZ: -side * 0.53 * sweep,
  }
}

type Slide = NonNullable<ReturnType<typeof carrySlidePose>>

export function slideTorso(p: Slide, hip: XYZ, shoulders: XYZ, leg: number) {
  const length = Math.hypot(shoulders[0] - hip[0], shoulders[1] - hip[1])
  const angle = mix(Math.atan2(shoulders[1] - hip[1], shoulders[0] - hip[0]), 1.26 + 0.84 * p.kick, p.plant)
  hip[0] = mix(hip[0], p.hipX, p.plant)
  hip[1] = mix(hip[1], mix(leg * 1.81, 0.265, p.fall), p.plant)
  hip[2] = mix(hip[2], p.hipZ, p.plant)
  shoulders[0] = hip[0] + Math.cos(angle) * length
  shoulders[1] = hip[1] + Math.sin(angle) * length
  shoulders[2] = mix(shoulders[2], hip[2] + p.side * 0.14 * p.fall, p.plant)
}

export function slideFoot(p: Slide, foot: XYZ, hip: XYZ, sign: number, leg: number) {
  const lead = sign === p.side
  const amount = lead ? p.plant : p.fall
  const reach = lead ? 0.23 + 1.65 * p.kick : 0.34 + 0.64 * p.kick
  foot[0] = mix(foot[0], hip[0] + reach * leg, amount)
  foot[1] = mix(foot[1], 0.115 + (lead ? 0.046 : 0) * p.kick, amount)
  foot[2] = mix(foot[2], hip[2] + sign * (lead ? 0.35 : 0.26), amount)
}

export function slideHand(p: Slide, hand: XYZ, shoulder: XYZ, sign: number, arm: number) {
  // Brace behind the hip on the near palm. The other arm reaches
  // towards the escaping bars and draws the bike in on recovery.
  const near = sign === p.side
  const y = near ? Math.max(0.11, shoulder[1] - 1.74 * arm) : shoulder[1] - 0.77 * arm
  hand[0] = mix(hand[0], shoulder[0] + arm * (near ? -0.7 : 1.28), p.plant)
  hand[1] = mix(hand[1], y, p.plant)
  hand[2] = mix(hand[2], shoulder[2] + sign * arm * (near ? 0.49 : 1.19), p.plant)
}
