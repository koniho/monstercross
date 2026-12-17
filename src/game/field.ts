import { Course, type Frame, type Surface } from './course.ts'
import { smooth } from './math.ts'
import type { Handup, Rider } from './rider.ts'

// Shared by the field, its pocket map and the actual contact tests. Coordinates
// are metres east and south of the centre spot. There is no racing line.
export const sideline = 12
export const fence = { x: 66, z: 32 }
export const sandPit = { start: 1, end: 32, z: 18, half: 6.5 }
export const planks = [
  { x: 8, z: 0, half: 5.5, number: 1 },
  { x: -3, z: -16, half: 5, number: 1 },
  // Extra landing room for a first pair. A full sprint still outruns hop two.
  { x: 9.75, z: -16, half: 5, number: 2 },
]
export const cones = [
  [-32, 16],
  [-24, 20],
  [-16, 16],
  [-8, 20],
] as const

export function aidStation(): Handup[] {
  return (['drink', 'waffle', 'sauce'] as const).map((kind, i) => ({
    s: -29 + 10 * i,
    side: -fence.z + 1.65,
    kind,
    cooldown: 0,
    lap: 0,
    chase: false,
    taken: 0,
  }))
}

export function sandEdge(x: number) {
  const edge = Math.min(x - sandPit.start, sandPit.end - x)
  return sandPit.half - 1.6 * (1 - smooth(edge / 2)) + 0.24 * Math.sin(x * 1.5)
}

// Share tires, stamina, running, landings and grip with the race simulation.
// The two coordinates here are Cartesian, so a rider can double back anywhere.
export class TrainingField extends Course {
  override readonly field = true
  override readonly beach = sandPit
  override readonly length = 2 * fence.x
  constructor() {
    super(true)
  }
  override local(x: number) {
    return x
  }
  override gap(a: number, b: number) {
    return a - b
  }
  override yaw() {
    return 0
  }
  override width() {
    return fence.z
  }
  override frame(x: number, z = 0): Frame {
    return { x, z, y: 0, yaw: 0, camber: 0, slope: 0, bend: 0, width: fence.z }
  }
  override project(_: number, x: number, z: number) {
    return { position: x, side: z, yaw: 0 }
  }
  override surface(x: number, z = 0): Surface {
    return x >= sandPit.start && x <= sandPit.end && Math.abs(z - sandPit.z) <= sandEdge(x) ? 'sand' : 'grass'
  }
  override sandLine(x: number) {
    return sandPit.z + 1.25 * Math.sin((x - sandPit.start) * 0.21)
  }
  override sandShelter(x: number, z: number) {
    return 1 - smooth((Math.abs(z - this.sandLine(x)) - 0.85) / 1.55)
  }
  override wearIndex(x: number, z: number) {
    return Math.floor((x + fence.x) / 2) * fence.z + Math.floor((z + fence.z) / 2)
  }
}

// Unlike a lap gate, the same plank is live again as soon as the bike
// has rolled away. Ignore the other row and riders passing the ends.
export function fieldPlank(r: Pick<Rider, 'position' | 'side' | 'yaw' | 'passedBoard'>) {
  const dx = Math.cos(r.yaw)
  if (Math.abs(dx) < 0.025) return
  let best = Infinity,
    result
  for (const plank of planks) {
    const distance = (plank.x - r.position) / dx
    if (distance <= 0 || distance >= best || r.passedBoard === plank.x) continue
    if (Math.abs(r.side + Math.sin(r.yaw) * distance - plank.z) > plank.half + 0.16) continue
    best = distance
    result = plank
  }
  return result
}
