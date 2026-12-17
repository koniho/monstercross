import { clamp } from './math.ts'

// Two opposite hairpins in the northeast corner of the field. Walk both
// ribbons in the same order as the riding line, with four spans per stake.
const radius = 7
const half = 3.6
export const turnsStart = { x: 33, z: -25 }
const east = 52,
  west = 43,
  exit = 53
type Point = { x: number; z: number }

function path(offset: number) {
  const points: Point[] = []
  const { x, z } = turnsStart
  for (let i = 0; i < 24; i++) points.push({ x: x + ((east - x) * i) / 24, z: z + offset })
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 32
    points.push({ x: east + Math.sin(a) * (radius - offset), z: z + radius - Math.cos(a) * (radius - offset) })
  }
  for (let i = 0; i < 12; i++) points.push({ x: east + ((west - east) * i) / 12, z: z + radius * 2 - offset })
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 32
    points.push({ x: west - Math.sin(a) * (radius + offset), z: z + radius * 3 - Math.cos(a) * (radius + offset) })
  }
  for (let i = 0; i <= 12; i++) points.push({ x: west + ((exit - west) * i) / 12, z: z + radius * 4 + offset })
  return points
}

export const turnLine = path(0)
export const turnTape = [path(-half), path(half)]
export const onTape = 2 // The outer fence reports 1 in the open field.

// Check both sides, including the round caps on the four open ends.
// A fixed tick covers less than the contact radius, even under boost.
const clearance = 0.74
export function brushTape(next: { position: number; side: number }, heading: number) {
  const x = next.position,
    z = next.side
  if (x < west - radius - half - clearance || z > turnsStart.z + radius * 4 + half + clearance) return
  let closest = clearance * clearance,
    nx = 0,
    nz = 0
  for (const rail of turnTape) {
    for (let i = 1; i < rail.length; i++) {
      const a = rail[i - 1],
        b = rail[i]
      const ax = x - a.x,
        az = z - a.z
      if (Math.abs(ax) > 2 || Math.abs(az) > 2) continue
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp((ax * dx + az * dz) / (dx * dx + dz * dz), 0, 1)
      const rx = ax - t * dx,
        rz = az - t * dz
      const dist = rx * rx + rz * rz
      if (dist < closest) {
        closest = dist
        nx = rx
        nz = rz
      }
    }
  }
  if (closest >= clearance * clearance) return
  const length = Math.sqrt(closest)
  if (!length) return
  nx /= length
  nz /= length
  next.position += (clearance - length) * nx
  next.side += (clearance - length) * nz
  return clamp(-nx * Math.cos(heading) - nz * Math.sin(heading), 0, 1)
}

// Ride in from either open end and visit the two apices in order. A
// scrape still counts. Walking the bike or cutting around a post doesn't.
const gates = [turnsStart, turnLine[40], turnLine[62], turnLine[84], turnLine[112]]
export class TurnPractice {
  direction = 0
  passed = 0
  reset() {
    this.direction = this.passed = 0
  }
  ride(x: number, z: number, yaw: number) {
    if (x < turnsStart.x - half || z < turnsStart.z - half || z > turnsStart.z + radius * 4 + half) {
      this.reset()
      return false
    }
    const near = (point: Point) => Math.hypot(x - point.x, z - point.z) < half
    if (!this.direction) {
      if (near(gates[0]) && Math.cos(yaw) > 0) this.direction = 1
      else if (near(gates[gates.length - 1]) && Math.cos(yaw) < 0) this.direction = -1
      else return false
    }
    const i = this.direction === 1 ? this.passed : gates.length - 1 - this.passed
    const point = gates[i]
    if (this.passed === gates.length - 1) {
      // Clear the last pair of posts before the coach awards the drill.
      if (Math.abs(z - point.z) >= half || (x - point.x) * this.direction < 0) return false
    } else if (!near(point)) return false
    this.passed++
    if (this.passed < gates.length) return false
    this.reset()
    return true
  }
}
