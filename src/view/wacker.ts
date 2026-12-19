import * as T from 'three'
import type { Course } from '../game/course.ts'
import { smooth, TAU } from '../game/math.ts'
import { lowerWacker as road } from '../game/stages.ts'
import { Batch } from './batch.ts'
import type { Signs } from './venue.ts'

const { z, start, end, entry, exit } = road
const wall = 7.6
const forecourt = 22.5
const bays = 14
const spacing = (exit - entry) / bays
const steel = '#253044',
  concrete = '#83899a',
  amber = '#ffab24',
  black = '#101627'

// Replace the city sheet over the trench with a real upper street. Leave
// room on the camera side to see the tyres at the bottom of the ramps.
export function cityPlane() {
  const plane = new T.PlaneGeometry(1020, 1020, 3, 3)
  const { position, uv } = plane.attributes
  for (const [j, north] of [-510, z - wall, z + forecourt, 510].entries()) {
    for (const [i, x] of [-510, start, end, 510].entries()) {
      const k = j * 4 + i
      position.setXYZ(k, x, -north, 0)
      uv.setXY(k, 0.5 + x / 1020, 0.5 - north / 1020)
    }
  }
  const triangles = Array.from(plane.index!.array)
  triangles.splice(4 * 6, 6)
  plane.setIndex(triangles)
  return plane
}

export function tunnelLight(x: number) {
  const dark = smooth((Math.min(x - entry, exit - x) + 4) / 10)
  const lamp = (0.5 - 0.5 * Math.cos((TAU * (x - entry)) / spacing)) ** 2
  return { dark, lamp }
}

function fade(b: Batch, opacity: number) {
  b.visible = opacity > 0.006
  if (!b.visible) return
  const m = b.material
  m.opacity = opacity
  const transparent = opacity < 1
  if (m.transparent !== transparent) {
    m.transparent = transparent
    m.depthWrite = !m.transparent
    m.needsUpdate = true
  }
}

// The two streets share a footprint. Keep the far wall, pools of light
// and pillars in view when cutting away the upper street above the bike.
export class LowerWacker extends T.Group {
  private sections: { x: number; surface: Batch; joist?: Batch }[] = []
  constructor(course: Course, b: Batch, signs: Signs) {
    super()
    const lower = course.lower!
    const height = (x: number) => course.height(lower.middle + (course.reverse ? -1 : 1) * (x - road.middle))
    // Follow the tyre contact surface down to the bottom. Both service
    // walkways and the foreground utility trench follow the same grade.
    for (let i = start; i < end; i++) {
      const x = i + 0.5,
        y = height(x),
        slope = height(i + 1) - height(i)
      const pitch = Math.atan(slope)
      const width = Math.hypot(1, slope) + 0.02
      const covered = x > entry && x < exit
      b.box(covered ? '#222537' : '#515970', x, y - 0.23, z + 7.5, width, 0.31, 30, 0, 0, pitch)
      for (const side of [-1, 1]) {
        b.box(covered ? '#525872' : concrete, x, y + 0.037, z + side * 6.52, width, 0.21, 2, 0, 0, pitch)
        b.box(i % 2 ? '#e8ab29' : black, x, y + 0.161, z + side * 5.72, width, 0.075, 0.28, 0, 0, pitch)
      }
      // Along the lower edge of the cutaway, drain covers and conduit.
      b.box(steel, x, y + 0.12, z + 7.48, width, 0.62, 0.44, 0, 0, pitch)
      b.box(i % 4 ? '#7c7581' : '#474459', x, y + 0.46, z + 7.48, width, 0.09, 0.45, 0, 0, pitch)
      for (const [j, color] of ['#493136', '#1f2432', '#323948'].entries())
        b.box(color, x, y + 0.035, z + 8.52 + j * 0.6, width, 0.29, 0.42, 0, 0, pitch)
    }

    const bay = (a: number, d: number, covered: boolean, index: number) => {
      const x = (a + d) / 2,
        w = d - a,
        y = height(x),
        bottom = Math.min(y, height(a), height(d)) - 0.38
      const far = z - wall
      const surface = new Batch(false)
      const joist = covered ? new Batch(false) : undefined
      const concreteFace = covered ? '#434759' : '#7f8190'
      b.box(concreteFace, x, bottom / 2, far - 0.18, w + 0.02, -bottom + 0.4, 0.54)
      b.box('#c6b99e', x, 0.36, far - 0.2, w + 0.018, 0.28, 0.79)
      b.box(steel, a, 0.88, far, 0.15, 1.05, 0.15)
      b.box(steel, x, 1.32, far, w + 0.01, 0.13, 0.13)
      // Solid plaza and retaining wall on the camera side.
      surface.box('#777482', x, -0.34, z + (wall + forecourt) / 2, w, 0.52, forecourt - wall + 0.04)
      surface.box(steel, x, bottom * 0.5, z + wall + 0.2, w, -bottom + 0.3, 0.56)
      surface.box('#c2bba9', x, 0.22, z + wall + 0.1, w, 0.67, 0.78)
      surface.box('#343746', x, -0.072, z + 15.5, w, 0.04, 8.4)
      surface.box('#f3d878', x, -0.035, z + 15.5, w * 0.58, 0.04, 0.16)
      if (joist) {
        // Cast concrete supports, under-deck ribs, hazard paint and pipes.
        b.box(steel, x, -0.75, far + 0.43, w + 0.02, 1.53, 1.65)
        b.box(black, x, y + 2.66, far + 0.12, w - 1.18, 5.05, 0.12)
        for (let i = 0; i < 9; ++i)
          b.box(i % 3 ? '#252d43' : '#313c50', x, y + 0.5 + i * 0.51, far + 0.2, w - 1.46, 0.47, 0.08)
        b.box('#834635', x, 1.6 + y, far + 0.43, w, 0.23, 0.26)
        b.box('#ba6639', x, 1.71 + y, far + 0.46, w, 0.052, 0.27)
        for (const side of [-1, 1]) {
          const edge = z + side * 6.83
          const post = side === 1 ? joist : b
          post.box(steel, a, bottom * 0.5, edge, 0.91, 0.24 - bottom, 0.84)
          post.box('#929095', a, y + 2.88, edge, 0.72, 5.48, 0.9)
          post.box(black, a, y + 1.07, edge, 0.91, 2.14, 1.03)
          for (let stripe = 0; stripe < 4; stripe++)
            post.box(amber, a, y + 0.29 + 0.49 * stripe, edge, 0.95, 0.245, 1.055)
          post.box('#fce7ae', a, y + 2.29, edge, 0.98, 0.105, 1.06)
          // Near fixtures stay attached to the pillar as its bay fades.
          const lamp = side === 1 ? a : x
          const face = edge - side * 0.55
          if (side === -1) post.box(steel, lamp, y + 4.26, far + 0.68, 2.88, 0.19, 1.42)
          post.box(black, lamp, y + 4.23, face, 3.32, 0.47, 0.34)
          post.box('#ff8528', lamp, y + 4.2, face, 3.16, 0.29, 0.44)
          post.box('#fff4ad', lamp, y + 4.26, face, 2.88, 0.183, 0.51)
          post.box('#595b6a', a, y + 5.41, edge, 1.51, 0.94, 1.56)
          joist.box(steel, a, y + 5.55, edge - side * 1.07, 0.64, 0.72, 2.85, side * 0.39)
        }
        joist.box('#121b2e', a, y + 5.96, z, 0.92, 1.12, 14.76)
        joist.box('#606271', a, y + 6.51, z, 1.15, 0.21, 14.84)
        joist.box('#384960', a, y + 5.4, z, 1.12, 0.19, 14.76)
        joist.box(amber, a + 0.46, y + 5.66, z, 0.1, 0.17, 13.24)
        // The pavement and double stripe of Upper Wacker seen from above.
        surface.box(steel, x, -0.47, z, w, 1.04, wall * 2)
        surface.box('#555c6b', x, 0.06, z, w, 0.08, 11.52)
        for (const side of [-1, 1]) {
          surface.box('#d8b05c', x, 0.118, z + side * 0.15, w, 0.05, 0.095)
          surface.box('#ebdec6', x, 0.118, z + side * 3.01, w * 0.65, 0.05, 0.1)
          surface.box('#928f90', x, 0.11, z + side * 6.6, w, 0.22, 1.71)
        }
        if (index % 4 === 0) {
          // The lamp hood would cover a sign mounted flush to the wall.
          for (const side of [-1, 1]) b.box(steel, x + side * 2.77, y + 3, far + 0.75, 0.16, 0.22, 1.45)
          b.box(black, x, y + 3.04, far + 1.46, 7.76, 1.34, 0.14)
          signs.put('Lower Wacker Dr', [x, y + 3.04, far + 1.55], 0, 7.6, 1.18, '#006958', '#faf5d7')
        }
      } else {
        // Open ramps with height joints make the change in grade readable.
        b.box(steel, a, bottom / 2, far + 0.12, 0.19, -bottom + 0.37, 0.27)
        if (y < -2.45) {
          b.box(black, x, y + 1.86, far + 0.23, w - 0.32, 0.9, 0.25)
          for (let i = 0; i < 5; i++) b.box(amber, x + i - 2, y + 1.86, far + 0.38, 0.48, 0.99, 0.07, 0, 0, -0.45)
        }
      }
      surface.end()
      this.add(surface)
      if (joist) {
        joist.end()
        this.add(joist)
      }
      this.sections.push({ x, surface, joist })
    }
    for (let i = 0; i < 10; i++) {
      bay(start + i * 5, start + (i + 1) * 5, false, i)
      bay(exit + i * 5, exit + (i + 1) * 5, false, i)
    }
    for (let i = 0; i < bays; i++) bay(entry + spacing * i, entry + spacing * (i + 1), true, i)
    for (const x of [entry - 8, exit + 8]) {
      for (const side of [-1, 1]) b.box(steel, x + side * 3.3, 1.86, z - wall, 0.23, 3.86, 0.22)
      b.box(steel, x, 3.5, z - wall, 10.24, 1.82, 0.21)
      signs.put('Lower Wacker Dr', [x, 3.5, z - wall + 0.17], 0, 10, 1.62, '#006958', '#fff1da')
    }
  }

  update(course: Course, s: number) {
    const lower = course.lower!
    const onLower = s >= lower.start - 10 && s <= lower.end + 10
    const x = road.middle + (s - lower.middle) * (course.reverse ? -1 : 1)
    for (const part of this.sections) {
      const distance = onLower ? Math.abs(x - part.x) : Infinity
      fade(part.surface, smooth((distance - 18) / 12))
      if (part.joist) fade(part.joist, onLower ? smooth((Math.abs(x + 2 - (part.x - spacing / 2)) - 5.4) / 5.1) : 1)
    }
  }

  dispose() {
    for (const { surface, joist } of this.sections) {
      surface.dispose()
      joist?.dispose()
    }
  }
}
