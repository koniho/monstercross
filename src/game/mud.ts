import type { Course } from './course.ts'
import { clamp, mix, smooth } from './math.ts'

// The pressure map is also the race's single-channel mud texture. Each
// row spans tape to tape, so changing course width never moves a rut.
export const mudColumns = 64
export const mudRows = (course: Course) => Math.ceil(course.length / 0.4)

export class MudTracks {
  readonly rows: number
  readonly depth: Uint8Array
  revision = 0
  private readonly course: Course
  private readonly stride: number

  constructor(course: Course) {
    this.course = course
    this.rows = mudRows(course)
    this.stride = course.length / this.rows
    this.depth = new Uint8Array(this.rows * mudColumns)
  }

  // Cross each sample once per pass, interpolating the actual tyre path.
  // Neither waiting in place nor moving slowly can build extra depth.
  roll(from: number, side: number, to: number, nextSide: number) {
    if (to <= from) return
    const last = Math.floor(to / this.stride - 0.5)
    for (let row = Math.floor(from / this.stride - 0.5) + 1; row <= last; row++) {
      const at = (row + 0.5) * this.stride
      const offset = mix(side, nextSide, (at - from) / (to - from))
      if (this.course.surface(at, offset) !== 'mud') continue
      const dx = (this.course.width(at) * 2) / mudColumns
      const centre = (mudColumns - 1) * 0.5 + offset / dx
      const first = Math.max(0, Math.ceil(centre - 1 / dx))
      const end = Math.min(mudColumns - 1, Math.floor(centre + 1 / dx))
      const base = ((row + this.rows) % this.rows) * mudColumns
      for (let k = first; k <= end; k++) {
        const distance = Math.abs(centre - k) * dx
        const pressure = 1 - smooth((distance - 0.18) / 0.82)
        const old = this.depth[base + k]
        this.depth[base + k] = Math.round(old + (255 - old) * pressure * 0.39)
      }
      this.revision++
    }
  }

  // Linear filtering with the same texel centres as the road shader.
  strength(at: number, side: number) {
    const x = clamp((0.5 + side / (this.course.width(at) * 2)) * mudColumns - 0.5, 0, mudColumns - 1)
    const y = this.course.local(at) / this.stride - 0.5
    const a = Math.floor(x),
      b = Math.min(a + 1, mudColumns - 1),
      row = Math.floor(y)
    const i = ((row + this.rows) % this.rows) * mudColumns,
      j = ((row + 1) % this.rows) * mudColumns
    const d = this.depth
    return mix(mix(d[i + a], d[i + b], x - a), mix(d[j + a], d[j + b], x - a), y - row) / 255
  }

  // A fork can support several fast lines. A rider planning a turn
  // favours the nearest of equally well packed paths. No traffic means
  // no target, even down the middle of the course.
  best(at: number, prefer: number) {
    const row = Math.floor(this.course.local(at) / this.stride)
    const dx = (2 * this.course.width(at)) / mudColumns
    let score = 0.12,
      target: number | undefined
    for (let col = 1; col < mudColumns - 1; col++) {
      const depth = this.depth[row * mudColumns + col]
      if (!depth) continue
      const side = (col + 0.5 - mudColumns * 0.5) * dx
      const merit = depth / 255 - 0.04 * Math.abs(side - prefer)
      if (merit > score) {
        score = merit
        target = side
      }
    }
    return target
  }
}
