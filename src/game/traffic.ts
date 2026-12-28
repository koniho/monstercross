import type { Course, Frame } from './course.ts'
import { fountain, park as survey } from './riverfront.ts'
import { clamp, mix, randomSource, signed, smooth, TAU } from './math.ts'
import { dumpster } from './shortcut.ts'
import { carBody, doorContact, updateCar, type ParkedCar } from './parked.ts'
import type { Rider } from './rider.ts'

export const busBody = { halfLength: 5.65, halfWidth: 1.46, height: 3.46 }
interface Obstacle {
  s: number
  side: number
  halfLength: number
  halfWidth: number
}
export type Bus = Obstacle & { start: number; stop: number; speed: number; depart?: number; id: number }

interface Crossing {
  s: number
  phase: number
  rate: number
  radius: number
}

// Pick a crossing once, based on whoever is leading. The dog can hesitate
// or accelerate into the gap, but can't retarget a rider who swerves.
interface Dash {
  start: number
  duration: number
  shift: number
  skew: number
}

function intercept(site: Crossing, time: number, eta: number, line: number, random: () => number): Dash {
  const phase = site.phase + (time + eta) * site.rate
  const centre = Math.round(phase / Math.PI) * Math.PI
  const aim = clamp(line + (random() - 0.5) * 3.2, -3.6, 3.6)
  const target = centre + Math.cos(centre) * Math.asin(aim / site.radius)
  const duration = eta - 0.45
  return {
    start: time,
    duration,
    shift: clamp(target - phase, -0.46 * duration, 0.48 * duration),
    skew: (random() - 0.5) * 1.8,
  }
}

// The derivative of the phase correction also drives the feet and heading.
// Finish the burst before contact so the last half second is readable.
export function dogAt(site: Crossing, time: number, dog = { s: 0, side: 0, angle: 0, speed: 0 }, dash?: Dash) {
  const { radius, phase } = site
  const t = dash ? clamp((time - dash.start) / dash.duration, 0, 1) : 0
  const progress = smooth(t)
  const change = dash ? (6 * t * (1 - t)) / dash.duration : 0
  const rate = site.rate + (dash ? change * dash.shift : 0)
  const skew = dash ? dash.skew * progress : 0
  const a = phase + time * site.rate + (dash ? dash.shift * progress : 0)
  const c = Math.cos(a),
    d = Math.sin(a)
  const along = rate * (-1.44 * d + 2 * skew * (c * c - d * d)) + (dash ? 2 * dash.skew * change * c * d : 0)
  const across = radius * c * rate
  dog.s = site.s + 1.44 * c + 2 * skew * c * d
  dog.side = radius * d
  dog.angle = Math.atan2(across, along)
  dog.speed = Math.hypot(across, along)
  return dog
}

const fountainCrossing = { phase: 2.2, rate: 1.22, radius: 7.6 }
export const chaseRadius = fountain.radius - 2.5

// The race path peels away from the fountain. Keep chasing right around
// the back, passing the crossing while the other dog turns on the lawn.
function chaseAt(index: number, time: number, dog = { x: 0, z: 0, yaw: 0, speed: 0 }, dash?: Dash) {
  const { phase, rate } = fountainCrossing
  // Surge with the dog at the fountain crossing. One takes a wider arc
  // across the path, then both tuck back inside through the rail opening.
  const t = dash ? clamp((time - dash.start) / dash.duration, 0, 1) : 0
  // Two pairs half a lap apart leave a gap for riders on the inside line.
  const offset = (index < 2 ? 0 : Math.PI) + (index % 2 ? -0.26 : 0.26)
  const angle = Math.PI / 4 + (phase + time * rate + (dash ? dash.shift * smooth(t) : 0)) / 2 + offset
  const change = dash ? (6 * t * (1 - t)) / dash.duration : 0
  const pace = (rate + (dash ? change * dash.shift : 0)) / 2
  const reach = dash ? (index === 0 ? 2.15 : 0.65) : 0
  const swing = reach * smooth(t)
  const sin = Math.sin(angle),
    cos = Math.cos(angle)
  const radius = chaseRadius + swing * Math.max(0, sin) ** 2
  const radial = 2 * swing * Math.max(0, sin) * cos * pace + reach * change * Math.max(0, sin) ** 2
  dog.x = fountain.x + radius * cos
  dog.z = fountain.z + radius * sin
  dog.yaw = angle + Math.PI / 2 - Math.atan2(radial, radius * pace)
  dog.speed = Math.hypot(radius * pace, radial)
  return dog
}

// Two overlapping circles along the dog's body against the bike capsule.
function dogContact(p: Frame, riderYaw: number, x: number, z: number, yaw: number) {
  if (Math.abs(x - p.x) > 3 || Math.abs(z - p.z) > 3) return false
  const heading = p.yaw + riderYaw
  for (const offset of [-0.4, 0.4]) {
    const dx = x - p.x + offset * Math.cos(yaw)
    const dz = z - p.z + offset * Math.sin(yaw)
    const along = dx * Math.cos(heading) + dz * Math.sin(heading)
    const side = dz * Math.cos(heading) - dx * Math.sin(heading)
    if (Math.hypot(along - clamp(along, -1.17, 1.25), side) < 0.74) return true
  }
  return false
}

export class Riverfront {
  readonly length: number
  readonly parking: { s: number; side: number }[]
  readonly bins: Obstacle[]
  readonly oil: Obstacle[]
  readonly crossings: Crossing[]
  readonly dogRuns: Crossing[]
  readonly fountainDog: number
  readonly lines: { start: number; stop: number }[]
  readonly centre: number
  readonly inside: number
  constructor(course: Course, markers: number[]) {
    this.length = course.length
    const reverse = course.reverse
    const at = (s: number) => (reverse ? course.length - s : s)
    const dir = reverse ? -1 : 1
    const lower = course.lower!
    const station = (along: number) => (reverse ? lower.exit - along : lower.entry + along)
    // Leave a gap to pass on either side of the central skip. Place
    // the stains before bends, well clear of the bins' passing lines.
    this.bins = [
      [20, 1.45],
      [102, -1.1],
      [167, 1.65],
    ].map(([m, side]) => ({
      s: station(m),
      side: dir * side,
      ...dumpster,
    }))
    this.oil = [
      [54, -1.65],
      [132, 1.63],
    ].map(([m, side]) => ({
      s: station(m),
      side: dir * side,
      halfWidth: 1.75,
      halfLength: 3.45,
    }))
    const park = course.park!
    this.centre = park.centre
    this.inside = dir
    this.crossings = [
      { s: at(markers[survey.entry] + 15), phase: 0.7, rate: 1.08, radius: 8.1 },
      { s: at(markers[survey.ring] + 7), phase: 3.6, rate: 1.03, radius: 8.4 },
      { s: park.centre, ...fountainCrossing },
      { s: at(markers[survey.ring + 1] - 11), phase: 1.4, rate: 1.16, radius: 7.8 },
      { s: at(markers[survey.exit - 1] + 3), phase: 4.3, rate: 0.99, radius: 9.1 },
    ]
    this.fountainDog = this.crossings.findIndex((site) => site.s === park.centre)
    if (reverse) for (const site of this.crossings) site.phase += Math.PI
    // A second dog follows a quarter cycle behind through the same opening.
    // When one dog crosses the path, its partner is turning on the grass.
    this.dogRuns = this.crossings.concat(this.crossings.map((site) => ({ ...site, phase: site.phase - Math.PI / 2 })))
    // Each direction exits Lower Wacker into a different neighbourhood.
    // Distances run forward from the named corner in race direction.
    const spots = reverse
      ? [
          [41, 17],
          [26, 20],
          [25, 21],
          [17, 51],
          [2, 21],
        ]
      : [
          [48, 27],
          [49, 20],
          [50, 24],
          [52, 25],
          [58, 17],
        ]
    this.parking = spots.map(([node, offset], i) => ({
      s: at(markers[node]) + offset,
      side: (i % 2 ? -1 : 1) * 3.03,
    }))
    // The buses pull out between intersections, never through a fork
    // or a handup. Start at the opposite stop on the reverse grid.
    this.lines = [
      [20, 17, 53],
      [23, 47, 65],
      [49, 68, 122],
      [51, 20, 62],
      [57, 20, 66],
    ].map(([i, first, last]) => ({
      start: at(markers[i] + (reverse ? last : first)),
      stop: at(markers[i] + (reverse ? first : last)),
    }))
  }

  onOil(s: number, side: number) {
    return this.oil.some((o) => ((s - o.s) / o.halfLength) ** 2 + ((side - o.side) / o.halfWidth) ** 2 <= 1)
  }
}

// Mutable traffic belongs to the race. Preparing a course, restarting
// or opening a results screen must never move anything in a new race.
export class Traffic {
  readonly layout: Riverfront
  readonly cars: ParkedCar[]
  readonly buses: Bus[]
  readonly dogs: ReturnType<typeof dogAt>[]
  readonly chase = Array.from({ length: 4 }, (_, i) => chaseAt(i, 0))
  readonly solids: Obstacle[]
  readonly hazards: Obstacle[]
  private readonly dashes: (Dash | undefined)[] = []
  private readonly random: () => number

  constructor(layout: Riverfront, seed: number) {
    this.layout = layout
    this.random = randomSource(seed ^ 0x504157)
    this.buses = layout.lines.map((line, id) => ({
      ...busBody,
      ...line,
      s: line.start,
      id,
      speed: 0,
      side: 1.51,
    }))
    this.cars = layout.parking.map((spot) => ({ ...carBody, ...spot, angle: 0, blink: false }))
    this.solids = [...this.buses, ...layout.bins, ...this.cars]
    this.hazards = [...this.solids, ...layout.oil]
    this.dogs = layout.dogRuns.map((site) => dogAt(site, 0))
  }

  update(time: number, leader: number, riders: readonly Rider[] = []) {
    for (const car of this.cars) updateCar(car, time, riders, this.layout.length)
    for (const bus of this.buses) {
      if (bus.depart === undefined) {
        if (leader < bus.start - 34) continue
        bus.depart = time
      }
      const pace = 2.8 + (bus.id % 3) * 0.24
      const t = time - bus.depart
      const duration = (bus.stop - bus.start) / pace + 1
      const ramp = clamp(Math.min(t, duration - t), 0, 1)
      bus.speed = pace * ramp
      bus.s =
        t < 1
          ? bus.start + 0.5 * pace * ramp * ramp
          : t > duration - 1
            ? bus.stop - 0.5 * pace * ramp * ramp
            : bus.start + pace * (t - 0.5)
    }
    const first = riders.find((r) => r.position === leader)
    const pace = first ? first.speed * Math.cos(first.yaw) : 0
    for (let i = 0; i < this.layout.crossings.length; ++i) {
      const site = this.layout.crossings[i]
      if (!this.dashes[i] && first && pace > 4) {
        const distance = site.s - leader
        const eta = distance / pace
        if (distance < 48 && eta > 1 && eta <= 2.25)
          this.dashes[i] = intercept(site, time, eta, first.side, this.random)
      }
      const partner = i + this.layout.crossings.length
      dogAt(site, time, this.dogs[i], this.dashes[i])
      dogAt(this.layout.dogRuns[partner], time, this.dogs[partner], this.dashes[i])
    }
    for (let i = 0; i < this.chase.length; ++i) chaseAt(i, time, this.chase[i], this.dashes[this.layout.fountainDog])
  }

  // A passing line for rivals. The same contact rules still apply to
  // everyone, including a rival forced off line by another courier.
  aim(r: Rider, local: number, look: number, target: number, time: number) {
    const s = local + look
    const direction = Math.sign(look)
    for (const body of this.hazards) {
      // Hold the passing line until the rear wheel clears the front bumper.
      const distance = Math.max((body.s - s) * direction, (local - body.s) * direction, 0)
      if (distance > body.halfLength + 12) continue
      const line = -Math.sign(body.side) * (2.04 + (r.id % 3) * 0.4)
      return mix(target, line, smooth((body.halfLength + 12 - distance) / 8))
    }
    for (const [i, site] of this.layout.crossings.entries()) {
      const gap = (site.s - s) * direction
      if (gap < -9 || gap > 13) continue
      const arrival = Math.max(0, (site.s - local) * direction - 1.4) / Math.max(9, r.speed)
      const first = dogAt(site, time + arrival, undefined, this.dashes[i])
      const second = dogAt(
        this.layout.dogRuns[i + this.layout.crossings.length],
        time + arrival,
        undefined,
        this.dashes[i],
      )
      const dog = Math.abs(first.side) < Math.abs(second.side) ? first : second
      const pass = -Math.sign(dog.side + Math.sin(dog.angle) * 1.3) * 2.36
      target = mix(target, pass, smooth((13 - Math.abs(gap)) / 8))
      break
    }
    // The chase occupies the inside of the bend. Look at where the dogs
    // will be when we arrive, including on the counter-running course.
    const { centre, inside } = this.layout
    if (Math.abs(s - centre) < 46) {
      const angle = Math.PI / 2 + ((s - centre) * inside) / fountain.radius
      const arrival = Math.abs(look) / Math.max(9, r.speed)
      for (let i = 0; i < this.chase.length; i++) {
        const dog = chaseAt(i, time + arrival, undefined, this.dashes[this.layout.fountainDog])
        const ahead = Math.atan2(dog.z - fountain.z, dog.x - fountain.x)
        const gap = Math.abs(signed(ahead - angle, TAU)) * chaseRadius
        if (gap < 13) target = mix(target, -inside * 1.3, smooth((13 - gap) / 8))
      }
    }
    return target
  }

  // Local progress only finds the right block. The front and the flank
  // of the vehicle are measured in metres, even on the inside of a bend.
  contact(course: Course, s: number, from: Frame, side: number, reach: number) {
    for (const body of this.solids) {
      if (Math.abs(body.s - s) > 13) continue
      const f = course.frame(body.s, body.side),
        to = course.frame(s, side)
      const c = Math.cos(f.yaw),
        d = Math.sin(f.yaw)
      const along = (to.x - f.x) * c + (to.z - f.z) * d
      const across = (to.z - f.z) * c - (to.x - f.x) * d
      const front = body.halfLength + reach
      const edge = body.halfWidth + 0.58
      if (Math.abs(along) >= front || Math.abs(across) >= edge) continue
      const prev = (from.x - f.x) * c + (from.z - f.z) * d
      const headOn = Math.abs(prev) >= front - 0.05 || Math.abs(along) >= front - 0.05
      const u = headOn ? Math.sign(prev) * front : along
      const v = headOn ? across : Math.sign(across || -body.side) * edge
      return {
        x: f.x + u * c - v * d,
        z: f.z + u * d + v * c,
        headOn,
        side: headOn ? Math.sign(body.side) : -Math.sign(v),
        yaw: f.yaw,
      }
    }
  }

  hitsDoor(course: Course, r: Rider) {
    const local = course.local(r.position)
    for (const car of this.cars) if (doorContact(car, r, local)) return true
    return false
  }

  hitsDog(course: Course, r: Rider) {
    if (r.crash || r.recovery || r.hurdle || r.jump > 0.94 || r.groundSpeed < 0.1) return false
    const s = course.local(r.position)
    const park = course.park!
    if (s < park.start || s > park.end) return false
    for (const dog of this.dogs) {
      if (Math.abs(s - dog.s) > 4 || dog.speed < 2.5) continue
      const q = course.frame(dog.s, dog.side)
      if (dogContact(course.frame(s, r.side), r.yaw, q.x, q.z, q.yaw + dog.angle)) return true
    }
    if (s >= park.loop && s <= park.out) {
      const p = course.frame(s, r.side)
      for (const dog of this.chase) if (dogContact(p, r.yaw, dog.x, dog.z, dog.yaw)) return true
    }
    return false
  }
}
