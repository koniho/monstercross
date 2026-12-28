import * as T from 'three'
import type { Course } from '../game/course.ts'
import { smooth, TAU } from '../game/math.ts'
import { lowerWacker as road } from '../game/riverfront.ts'
import { Batch, canvasTexture } from './batch.ts'
import { Signs } from './venue.ts'
import { roadBin } from './backstreets.ts'

const { z, start, end, entry, exit } = road
const wall = 7.6
const bays = 20
const steel = '#253044',
  concrete = '#83899a',
  amber = '#ffab24',
  black = '#101627'

// Cut only the two ramp portals out of the streets. The concrete
// between them stays at grade while the drive follows the river below.
export function cityPlane() {
  const plane = new T.PlaneGeometry(1020, 1020, 5, 3)
  const { position, uv } = plane.attributes
  for (const [j, north] of [-510, z - wall, z + wall, 510].entries()) {
    for (const [i, x] of [-510, start, entry, exit, end, 510].entries()) {
      const k = j * 6 + i
      position.setXYZ(k, x, -north, 0)
      uv.setXY(k, 0.5 + x / 1020, 0.5 - north / 1020)
    }
  }
  const triangles = Array.from(plane.index!.array)
  for (const cell of [8, 6]) triangles.splice(cell * 6, 6)
  plane.setIndex(triangles)
  return plane
}

export function tunnelLight(course: Course, s: number) {
  const { entry, exit } = course.lower!
  const dark = smooth((Math.min(s - entry, exit - s) + 4) / 10)
  const lamp = (0.5 - 0.5 * Math.cos((TAU * bays * (s - entry)) / (exit - entry))) ** 2
  return { dark, lamp }
}

// A matte service floor in the depths of the cutaway. The street's
// daylight fog would otherwise turn the far side of the tunnel yellow.
function serviceFloor() {
  const map = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#121626'
    c.fillRect(0, 0, 256, 256)
    for (const x of [0, 128])
      for (const y of [0, 128]) {
        c.fillStyle = '#0a0e1a'
        c.fillRect(x, y, 126, 126)
        c.fillStyle = '#111526'
        c.fillRect(x + 2, y + 2, 124, 124)
        c.fillStyle = '#090d19'
        for (const u of [7, 119]) for (const v of [7, 119]) c.fillRect(x + u, y + v, 3, 3)
      }
    c.fillRect(0, 176, 256, 28)
    c.fillStyle = '#181c2c'
    for (let x = 0; x < 256; x += 8) c.fillRect(x, 178, 3, 24)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(22, 16)
  const floor = new T.Mesh(new T.PlaneGeometry(704, 512), new T.MeshBasicMaterial({ map, fog: false }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, -17.6, z)
  return floor
}

// Survey the two edges of each strip independently. The outside of a
// bend is much longer than the inside, even over a single metre.
export class LowerWacker extends T.Group {
  private readonly floor = serviceFloor()
  readonly works = new Batch(false)
  readonly volunteers = new Batch(false)
  readonly signs = new Signs()
  readonly ribs: { s: number; batch: Batch }[] = []
  private readonly slicks: T.PlaneGeometry[] = []
  private readonly course: Course

  constructor(course: Course, oil: T.Material) {
    super()
    this.course = course
    const { works: b, signs } = this
    const lower = course.lower!
    const length = lower.end - lower.start
    const ramp = lower.entry - lower.start
    const spacing = (lower.exit - lower.entry) / bays
    const dir = course.reverse ? -1 : 1
    const station = (u: number) => (course.reverse ? lower.end - u : lower.start + u)
    const at = (u: number, side = 0) => course.frame(station(u), side * dir)
    const yaw = (u: number) => at(u).yaw + (course.reverse ? Math.PI : 0)
    const strip = (u: number, side: number, paint: string, level: number, height: number, width: number) => {
      const a = at(u, side),
        d = at(u + 1, side)
      const span = Math.hypot(d.x - a.x, d.z - a.z)
      b.box(
        paint,
        (a.x + d.x) / 2,
        (a.y + d.y) / 2 + level,
        (a.z + d.z) / 2,
        Math.hypot(span, d.y - a.y) + 0.04 + width * 0.043,
        height,
        width,
        0,
        -Math.atan2(d.z - a.z, d.x - a.x),
        Math.atan2(d.y - a.y, span),
      )
    }
    b.spatial = true
    for (let u = 0; u < length; u++) {
      const covered = u >= ramp && u < length - ramp
      const height = covered ? 6.48 : Math.max(0.35, -at(u + 0.5).y + 0.39)
      for (const side of [-1, 1]) {
        strip(u, side * 6.54, covered ? '#555570' : concrete, 0.01, 0.23, 2.23)
        strip(u, side * 5.68, u % 2 ? amber : black, 0.15, 0.093, 0.31)
        strip(u, side * 7.53, steel, -1.49, 3.76, 0.47)
        strip(u, side * 7.53, u % 5 ? '#767185' : '#34374a', 0.42, 0.092, 0.52)
      }
      strip(u, -wall, covered ? '#333447' : '#706f82', height / 2, height + 0.2, 0.61)
      strip(u, -wall, steel, height + 0.07, 0.29, 0.95)
      if (covered) {
        strip(u, -7.21, black, 2.99, 4.7, 0.24)
        for (const y of [1.45, 3.51, 5.01]) strip(u, -7.03, '#393954', y, 1.36, 0.19)
        strip(u, -6.92, '#d37236', 1.76, 0.16, 0.24)
        strip(u, -6.92, '#ffba59', 1.82, 0.057, 0.25)
        for (let j = 0; j < 3; j++) strip(u, 8.47 + j * 0.61, ['#524149', '#313349', '#262338'][j], -0.33, 0.38, 0.45)
        if (u % 4 === 0) strip(u, 9.1, black, -0.05, 0.18, 2.64)
      } else if (height > 2.45) {
        strip(u, -7.21, black, 1.68, 0.99, 0.21)
        const f = at(u + 0.5, -7.06)
        b.box(amber, f.x, f.y + 1.68, f.z, 0.48, 1.01, 0.09, 0, -yaw(u + 0.5), -0.45)
      }
    }
    for (let i = 0; i <= bays; i++) {
      const u = ramp + i * spacing
      const f = at(u)
      const beam = new Batch(false)
      beam.push(f.x, f.y, f.z, 0, -yaw(u))
      b.push(f.x, f.y, f.z, 0, -yaw(u))
      for (const side of [-1, 1]) {
        const edge = side * 6.79
        const post = side === 1 ? beam : b
        post.box(steel, 0, 3, edge, 1.03, 6.42, 0.96)
        post.box('#88889a', 0, 3.06, edge, 0.8, 5.97, 1.06)
        post.box(black, 0, 1.09, edge, 1.13, 2.18, 1.18)
        for (let stripe = 0; stripe < 4; stripe++) post.box(amber, 0, 0.29 + stripe * 0.49, edge, 1.16, 0.245, 1.2)
        post.box('#fce7ae', 0, 2.29, edge, 1.19, 0.1, 1.23)
        beam.box('#515466', 0, 5.49, edge, 1.39, 0.93, 1.54)
        beam.box(steel, 0, 5.57, edge - side * 1.07, 0.64, 0.72, 2.85, side * 0.39)
      }
      beam.box(black, 0, 5.97, 0, 0.96, 1.12, 14.76)
      beam.box('#65677a', 0, 6.54, 0, 1.18, 0.21, 14.84)
      beam.box('#364058', 0, 5.39, 0, 1.16, 0.22, 14.76)
      for (const side of [-1, 1]) beam.box('#d88135', side * 0.49, 5.68, 0, 0.092, 0.18, 13.24)
      b.pop()
      beam.pop()
      beam.end()
      this.ribs.push({ s: station(u), batch: beam })
      this.add(beam)
      if (i === bays) break
      const mid = u + spacing * 0.5
      const lamp = at(mid, -6.74)
      const bearing = -yaw(mid)
      b.push(lamp.x, lamp.y, lamp.z, 0, bearing)
      b.box(black, 0, 4.76, 0, 3.66, 0.61, 0.74)
      b.box('#ff8528', 0, 4.73, 0.26, 3.42, 0.39, 0.43)
      b.box('#fff4ad', 0, 4.8, 0.36, 3.19, 0.217, 0.41)
      if (i % 4 === 1) {
        b.box(black, 0, 3.02, 0.66, 5.49, 1.31, 0.16)
        const p = at(mid, -5.97)
        signs.put('Lower Wacker Dr', [p.x, p.y + 3.02, p.z], bearing, 5.32, 1.16, '#006958', '#fff5d4')
      } else {
        // Reflective arrows point down the course on either race grid.
        for (const x of [-1.23, 0, 1.23])
          for (const half of [-1, 1])
            b.box('#ffd344', x, 3.02 + half * 0.37, 0.33, 1.04, 0.29, 0.11, 0, 0, -dir * half * 0.83)
      }
      b.pop()
    }
    for (const u of [ramp - 10, length - ramp + 10]) {
      const f = at(u, -wall)
      for (const side of [-1, 1]) b.box(steel, f.x + side * 3.3, 1.65, f.z, 0.23, 3.86, 0.22)
      b.box(steel, f.x, 3.16, f.z, 10.24, 1.82, 0.21)
      signs.put('Lower Wacker Dr', [f.x, 3.16, f.z + 0.17], 0, 10, 1.62, '#006958', '#fff1da')
    }
    for (const [i, bin] of course.city!.bins.entries()) {
      const f = course.frame(bin.s, bin.side)
      roadBin(b, { ...f, side: bin.side }, i % 2 ? '#e55528' : '#11957e', f.yaw, f.y, Math.atan(f.slope))
    }
    // Drape the same oil graphic as the alleys over the curving asphalt.
    // A single flat quad would disappear inside the road on a bend.
    for (const spot of course.city!.oil) {
      const g = new T.PlaneGeometry(1, 1, 24, 2)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const f = course.frame(
          spot.s + (p.getX(i) * spot.halfLength * 512) / 222,
          spot.side - (p.getY(i) * spot.halfWidth * 192) / 79,
        )
        p.setXYZ(i, f.x, f.y + 0.038, f.z)
      }
      this.slicks.push(g)
      this.add(new T.Mesh(g, oil))
    }
    b.end()
    this.add(b, signs, this.floor, this.volunteers)
  }

  update(position: number) {
    const s = this.course.local(position)
    const { start, end } = this.course.lower!
    const depth = Math.min(s - start, end - s)
    const street = 1 - smooth((depth - 3) / 22)
    for (const { s: mark, batch } of this.ribs) batch.fade(smooth((Math.abs(s - mark) - 10) / 11))
    return street
  }
  dispose() {
    this.floor.geometry.dispose()
    this.floor.material.map!.dispose()
    this.floor.material.dispose()
    this.works.dispose()
    this.volunteers.dispose()
    this.signs.dispose()
    for (const g of this.slicks) g.dispose()
    for (const { batch } of this.ribs) batch.dispose()
  }
}
