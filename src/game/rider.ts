import { clamp, signed, smooth } from './math.ts'
import { contactLead } from './barriers.ts'
import type { Course, Surface } from './course.ts'
import type { Shortcut } from './shortcut.ts'
import type { Hurdle, Stride } from './stride.ts'

export interface Controls {
  steer: number
  touchSteering?: boolean
  pedal: boolean
  brake: boolean
  brakePressure?: number
  sprint: boolean
  action: boolean
  jump: boolean
  preload?: boolean
  boost: boolean
  carry: boolean
}

export function neutral(): Controls {
  return {
    steer: 0,
    pedal: false,
    brake: false,
    sprint: false,
    action: false,
    jump: false,
    boost: false,
    carry: false,
  }
}

export function newRider(id: number, position: number, side: number, reaction: number) {
  return {
    id,
    avatar: id,
    freeRide: false,
    position,
    side,
    reaction,
    speed: 0,
    groundSpeed: 0,
    lateral: 0,
    slip: 0,
    slide: 0,
    blocked: 0,
    steer: 0,
    steerRate: 0,
    yaw: 0,
    // World direction of motion. The frame may turn independently in the air and during a skid.
    travelYaw: 0,
    skid: 0,
    // Oil on the tyres lasts until the next loaded turn.
    oil: false,
    // Mud sheds quickly from the treads, long before the kit dries.
    tyreMud: 0,
    mudTurn: 0,
    // Normalized tyre scrub drives both the sound and the track marks.
    scrub: 0,
    lean: 0,
    spin: 0,
    freewheel: 0,
    hopCrank: undefined as number | undefined,
    lap: 0,
    nextGate: 0,
    lastLapAt: 0,
    splits: [] as number[],
    finish: 0,
    skills: 0,
    stamina: 1,
    staminaAtFall: undefined as { value: number; duration: number } | undefined,
    staminaPickup: undefined as { from: number; age: number } | undefined,
    exhausted: false,
    sprint: false,
    cans: 1,
    drops: 0,
    boost: 0,
    boostTime: 0,
    cash: 0,
    draft: 0,
    launch: 0,
    launched: false,
    wobble: 0,
    crash: 0,
    carrySlide: false,
    sandFallTime: 0,
    sandTime: 0,
    sandGrip: 0,
    overBars: 0,
    barImpact: 0,
    // -1 is a tight roll, 0 the normal tumble and +1 a full sprint throw.
    barThrow: 0,
    recovery: 0,
    jump: 0,
    jumpVelocity: 0,
    landing: 0,
    // Carry starts the lift. Only a completed lift gets running physics.
    carry: false,
    stairCarry: false,
    pivoting: false,
    pivotWindow: 0,
    onFoot: 0,
    stride: undefined as Stride | undefined,
    hurdle: undefined as Hurdle | undefined,
    hurdlePrep: 0,
    carryTimer: 0,
    stepsRun: 0,
    bogRun: 0,
    mountQueued: false,
    remount: 0,
    perfectMounts: 0,
    queuedBoost: 0,
    mud: 0,
    balance: 0,
    powering: false,
    bell: 0,
    lastBump: 0,
    check: 0,
    checkSide: 0,
    rail: 0,
    behind: 0,
    chasing: false,
    reaching: 0,
    reach: 0,
    reachSide: 0,
    heldItem: undefined as Handup | undefined,
    surface: 'dirt' as Surface,
    passedBoard: 0,
    boardHit: false,
    hopped: false,
    hopDelay: 0,
    manualHop: false,
    deckAir: false,
    wheelie: 0,
    airTime: 0,
    cleanHops: 0,
    cleanThisLap: 0,
    throwBike: 0,
    footDab: 0,
    queuedHop: 0,
    hopLoad: 0,
    ai: {
      controls: neutral(),
      pressure: 0,
      nextThink: 0,
      target: 0,
      mistake: 0,
      effort: false,
      plan: 0,
      miss: false,
      thinkAgain: 0,
    },
  }
}

export type Rider = ReturnType<typeof newRider>

export const crankPerWheel = 0.47
export const crankAngle = (r: Rider) => (r.spin - r.freewheel) * crankPerWheel + r.id * 1.53
export { LAPS } from './course.ts'
export const STEP = 1 / 120

// One third of a second each way on stock equipment. Each Skills level
// saves four simulation ticks, reaching the old 1/6 s at level five.
export const carryTime = (r: Rider) => (40 - 4 * r.skills) * STEP
export const isRunning = (r: Rider) => r.carry && r.onFoot === 1
// The tyres leave the ground last on the lift and touch down last on the return.
export const onWheels = (r: Rider) => (r.carry ? !isRunning(r) : !r.onFoot)
export const packedSandGrip = 0.55

// Freewheel through a manual hop. Settle on the closest horizontal pedal
// stroke, then feed the cadence back in after both wheels touch down.
// The wheel rotation, timing, speed and barrier contacts are unchanged.
export function spinWheels(r: Rider, spin: number, downSteps = false, pedaling = true) {
  if (downSteps) {
    // Brace on level pedals over the treads, even on landing from a hop.
    r.hopCrank = undefined
    const turn = Math.min(spin, STEP * 11)
    r.freewheel += spin + clamp(signed(crankAngle(r), Math.PI), -turn, turn) / crankPerWheel
  } else if (r.manualHop) {
    const now = crankAngle(r)
    const start = !r.airTime || r.hopCrank === undefined ? now : r.hopCrank
    r.hopCrank = start
    const flat = Math.round(start / Math.PI) * Math.PI
    const phase = start + (flat - start) * smooth((r.airTime + STEP) / 0.109)
    r.freewheel += spin + (now - phase) / crankPerWheel
  } else {
    if (!r.landing || r.jump || r.carry || r.crash) r.hopCrank = undefined
    // A freehub lets the tyres keep rolling without moving the pedals.
    // Keep the last crank angle so the next stroke starts in place.
    const free = r.hopCrank === undefined ? r.onFoot : smooth(r.landing / 0.125)
    r.freewheel += pedaling ? spin * free : spin
  }
  r.spin += spin
}

// From loss of balance to shoulder contact. At high Wheels levels,
// keep enough recovery time to get back onto the bike without a cut.
export const sandContact = 64 * STEP
// Recovery uses the speed at contact, before the front wheel stops.
export const barImpact = (speed: number) => smooth((speed - 12) / 7)
export const barContact = (duration: number) => Math.min(51, Math.round((duration * 0.43) / STEP)) * STEP
export function fallPose(r: Rider) {
  const duration = r.overBars || r.sandFallTime
  if (!duration) return 0
  const elapsed = duration - r.crash
  const contact = r.overBars ? barContact(duration) : sandContact
  const t = elapsed / contact
  if (t < 1) return t * t * (1.6 - 0.6 * t)
  const rise = contact + 0.19
  return 1 - smooth((elapsed - rise) / (duration - rise))
}

export const HOLESHOT_PRIZE = 50
export const handupKinds = ['cash', 'drink', 'waffle', 'drink', 'donut', 'bell', 'cash'] as const
export type HandupKind = (typeof handupKinds)[number]
export interface Handup {
  s: number
  side: number
  kind: HandupKind
  cooldown: number
  lap: number
  chase: boolean
  perRider?: boolean
  courier?: boolean
  alley?: Shortcut
  taken: number
}
// Ten metres is about half a second at race speed. A second or third group
// can get a fresh offer without the leader taking all the extra supplies.
export const CHASE_GAP = 10
export const REFILL = 0.55
export function available(item: Handup, rider: Rider) {
  if (item.lap !== rider.lap || rider.finish || item.cooldown > 0) return false
  if (item.kind === 'drink' && rider.cans >= 5) return false
  if (item.perRider) return !(item.taken & (1 << rider.id))
  return item.chase ? rider.chasing && !(item.taken & (1 << rider.id)) : !item.taken
}

// The avenue bends around the block. Measure approaches to a volunteer
// inside it in actual alley metres, including when doubling back.
export function handupApproach(course: Course, item: Handup, r: Rider) {
  const cut = item.alley
  if (cut) {
    if (r.position < cut.start || r.position > cut.end) return
    const p = course.frame(r.position, r.side)
    const { along, across } = cut.local(p.x, p.z)
    if (Math.abs(across) > cut.halfLane || along < 0 || along > cut.length) return
    const direction = Math.cos(p.yaw + r.yaw - cut.yaw) < 0 ? -1 : 1
    return {
      gap: (cut.drink.along - along) * direction,
      lateral: Math.abs(cut.drink.side - across),
      side: Math.sign(cut.drink.side) * direction,
    }
  }
  // Cash couriers stay on the avenue, even in the fixed camera view.
  if (item.courier && Math.abs(r.side) > course.width(r.position)) return
  const along = item.s + item.lap * course.length - r.position
  const direction = (course.field || course.alley) && Math.cos(r.yaw) < 0 ? -1 : 1
  return {
    gap: course.field ? Math.abs(along) : along * direction,
    lateral: Math.abs(r.side - item.side),
    side: Math.sign(item.side) * direction,
  }
}

// A hop takes about 0.63 s, with just over half a second above the planks.
// Each plank has a separate take-off window.
export function hopWindow(rider: Rider) {
  const forward = rider.freeRide
    ? rider.speed
    : rider.jump || rider.skid
      ? Math.sqrt(Math.max(0, rider.speed ** 2 - rider.lateral ** 2))
      : rider.speed * Math.cos(rider.yaw)
  // Measure from the leading tread, reserving room for the rear wheel
  // before touchdown. A near-stationary rider can still lift at the lip.
  return Math.max(0.7, forward * 0.43 - contactLead)
}
// Let the player preload a jump just before takeoff. Input, the HUD and
// the simulation all use the same boundary, even when speed is changing.
// Allow an earlier press as technique improves, leaving takeoff at the
// same distance from the board. Reserve 60 ms to finish the preload.
export function hopBuffer(rider: Rider) {
  return 0.24 + rider.skills * 0.016
}
export function hopCue(rider: Rider) {
  return hopWindow(rider) + rider.speed * (hopBuffer(rider) - 0.06)
}
// On a boosted run there may be very little road between landing and the
// next plank. Show its cue once a fresh press can survive the first hop.
export function hopNow(rider: Rider, distance: number, lead = 0) {
  return (
    distance <= hopCue(rider) + rider.speed * lead &&
    rider.hopDelay < hopBuffer(rider) + lead &&
    (!rider.jump || rider.hopped)
  )
}
export type Launch = 'perfect' | 'good' | 'early' | 'late'
export type RaceEvent =
  | 'ready'
  | 'go'
  | Launch
  | 'holeshot'
  | 'sprint'
  | 'boost'
  | 'crash'
  | 'bump'
  | 'plank'
  | 'land'
  | 'skid'
  | 'hop'
  | 'hurdle'
  | 'clean'
  | 'carry'
  | 'step'
  | 'tread'
  | 'mount'
  | 'check'
  | 'air'
  | 'draft'
  | 'pass'
  | 'lap'
  | 'last'
  | 'finish'
  | 'win'
  | 'podium'
  | 'splash'
  | 'bog'
  | 'rail'
  | 'record'
  | HandupKind
export interface Cue {
  kind: RaceEvent
  rider: number
  value: number
}
