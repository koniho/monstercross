import type { Traffic } from './traffic.ts'
import { brushTape, onTape } from './turns.ts'
import { streetGap, tapeClearance } from './shortcut.ts'
import { boardGap, upcomingGap, hopImpulse, hopGravity, plankCycle, wheelReach } from './barriers.ts'
import { betweenExitPosts, fence, fieldExit, fieldPlank } from './field.ts'
import { advanceHurdle, startHurdle, stepRunner } from './stride.ts'
import { rivals } from './ai.ts'
import { part } from './profile.ts'
import type { MudTracks } from './mud.ts'
import { bikeSlope, onTreads, surfaces, treads, type Course, type Weather } from './course.ts'
import { clamp, mix, signed, smooth, TAU } from './math.ts'
import {
  barContact,
  barImpact,
  carryTime,
  hopBuffer,
  hopCue,
  hopWindow,
  isRunning,
  onWheels,
  packedSandGrip,
  sandContact,
  spinWheels,
  STEP,
  type Controls,
  type RaceEvent,
  type Rider,
} from './rider.ts'

export interface Physics {
  traffic?: Traffic
  time: number
  course: Course
  weather: Weather
  mud: MudTracks
  wear: Float32Array
  levels: number[]
  difficulty: number
  emit: (kind: RaceEvent, rider: number, value?: number) => void
}

const dt = STEP
// Technique has twice the influence of the tyres. Filling both rows keeps
// the same upper limit on how fast the bike can change direction.
export const corneringLevel = (wheels: number, skills: number) => (wheels + 2 * skills) / 3

// A critically damped bar response. Integrate the spring analytically to
// keep it stable even when both keys are flicked within a single frame.
// Reverse quickly through centre, then ease into the new side normally.
function steerBars(r: Rider, target: number, cornering: number, touch = false) {
  const delta = r.steer - target
  const reverse = r.steer * target < 0
  // A dragging thumb already travels through the intermediate steering
  // values. Shorten the spring's lag without changing maximum turn speed.
  const response = reverse ? 35 : Math.abs(target) < Math.abs(r.steer) ? 27 : 18
  const rate = response * (touch ? 2 : 1) + cornering * 1.05
  const fade = Math.exp(-rate * dt)
  const travel = (r.steerRate + rate * delta) * dt
  const next = (delta + travel) * fade
  if (next * delta <= 0 || Math.abs(next) < 0.0005) {
    r.steer = target
    r.steerRate = 0
  } else {
    r.steer = target + next
    r.steerRate = (r.steerRate - rate * travel) * fade
  }
}

function startBoost(r: Rider, seconds: number) {
  r.boost = Math.min(3, r.boost + seconds)
  r.boostTime = r.boost
  r.wheelie = 0.28
}

function crash(p: Physics, r: Rider, cause?: 'stairs' | 'plank' | 'dog' | 'door' | 'carry') {
  // A mistimed dismount still pays the regular fall penalty. The rider
  // slides alongside the bike instead of going over a stopped front wheel.
  r.carrySlide = cause === 'carry'
  const obstacle = cause === 'carry' ? undefined : cause
  // The field keeps its class-based recovery. Player equipment never
  // shortens a fall at the same impact speed.
  const rivalLevel = r.id ? p.difficulty : 0
  const base = obstacle === 'stairs' ? 0.96 - rivalLevel * 0.045 : 0.76 - rivalLevel * 0.057
  // Read impact speed before stopping the bike. On stairs the risers
  // have already scrubbed it to zero when the rider tips over.
  r.barImpact = obstacle ? barImpact(r.speed) : 0
  r.overBars = obstacle ? base * 1.3 * (1 + 1.5 * r.barImpact) : 0
  r.sandFallTime = !obstacle && r.surface === 'sand' ? 1.28 - rivalLevel * 0.045 : 0
  r.crash = r.overBars || r.sandFallTime || base
  // Charge the fall once, even when the ground-contact sound comes later.
  // The meter can replay the loss using the same clock as the rider.
  r.staminaAtFall = { value: r.stamina, duration: r.crash }
  r.staminaPickup = undefined
  r.sandTime = r.sandGrip = 0
  r.stamina = r.overBars ? 0 : r.stamina * 0.7
  if (!r.stamina) r.exhausted = true
  r.recovery = r.crash + 0.7
  // A missed foot plant leaves the bike moving in its original direction.
  // Ground drag below spends that momentum over the slide.
  if (r.carrySlide && !r.skid) r.travelYaw = p.course.yaw(r.position) + r.yaw
  r.speed *= r.carrySlide ? 0.74 : 0.22
  r.lateral *= 0.3
  r.slip *= 0.3
  r.scrub = r.skid = r.boost = r.wobble = r.launch = r.queuedHop = r.footDab = 0
  r.oil = false
  r.tyreMud = r.mudTurn = 0
  r.remount = r.queuedBoost = r.stepsRun = r.bogRun = r.onFoot = r.check = 0
  r.carryTimer = r.pivotWindow = r.hurdlePrep = 0
  r.mountQueued = false
  r.stride = undefined
  // A rider knocked down before landing has not banked a clean hop.
  r.stairCarry = r.pivoting = r.carry = r.sprint = r.hopped = false
  if (!r.sandFallTime && !r.overBars) p.emit('crash', r.id)
}

// Jumping the whistle against a held brake. The foot misses the ground
// and the rider comes off beside the bike, with nothing hit and no
// stamina spent. The time it takes to get up is the penalty.
export const stumbleSeconds = 0.95
export function stumble(p: Physics, r: Rider) {
  r.carrySlide = true
  r.crash = stumbleSeconds
  r.recovery = stumbleSeconds + 0.7
  r.staminaAtFall = { value: r.stamina, duration: stumbleSeconds }
  r.travelYaw = p.course.yaw(r.position) + r.yaw
}

// Riding physics hasn't started on the grid, so run the clocks here.
export function getUp(r: Rider) {
  r.crash = Math.max(0, r.crash - dt)
  r.recovery = Math.max(0, r.recovery - dt)
  if (r.crash) return
  r.carrySlide = false
  r.staminaAtFall = undefined
}

// Release over the painted steps or just beyond the lip. Queue the actual
// transition until both wheels can clear the final riser. A distance-based
// window gives runners more time to release at the slower climbing pace.
export const releaseLead = 5.1
// The paint stays put. A practiced rider can commit a stride before
// the stripe or recover a late release without losing the flying mount.
export function releaseMargin(r: Rider) {
  return r.skills * 0.24
}
export function releaseGrace(r: Rider) {
  return 2.4 + releaseMargin(r)
}
function toCrest(course: Course, r: Rider) {
  const run = course.runUpAt(r.position, 4.5, releaseGrace(r) + 0.5)
  return run ? run.crest - course.local(r.position) : -Infinity
}
export function releaseWindow(course: Course, r: Rider) {
  const left = toCrest(course, r)
  return (
    isRunning(r) &&
    !r.stairCarry &&
    r.stepsRun >= 5.5 &&
    left <= releaseLead + releaseMargin(r) &&
    left >= -releaseGrace(r)
  )
}

export function bogReleaseWindow(course: Course, r: Rider) {
  if (!isRunning(r) || r.bogRun < 7 || course.bogs.length < 2) return false
  const here = course.local(r.position)
  const margin = releaseMargin(r)
  return course.bogs.some(({ end }) => here >= end - 4 - margin && here <= end + 1.5 + margin)
}

// Fast wheels stay on top of the packed practice sand. Once they sink,
// pedalling alone cannot recover the lost momentum in a few metres.
export function sandMomentum(r: Rider) {
  return smooth((r.speed - (9.3 - r.skills * 0.22)) / 1.35)
}

function shoulder(p: Physics, r: Rider, input: Controls) {
  const { course } = p
  // At a standstill a turn requires a planted foot. Treat pedalling away
  // from an ordinary stop as a rolling start. A wheel jammed against tape
  // needs the same lift even if the rider is still pressing the pedals.
  const pinned = !!r.blocked && r.groundSpeed < 0.12
  // Touch-down pedals before a drag can leave the stick's dead zone.
  // Remember a standing start briefly without delaying a straight push-off.
  const pointing = input.touchSteering && !input.sprint && !input.boost && !r.launch && !r.boost && !r.remount
  if (!pointing || r.jump || r.carry) r.pivotWindow = 0
  else if (r.speed < 0.12) r.pivotWindow = 0.16
  else r.pivotWindow = Math.max(0, r.pivotWindow - dt)
  // Require a deliberate drag to lift, then follow the heading until
  // almost aligned so one continuous gesture can turn and ride away.
  const turnThreshold = input.touchSteering ? (r.pivoting ? 0.12 : 0.45) : 0.05
  const turning = Math.abs(input.steer) > turnThreshold
  const stopped = (r.speed < 0.12 && (!input.pedal || input.brake)) || r.pivotWindow > 0
  const pivot =
    !r.id &&
    (stopped || pinned) &&
    !course.stairs(r.position, r.side) &&
    turning &&
    !input.carry &&
    !input.jump &&
    !input.action
  if (!r.jump && !r.carry && (pivot || input.carry)) {
    r.skid = 0
    r.carry = true
    r.stride = undefined
    r.pivoting = pivot
    r.stepsRun = r.bogRun = r.queuedHop = 0
    r.mountQueued = false
    r.carryTimer = 0.21 - r.skills * 0.016
    p.emit('carry', r.id)
  }
  // A release in flight can only put the bike down after the boot lands.
  if (!r.carry || r.hurdle) return
  if (r.pivoting) {
    if (input.carry) {
      // Take over the shoulder with the normal run control.
      r.pivoting = false
    } else {
      // A planted turn doesn't move along the tape, so ground speed
      // can't tell us when a thumb-guided turn is finished.
      const wait = input.touchSteering ? turning || r.onFoot < 1 : pinned || (r.blocked && r.carryTimer)
      if (!input.pedal || input.brake || wait) return
      r.carry = r.pivoting = false
      r.carryTimer = 0
      p.emit('mount', r.id)
      return
    }
  }
  const left = toCrest(course, r)
  // The release window commits the last strides to the crest. Let go
  // too early and the front wheel meets the next riser.
  if (input.carry) return
  if (releaseWindow(course, r)) r.mountQueued = true
  if (r.carryTimer || (r.mountQueued && left >= 0)) return
  const cleared = r.mountQueued && left >= -releaseGrace(r) - 0.4 && !input.brake && r.speed > 4
  // The last yellow plank of each bog in a chain is firm enough to
  // vault back on. Require a real run so tapping carry cannot farm kicks.
  mount(p, r, cleared || (!input.brake && bogReleaseWindow(course, r)))
}

function mount(p: Physics, r: Rider, flying: boolean) {
  r.carry = false
  r.carryTimer = 0
  r.stepsRun = 0
  r.hopDelay = Math.max(0.16 - r.skills * 0.012, r.onFoot * carryTime(r) - dt)
  r.mountQueued = false
  if (flying) {
    r.speed = Math.min(31, r.speed + 5.6)
    r.remount = 0.55
    r.stamina = Math.min(1, r.stamina + 0.16)
    r.perfectMounts++
  }
  p.emit('mount', r.id, flying ? 1 : 0)
}

const cruiseSpeed = 16.2
function bikePace(gears: number, rivalLevel = 0) {
  // Keep the field's class and equipment bonuses in their original order
  // so seeded races with stock bikes play out identically.
  return 1 + rivalLevel * 0.041 + rivalLevel * 0.026 + gears * 0.008
}
function bankLine(course: Course, side: number, camber: number) {
  return course.highBank && camber
    ? smooth((side * Math.sign(camber) - 0.52) / 1.21) * smooth(Math.abs(camber) / 0.22)
    : 0
}
function fastLine(asphalt: number | undefined, packedIce: number, high: number) {
  return (asphalt === undefined ? 0 : 0.44 * asphalt - 0.15) + 0.19 * packedIce + 0.39 * high
}

// Flat, unassisted top speed. A slower patch under the front wheel
// shouldn't turn an ordinary dismount into a crash. Descending, drafting
// and consuming a can can all carry the rider over this limit.
export function carryLimit({ course, levels, wear }: Physics, r: Rider) {
  const wheels = levels[part.wheels]
  const { surface, position, side } = r
  const asphalt = course.vegas && surface === 'cobbles' ? course.asphalt(position, side) : undefined
  const packedIce = surface === 'ice' ? course.snowPack(position, side) : 0
  const high = course.highBank && surface !== 'wood' ? bankLine(course, side, course.camber(position)) : 0
  const snow = surface === 'snow' ? wheels * 0.027 + wear[course.wearIndex(position, side)] * 0.09 : 0
  const roll = Math.max(1, surfaces[surface].roll + snow + fastLine(asphalt, packedIce, high))
  return cruiseSpeed * roll * bikePace(levels[part.drivetrain])
}

export function unsafeCarry(p: Physics, r: Rider) {
  return !r.id && !r.carry && !r.jump && !r.crash && !r.stairCarry && r.speed > carryLimit(p, r)
}

function controls(p: Physics, r: Rider, input: Controls) {
  const course = p.course
  if (input.carry && unsafeCarry(p, r)) {
    crash(p, r, 'carry')
    return
  }
  shoulder(p, r, input)
  // Resolve the shoulder before checking hazards on this tick. A press
  // starts moving the bike, but the wheels are vulnerable until it's up.
  const transition = dt / carryTime(r) + Number.EPSILON
  r.onFoot = clamp(r.onFoot + (r.carry ? transition : -transition), 0, 1)
  // Lift the bike before it stops. Hopping, sprinting and spending a
  // can cannot drive the wheel through a riser.
  if (!isRunning(r) && !r.jump && course.stairs(r.position, r.side)) {
    r.queuedHop = 0
    r.sprint = false
    return
  }
  // Pedal through the lift. On the way back down the wheels touch last.
  if (course.field && r.surface === 'sand' && !input.pedal && onWheels(r) && !r.jump && r.speed > 0) {
    crash(p, r)
    return
  }
  // Remember one fresh press across touchdown, a crest or the short
  // remount lockout. Holding a key can never clear the second plank.
  if (!r.carry && (input.jump || input.action) && r.hopDelay < hopBuffer(r)) r.queuedHop = hopBuffer(r)
  if (r.queuedHop && !r.jump && !r.carry && !r.hopDelay) {
    const gap = upcomingGap(course, r)
    // Just ahead of the cue, let the front wheel reach the takeoff point.
    // Free jumps launch immediately and braking can't hold the input forever.
    if (gap > hopCue(r) || gap <= hopWindow(r) || r.queuedHop <= dt) {
      r.queuedHop = 0
      r.manualHop = true
      const mud = course.inBog(r.position)
      r.jumpVelocity = hopImpulse(r.skills, mud)
      r.jump = 0.01
      r.hopDelay = mud ? 0.43 : 0.65
      p.emit('hop', r.id)
    }
  }
  // Keep the current stride when the runner asks for a drink. Only
  // buffer a press during the short transition back onto the bike.
  const remounting = r.carry && !input.carry
  if (input.boost && r.cans && remounting) r.queuedBoost = 0.36
  if ((input.boost || r.queuedBoost) && r.cans && !remounting && r.boost < 0.22) {
    r.queuedBoost = 0
    --r.cans
    startBoost(r, 1.38)
    // The can opens immediately. Push off with it on the first footfall.
    const kick = !r.carry ? 3.6 : course.stairs(r.position, r.side) ? 4.4 : 6.6
    if (r.hurdle) r.hurdle.boostKick = kick
    else r.speed += kick
    p.emit('boost', r.id)
  }
  if (r.stamina <= 0) r.exhausted = true
  if (r.stamina >= 0.32) r.exhausted = false
  const sprint = input.sprint && input.pedal && !input.brake && !r.carry && !r.exhausted
  if (sprint && !r.sprint) p.emit('sprint', r.id)
  r.sprint = sprint
}

// Capture momentum before the first airborne steering input. A second hop
// out of a skid, a bump or the off-camber section keeps the actual line.
function takeOff(r: Rider, tangent: number, acrossYaw = tangent) {
  const direction = r.skid ? r.travelYaw : tangent + r.yaw
  const across = r.slip + r.slide
  const vx = r.speed * Math.cos(direction) - across * Math.sin(acrossYaw)
  const vz = r.speed * Math.sin(direction) + across * Math.cos(acrossYaw)
  r.speed = Math.hypot(vx, vz)
  r.travelYaw = r.speed ? Math.atan2(vz, vx) : direction
  r.skid = r.slip = r.slide = 0
}

// The lip can kick a sprint or a remount into the air. Only vary the
// vertical impulse. The rider's actual velocity must have a clear
// landing inside the tape, even when boosted on a curving trestle.
const deckGravity = 44
function lipKick(c: Course, r: Rider) {
  const f = c.frame(r.position, r.side)
  const heading = f.yaw + r.yaw
  const vx = r.speed * Math.cos(heading) - (r.slip + r.slide) * Math.sin(f.yaw)
  const vz = r.speed * Math.sin(heading) + (r.slip + r.slide) * Math.cos(f.yaw)
  for (const lift of [12.2, 9.4, 6.4]) {
    let s = r.position
    for (let i = 1; i <= 17; i++) {
      const t = i * 0.05
      const end = c.project(s, f.x + t * vx, f.z + t * vz)
      if (Math.abs(end.side) > c.width(end.position) - 1.21) break
      s = end.position
      if (f.y + lift * t - 0.5 * deckGravity * t * t < c.height(s, end.side)) {
        // Leave time for the tyres to take a set after touchdown. An
        // outside landing can clear the tape and still skid straight into it.
        const out = c.project(s, f.x + (t + 0.095) * vx, f.z + (t + 0.095) * vz)
        if (Math.abs(out.side) < c.width(out.position) - 0.98) return lift
        break
      }
    }
  }
  return 0
}

// Only the velocity turns back towards the wheels. Countersteering can
// straighten the landing early and holding a turn can't slide forever.
function groundDirection(r: Rider, heading: number) {
  if (!r.skid) return heading
  const offset = signed(r.travelYaw - heading, TAU)
  const left = Math.max(0, r.skid - dt)
  const residual = offset * (left / r.skid) ** 2
  r.skid = Math.abs(residual) > 0.015 && r.speed > 2 ? left : 0
  return r.skid ? heading + residual : heading
}

// The bike points into the bend but momentum carries it wide. Straightening
// the bars lets groundDirection catch the slide before the timer runs out.
function skidWide(p: Physics, r: Rider, heading: number, turn: number, severity: number) {
  r.skid = 0.32 + 1.06 * severity
  r.travelYaw = heading - Math.sign(turn) * (0.06 + 0.3 * severity)
  p.emit('skid', r.id, 0.4 + 0.6 * severity)
}

function touchDown(p: Physics, r: Rider, heading: number, wheels: number) {
  const angle = Math.abs(signed(r.travelYaw - heading, TAU))
  if (r.crash || r.speed < 4 || angle < 0.17) return
  const ground = surfaces[p.course.surface(r.position, r.side)]
  const grip = ground.grip * (1 + wheels * 0.048) * (p.weather === 'Rain' ? 1 - ground.wetLoss : 1)
  const scrub = Math.sin(Math.min(angle, Math.PI / 2)) * Math.min(1, r.speed / 14)
  r.skid = Math.min(0.68, (0.11 + 0.39 * scrub) / grip)
  r.speed *= 1 - 0.21 * scrub ** 2
  p.emit('skid', r.id, scrub)
}

// Both the field and the race tape resist motion only across the ribbon.
// Race coordinates can also represent a small lateral rebound as slip.
function rubTape(p: Physics, r: Rider, speed: number, angle: number, side: number, wheels: number, load: number) {
  const contact = side || onTape
  const hit = r.blocked !== contact && !r.rail
  r.blocked = contact
  if (hit && speed > 5) {
    // Flex back into the course without changing the rider's heading.
    // A fast, square exit into the outside tape digs the wheel into
    // the verge. A glancing touch keeps the usual soft rebound.
    const impact = load * smooth((speed * angle - 3.5) / 5.2)
    const scrub = Math.min(0.56, 0.045 + 0.25 * angle * angle + 0.45 * impact)
    r.speed *= 1 - scrub * (1 - wheels * 0.05)
    r.slip -= side * (r.speed * angle + Math.min(6, 2 + 5 * angle))
    r.rail = 0.48 + 0.05 * impact
    if (angle > 0.58 || impact > 0.16) r.wobble = 0.11 + impact * 0.42
    p.emit('rail', r.id, angle)
  }
  // Scrubbing along the boundary costs speed. A steeper angle sheds
  // more momentum, but leaves enough to ride away when countersteering.
  const scrub = 13 - 10 * angle * angle
  r.speed = Math.min(r.speed, Math.max(scrub, speed - dt * (6 + 14 * angle)))
}

export function ride(p: Physics, r: Rider, input: Controls) {
  const { course } = p
  // In town the player can double back, even across the start. Keep
  // race distance signed and wrap only for street geometry and hazards.
  const freeCity = course.alley && !r.id
  const street = course.alley ? course.local(r.position) : 0
  if (freeCity && r.passedBoard && Math.abs(r.passedBoard - street) > 4) {
    r.passedBoard = 0
    r.boardHit = false
  }
  const spec = rivals[r.id]
  const rivalLevel = r.id ? p.difficulty : 0
  const gears = r.id ? p.difficulty : p.levels[part.drivetrain]
  const fitness = r.id ? p.difficulty : p.levels[part.fitness]
  const wheels = r.id ? p.difficulty : p.levels[part.wheels]
  const cornering = r.id ? p.difficulty : corneringLevel(wheels, r.skills)
  const frame = course.frame(r.position, r.side)
  const surface = course.surface(r.position, r.side)
  if (surface === 'water' && r.surface !== surface && r.jump < 0.3) p.emit('splash', r.id)
  if (surface === 'mud' && r.surface !== surface && course.inBog(r.position) && !r.jump) p.emit('bog', r.id)
  r.surface = surface
  if (r.staminaPickup) {
    r.staminaPickup.age += dt
    if (r.staminaPickup.age >= 1.1) r.staminaPickup = undefined
  }
  const before = r.crash
  for (const k of [
    'launch',
    'reach',
    'boost',
    'crash',
    'recovery',
    'wobble',
    'lastBump',
    'rail',
    'landing',
    'hopDelay',
    'queuedHop',
    'carryTimer',
    'bell',
    'wheelie',
    'remount',
    'queuedBoost',
    'check',
  ] as const)
    r[k] = Math.max(0, r[k] - dt)
  // Leave time for the coach to explain a failed lift as the rider gets up.
  if (!r.recovery) r.carrySlide = false
  // Drive the thud, sand puff and haptics from the same simulation tick
  // as the pose. Pausing mid-fall also pauses the sound cue.
  if (r.sandFallTime || r.overBars) {
    const contact = (r.overBars ? r.overBars - barContact(r.overBars) : r.sandFallTime - sandContact) + dt / 2
    if (before > contact && r.crash <= contact) p.emit('crash', r.id)
  }
  if (!r.crash) {
    // Recover on foot wherever we got up, regardless of what caused the fall.
    if (before) {
      r.sandFallTime = r.overBars = r.barImpact = r.barThrow = 0
      r.staminaAtFall = undefined
      r.stairCarry = !!course.flightAt(r.position, r.side)
      if (r.stairCarry) r.onFoot = 1
    }
    controls(p, r, r.stairCarry ? { ...input, carry: true } : input)
    if (isRunning(r) && startHurdle(course, r, frame)) p.emit('hurdle', r.id)
  }
  if (r.jump && !r.airTime) {
    // Pulling the tyres out of deep mud costs speed at takeoff.
    if (r.manualHop && course.inBog(r.position)) r.speed *= 0.8
    takeOff(r, frame.yaw, course.field ? r.yaw : frame.yaw)
  }
  // The effort takes effect immediately. Moving down the curved bars
  // and lifting out of the saddle takes a fraction of a pedal stroke.
  const planted = r.pivoting && (!input.pedal || input.brake || input.touchSteering)
  if (planted) r.speed = r.slide = r.slip = r.skid = 0
  const loading = input.preload && !r.carry && !r.jump && !r.crash
  r.hopLoad = clamp(r.hopLoad + (loading ? 8 : -16) * dt, 0, 1)
  const onDrops = r.sprint && !r.carry && !r.remount && !r.crash && !r.jump
  r.drops = clamp(r.drops + (onDrops ? 5.6 : -7) * dt, 0, 1)
  const running = isRunning(r)
  // Read ahead of the pressure sample the tyres will lay this tick. A
  // single clean pass cuts a narrow rideable rut. More traffic firms it up.
  const sand = surface === 'sand'
  const rolling = onWheels(r)
  const packed =
    sand && rolling && !r.jump && !r.crash
      ? smooth(p.mud.strength(r.position + 0.6 * Math.cos(r.yaw), r.side + 0.6 * Math.sin(r.yaw)) / 0.74)
      : 0
  r.sandGrip = packed
  // Brief hops pause sinking. A sustained effort or finding a wheel
  // track floats the bike again. Tapping sprint can't reset two seconds.
  if (!sand || !rolling || r.crash) r.sandTime = 0
  else if (!r.jump) {
    if (r.sprint || (packed >= packedSandGrip && input.pedal && !input.brake))
      r.sandTime = Math.max(0, r.sandTime - dt * 3)
    else if (r.speed > 0 || input.pedal || r.sandTime > 0) {
      r.sandTime += dt
      if (r.sandTime >= 2 - dt / 2) crash(p, r)
    }
  }
  if (!r.crash) {
    const change = r.sprint
      ? -0.304 / (1 + fitness * 0.08)
      : (input.pedal ? 0.124 : 0.22) * (1 + fitness * 0.08) + (r.draft ? 0.12 : 0)
    r.stamina = clamp(r.stamina + dt * change, 0, 1)
  }

  const terrain = surfaces[surface]
  const wet = p.weather === 'Rain'
  const wearIndex = course.wearIndex(r.position, r.side)
  // Read under the front wheel, just ahead of the sample being laid.
  // A rider cutting fresh mud cannot draft their own mark this pass.
  const groove =
    surface === 'mud' && !running && !r.jump ? p.mud.strength(r.position + 0.46, r.side + 0.46 * Math.sin(r.yaw)) : 0
  const soft = surface === 'mud' || surface === 'sand' || surface === 'snow'
  const affinity = spec.specialty === surface
  const dunes = sand && p.weather === 'Wind'
  const trainingSand = sand && course.field
  const gust = dunes ? course.gust(r.position, p.time) : 0
  const alley = course.alley ? course.shortcut(street) : undefined
  const tunnelOil =
    course.lower && street > course.lower.entry && street < course.lower.exit && course.city!.onOil(street, r.side)
  const grounded = rolling && !r.jump && !r.crash
  if (grounded && !r.oil && (tunnelOil || alley?.onOil(frame.x, frame.z))) r.oil = true
  if (grounded && surface === 'mud') r.tyreMud = 1
  else if (grounded && surface === 'water') r.tyreMud = 0
  else r.tyreMud = Math.max(0, r.tyreMud - dt / 1.25)
  const ice = surface === 'ice' && !running
  const snow = ice ? course.snowGrip(r.position, r.side) : 0
  // A steady front wheel reduces drag in loose ground. Hard steering
  // digs the tyre back in, and a skid or a dismount breaks the line.
  const technique =
    (sand || surface === 'mud') && grounded && !r.carry && !r.skid && !input.brake
      ? r.skills * (1 - smooth((Math.abs(r.steer) - 0.22) / 0.55))
      : 0
  let roll = terrain.roll
  if (surface === 'mud') roll += wheels * 0.005 + technique * 0.007
  else if (sand && !r.id) roll += wheels * 0.012 + technique * 0.028
  else if (soft) roll += wheels * 0.027
  if (affinity) roll += 0.055
  let grip = terrain.grip * (1 + rivalLevel * 0.048) * (wet ? 1 - terrain.wetLoss : 1)
  if (r.jump > 0) {
    grip *= 0.6
    roll = 1
  } else {
    if (surface === 'mud') {
      roll += groove * 0.19
      grip += groove * 0.2
    } else if (sand) {
      if (!trainingSand) roll += packed * 0.09
      if (!dunes && !trainingSand) grip += packed * 0.2
    } else if (surface === 'snow' || surface === 'grass') {
      const wear = p.wear[wearIndex]
      p.wear[wearIndex] = Math.min(1, wear + dt * r.speed * 0.086)
      roll += wear * (soft ? 0.09 : wet ? -0.08 : -0.02)
    }
    const asphalt = course.vegas && surface === 'cobbles' ? course.asphalt(r.position, r.side) : undefined
    const high = surface === 'wood' ? 0 : bankLine(course, r.side, frame.camber)
    roll += fastLine(asphalt, ice ? course.snowPack(r.position, r.side) : 0, high)
    if (asphalt) grip += 0.23 * asphalt
    if (dunes) {
      // Tyre ruts help the wheels track straight in a crosswind.
      const tail = Math.sin(frame.yaw) * gust
      roll += packed * 0.32 - 0.12 + tail * (tail < 0 ? 0.12 - packed * 0.08 : 0.17)
      grip += packed * 0.32
    }
    if (trainingSand) {
      // Tyre tracks improve grip in the practice pit, but the sand still costs speed.
      roll *= 0.9
      grip += packed * 0.29
    }
    if (ice) {
      // The packed snow stripe lets the tread bite. Bare ice glides quickly
      // on a straight, but a loaded front tyre scrubs speed in a turn.
      roll -= 0.35 * (1 - snow) * Math.min(1, Math.abs(r.steer) * 1.8)
      grip += 0.74 * snow
    }
    grip += high * 0.42
    r.mud = clamp(r.mud + dt * (surface === 'mud' ? 1.5 : surface === 'water' ? -2.6 : -0.1), 0, 1)
  }

  // Brakes and a fallen rider see the actual ground, including ruts,
  // rain and ice. Only lateral traction benefits from cornering upgrades.
  const brakeGrip = grip
  if (!r.id && grounded) grip *= 1 + cornering * 0.048
  const speed = r.speed
  const steer = r.crash ? 0 : input.steer
  const dabbing =
    !running &&
    !r.jump &&
    !r.crash &&
    (r.sandTime > 1.35 || (speed < 10 && (r.wobble || (input.brake && Math.abs(steer) > 0.4))))
  r.footDab = mix(r.footDab, dabbing ? Math.sign(steer || r.lean || 1) : 0, dt * 14)
  steerBars(r, steer, cornering, input.touchSteering)
  // Resolve gravity across the hillside, independently of the bars.
  // Wheels and shoes bite into dry turf, while the low rut washes out.
  if (!r.jump) {
    // The open field has no road tangent. Split the gradient along and
    // across the bike so a straight climb doesn't also slide backwards.
    const cross = course.field ? frame.camber * Math.cos(r.yaw) - frame.slope * Math.sin(r.yaw) : frame.camber
    const gravity = (-9.81 * cross) / (1 + cross * cross)
    const contact = running ? 4.6 : grip * grip * 1.65
    // Gusts blow inland across the exposed dunes. On ice, the tyres
    // need time to redirect momentum. Neither force turns the bars.
    const wind = dunes && !running ? Math.cos(frame.yaw) * (4.2 + 10 * gust) * (1 - 0.72 * packed) : 0
    const drift = ice ? (-r.steer * speed * 0.87 * (1 - snow)) / (1 + cornering * 0.13) : 0
    const drag = cross ? contact : ice ? 2.9 + 4 * snow : wind ? 3.6 : 7
    r.slide = (r.slide + (gravity + wind + drift) * dt * Math.min(1, r.speed / 6)) * Math.exp(-drag * dt)
  }

  // Steering changes world heading. The angle relative to the course is
  // only a coordinate for the camera, collisions and replaying a pose.
  // A wheel pressed into the tape can be pivoted out with a quick
  // countersteer. The rider still has to ask for the turn.
  const pivot = !course.field && r.blocked && steer * r.blocked < 0 ? 1 + 0.64 * Math.abs(Math.sin(r.yaw)) : 1
  const rate =
    pivot *
    (2.75 + cornering * 0.115) *
    (0.65 + 0.35 * Math.min(grip, 1.16)) *
    (r.jump ? 0.7 : 1) *
    (r.blocked || r.pivoting ? 1 : clamp(speed / 9, course.field ? 0.6 : 0.25, 1))
  // A descending rider can only turn as hard as the tyres can hold.
  // Cap angular speed (lateral acceleration divided by speed), never
  // add a steering input. Slowing before the apex buys a tighter radius.
  const hill = course.hill
  const at = hill ? course.local(r.position) : 0
  const descent = hill && at >= hill.crest && at <= hill.end
  const load =
    descent && surface !== 'sand' && !r.jump && !running && !r.blocked ? smooth((-frame.slope - 0.043) / 0.078) : 0
  // Ease from the bars to the planted foot as the rider dismounts.
  const sliding = r.carrySlide && r.crash && r.staminaAtFall
  const canTurn = !sliding && (r.carry || r.jump || speed > 0)
  const requested = canTurn ? rate * r.steer * (r.pivoting ? smooth(r.onFoot * 2) : 1) : 0
  const limitRate = (31 * (0.6 + 0.4 * grip) + cornering * 0.62) / Math.max(1, speed)
  const turn = mix(requested, clamp(requested, -limitRate, limitRate), load)
  if (turn) r.yaw = course.field || freeCity ? r.yaw + turn * dt : clamp(r.yaw + turn * dt, -Math.PI / 2, Math.PI / 2)
  // Let a turn unload before breaking loose again. A left-right switchback
  // can lose grip on both sides, but one long bend gives one recoverable skid.
  if (!r.tyreMud || Math.abs(turn) < 0.3) r.mudTurn = 0
  const canSkid = grounded && !r.skid
  // Line corrections between spills don't spend the skid. Break loose
  // once at the exit, with a shorter slide for a rider who braked early.
  // Reuse landing skids so countersteering can catch the back wheel.
  if (
    r.oil &&
    !tunnelOil &&
    canSkid &&
    speed > 3 &&
    Math.abs(turn) > 0.65 &&
    (!alley ||
      (Math.cos(r.yaw) < 0 ? street <= alley.enter + 14 : street >= alley.leave - 14) ||
      Math.abs(Math.sin(frame.yaw + r.yaw - alley.yaw)) > 0.5)
  ) {
    r.oil = false
    skidWide(p, r, frame.yaw + r.yaw, turn, smooth((speed - 5) / 17))
  } else if (canSkid && r.tyreMud && !r.carry && !r.blocked && speed > 7 && r.mudTurn !== Math.sign(turn)) {
    // Lateral acceleration loads the tyre. A firm rut holds a faster
    // line, while a sprint through fresh mud breaks away earlier.
    // Extra bite must also cover the sharper turn from the same stick input.
    const bite = 1 + cornering * (r.id ? 0.05 : 0.12)
    const loose = (r.tyreMud * (1 - 0.8 * smooth(groove / 0.75))) / bite
    const cornerLoad = speed * Math.abs(turn) * loose * (r.sprint ? 1.16 : 1)
    const threshold = wet ? 8.5 : 10
    if (Math.abs(turn) > 0.48 && cornerLoad > threshold) {
      r.mudTurn = Math.sign(turn)
      // A small correction past the limit kicks the wheel out less
      // than cranking the bars at the same speed.
      const push = 0.5 + 0.5 * smooth((cornerLoad - threshold) / 12)
      const severity = push * loose * smooth((speed - 6) / 12) * (r.sprint ? 0.86 : 0.68)
      skidWide(p, r, frame.yaw + r.yaw, turn, severity)
    }
  }
  // Let the tyre rasp and throw grit just as the front starts to push.
  // Braking also leaves a lighter mark on the approach.
  const braking = input.brake ? (input.brakePressure ?? 1) * load * smooth((speed - 8) / 9) : 0
  r.scrub = Math.min(1, r.skid * 3 + Math.abs(requested - turn) * 0.56 + braking * 0.38)
  const corner = clamp((speed * Math.abs(r.steer) * rate) / (44 * grip + 8), 0, 1.45)
  let edge = course.field ? 0 : Math.max(0, Math.abs(r.side) - frame.width * 0.75)
  if (alley && edge) {
    const { min, max } = alley.limits(street, r.side, frame.width, 0)
    edge = Math.max(0, 1 - Math.min(r.side - min, max - r.side))
  }
  r.lean = mix(r.lean, r.steer * Math.min(0.59, speed * 0.041), dt * 11)

  // Amplify the uphill component of g * sin(atan(grade)) by 50%.
  // Traversing eases the load. Air, descents and lateral gravity are separate.
  const incline = bikeSlope(frame, r.yaw)
  const slope = course.field || freeCity ? incline : frame.slope
  const grade = Math.max(0, incline)
  const uphill = r.jump || !grade ? 0 : (1.5 * 9.81 * grade) / Math.hypot(1, grade)
  const stairs = course.stairs(r.position, r.side)
  const pressure = r.id ? r.ai.pressure : 0
  // Change the pace a rival pedals towards. Acceleration, grip, momentum
  // and the speed of a rider on foot still come from the ordinary physics.
  const effort = 1 + pressure * (pressure > 0 ? 0.16 : 0.05)
  const pace = bikePace(gears, rivalLevel) * effort
  // The field is mixed. The front group is quick, the back row gives
  // itself room to react, especially in a first race on stock equipment.
  // Cautious riders hold back at speed. On a mountain the gradient
  // itself checks their speed, so they push the pedals like everyone else.
  const caution = (0.92 - spec.nerve) * (0.807 - p.difficulty * 0.122)
  const ease = course.mountain && uphill ? smooth(grade / 0.125) : 0
  const power = spec.pace * (r.id ? 0.938 + p.difficulty * 0.017 - caution * (1 - ease) : 1)
  const cruise = cruiseSpeed * power
  // Extra power spins the rear tyre in soft mud. Even a fully upgraded
  // bike benefits more from a packed line than from holding sprint.
  const fullSprint = spec.specialty === 'sprint' ? 4 : 3.45
  const sprintBonus = surface === 'mud' ? 1.1 : fullSprint
  // The player's Fitness adds power only while sprinting. Mud limits
  // how much of that extra effort reaches the ground.
  const sprintPower = !r.id && r.sprint ? fitness * 0.023 * (sprintBonus / fullSprint) : 0
  const drivePace = surface === 'mud' ? Math.sqrt(pace + sprintPower) : pace + sprintPower
  let target =
    (cruise +
      (r.sprint ? sprintBonus : 0) +
      (r.boost ? 7.4 : 0) +
      (r.draft ? 1.15 : 0) +
      (r.launch ? 3.4 : 0) +
      (r.remount ? 6.2 : 0)) *
    roll *
    drivePace
  target *= 1 - corner * (0.15 - (!r.id && grounded && !r.skid ? cornering * 0.016 : 0))
  target -= edge * 1.42 + (r.wobble ? 3 : 0)
  if (!r.jump && slope < 0) {
    const descentGain = course.highBank ? 13.8 : course.mountain && descent ? 17 : 0
    target -= slope * (6.6 + descentGain)
  }
  const bog = surface === 'mud' && course.inBog(r.position)
  // Stay in the firm groove with the front wheel settled. Sprinting or
  // using a can converts that balance into drive. Never steer to the rut.
  if (bog && !running && !r.crash && !r.jump) {
    const gripLine = smooth((groove - 0.05) / (0.74 - wheels * 0.022))
    const steady = (1 - smooth((Math.abs(r.steer) - 0.46) / 0.49)) * (1 - smooth((Math.abs(r.lateral) - 4.3) / 4.75))
    r.balance = mix(r.balance, gripLine * steady, dt * (r.wobble ? 3 : 9))
    r.powering = !!(r.sprint || r.boost || r.launch)
    const float = r.powering ? smooth((r.balance - 0.28) / 0.46) : 0
    const plow =
      (5.4 +
        (r.launch ? 2.35 : 0) +
        2.25 * r.balance +
        wheels * 0.25 +
        technique * 0.42 +
        groove * 0.87 +
        (affinity ? 0.76 : 0) +
        (r.powering ? 1 : 0)) *
      (wet ? 0.92 : 1)
    const drive = 14.2 + (r.boost ? 3.2 : 0) + (affinity ? 1 : 0)
    const rut = course.bogs.length > 1 ? Math.min(12.2, plow + 3.8 * r.balance) : Math.min(10.8, plow)
    target = mix(rut, drive, float) * drivePace
    if (r.remount && course.bogs.length > 1) target = Math.max(target, 17.25)
  } else {
    r.balance = 0
    r.powering = false
  }
  if (trainingSand && !running && !r.jump) {
    const plow = 6.6 + 0.08 * wheels + 0.2 * technique + (r.sprint ? 0.65 : 0) + (r.boost ? 3.2 : 0)
    target = mix(plow, target, packed * sandMomentum(r))
  }
  if (running) {
    // Climbing is limited by footwork. A fast approach buys a few
    // metres of momentum, never a bike-speed run up the whole flight.
    target = stairs
      ? 7.6 + fitness * 0.22
      : trainingSand
        ? 9.7 + fitness * 0.24
        : bog
          ? 12.35 + fitness * 0.32
          : soft
            ? 11
            : 10.5
    if (r.boost) target += stairs ? 4.4 : 7
    // The donut is handed out in the mud and works on foot too.
    if (surface === 'mud' && r.launch) target += 3.4
  }
  if (uphill && !stairs) {
    // At a given effort the climb consumes a share of the rider's power.
    // A proportional load leaves room for low gears, sprints and cans.
    const resistance = running ? 0.062 : spec.specialty === 'climb' ? 0.12 : 0.16
    // On the steepest muddy banks the rear tyre also spins out.
    // A packed rut holds the tyre, and a runner has two boots for grip.
    const slip = surface === 'mud' && !running ? 0.36 * smooth((grade - 0.35) / 0.25) * (1 - groove) : 0
    target /= 1 + uphill * (resistance + slip)
  }
  // Coast through the dismount and the swing back into the saddle.
  if (trainingSand && (r.carryTimer || (!r.carry && r.onFoot))) target = Math.min(target, speed)
  if (r.stepsRun && surface !== 'wood' && (!r.carry || !course.runUpAt(r.position, 0, releaseGrace(r) + 0.5)))
    r.stepsRun = 0
  if (r.crash) target = 0
  // The foot dab after a hard hit interrupts the first pedal stroke.
  const drive = 1 - 0.88 * smooth((Math.min(r.rail, r.wobble) - 0.11) / 0.18)
  // Pick up the first pedal stroke sooner on a rolling remount. No
  // impulse for tapping carry, and no acceleration above the normal target.
  const pickup = !r.carry && r.onFoot && input.pedal ? r.skills * 1.6 : 0
  // Wheels and gearing share the initial push. As the gears improve,
  // the wheels do more of their work getting back up to speed out of turns.
  const spinUp = !r.id && grounded && !r.carry && input.pedal ? wheels : 0
  const accel =
    drive *
    (14.2 +
      gears * 2.1 +
      spinUp * (1.7 - gears * 0.3) +
      pickup +
      (r.launch ? 9.5 : 0) +
      (r.sprint ? 4.5 : 0) +
      (r.boost ? 18 : 0) -
      (running ? 0 : uphill))
  // Pedalling, steering drag and braking need tyre contact.
  if (!r.jump) {
    if (stairs && !running) {
      r.speed = Math.max(0, r.speed - dt * (100 + r.speed * 6))
      r.slide = r.slip = 0
      if (!r.speed && !r.crash) crash(p, r, 'stairs')
    } else if (sliding) {
      // Sample the ground on every tick, including transitions off ice
      // or into sand. Soft ground plows even when tyre grip is poor.
      const drag = 25 * brakeGrip + 86 * terrain.rough + (bog ? 16 : 0)
      const gradeDrag = (9.81 * incline) / Math.hypot(1, incline)
      const { duration } = sliding
      const plant = 0.5 + 0.5 * smooth((duration - r.crash) / 0.22)
      // Catch the last of a fast slide before the get-up pose, even on ice.
      const remaining = Math.max(0, r.crash - 0.29 * duration)
      r.speed = clamp(r.speed - dt * Math.max(1, plant * drag + gradeDrag), 0, 90 * remaining)
    } else if (planted) r.speed = 0
    else if (input.brake || r.crash)
      r.speed = Math.max(0, r.speed - dt * 40 * brakeGrip * (r.crash ? 1 : (input.brakePressure ?? 1)))
    else if (!input.pedal && !running && !r.remount && !r.boost && !r.launch) {
      const drag = terrain.rough * 12 * (1 - technique * 0.12)
      r.speed = Math.max(0, r.speed - dt * (6 + drag + 1.85 * uphill + Math.min(0, slope) * 8))
    } else {
      const diff = Math.max(4, target) - r.speed
      if (stairs && diff < 0) r.speed += dt * Math.max(-88, diff * 12)
      else r.speed += dt * clamp(diff * (diff < 0 ? 5.4 : 4 + spinUp * 0.2), -35, accel)
    }
  }
  // In the last few metres a standing sprint throws the bike forward.
  // Only the extension counts towards the timing line, once per finish.
  const toLine = course.laps * course.length - r.position
  const extension = !course.practice && r.sprint && !r.jump && toLine < 5 ? Math.min(1 - r.throwBike, dt * 5.5) : 0
  r.throwBike += extension
  const heading = frame.yaw + r.yaw
  if (!r.jump && !sliding) r.travelYaw = groundDirection(r, heading)
  const sideways = r.slip + r.slide
  const acrossYaw = course.field ? heading : frame.yaw
  const travel = r.speed * dt + extension * 0.47
  const next = course.project(
    r.position,
    frame.x + Math.cos(r.travelYaw) * travel - Math.sin(acrossYaw) * sideways * dt,
    frame.z + Math.sin(r.travelYaw) * travel + Math.cos(acrossYaw) * sideways * dt,
    freeCity,
  )
  const width = course.width(next.position)
  const limit = width - tapeClearance
  const nextStreet = course.alley ? course.local(next.position) : 0
  const cut = course.alley ? course.shortcut(nextStreet) : undefined
  const hit =
    cut && cut.sign * next.side > limit
      ? cut.collide(frame, course.frame(next.position, next.side), wheelReach)
      : p.traffic?.contact(course, nextStreet, frame, next.side, wheelReach)
  if (hit) {
    // A steel dumpster is taller than a hop. The first square strike
    // kills forward drive. A glancing hit slides along the steel.
    Object.assign(next, course.project(r.position, hit.x, hit.z, true))
    const tangent = hit.yaw
    const square = Math.abs(Math.cos(r.travelYaw - tangent))
    if (hit.headOn) {
      if (r.blocked !== hit.side && !r.rail && speed > 2.5) {
        p.emit('rail', r.id, Math.max(0.5, square))
        r.rail = 0.42
        r.wobble = 0.25
        r.speed = r.slip = r.slide = r.skid = 0
      } else r.speed = Math.min(r.speed, 4 + 9 * (1 - square))
      r.blocked = hit.side
    } else {
      rubTape(p, r, speed, Math.abs(Math.sin(r.travelYaw - tangent)), hit.side, wheels, load)
      if (r.slip * hit.side > 0) r.slip = 0
      if (r.slide * hit.side > 0) r.slide = 0
    }
  }
  const walls = cut?.limits(hit ? course.local(next.position) : nextStreet, next.side, width)
  const left = walls?.min ?? -limit
  const right = walls?.max ?? limit
  if (course.field) {
    // Scrub against the outside fence, but retain steering at a standstill.
    const x = clamp(next.position, -fence.x + 1.75, fence.x - 1.75)
    // Leave room for a shallow approach through the gap in the north rail.
    const north = betweenExitPosts(x) ? fieldExit.z : -fence.z + 1.25
    const z = clamp(next.side, north, fence.z - 1.25)
    const hit = x !== next.position || z !== next.side
    if (hit && !r.blocked && r.speed > 4 && !r.rail) {
      r.rail = 0.3
      p.emit('rail', r.id, 0.5)
    }
    if (hit) r.speed *= Math.exp(-dt * 5)
    next.position = x
    next.side = z
    const angle = brushTape(next, r.travelYaw)
    if (angle === undefined) r.blocked = Number(hit)
    else rubTape(p, r, speed, angle, 0, wheels, 0)
  } else if (next.side < left || next.side > right) {
    // Keep the distance actually rolled along the tape. Only the motion
    // through it is blocked, so a graze doesn't bring the bike to a halt.
    const side = next.side < left ? -1 : 1
    const boundary = side < 0 ? left : right
    let tangent = frame.yaw
    if (course.alley && !course.onPath(next.position)) {
      // Progress spokes rotate through the junction, but the wall is
      // straight. Keep only the distance rolled parallel to that kerb.
      tangent =
        cut && Math.abs(boundary) > limit + 1e-5 ? cut.yaw : Math.round(next.yaw / (Math.PI / 2)) * (Math.PI / 2)
      let edge: { x: number; z: number } = course.frame(next.position, boundary)
      const point = course.frame(next.position, next.side)
      // At the mouth the next spoke may already end on the avenue.
      // Stay on the alley wall until the wheels actually reach its end.
      if (cut && side === cut.sign && Math.abs(boundary) <= limit + 1e-5) {
        const { along, across } = cut.local(point.x, point.z)
        const start = cut.local(frame.x, frame.z)
        if (
          along > limit &&
          along < cut.length - limit &&
          Math.abs(start.across) <= cut.halfLane - tapeClearance + 0.001
        ) {
          tangent = cut.yaw
          edge = cut.world(along, Math.sign(across) * (cut.halfLane - tapeClearance))
        }
      }
      const acrossX = Math.abs(Math.cos(tangent)) > 0.5
      const slide = course.project(r.position, acrossX ? point.x : edge.x, acrossX ? edge.z : point.z, freeCity)
      next.position = slide.position
      next.yaw = slide.yaw
      const span = course.width(slide.position)
      const local = course.local(slide.position)
      const bounds = course.shortcut(local)?.limits(local, slide.side, span)
      next.side = clamp(slide.side, bounds?.min ?? -span + tapeClearance, bounds?.max ?? span - tapeClearance)
    } else next.side = boundary
    const angle = clamp(side * Math.sin(r.travelYaw - tangent), 0, 1)
    if (r.slip * side > 0) r.slip = 0
    if (r.slide * side > 0) r.slide = 0
    rubTape(p, r, speed, angle, side, wheels, load)
  } else if (
    !hit &&
    ((r.blocked < 0 ? next.side - left : right - next.side) > 0.32 ||
      r.blocked * Math.sin(r.travelYaw - frame.yaw) < 0)
  )
    r.blocked = 0
  if (!r.jump && !running && !r.crash && (!sand || rolling)) p.mud.roll(r.position, r.side, next.position, next.side)
  if (running && stairs) r.stepsRun += next.position - r.position
  if (running && bog) r.bogRun += next.position - r.position
  // The gate only fires as the front tyre crosses the centre stripe.
  // Staying on a pad cannot retrigger it, and it never costs a can.
  if (course.launches.length && !r.jump && !running && !r.crash && !input.brake) {
    const from = course.local(r.position)
    const to = from + next.position - r.position
    for (const pad of course.launches) {
      if (from < pad && pad <= to && Math.abs(next.side - course.launchLine(pad)) <= 1.4) {
        startBoost(r, 0.98)
        r.speed += 2.6
        p.emit('boost', r.id, 1)
      }
    }
  }
  const deck = surface === 'wood' ? course.deckAt(r.position) : undefined
  // Banked turns are continuous boards, with no takeoff lip.
  const lift = deck && !deck.bank && course.local(r.position) < deck.lip && course.local(next.position) >= deck.lip
  // Count actual edges crossed. Freewheeling keeps the pedals planted
  // while the tyres and the rider absorb the descent independently.
  const flight = !running && !r.crash && !r.jump && course.descentAt(r.position)
  const downSteps = flight && onTreads(flight, r.side)
  if (downSteps && !r.id && r.speed > 2 && onTreads(flight, next.side)) {
    const spacing = -treads(flight).step
    const from = course.local(r.position) - flight.crest
    const to = from + (next.position - r.position)
    if (Math.floor(to / spacing) > Math.floor(from / spacing)) p.emit('tread', r.id, clamp(r.speed / 22, 0.15, 1))
  }
  const assistedFlight = r.stairCarry && course.flightAt(r.position, r.side)
  r.position = next.position
  r.side = next.side
  // Clearing the crest or stepping sideways onto the ramp ends the assist.
  // No free flying remount. A held carry still belongs to the player.
  if (r.stairCarry && (!assistedFlight || assistedFlight !== course.flightAt(r.position, r.side))) {
    r.stairCarry = false
    r.stepsRun = 0
    if (!input.carry) mount(p, r, false)
  }
  r.yaw = signed(heading - next.yaw, TAU)
  r.slip *= Math.exp(-dt * (8 * grip + 2))
  r.lateral = r.speed * Math.sin(r.travelYaw - next.yaw) + r.slip + r.slide
  // The drive speed can stay nonzero against the tape. Resolve actual
  // movement on contact, without sampling the whole course twice per bike.
  r.groundSpeed = r.speed
  if (r.blocked) {
    const after = course.frame(r.position, r.side)
    r.groundSpeed = Math.hypot(after.x - frame.x, after.z - frame.z) / dt
  }
  const spin = (dt * r.groundSpeed) / 0.62
  spinWheels(r, spin, !!downSteps, input.pedal && !r.crash)
  if ((r.carry || r.stride) && stepRunner(course, r, frame)) p.emit('step', r.id)

  if (
    lift &&
    !r.jump &&
    !r.carry &&
    !r.crash &&
    !r.skid &&
    !r.blocked &&
    !input.brake &&
    r.speed > 16.5 &&
    (r.remount || r.sprint || r.boost)
  ) {
    const kick = lipKick(course, r)
    if (kick) {
      r.jump = 0.01
      r.jumpVelocity = kick
      r.deckAir = true
      takeOff(r, next.yaw)
      p.emit('air', r.id, kick)
    }
  }
  if (
    !deck &&
    !r.jump &&
    !input.brake &&
    slope > 0 &&
    (course.field || !frame.camber) &&
    r.speed > 17 &&
    frame.y > 0.8 &&
    !r.carry &&
    !r.crash &&
    (course.field || freeCity
      ? bikeSlope(course.frame(r.position, r.side), r.yaw)
      : course.frame(r.position, r.side).slope) <= 0
  ) {
    r.jump = 0.01
    takeOff(r, next.yaw, course.field ? r.yaw : next.yaw)
    r.jumpVelocity = r.speed * 0.23
    if (r.jumpVelocity > 6.1) p.emit('air', r.id)
  }
  if (r.hurdle) {
    if (advanceHurdle(course, r)) p.emit('land', r.id)
  } else if (r.jump > 0) {
    r.airTime += dt
    // Lift the wheels higher in the overhead view without lengthening
    // the jump or changing the airtime earned on a natural crest.
    r.jumpVelocity -= dt * (r.deckAir ? deckGravity : r.manualHop ? hopGravity : 27)
    // A bunny hop into a staircase meets the rising treads. Keeping the
    // usual clearance above the road would lift the bike up the entire flight.
    const risingSteps = r.manualHop && course.runUpAt(r.position)?.fullStairs
    const drop = r.deckAir || risingSteps ? frame.y - course.height(r.position, r.side) : 0
    r.jump = Math.max(0, r.jump + r.jumpVelocity * dt + drop)
    if (!r.jump) {
      r.landing = 0.19
      if (r.manualHop || r.airTime > 0.46 || r.deckAir) p.emit('land', r.id, r.deckAir ? r.airTime : 0)
      r.manualHop = false
      r.deckAir = false
      r.airTime = r.jumpVelocity = 0
      if (r.hopped && !r.boardHit) {
        ++r.cleanHops
        r.speed += 1.75
        r.stamina = Math.min(1, r.stamina + 0.12)
        ++r.cleanThisLap
        // A clean triple banks the Vegas prime once per lap. Carrying or
        // clipping even one board leaves the regular hop rewards intact.
        const prize = course.vegas && r.cleanThisLap === course.boards.length ? 77 : 0
        r.cash += prize
        p.emit('clean', r.id, prize)
      }
      touchDown(p, r, heading, wheels)
      r.hopped = false
    }
  }
  // Equal impact speeds produce the same throw regardless of Fitness,
  // sprint input or temporary boosts.
  const sprintPace = (cruise + sprintBonus) * roll * pace
  if (p.traffic?.hitsDog(course, r)) overTheBars(p, r, sprintPace, 'dog')
  else if (p.traffic?.hitsDoor(course, r)) {
    p.emit('rail', r.id, 1)
    if (isRunning(r)) crash(p, r)
    else overTheBars(p, r, sprintPace, 'door')
  }
  return sprintPace
}

function overTheBars(p: Physics, r: Rider, sprintPace: number, cause: 'dog' | 'plank' | 'door') {
  // Keep a floor on the reference so deep sand cannot turn a jog into a launch.
  const ratio = r.speed / Math.max(16.5, sprintPace)
  const short = 1 - smooth((ratio - 0.6) / 0.23)
  const long = smooth((ratio - 0.81) / 0.165)
  r.barThrow = long - short
  crash(p, r, cause)
  r.speed = r.groundSpeed = r.lateral = r.slip = r.slide = r.wheelie = 0
  r.jump = r.jumpVelocity = r.airTime = r.queuedHop = 0
  r.manualHop = r.deckAir = r.hopped = false
}

// Resolve the first contact between ticks, even during a boosted sprint.
// Keep this with race crossings so solo handling drills stay independent.
export function crossBoard(
  p: Physics,
  r: Rider,
  from: number,
  lane: number,
  yaw: number,
  bars: number,
  sprintPace: number,
) {
  if (isRunning(r)) return
  const course = p.course
  const board = course.field
    ? fieldPlank({ position: from, side: lane, yaw, passedBoard: r.passedBoard })?.x
    : course.nextBoard(from, r.passedBoard, lane, yaw)
  if (board === undefined || Math.abs(board - course.local(from)) > 6) return
  const gap = boardGap(course, r, board)
  if (gap > 0) return
  r.passedBoard = board
  r.boardHit = false
  if (r.crash && !r.carrySlide) return
  // A timed lift right at the board still gets the front wheel over it.
  if ((r.jump >= 0.42 || (r.manualHop && r.jumpVelocity > 0)) && !r.hopped) {
    r.hopped = true
    if (course.field ? !!fieldPlank(r) : !course.alley && board !== course.boards.at(-1)) {
      // Count settling from touchdown. Only a fresh press can queue hop two.
      r.hopDelay = Math.max(r.hopDelay, plankCycle(r.skills) - r.airTime)
    }
    return
  }

  // Stop the tread at first contact. Don't let the normal crash coast put
  // the plank inside the frame while the rider is getting back up.
  const before = boardGap(course, { position: from, side: lane, yaw, steer: bars }, board)
  const fraction = before > 0 ? before / (before - gap) : 0
  const heading = course.yaw(r.position) + r.yaw
  r.position = mix(from, r.position, fraction)
  r.side = mix(lane, r.side, fraction)
  r.yaw = signed(heading - course.yaw(r.position), TAU)
  r.boardHit = true
  r.groundSpeed *= fraction
  r.queuedHop = 0
  // Stop a sliding bike at the plank without charging a second crash.
  if (r.crash) {
    r.speed = r.slide = r.slip = r.lateral = 0
    return
  }
  p.emit('plank', r.id, r.speed)
  if (r.speed > 11 && !r.recovery) {
    overTheBars(p, r, sprintPace, 'plank')
  } else {
    r.speed *= 0.45
    r.wobble = 0.34
    p.emit('bump', r.id)
  }
}

// Contact can displace the wheels without steering the rider.
function kick(r: Rider, velocity: number) {
  r.slip += velocity
  r.lateral += velocity
}

const mass = (p: Physics, r: Rider) =>
  rivals[r.id].mass + (r.id ? 0 : p.levels[part.wheels] * 0.058) + (r.bell ? 1.1 : 0)

// Claim a parallel line with the steering input already held. The rider
// has to commit before contact. The extra impulse is always sideways.
function leanIn(p: Physics, rider: Rider, other: Rider, dir: number) {
  if (
    !rider.sprint ||
    rider.speed < 12 ||
    rider.steer * dir < 0.63 ||
    rider.lateral * dir < 2.6 ||
    rider.wobble ||
    rider.recovery ||
    rider.stamina < 0.07
  )
    return false
  const surface = surfaces[rider.surface]
  const grip =
    surface.grip *
    (p.weather === 'Rain' ? 1 - surface.wetLoss : 1) *
    (1 + (rider.id ? 0 : p.levels[part.wheels] * 0.048))
  const leverage = (grip * mass(p, rider)) / mass(p, other)
  rider.check = 0.25
  rider.checkSide = dir
  rider.lastBump = 0.68
  other.lastBump = 0.4
  rider.stamina -= 0.06
  if (leverage < 0.66) {
    // A soft surface or a much heavier opponent can turn the move back.
    kick(rider, -dir * 4.5)
    rider.wobble = 0.19
    p.emit('bump', rider.id, 7)
  } else {
    kick(other, dir * clamp(5.1 * leverage, 3.5, 7.5))
    other.wobble = 0.18 / mass(p, other)
    p.emit('check', rider.id, dir)
    if (!other.id) p.emit('bump', other.id, 7)
  }
  return true
}

export function contact(p: Physics, a: Rider, b: Rider) {
  if (a.finish || b.finish || a.crash || b.crash) return
  // A wrapped arc distance inherently excludes opposite flyover branches.
  const delta = p.course.gap(a.position, b.position)
  if (Math.abs(delta) > (p.course.alley ? 21 : 9)) return
  const city = p.course.alley && streetGap(p.course, a, b, delta)
  const gap = city ? city.gap : delta
  if (Math.abs(gap) > 9) return
  const side = city ? city.side : a.side - b.side
  const opposing = city && Math.cos(a.yaw) * Math.cos(b.yaw) < 0
  if (!opposing && Math.abs(gap) > 2.75 && Math.abs(side) < 1.25 && Math.min(a.speed, b.speed) > 9) {
    const tail = gap > 0 ? b : a
    if (!tail.draft) p.emit('draft', tail.id)
    tail.draft = 0.25
  }
  const sep = Math.hypot(gap / 3.05, side / 1.62)
  // A running bound is lower than a bunny hop. Keep the pack from
  // applying a sideways ground impulse until the lead foot touches down.
  if (sep >= 1 || a.hurdle || b.hurdle || Math.abs(a.jump - b.jump) > 1.22) return
  const front = gap > 0 ? a : b,
    back = gap > 0 ? b : a
  const sign = Math.sign(side) || (a.id > b.id ? 1 : -1)
  const closing = opposing ? a.speed + b.speed : Math.max(0, back.speed - front.speed)
  const impact = Math.max(0, (b.lateral - a.lateral) * sign)
  const aLoad = -a.lateral * sign * mass(p, a),
    bLoad = b.lateral * sign * mass(p, b)
  if (
    !a.lastBump &&
    !b.lastBump &&
    !isRunning(a) &&
    !isRunning(b) &&
    !a.jump &&
    !b.jump &&
    Math.abs(gap) < 1.68 &&
    Math.abs(side) > 0.64 &&
    impact >= 2.6
  ) {
    // Apply the check before the ordinary separation impulse. Simultaneous
    // leans resolve by inbound momentum, regardless of iteration order.
    const braced = aLoad > bLoad ? leanIn(p, a, b, -sign) : bLoad > aLoad && leanIn(p, b, a, sign)
    if (braced) {
      kick(a, (sign * impact * 0.47) / mass(p, a))
      kick(b, -(sign * impact * 0.47) / mass(p, b))
      return
    }
  }
  const push = (1 - sep) * dt * 240 + impact * 0.62 + closing * 0.075
  kick(a, (push * sign) / mass(p, a))
  kick(b, -(push * sign) / mass(p, b))
  if (opposing && Math.abs(side) < 1.25) {
    // A returning rider cannot tow a rival or accelerate them head-on.
    if (!a.lastBump && !b.lastBump) {
      a.speed *= 0.55
      b.speed *= 0.55
    }
  } else if (Math.abs(side) < 1.25) {
    front.speed += (closing * 0.27) / mass(p, front)
    back.speed = Math.max(0, back.speed - (closing * 0.56) / mass(p, back))
  }
  if (Math.max(impact, closing) < 3.1 || a.lastBump || b.lastBump) return
  a.lastBump = b.lastBump = 0.36
  const victim = closing > impact ? back : aLoad > bLoad ? b : a
  if (!victim.bell) {
    if (impact > 13 && victim.wobble && !victim.recovery && victim.speed > 12) crash(p, victim)
    else victim.wobble = 0.29 / mass(p, victim)
  }
  p.emit('bump', Math.min(a.id, b.id), Math.max(impact, closing))
}
