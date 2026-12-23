import type { Course } from './course.ts'
import { clamp, mix, smooth } from './math.ts'

// The pressure map is also the race's single-channel mud and sand texture. Each
// row spans tape to tape, so changing course width never moves a rut.
export const mudColumns = (course: Course) => (course.field ? 256 : 64)
export const mudRows = (course: Course) => Math.ceil(course.length / 0.4)

export class MudTracks {
  readonly columns: number
  readonly rows: number
  readonly depth: Uint8Array
  revision = 0
  private readonly course: Course
  private readonly stride: number

  constructor(course: Course) {
    this.course = course
    this.columns = mudColumns(course)
    this.rows = mudRows(course)
    this.stride = course.length / this.rows
    this.depth = new Uint8Array(this.rows * this.columns)
  }

  // Cross each sample once per pass, interpolating the actual tyre path.
  // Neither waiting in place nor moving slowly can build extra depth.
  roll(from: number, side: number, to: number, nextSide: number) {
    // In the open field a rider can cross a pit in either direction or
    // ride straight across its short axis. Sample along the dominant axis.
    const across = this.course.field && Math.abs(nextSide - side) > Math.abs(to - from)
    let start = across ? side : from
    let end = across ? nextSide : to
    let left = across ? from : side
    let right = across ? to : nextSide
    if (start > end) {
      ;[start, end] = [end, start]
      ;[left, right] = [right, left]
    }
    if (start === end) return
    const step = across ? (this.course.width(from) * 2) / this.columns : this.stride
    const last = Math.floor(end / step - 0.5)
    for (let row = Math.floor(start / step - 0.5) + 1; row <= last; row++) {
      const at = (row + 0.5) * step
      const offset = mix(left, right, (at - start) / (end - start))
      const surface = across ? this.course.surface(offset, at) : this.course.surface(at, offset)
      const sand = surface === 'sand'
      if (surface !== 'mud' && !sand) continue
      const dx = across ? this.stride : (this.course.width(at) * 2) / this.columns
      const count = across ? this.rows : this.columns
      const centre = (count - 1) * 0.5 + offset / dx
      // Water falls across the mound. A tyre in the loose chutes
      // cuts a narrow trench faster than it does in the level bogs.
      const bank = this.course.bowl ? smooth(Math.abs(this.course.camber(at)) / 0.28) : 0
      const widthScale = 1 - 0.24 * bank
      const radius = (sand ? 1.35 : 1) * widthScale
      const first = Math.max(0, Math.ceil(centre - radius / dx))
      const limit = Math.min(count - 1, Math.floor(centre + radius / dx))
      const base = across ? row + this.columns / 2 : ((row + this.rows) % this.rows) * this.columns
      for (let k = first; k <= limit; k++) {
        if (this.course.field) {
          const other = (k + 0.5 - count / 2) * dx
          if ((across ? this.course.surface(other, at) : this.course.surface(at, other)) !== 'sand') continue
        }
        const i = across ? base + ((k + this.rows / 2) % this.rows) * this.columns : base + k
        const distance = (Math.abs(centre - k) * dx) / widthScale
        const pressure = sand
          ? 0.55 * (1 - smooth((distance - 0.38) / 0.97))
          : 0.39 * (1 - smooth((distance - 0.18) / 0.82))
        const old = this.depth[i]
        this.depth[i] = Math.round(old + (255 - old) * pressure * (1 + 0.55 * bank))
      }
      this.revision++
    }
  }

  // Linear filtering with the same texel centres as the road shader.
  strength(at: number, side: number) {
    const x = clamp((0.5 + side / (this.course.width(at) * 2)) * this.columns - 0.5, 0, this.columns - 1)
    const y = this.course.local(at) / this.stride - 0.5
    const a = Math.floor(x),
      b = Math.min(a + 1, this.columns - 1),
      row = Math.floor(y)
    const i = ((row + this.rows) % this.rows) * this.columns,
      j = ((row + 1 + this.rows) % this.rows) * this.columns
    const d = this.depth
    return mix(mix(d[i + a], d[i + b], x - a), mix(d[j + a], d[j + b], x - a), y - row) / 255
  }

  // A fork can support several fast lines. A rider planning a turn
  // favours the nearest of equally well packed paths. No traffic means
  // no target, even down the middle of the course.
  best(at: number, prefer: number) {
    const row = (Math.floor(this.course.local(at) / this.stride) + this.rows) % this.rows
    const dx = (2 * this.course.width(at)) / this.columns
    let score = 0.12,
      target: number | undefined
    for (let col = 1; col < this.columns - 1; col++) {
      const depth = this.depth[row * this.columns + col]
      if (!depth) continue
      const side = (col + 0.5 - this.columns * 0.5) * dx
      const merit = depth / 255 - 0.04 * Math.abs(side - prefer)
      if (merit > score) {
        score = merit
        target = side
      }
    }
    return target
  }
}
