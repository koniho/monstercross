import { clamp, mix, signed, smooth, TAU } from './game/math.ts'
import type { Controls } from './game/rider.ts'

export const tapLimit = 0.24

// Thumb movement is measured from the initial contact, in stick radii.
// Steering and braking use independent axes so a diagonal can do both.
export class TouchControls {
  driving = false
  steer = 0
  brake = 0
  carry = false
  brakeHeld = false
  private aim?: number
  private weight = 0
  private overshoot = 0
  private hop?: { elapsed: number; launch: boolean; swiped: boolean }
  private pulse = false
  private boost = false

  // Screen directions cover a full turn. Correct for the foreshortened
  // ground in the practice field, then feed a normal steering command to
  // the bike. There is no line to follow and the tyres still limit the turn.
  point(x: number, y: number, vertical: number, bearing = 0) {
    this.driving = true
    this.weight = smooth((Math.hypot(x, y) - 0.2) / 0.31)
    this.aim = this.weight ? Math.atan2(y / vertical, x) - bearing : undefined
    if (!this.weight) this.steer = 0
  }

  private steerTo(heading: number) {
    if (this.aim === undefined) return 0
    const error = signed(this.aim - heading, TAU)
    // A point directly behind the wheel can go either way. Don't
    // reverse an ongoing U-turn because of a couple of noisy pixels.
    if (Math.abs(error) > Math.PI - 0.22 && Math.abs(this.steer) > 0.5) return Math.sign(this.steer) * this.weight
    return Math.sign(error) * clamp((Math.abs(error) - 0.06) * 3.5, 0, 1) * this.weight
  }

  drag(x: number, y: number) {
    this.driving = true
    this.aim = undefined
    // Allow a little travel past the rim to hold full lock. Absorb the
    // rest so long swipes unwind promptly, but never steer the other way
    // until the thumb has actually crossed its original contact point.
    this.overshoot = clamp(this.overshoot, x - 1.2, x + 1.2)
    this.overshoot = clamp(this.overshoot, Math.min(0, x), Math.max(0, x))
    const dx = clamp(x - this.overshoot, -1, 1)
    // The first part of a sweep trims the heading. Bring the gain back
    // up in the outside half so hairpins still get full lock at the rim.
    const amount = clamp((Math.abs(dx) - 0.18) / 0.82, 0, 1)
    const gain = 0.16 + amount * (1.26 - 0.42 * amount)
    this.steer = amount ? Math.sign(dx) * amount * gain : 0
    // The thumb naturally arcs down on a long sideways sweep. Curve the
    // brake threshold with it, preserving the full simultaneous brake/turn.
    const arc = 0.18 * clamp((Math.abs(x) - 0.45) / 0.55, 0, 1)
    const slow = y > (this.brake ? 0.34 : 0.58) + arc
    this.brake = slow ? mix(0.26, 1, clamp((y - 0.58 - arc) / (0.42 - arc), 0, 1)) : 0
    return dx
  }

  coast() {
    this.driving = false
    this.aim = undefined
    this.steer = this.brake = this.overshoot = 0
  }

  pressHop(launch: boolean) {
    this.hop = { elapsed: 0, launch, swiped: false }
    if (launch) this.pulse = true
  }

  // Swiping consumes the tap even if the rack is empty. The race owns
  // spending the can and playing the effect, once per successful boost.
  swipeUp() {
    if (!this.hop || this.hop.swiped) return
    this.hop.swiped = true
    this.boost = true
  }

  releaseHop(cancel = false) {
    const press = this.hop
    if (!press) return
    if (cancel) {
      this.boost = this.pulse = false
    } else if (!press.swiped && !press.launch && press.elapsed < tapLimit) this.pulse = true
    this.hop = undefined
  }

  clear() {
    this.coast()
    this.hop = undefined
    this.brakeHeld = this.carry = this.boost = this.pulse = false
  }

  apply(input: Controls, dt: number, heading?: number) {
    const press = this.hop
    if (press) press.elapsed += dt
    const sprint = !!press && !press.swiped && press.elapsed >= tapLimit
    if (this.driving) {
      if (heading !== undefined) this.steer = this.steerTo(heading)
      input.touchSteering = true
      input.steer = this.steer
      input.brake = this.brake > 0
      if (this.brake) input.brakePressure = this.brake
      input.pedal = !input.brake
    }
    if (this.brakeHeld && heading !== undefined) {
      input.brake = true
      input.brakePressure = 1
      input.sprint = input.pedal = false
    }
    if (sprint && !input.brake) input.pedal = input.sprint = true
    input.carry ||= this.carry
    input.action ||= this.pulse
    input.boost ||= this.boost && !input.brake
    this.pulse = this.boost = false
  }
}
