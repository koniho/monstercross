import type { Course } from './course.ts'
import { clamp, mix, signed, smooth, TAU } from './math.ts'
import type { PhotoSpot } from './photos.ts'
import type { Race } from './race.ts'
import { STEP } from './rider.ts'

export const pressPoint = (course: Course, site: PhotoSpot) =>
  course.frame(site.station, (course.width(site.station) + 1.6) * site.side)

const verge = 0.89
const dash = 13.4

// Use one full tape panel for the crossing. Find a visible, fairly level
// approach near the first station, away from planks, stairs and bridges.
export function crossing(course: Course, sites: PhotoSpot[]) {
  if (!sites.length) return
  const [a, b] = sites
  const step = course.length / Math.ceil(course.length / 3.35)
  const leg = course.gap(b.station, a.station)
  let score = Infinity
  let gate: number | undefined
  for (let i = 0; i < course.length / step; i++) {
    const s = (i + 0.5) * step
    const d = course.gap(s, a.station) * Math.sign(leg)
    if (d < 4 || d > Math.abs(leg) - 4 || s < 12 || course.length - s < 12) continue
    if (course.deckAt(s, 3) || course.runUpAt(s, 3, 3) || course.boards.some((p) => Math.abs(s - p) < 5)) continue
    const f = course.frame(s)
    const cost =
      d +
      90 * Math.abs(f.bend) +
      68 * Math.abs(f.slope) +
      60 * Math.abs(f.camber) +
      (course.surface(s, 0) === 'water' ? 28 : 0) +
      (course.handups.some((p) => Math.abs(s - p) < 4) ? 22 : 0)
    if (cost < score) {
      score = cost
      gate = s
    }
  }
  return gate
}

type Phase = 'aim' | 'pack' | 'approach' | 'watch' | 'cross' | 'run'
type Point = { x: number; y: number; z: number }

// Follow the verge of this branch of the course, including its elevation.
// Arc distance gives the boots the same cadence on both sides of a turn.
export function pressPath(c: Course, site: PhotoSpot, gate: number) {
  const len = c.gap(gate, site.station)
  const n = Math.ceil(Math.abs(len) * 1.3)
  const points: (Point & { distance: number; s: number })[] = []
  let distance = 0
  for (let i = 0; i <= n; i++) {
    const s = site.station + (len * i) / n
    const extra = mix(1.6, verge, smooth(i / 4))
    const { x, y, z } = c.frame(s, (c.width(s) + extra) * site.side)
    const last = points.at(-1)
    const height = y + 0.15 * (1 - smooth(i / 2))
    if (last) distance += Math.hypot(x - last.x, height - last.y, z - last.z)
    points.push({ x, y: height, z, distance, s })
  }
  return points
}

function between(a: Point, b: Point, t: number) {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) }
}

// Once committed, run straight across. Leave room for the entire bicycle,
// including riders braking, jumping, carrying or recovering on the line.
export function clearToCross(race: Race, gate: number) {
  const { course, riders } = race
  const seconds = (2 * (course.width(gate) + verge)) / dash + 0.31
  return riders.every((r) => {
    if (r.finish) return true
    const gap = course.gap(gate, r.position)
    if (gap < -3.5) return true
    // Include a possible burst of speed during the crossing. A rider
    // stopped far up the road shouldn't hold up the photographer forever.
    const approach = Math.min(39, r.speed + 5 + 14 * seconds)
    return gap > 3.5 + seconds * approach
  })
}

export class Photographer {
  readonly gate: number
  readonly sites: PhotoSpot[]
  private readonly paths: ReturnType<typeof pressPath>[]
  private i = 0
  private time = 0
  private clearTime = 0
  private segment = 0
  phase: Phase = 'aim'
  position: Point
  distance = 0
  heading = 0
  speed = 0
  lastShot = -Infinity
  constructor(course: Course, sites: PhotoSpot[]) {
    this.gate = crossing(course, sites)!
    this.sites = sites
    this.paths = sites.map((site) => pressPath(course, site, this.gate))
    // On the short side of the Vegas loop the pack beats a runner
    // from the chute to the triple. Start at the fire on either route.
    if (course.vegas && !course.reverse) this.i = 1
    this.position = this.paths[this.i][0]
  }
  get stride() {
    return this.speed / dash
  }
  get site() {
    return this.sites[this.i]
  }
  get aiming() {
    return this.phase === 'aim' || this.phase === 'pack'
  }
  get lower() {
    return this.phase === 'pack'
      ? smooth((this.time - 0.12) / 0.23)
      : this.phase === 'aim'
        ? 1 - smooth(this.time / 0.26)
        : 1
  }
  get scan() {
    return this.phase === 'watch' ? Math.sin(this.time * 7.7) * 0.56 : 0
  }
  snap(at: number) {
    this.lastShot = at
    this.time = 0
    this.phase = 'pack'
  }
  private turn(angle: number) {
    this.heading += clamp(signed(angle - this.heading, TAU), -STEP * 12, STEP * 12)
  }
  private move(next: Point) {
    const { x, y, z } = this.position
    this.distance += Math.hypot(next.x - x, next.y - y, next.z - z)
    this.turn(Math.atan2(next.z - z, next.x - x))
    this.position = next
  }
  update(race: Race) {
    this.time += STEP
    const { course } = race
    const route = this.paths[this.i]
    const other = this.paths[1 - this.i]
    if (this.phase === 'aim' || this.phase === 'pack') {
      const focus = course.frame(this.site.mark)
      this.heading = Math.atan2(focus.z - this.position.z, focus.x - this.position.x)
      if (this.phase === 'pack' && this.time >= 0.34) {
        // A slower pack can give us both shots on lap one. Once we've
        // crossed, stay put if the trip back would cost the next lap.
        const pace = Math.max(18, course.length / (race.player.splits[0] || Infinity))
        const toNext = course.length + this.sites[0].mark - this.sites[1].mark
        const journey = route.at(-1)!.distance + other.at(-1)!.distance + 2 * (course.width(this.gate) + verge)
        const visitedBoth = this.distance > 0 || race.player.lap > 0
        const stay =
          this.i === 1 &&
          visitedBoth &&
          (race.player.lap === race.course.laps - 1 || journey / dash + 3 > toNext / pace)
        this.phase = stay ? 'aim' : 'approach'
        this.segment = 0
        this.time = 0
      }
      return
    }
    if (this.phase === 'watch') {
      const gate = course.frame(this.gate)
      // Face into traffic and look both ways. Restart the gap check if
      // another rider appears during the last look before crossing.
      this.turn(gate.yaw + Math.PI + this.site.side * 0.58)
      this.clearTime = clearToCross(race, this.gate) ? this.clearTime + STEP : 0
      if (this.time >= 0.48 && this.clearTime >= 0.18) {
        this.phase = 'cross'
        this.time = 0
      }
      return
    }
    if (this.phase === 'cross') {
      const t = clamp((this.time * dash) / (2 * (course.width(this.gate) + verge)), 0, 1)
      this.speed = dash
      this.move(between(route.at(-1)!, other.at(-1)!, t))
      if (t === 1) {
        this.i = 1 - this.i
        this.phase = 'run'
        this.segment = other.length - 1
        this.time = 0
      }
      return
    }
    const step = this.phase === 'approach' ? 1 : -1
    this.speed = Math.min(dash, this.speed + STEP * 47)
    let remaining = this.speed * STEP
    while (remaining > 0) {
      const goal = route[this.segment + step]
      const { x, y, z } = this.position
      const dist = Math.hypot(goal.x - x, goal.y - y, goal.z - z)
      if (remaining < dist) {
        this.move(between(this.position, goal, remaining / dist))
        return
      }
      this.move(goal)
      remaining -= dist
      this.segment += step
      if (!route[this.segment + step]) {
        this.phase = step === 1 ? 'watch' : 'aim'
        this.speed = this.time = this.clearTime = 0
        return
      }
    }
  }
}
