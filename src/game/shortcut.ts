import type { Course } from './course.ts'
import { smooth } from './math.ts'
import { alleyLayout, cityBlocks } from './stages.ts'

export const tapeClearance = 0.76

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
  readonly leave: number
  readonly offset: number
  readonly halfLane: number
  readonly yaw: number
  readonly length: number
  private readonly startX: number
  private readonly startZ: number
  readonly board?: number
  readonly slicks: { x: number; z: number; side: number; halfWidth: number; halfLength: number }[]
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
    this.length = last - first
    this.startX = (reverse ? bx : x) - this.dz * sign * offset
    this.startZ = (reverse ? bz : z) + this.dx * sign * offset
    this.slicks = block.slicks.map(([along, across]) => {
      const side = sign * across
      const run = this.length / 2 + along * direction
      return {
        x: this.startX + this.dx * run - this.dz * side,
        z: this.startZ + this.dz * run + this.dx * side,
        side,
        halfWidth: halfLane - 1.02,
        halfLength: 7.3,
      }
    })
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
  gunk(x: number, z: number) {
    for (const spot of this.slicks) {
      const dx = x - spot.x,
        dz = z - spot.z
      const u = (dx * this.dx + dz * this.dz) / spot.halfLength
      const v = (dz * this.dx - dx * this.dz) / spot.halfWidth
      const r = u * u + v * v
      if (r < 1) return smooth((1 - r) / 0.38)
    }
    return 0
  }

  // Steer toward a point on the alternate street. Near each junction
  // the common spoke is already leading into the shared intersection.
  aim(course: Course, s: number, avoid = true) {
    const line = this.sign * this.band(s).line
    if (!avoid || !this.slicks.length || Math.abs(line) < this.offset - 0.01) return line
    const { x, z } = course.frame(s, line)
    for (const spot of this.slicks) {
      const gap = Math.abs((spot.x - x) * this.dx + (spot.z - z) * this.dz)
      if (gap < spot.halfLength + 6)
        return line - Math.sign(spot.side) * (this.halfLane - 1.45) * smooth((spot.halfLength + 6 - gap) / 7)
    }
    return line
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
