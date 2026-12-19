import { blockRadius } from './stages.ts'

// The race still has one progress coordinate. At a fork, the same spoke
// through a block crosses both the boulevard and the shorter service lane.
// These offsets are intersections with a straight flank and two round ends.
// A constant *road* width therefore widens on a spoke at an oblique angle.
const endRadius = 9.5
const straight = blockRadius - endRadius
const halfLane = 2.45
export const tapeClearance = 0.76

export class Shortcut {
  readonly start: number
  readonly end: number
  readonly sign: number

  constructor(start: number, end: number, reverse: boolean) {
    this.start = start
    this.end = end
    this.sign = reverse ? 1 : -1
  }

  band(s: number) {
    const a = ((s - this.start) * Math.PI) / (this.end - this.start)
    const x = Math.sin(a)
    const z = Math.abs(Math.cos(a))
    const offset = (r: number) =>
      blockRadius - (r * z < straight * x ? r / x : straight * z + Math.sqrt(r * r - (straight * x) ** 2))
    return { near: offset(endRadius + halfLane), far: offset(endRadius - halfLane), line: offset(endRadius) }
  }

  // Split when the two corridors for the bike's centre stop overlapping.
  // Waiting until the painted edges split would instantly push a rider
  // at the tip of the island sideways by a whole bike clearance.
  branch(near: number, side: number, width: number, clearance = tapeClearance) {
    if (near + 2 * clearance <= width) return undefined
    return side * this.sign > (width + near) / 2
  }

  limits(s: number, side: number, width: number, clearance = tapeClearance) {
    const { near, far } = this.band(s)
    const lane = this.branch(near, side, width, clearance)
    const min = (lane ? near : -width) + clearance
    const max = (lane === false ? width : Math.max(width, far)) - clearance
    return this.sign > 0 ? { min, max } : { min: -max, max: -min }
  }
}
