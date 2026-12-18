import { knobDepth, knobRadius, riderScale } from '../game/barriers.ts'
import { clamp, smooth, TAU } from '../game/math.ts'
import { tyreProfile, type Batch, type XYZ } from './batch.ts'

// The stakes and adjoining pieces share a tie point. Only the knots near a
// tyre need testing. Their rest positions stay in a small world-space grid.
type Knot = {
  x: number
  y: number
  z: number
  nx: number
  nz: number
  prev?: Span
  next?: Span
  push: number
  offset: number
  velocity: number
  at: XYZ
  parts: (() => void)[]
}
type Span = { a: Knot; b: Knot; tx: number; tz: number; length: number; half: number }
const cell = (x: number) => Math.floor(x / 4)
const key = (x: number, z: number) => x + z * 65536
const thickness = 0.065
const reach = (knobRadius + knobDepth / 2) * riderScale + thickness
// Include the hub so a loose end at a gate cannot slip between the spokes.
const wheelPoints = [
  [0, 0],
  ...Array.from({ length: 24 }, (_, i) => {
    const a = (i * TAU) / 24
    return [tyreProfile.radius * Math.cos(a), tyreProfile.radius * Math.sin(a)]
  }),
]

export class CourseTape {
  private grid = new Map<number, Span[]>()
  private active = new Set<Knot>()
  private dirty = new Set<() => void>()
  private batch: Batch

  constructor(batch: Batch) {
    this.batch = batch
  }

  knot([x, y, z]: XYZ): Knot {
    return {
      x,
      y,
      z,
      nx: 0,
      nz: 0,
      push: 0,
      offset: 0,
      velocity: 0,
      at: [x, y, z],
      parts: [],
    }
  }

  ribbon(a: Knot, b: Knot, color: string, height: number, border?: string) {
    const strip = this.batch.movable('box', color, a.at)
    const ink = border && this.batch.movable('box', border, a.at)
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const span = { a, b, tx: (b.x - a.x) / length, tz: (b.z - a.z) / length, length, half: height / 2 }
    a.next = b.prev = span
    const id = key(cell((a.x + b.x) / 2), cell((a.z + b.z) / 2))
    const bin = this.grid.get(id)
    if (bin) bin.push(span)
    else this.grid.set(id, [span])
    for (const point of [a, b]) {
      point.nx -= span.tz
      point.nz += span.tx
    }
    const draw = () => {
      const [x, y, z] = a.at
      const dx = b.at[0] - x,
        dy = b.at[1] - y,
        dz = b.at[2] - z
      const yaw = -Math.atan2(dz, dx)
      const pitch = Math.atan2(dy, Math.hypot(dx, dz))
      const len = Math.hypot(dx, dy, dz) + 0.035
      strip(x + dx / 2, y + dy / 2, z + dz / 2, len, height, ink ? 0.111 : 0.059, yaw, pitch)
      if (ink) ink(x + dx / 2, y + dy / 2, z + dz / 2, len + 0.005, 0.32, 0.085, yaw, pitch)
    }
    draw()
    a.parts.push(draw)
    b.parts.push(draw)
  }

  // A wheel can hit exactly at a support. Keep the foot planted and lean
  // the upper part with the ribbon so a straight post never splits the tyre.
  stake(p: Knot, body: string, tip: string, square = false) {
    const shape = square ? 'box' : 'tube'
    const stem = this.batch.movable(shape, body, p.at)
    const cap = this.batch.movable(shape, tip, p.at)
    const base = p.y - (square ? 0.89 : 0.91)
    const width = square ? 0.14 : 0.058
    const capWidth = square ? 0.17 : 0.071
    const draw = () => {
      const dx = p.at[0] - p.x,
        dz = p.at[2] - p.z
      const dy = p.at[1] - base
      const yaw = -Math.atan2(dz, dx)
      const tilt = -Math.atan2(Math.hypot(dx, dz), dy)
      const length = Math.hypot(dx, dy, dz)
      const mid = 0.5 + (square ? 0.145 : 0.095) / length
      const end = 1 + (square ? 0.22 : 0.187) / length
      stem(p.x + dx * mid, base + dy * mid, p.z + dz * mid, width, length + (square ? 0.29 : 0.33), width, yaw, tilt)
      cap(p.x + dx * end, base + dy * end, p.z + dz * end, capWidth, 0.24, capWidth, yaw, tilt)
    }
    draw()
    p.parts.push(draw)
  }

  // Choose the nearest span once for each wheel. Walk the connected
  // ribbon from there so the inside of a hairpin pulls in one direction.
  private nearest(x: number, y: number, z: number, ax: number, ay: number, az: number, width: number) {
    let distance = reach ** 2,
      match: Span | undefined
    for (let gx = cell(x - 2.5); gx <= cell(x + 2.5); gx++)
      for (let gz = cell(z - 2.5); gz <= cell(z + 2.5); gz++) {
        const bin = this.grid.get(key(gx, gz))
        if (!bin) continue
        for (const span of bin) {
          const { a, b, tx, tz, length } = span
          const dx = x - a.x,
            dy = y - a.y,
            dz = z - a.z
          if (Math.abs(dx) > length + reach || Math.abs(dz) > length + reach) continue
          // Clip the finite strip to the two sidewalls first. On a tight
          // inside turn its extended tangent can cut across a clear wheel.
          const slope = (b.y - a.y) / length
          const axis = ax * dx + ay * dy + az * dz
          const rate = ax * tx + ay * slope + az * tz
          const limit = width + Math.abs(ay) * span.half
          let start = 0,
            end = length
          if (Math.abs(rate) > 1e-7) {
            const mid = axis / rate,
              radius = limit / Math.abs(rate)
            start = Math.max(0, mid - radius)
            end = Math.min(length, mid + radius)
            if (start > end) continue
          } else if (Math.abs(axis) > limit) continue
          const at = clamp((dx * tx + dy * slope + dz * tz) / (1 + slope * slope), start, end)
          const dyEdge = Math.max(0, Math.abs(dy - slope * at) - span.half)
          const d = (dx - tx * at) ** 2 + (dz - tz * at) ** 2 + dyEdge ** 2
          if (d >= distance) continue
          distance = d
          match = span
        }
      }
    return match
  }

  private pull(p: Knot, distance: number, force: number, forward: boolean) {
    // A short flat contact patch keeps the tyre covered between knots.
    while (distance < 2.15) {
      const load = force * smooth((2.15 - Math.abs(distance)) / 1.68)
      if (Math.abs(load) > Math.abs(p.push)) {
        p.push = load
        this.active.add(p)
      }
      const link: Span | undefined = forward ? p.next : p.prev
      if (!link) break
      distance += link.length
      p = forward ? link.b : link.a
    }
  }

  // Read the actual posed tyres, including fork rotation, lean, hop pitch
  // and carry height. The bike midpoint picks the side to push from even
  // after one axle has already gone through the undeformed ribbon.
  private wheel(m: Float32Array, i: number, mx: number, mz: number) {
    const x = m[i + 12],
      y = m[i + 13],
      z = m[i + 14]
    const scale = Math.hypot(m[i + 8], m[i + 9], m[i + 10])
    const rubber = tyreProfile.tube * scale
    const near = this.nearest(x, y, z, m[i + 8] / scale, m[i + 9] / scale, m[i + 10] / scale, rubber + thickness)
    if (!near) return
    const { a, b, tx, tz, length, half } = near
    const side = (mx - a.x) * tz - (mz - a.z) * tx >= 0 ? 1 : -1
    const slope = (b.y - a.y) / length
    for (const [u, v] of wheelPoints) {
      const rx = x - a.x + u * m[i] + v * m[i + 4]
      const rz = z - a.z + u * m[i + 2] + v * m[i + 6]
      const at = rx * tx + rz * tz
      if ((!a.prev && at < -rubber) || (!b.next && at > length + rubber)) continue
      const above = Math.max(0, Math.abs(y - a.y + u * m[i + 1] + v * m[i + 5] - slope * at) - half)
      if (above >= rubber) continue
      const force = side * (rz * tx - rx * tz) + Math.sqrt(rubber ** 2 - above ** 2) + thickness
      if (force <= 0) continue
      this.pull(a, at, side * force, false)
      this.pull(b, length - at, side * force, true)
    }
  }

  update(peloton: Batch, dt: number, motion: boolean) {
    const tyres = peloton.instances('tire')
    if (tyres) {
      const m = tyres.instanceMatrix.array as Float32Array
      let rear = -1
      for (let i = 0; i < tyres.count * 16; i += 16) {
        // The donut handup also uses a small torus from this batch.
        if (Math.hypot(m[i], m[i + 1], m[i + 2]) < 0.8) continue
        if (rear < 0) {
          rear = i
          continue
        }
        const mx = (m[rear + 12] + m[i + 12]) / 2
        const mz = (m[rear + 14] + m[i + 14]) / 2
        this.wheel(m, rear, mx, mz)
        this.wheel(m, i, mx, mz)
        rear = -1
      }
    }
    if (!this.active.size) return
    // Enforce contact immediately. Only the release is spring driven.
    // The analytic solution stays stable on a slow frame or a pause.
    const decay = Math.exp(-17 * dt),
      cs = Math.cos(22 * dt) * decay,
      sn = (Math.sin(22 * dt) * decay) / 22
    for (const p of this.active) {
      const old = p.offset
      const delta = old - p.push
      p.offset = p.push + (cs + 17 * sn) * delta + sn * p.velocity
      p.velocity = (cs - 17 * sn) * p.velocity - (17 ** 2 + 22 ** 2) * sn * delta
      if (
        !motion ||
        (p.push && (p.offset - p.push) * p.push <= 0) ||
        (!p.push && Math.abs(p.offset) < 0.001 && Math.abs(p.velocity) < 0.03)
      ) {
        p.offset = p.push
        p.velocity = 0
      }
      if (!p.offset && !p.velocity) this.active.delete(p)
      p.push = 0
      if (p.offset === old) continue
      const shift = p.offset / Math.hypot(p.nx, p.nz)
      p.at[0] = p.x + p.nx * shift
      p.at[1] = p.y - 0.16 * Math.abs(p.offset)
      p.at[2] = p.z + p.nz * shift
      for (const draw of p.parts) this.dirty.add(draw)
    }
    for (const draw of this.dirty) draw()
    this.dirty.clear()
  }
}
