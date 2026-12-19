import type { Course, Frame } from './course.ts'
import { park as survey } from './riverfront.ts'
import { clamp, mix, smooth } from './math.ts'
import { dumpster } from './shortcut.ts'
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

// A continuous run across the path and back. Turning happens on the
// grass beyond the tape. Riders never affect a dog's pose or its clock.
export function dogAt(crossing: Crossing, time: number, dog = { s: 0, side: 0, angle: 0, speed: 0 }) {
  const { rate, radius, phase } = crossing
  const a = phase + time * rate
  const c = Math.cos(a),
    d = Math.sin(a)
  dog.s = crossing.s + 1.44 * c
  dog.side = radius * d
  dog.angle = Math.atan2(radius * c, -1.44 * d)
  dog.speed = rate * Math.hypot(radius * c, 1.44 * d)
  return dog
}

export class Riverfront {
  readonly bins: Obstacle[]
  readonly oil: Obstacle[]
  readonly crossings: Crossing[]
  readonly lines: { start: number; stop: number }[]
  constructor(course: Course, markers: number[]) {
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
    this.crossings = [
      { s: at(markers[survey.entry] + 15), phase: 0.7, rate: 1.08, radius: 8.1 },
      { s: park.centre, phase: 2.2, rate: 1.22, radius: 7.6 },
      { s: at(markers[survey.exit - 1] + 3), phase: 4.3, rate: 0.99, radius: 9.1 },
    ]
    if (reverse) for (const site of this.crossings) site.phase += Math.PI
    // The buses pull out between intersections, never through a fork
    // or a handup. Start at the opposite stop on the reverse grid.
    this.lines = [
      [20, 17, 53],
      [23, 47, 65],
      [49, 68, 122],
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
  readonly buses: Bus[]
  readonly dogs: ReturnType<typeof dogAt>[]
  readonly solids: Obstacle[]
  readonly hazards: Obstacle[]

  constructor(layout: Riverfront) {
    this.layout = layout
    this.buses = layout.lines.map((line, id) => ({
      ...busBody,
      ...line,
      s: line.start,
      id,
      speed: 0,
      side: 1.51,
    }))
    this.solids = [...this.buses, ...layout.bins]
    this.hazards = [...this.solids, ...layout.oil]
    this.dogs = layout.crossings.map((site) => dogAt(site, 0))
  }

  update(time: number, leader: number) {
    for (const bus of this.buses) {
      if (bus.depart === undefined) {
        if (leader < bus.start - 34) continue
        bus.depart = time
      }
      const pace = 2.8 + bus.id * 0.24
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
    for (let i = 0; i < this.dogs.length; ++i) dogAt(this.layout.crossings[i], time, this.dogs[i])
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
    for (const site of this.layout.crossings) {
      const gap = (site.s - s) * direction
      if (gap < -9 || gap > 13) continue
      const arrival = Math.max(0, (site.s - local) * direction - 1.4) / Math.max(9, r.speed)
      const dog = dogAt(site, time + arrival)
      const pass = -Math.sign(dog.side + Math.sin(dog.angle) * 1.3) * 2.36
      return mix(target, pass, smooth((13 - Math.abs(gap)) / 8))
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

  hitsDog(course: Course, r: Rider) {
    if (r.crash || r.recovery || r.hurdle || r.jump > 0.94 || r.groundSpeed < 0.1) return false
    const s = course.local(r.position)
    for (const dog of this.dogs) {
      if (Math.abs(s - dog.s) > 4 || dog.speed < 2.5) continue
      const p = course.frame(s, r.side),
        q = course.frame(dog.s, dog.side)
      const yaw = p.yaw + r.yaw
      // Two overlapping circles along the dog's body and a capsule
      // along the bike. A clean bunny hop clears the running dog.
      for (const offset of [-0.4, 0.4]) {
        const dx = q.x - p.x + offset * Math.cos(q.yaw + dog.angle)
        const dz = q.z - p.z + offset * Math.sin(q.yaw + dog.angle)
        const along = dx * Math.cos(yaw) + dz * Math.sin(yaw)
        const side = dz * Math.cos(yaw) - dx * Math.sin(yaw)
        if (Math.hypot(along - clamp(along, -1.17, 1.25), side) < 0.74) return true
      }
    }
    return false
  }
}
