import type { Course } from './course.ts'
import { lowerWacker, park } from './riverfront.ts'
import { smooth } from './math.ts'
import { alleyLayout, cityBlocks } from './stages.ts'

export const tapeClearance = 0.76
// The steel bins sit broadside in the lane. Share these measurements
// with the renderer, including the projecting lip of the lid.
export const dumpster = { halfLength: 0.94, halfWidth: 1.29, height: 2.04 }

type StreetPosition = { position: number; side: number }

// At an inside corner three metres of race progress can be just one
// metre between wheels. Use physical distance both for avoiding riders
// and for contact, measured along the street they actually share.
export function streetGap(course: Course, a: StreetPosition, b: StreetPosition, delta: number) {
  const mid = course.local(b.position + delta / 2)
  const cut = course.shortcut(mid)
  const lane = cut && Math.min(cut.sign * a.side, cut.sign * b.side) > course.width(mid)
  const yaw = lane ? cut.yaw : course.yaw(mid)
  const p = course.frame(a.position, a.side)
  const q = course.frame(b.position, b.side)
  const dx = p.x - q.x,
    dz = p.z - q.z
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  return { gap: dx * cos + dz * sin, side: dz * cos - dx * sin }
}

// The road edges are rectangles. Through a corner the left/right axis
// sweeps from one kerb to the other, like the spokes of a square fan.
// This lets both streets share a continuous race distance and checkpoints
// even while a rider is cutting a completely different line through town.
export function streetPlan(markers: number[], reverse: boolean) {
  const { nodes } = alleyLayout
  const at = (i: number) => (reverse ? markers.at(-1)! - markers[i] : markers[i])
  const step = reverse ? -1 : 1
  const corners = []
  const cuts: Shortcut[] = []
  for (let i = 1; i < nodes.length - 1; i++) {
    if ((i >= park.walk && i <= park.ring + 1) || (i >= lowerWacker.node + 1 && i <= lowerWacker.node + 3)) continue
    const [x, z] = nodes[i]
    const [ax, az] = nodes[i - step]
    const [bx, bz] = nodes[i + step]
    const vx = Math.sign(x - ax),
      vz = Math.sign(z - az)
    const wx = Math.sign(bx - x),
      wz = Math.sign(bz - z)
    const sign = vx * wz - vz * wx
    if (!sign) continue
    const block = cityBlocks.find(({ node }) => i === node || i === node + 1)
    const reach = block?.reach ?? 14
    const s = at(i)
    const yaw = Math.atan2(vz, vx)
    corners.push({ s, reach, sign, yaw })
    if (block && i === block.node + Number(reverse)) {
      cuts.push(new Shortcut(block, s, at(i + step), sign, reverse))
    }
  }
  if (reverse) {
    cuts.reverse()
    corners.reverse()
  }
  return { corners, cuts }
}

export class Shortcut {
  readonly start: number
  readonly end: number
  readonly sign: number
  readonly enter: number
  readonly frontView: boolean
  readonly leave: number
  readonly offset: number
  readonly halfLane: number
  readonly yaw: number
  readonly length: number
  private readonly startX: number
  private readonly startZ: number
  readonly board?: number
  readonly drink: { along: number; side: number }
  readonly slicks: { x: number; z: number; side: number; halfWidth: number; halfLength: number }[]
  readonly dumpsters: { x: number; z: number; along: number; side: number }[]
  private readonly reach: number
  private readonly dx: number
  private readonly dz: number

  constructor(block: (typeof cityBlocks)[number], first: number, last: number, sign: number, reverse: boolean) {
    const { reach, offset, halfLane, node } = block
    this.start = first - reach
    this.end = last + reach
    this.enter = first - offset
    this.leave = last + offset
    this.reach = reach
    this.sign = sign
    this.offset = offset
    this.halfLane = halfLane
    if (block.hurdle) this.board = (first + last) / 2
    const [x, z] = alleyLayout.nodes[node],
      [bx, bz] = alleyLayout.nodes[node + 1]
    const direction = reverse ? -1 : 1
    this.dx = direction * Math.sign(bx - x)
    this.dz = direction * Math.sign(bz - z)
    this.yaw = Math.atan2(this.dz, this.dx)
    // Southbound alleys run down-left in the city view.
    this.frontView = this.dz > 0
    this.length = last - first
    this.startX = (reverse ? bx : x) - this.dz * sign * offset
    this.startZ = (reverse ? bz : z) + this.dx * sign * offset
    this.drink = {
      along: this.length / 2 + block.drink[0] * direction,
      side: sign * block.drink[1] * (halfLane - 1.65),
    }
    this.dumpsters = block.dumpsters.map(([station, wall]) => {
      const along = this.length / 2 + station * direction
      const side = sign * wall * (halfLane - 1.14)
      return { ...this.world(along, side), along, side }
    })
    this.slicks = block.slicks.map(([along, across]) => {
      const side = sign * across
      const run = this.length / 2 + along * direction
      return {
        ...this.world(run, side),
        side,
        halfWidth: halfLane - 1.02,
        halfLength: 7.3,
      }
    })
  }

  world(along: number, across: number) {
    return {
      x: this.startX + this.dx * along - this.dz * across,
      z: this.startZ + this.dz * along + this.dx * across,
    }
  }

  // Coordinates on the actual straight lane, independent of the main
  // street's progress markers and of which way the rider is pointing.
  local(x: number, z: number) {
    const a = x - this.startX,
      b = z - this.startZ
    return { along: a * this.dx + b * this.dz, across: b * this.dx - a * this.dz }
  }

  // Use world metres here. The distance between progress spokes changes
  // across the shortcut and a stain must stay put when racing in reverse.
  onOil(x: number, z: number) {
    for (const spot of this.slicks) {
      const dx = x - spot.x,
        dz = z - spot.z
      const u = (dx * this.dx + dz * this.dz) / spot.halfLength
      const v = (dz * this.dx - dx * this.dz) / spot.halfWidth
      if (u * u + v * v < 1) return true
    }
    return false
  }

  // Resolve against a solid face in metres, never in the rotating road
  // coordinates. Leave the tangential motion free so a pinned rider can
  // turn out or retreat along either wall, even after a shoulder check.
  collide(from: { x: number; z: number }, to: { x: number; z: number }, reach: number) {
    const { along, across } = this.local(to.x, to.z)
    if (Math.abs(across) > this.halfLane) return
    for (const bin of this.dumpsters) {
      const side = Math.sign(bin.side)
      const front = dumpster.halfLength + reach
      const edge = Math.abs(bin.side) - dumpster.halfWidth - 0.58
      if (Math.abs(along - bin.along) >= front || side * across <= edge) continue
      const prev = this.local(from.x, from.z)
      if (Math.abs(prev.along - bin.along) >= front - 0.001) {
        const face = bin.along + Math.sign(prev.along - bin.along) * front
        return { ...this.world(face, across), side, yaw: this.yaw, headOn: true }
      }
      return { ...this.world(along, side * edge), side, yaw: this.yaw, headOn: false }
    }
  }

  // Steer toward a point on the alternate street. Near each junction
  // the common spoke is already leading into the shared intersection.
  aim(course: Course, s: number, avoid = true) {
    const line = this.sign * this.band(s).line
    if (!line) return line
    const { x, z } = course.frame(s, line)
    const { along } = this.local(x, z)
    // Even a rider gambling on the oil needs to leave room for the bins.
    // Lead in early and keep a dry line when the next stain is on that wall.
    let dodge = 0
    for (const bin of this.dumpsters) {
      const gap = Math.abs(bin.along - along)
      if (gap < 11) dodge = -Math.sign(bin.side) * 1.1 * smooth((11 - gap) / 7)
    }
    if (avoid)
      for (const spot of this.slicks) {
        const gap = Math.abs((spot.x - x) * this.dx + (spot.z - z) * this.dz)
        const clearance = (this.halfLane - 1.45) * smooth((spot.halfLength + 6 - gap) / 7)
        if (clearance > Math.abs(dodge)) dodge = -Math.sign(spot.side) * clearance
      }
    return line + dodge * smooth((Math.abs(line) - 4) / 6)
  }

  // Intersect a spoke with the two parallel kerbs of the service street.
  // The central span has a constant offset. The ends line up exactly with
  // the perpendicular avenues, including the narrower mouth of each alley.
  band(s: number, clearance = 0) {
    const t = Math.min(s - this.start, this.end - s, this.reach) / this.reach
    const offset = (d: number) => (t > 0 ? Math.max(0, this.reach - (this.reach - d) / t) : 0)
    const half = this.halfLane - clearance
    return { near: offset(this.offset - half), far: offset(this.offset + half), line: offset(this.offset) }
  }

  branch(near: number, side: number, width: number) {
    if (near <= width) return undefined
    return side * this.sign > (width + near) / 2
  }

  limits(s: number, side: number, width: number, clearance = tapeClearance) {
    const { near, far } = this.band(s, clearance)
    const edge = width - clearance
    const lane = this.branch(near, side, edge)
    const min = lane ? near : -edge
    const max = lane === false ? edge : Math.max(edge, far)
    return this.sign > 0 ? { min, max } : { min: -max, max: -min }
  }
}
