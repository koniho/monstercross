import type { Course } from '../game/course.ts'
import { randomSource, smooth, TAU } from '../game/math.ts'
import { Batch, type XYZ } from './batch.ts'
import type { Signs } from './venue.ts'

const ink = '#271c2c',
  oxblood = '#8f1a33',
  red = '#d42a34',
  cream = '#fff2c3'
const fir = '#0f493c',
  spruce = '#158463',
  brass = '#ffc434',
  zinc = '#5e6977'
const bulbs = ['#ff3644', '#ffde42', '#40ffba', '#fff5b9']
type Ground = (x: number, z: number) => number

// Big, separate sockets and bulbs stay readable at the height of the race lens.
function stringLights(b: Batch, left: XYZ, right: XYZ, count: number, sag = 0.46) {
  let last = left
  for (let i = 1; i <= count; i++) {
    const t = i / count
    const p: XYZ = [
      left[0] + t * (right[0] - left[0]),
      left[1] + t * (right[1] - left[1]) - 4 * t * (1 - t) * sag,
      left[2] + t * (right[2] - left[2]),
    ]
    b.beam(ink, last, p, 0.044, 'box')
    if (i < count) {
      b.box(ink, p[0], p[1] - 0.075, p[2], 0.145, 0.21, 0.145)
      b.part('round', bulbs[i % 4], p[0], p[1] - 0.26, p[2], 0.158, 0.217, 0.158)
    }
    last = p
  }
}

function wreath(b: Batch, x: number, y: number, z: number, k = 1) {
  b.push(x, y, z, 0, 0, 0, k)
  b.part('tire', fir, 0, 0, 0, 1.7, 1.7, 1.35)
  for (let i = 0; i < 12; i++) {
    const t = (TAU * i) / 12
    b.part('rock', i % 2 ? spruce : fir, Math.cos(t) * 0.84, Math.sin(t) * 0.84, 0, 0.31, 0.31, 0.26)
    if (i % 2) b.part('round', i % 3 ? red : brass, Math.cos(t) * 0.84, Math.sin(t) * 0.84, 0.225, 0.16, 0.16, 0.16)
  }
  for (const side of [-1, 1]) {
    b.box(red, side * 0.32, -0.79, 0.35, 0.58, 0.46, 0.25, 0, 0, side * 0.25)
    b.box(oxblood, side * 0.21, -1.12, 0.32, 0.27, 0.6, 0.15, 0, 0, side * 0.33)
  }
  b.pop()
}

// The brass bell marks the side that pays out.
function bellGate(b: Batch, live: boolean) {
  bale(b, 0, 0, 0, 0, 1)
  if (!live) return
  b.box(ink, 0, 1.36, 0, 0.27, 1.9, 0.27)
  b.box(cream, 0, 2.31, 0, 1.9, 0.19, 0.31)
  b.part('rim', ink, 0, 2.12, 0, 0.22, 0.22, 0.3)
  b.part('taper', brass, 0, 1.72, 0, 0.43, 0.63, 0.43)
  b.part('tube', '#fff083', 0, 1.38, 0, 0.51, 0.16, 0.51)
  b.part('rock', ink, 0, 1.23, 0, 0.15, 0.17, 0.15)
  for (const x of [-0.8, 0.8]) b.part('round', red, x, 2.32, 0, 0.19, 0.19, 0.19)
}

function bale(b: Batch, x: number, y: number, z: number, angle = 0, size = 1) {
  b.push(x, y, z, 0, angle, 0, size)
  b.box('#b86b20', 0, 0.43, 0, 2.32, 1.01, 1.17)
  b.box('#e8aa37', 0, 0.57, 0, 2.35, 0.63, 1.19)
  b.box('#ffcc57', 0, 0.915, 0, 2.26, 0.105, 1.14)
  for (const side of [-1, 1]) b.box('#694326', side * 0.66, 0.44, 0, 0.075, 1.09, 1.205)
  b.pop()
}

// Cross-braced stall doors and the open pavilion share the same plank widths.
function stalls(b: Batch, width: number, height: number, panels: number) {
  const bay = width / panels
  b.box(oxblood, 0, height / 2, 0, width, height, 0.3)
  for (let i = 0; i < panels; i++) {
    const x = -width / 2 + bay * (i + 0.5)
    for (let j = 0; j < 5; j++)
      b.box([red, '#b32237', '#de3032'][j % 3], x + ((j - 2) * bay) / 5, height / 2, 0.195, bay * 0.19, height, 0.15)
    for (const dir of [-1, 1])
      b.beam(
        cream,
        [x - dir * (bay / 2 - 0.08), 0.29, 0.28],
        [x + dir * (bay / 2 - 0.08), height - 0.29, 0.28],
        0.15,
        'box',
      )
    b.box(cream, x - bay / 2, height / 2, 0.3, 0.18, height, 0.18)
  }
  for (const y of [0.19, height - 0.19]) b.box(cream, 0, y, 0.32, width, 0.23, 0.24)
  b.box(cream, width / 2, height / 2, 0.3, 0.18, height, 0.18)
}

function roof(b: Batch, w: number, d: number, y: number, color: string) {
  const half = d / 2 + 0.48
  const rise = half * 0.46
  const slope = Math.atan2(rise, half)
  const length = Math.hypot(half, rise)
  for (const side of [-1, 1]) {
    b.box(color, 0, y + rise / 2, (side * half) / 2, w + 0.9, 0.26, length, side * slope)
    b.box(cream, 0, y - 0.08, side * half, w + 1, 0.36, 0.25)
    for (let j = -6; j <= 6; j++)
      b.box(
        j % 6 === 0 ? cream : '#899099',
        (j * (w + 0.72)) / 12,
        y + rise / 2 + 0.14,
        (side * half) / 2,
        0.09,
        0.095,
        length,
        side * slope,
      )
    for (const dir of [-1, 1])
      b.beam(cream, [(dir * w) / 2, y + 0.014, 0], [(dir * w) / 2, y + 0.014, side * half], 0.22, 'box')
  }
  b.box(ink, 0, y + rise + 0.12, 0, w + 1, 0.27, 0.39)
  return { slope, midY: y + rise / 2, midZ: half / 2 }
}

function stockBarn(b: Batch, x: number, z: number, angle: number, size: number) {
  b.push(x, 0, z, 0, angle, 0, size)
  b.box(oxblood, 0, 2.6, 0, 13.3, 5.5, 7.4)
  b.push(0, 0, 3.73)
  stalls(b, 13.3, 3.95, 4)
  b.pop()
  for (let i = -2; i <= 2; i++) {
    b.box(cream, 2.46 * i, 4.61, 3.78, 1.98, 1.01, 0.14)
    for (const dir of [-1, 1]) b.box(ink, 2.46 * i + dir * 0.44, 4.6, 3.87, 0.75, 0.76, 0.14)
  }
  for (const dir of [-1, 1]) {
    b.push(dir * 6.69, 0, 0, 0, (dir * Math.PI) / 2)
    stalls(b, 7.35, 5.26, 2)
    for (let i = 0; i < 6; i++) b.box(red, 0, 5.3 + i * 0.31, 0, 7.6 - i * 1.22, 0.35, 0.23)
    b.pop()
  }
  roof(b, 13.4, 7.8, 5.4, zinc)
  b.box(cream, 0, 7.95, 0, 1.82, 1.8, 1.65)
  b.box(ink, 0, 8.29, 0, 1.95, 0.64, 1.82)
  b.part('cone', red, 0, 9.26, 0, 1.7, 1.38, 1.7, 0, Math.PI / 4)
  b.box(ink, 0, 10.26, 0, 0.116, 1.41, 0.116)
  stringLights(b, [-6.7, 5.36, 4.42], [6.7, 5.36, 4.42], 14)
  wreath(b, 0, 4.5, 4.51, 0.93)
  b.pop()
}

function silo(b: Batch, x: number, z: number, k: number) {
  b.push(x, 0, z, 0, 0, 0, k)
  b.part('tube', '#bac0be', 0, 6, 0, 3.1, 12.5, 3.1)
  for (let j = 0; j < 8; j++)
    b.part('tube', j === 6 ? oxblood : zinc, 0, j * 1.58 + 0.52, 0, 3.16, j === 6 ? 1.21 : 0.157, 3.16)
  b.ball('#717f90', 0, 12.1, 0, 3.17, 2.61, 3.17)
  b.part('tube', ink, 0, 14.74, 0, 0.46, 0.78, 0.46)
  for (const dx of [-0.41, 0.41]) b.box(ink, dx, 6.32, 3.05, 0.092, 12.96, 0.11)
  for (let i = 1; i < 20; i++) b.box(ink, 0, i * 0.64, 3.05, 0.88, 0.08, 0.1)
  b.pop()
}

function firTree(b: Batch, x: number, y: number, z: number, k: number, lit = false) {
  b.push(x, y, z, 0, 0, 0, k)
  b.box('#56312d', 0, 0.7, 0, 0.56, 1.65, 0.56)
  for (let j = 0; j < 3; j++) {
    const r = 2.06 - j * 0.44
    b.part('cone', j === 1 ? '#126650' : fir, 0, 2.39 + j * 1.5, 0, r, 3.6, r)
    if (lit)
      for (let i = 0; i < 11; i++) {
        const t = (TAU * (i + 0.4 * j)) / 11
        b.part(
          'round',
          bulbs[(i + j) % 4],
          0.88 * r * Math.cos(t),
          1.11 + j * 1.5 + Math.sin(2 * t) * 0.2,
          0.88 * r * Math.sin(t),
          0.155,
          0.155,
          0.155,
        )
      }
  }
  if (lit) for (const a of [0, Math.PI / 4]) b.box(brass, 0, 7.03, 0, 0.87, 0.87, 0.17, 0, 0, a)
  b.pop()
}

// The wreaths face the silo bend. Follow the tape around both bends
// and down to the planks, even when racing back toward the lawn.
function showLane(b: Batch, course: Course) {
  const direction = course.reverse ? -1 : 1
  const length = (course.reverse ? course.length - course.boards[0] : course.boards.at(-1)!) + 2
  // Short spans keep the strings outside the tape on the silo bend.
  const spans = Math.ceil(length / 7)
  for (const side of [-1, 1]) {
    const post = course.frame(0, side * 7)
    const yaw = post.yaw + (course.reverse ? Math.PI : 0)
    b.push(post.x, 0, post.z, 0, Math.PI / 2 - yaw)
    wreath(b, 0, 5.16, 0.7, 0.95)
    b.pop()
    let last: XYZ = [post.x + 0.8 * Math.cos(yaw), 5.24, post.z + 0.8 * Math.sin(yaw)]
    for (let i = 1; i <= spans; i++) {
      const s = (direction * length * i) / spans
      const p = course.frame(s, side * (course.width(s) + 1.5))
      const at: XYZ = [p.x, 3.72, p.z]
      b.box(cream, at[0], 1.87, at[2], 0.24, 3.85, 0.24)
      for (let j = 0; j < 6; j++) b.box(red, at[0], j * 0.617 + 0.25, at[2], 0.261, 0.27, 0.27)
      b.part('round', brass, at[0], 3.94, at[2], 0.24, 0.24, 0.24)
      stringLights(b, last, at, 9, 0.94)
      last = at
    }
  }
}

function spareWheels(b: Batch) {
  b.push(14.1, 0, 23.4)
  for (const x of [-3, 3]) {
    b.box(ink, x, 0.76, 0, 0.16, 1.53, 0.17)
    b.box(ink, x, 0.081, 0, 0.26, 0.16, 1.11)
  }
  b.box(zinc, 0, 1.29, 0, 6.45, 0.135, 0.14)
  for (const x of [-2.1, -0.7, 0.7, 2.1]) {
    b.part('tire', ink, x, 0.78, 0.22, 1.05, 1.05, 0.67)
    b.part('rim', cream, x, 0.78, 0.22, 0.41, 0.41, 0.74)
    for (let i = 0; i < 4; i++) b.box(zinc, x, 0.78, 0.22, 0.039, 0.8, 0.042, 0, 0, (i * Math.PI) / 4)
  }
  b.pop()
}

// Keep the stalls and kickboard as a cutaway when the roof lifts.
export function sandBarn(venue: Batch, course: Course, signs: Signs) {
  const barn = course.sandBarn!
  const center = (barn.start + barn.end) * 0.5
  const frame = course.frame(center)
  const half = (barn.end - barn.start) * 0.5
  const width = half * 2
  const depth = 11.5
  const back = -depth / 2
  const x = frame.x,
    z = frame.z
  venue.push(x, 0, z + back)
  stalls(venue, width, 4.18, 5)
  venue.box(ink, 0, 4.55, 0, width, 1.24, 0.42)
  stringLights(venue, [-half, 4.82, 0.69], [0, 4.82, 0.69], 7, 0.6)
  stringLights(venue, [0, 4.82, 0.69], [half, 4.82, 0.69], 7, 0.6)
  for (const side of [-1, 1]) wreath(venue, side * width * 0.39, 2.32, 0.49, 0.88)
  venue.box(oxblood, 0, 0.6, depth, width, 1.2, 0.37)
  venue.box(cream, 0, 1.22, depth, width, 0.14, 0.4)
  for (let i = -2; i <= 2; i++) {
    venue.box(cream, (i * width) / 4, 0.73, depth, 0.3, 1.52, 0.47)
    venue.part('round', i % 2 ? brass : red, (i * width) / 4, 1.66, depth, 0.21, 0.21, 0.21)
  }
  for (const i of [-3, -1, 1, 3]) bale(venue, (i * width) / 8, 0, depth + 0.87, 0, 1.09)
  venue.pop()
  signs.put('SAND BARN', [x, 2.73, z + back + 1.03], 0, 8.44, 1.86, fir, cream, -0.6)
  const batch = new Batch()
  batch.push(x, 0, z)
  const panel = roof(batch, width, depth, 5.31, '#46596a')
  for (const dx of [-half, half]) {
    for (const side of [-1, 1]) {
      batch.box(red, dx, 2.73, side * depth * 0.49, 0.76, 5.58, 0.85)
      batch.box(cream, dx, 2.73, side * (depth * 0.49 - 0.41), 0.8, 5.52, 0.14)
      batch.beam(cream, [dx, 5.4, (side * depth) / 2], [dx, 8.05, 0], 0.29, 'box')
      batch.beam(oxblood, [dx, 5.27, side * 3.1], [dx, 7.5, 0], 0.18, 'box')
    }
    batch.box(red, dx, 5.2, 0, 0.61, 0.94, depth)
    batch.box(cream, dx, 4.72, 0, 0.66, 0.15, depth)
    stringLights(batch, [dx, 4.65, back], [dx, 4.65, -back], 10)
  }
  for (let i = -2; i <= 2; i++) batch.box(cream, (i * width) / 4, 3.35, -back, 0.27, 3.94, 0.35)
  batch.pop()
  // Mount the lettering just above the corrugations, parallel to the roof.
  const sign = signs.put(
    'JINGLE CROSS',
    [x, panel.midY + 0.23, z + panel.midZ],
    0,
    11.7,
    2.8,
    red,
    cream,
    panel.slope - Math.PI / 2,
  )
  const parts = [batch.material, sign.material]
  for (const part of parts) part.transparent = part.forceSinglePass = true
  return {
    batch,
    update(position: number) {
      const distance = Math.abs(course.gap(position, center))
      const opacity = smooth((distance - half - 5) / 12)
      sign.visible = batch.visible = opacity > 0.01
      for (const part of parts) {
        part.opacity = opacity
        part.depthWrite = opacity === 1
      }
    },
  }
}

export function fairgrounds(
  b: Batch,
  course: Course,
  signs: Signs,
  groundAt: Ground,
  clear: (x: number, z: number, r: number) => boolean,
) {
  const random = randomSource(20170917)
  const props: { x: number; z: number; radius: number }[] = []
  const space = (x: number, z: number, radius: number) =>
    clear(x, z, radius) && props.every((p) => (x - p.x) ** 2 + (z - p.z) ** 2 > (p.radius + radius) ** 2)
  const reserve = (x: number, z: number, radius: number) => props.push({ x, z, radius })
  const barn = course.sandBarn!
  const field = course.frame((barn.start + barn.end) * 0.5)
  reserve(field.x, field.z, 9.2)
  showLane(b, course)
  spareWheels(b)

  // Reserve both shoulders before placing scenery so every pad has a clear bell cue.
  for (const s of course.launches) {
    const active = Math.sign(course.launchLine(s))
    for (const side of [active, -active]) {
      const p = course.frame(s, side * (course.width(s) + 1.42))
      if (side !== active && !space(p.x, p.z, 1.12)) continue
      b.push(p.x, p.y, p.z, 0, -p.yaw, Math.atan(p.slope))
      bellGate(b, side === active)
      b.pop()
      reserve(p.x, p.z, 1.85)
    }
  }

  // Keep the broad show barn roofs and grain bins outside the silo bend.
  stockBarn(b, 65, -16, -Math.PI / 2, 1.18)
  stockBarn(b, 50, 8, -Math.PI / 2, 1.06)
  stockBarn(b, 50, 31, -0.48, 0.91)
  stockBarn(b, 24, -53, 0.03, 1.27)
  stockBarn(b, 0, -55, -0.08, 1.15)
  silo(b, 63, -34, 1.27)
  silo(b, 71, -34, 1.07)
  silo(b, 54, 20, 0.84)
  silo(b, -11, -57, 1.18)
  silo(b, -17, -57, 0.89)
  // Fairgrounds water tank with open steel lattice.
  const tankX = 43,
    tankZ = -54
  b.push(tankX, 0, tankZ)
  for (let i = 0; i < 4; i++) {
    b.push(0, 0, 0, 0, (i * Math.PI) / 2)
    b.beam(zinc, [-3, 0, 3], [-2.45, 11, 2.45], 0.29, 'box')
    for (let j = 0; j < 2; j++)
      for (const d of [-1, 1]) b.beam(ink, [d * 2.77, j * 5.5, 2.75], [-d * 2.77, (j + 1) * 5.5, 2.75], 0.12, 'box')
    b.pop()
  }
  b.part('tube', cream, 0, 13.2, 0, 4.66, 5.41, 4.66)
  b.part('tube', red, 0, 15.6, 0, 4.72, 0.76, 4.72)
  b.part('cone', zinc, 0, 17, 0, 4.9, 2.41, 4.9)
  b.pop()
  signs.put('IOWA CITY', [tankX, 13.35, tankZ + 4.52], 0, 7.1, 2.33, cream, oxblood)

  // A backlit tree line gives the hill a clear silhouette against the sky.
  const leaves = ['#ef8029', '#c33821', '#f9ba34', '#8c3428', '#b93e19', '#ed9e22']
  for (let i = 0; i < 111; i++) {
    const x = i < 42 ? random() * 153 - 75 : i % 2 ? 59 + random() * 17 : -77 - random() * 14
    const z = i < 42 ? (x < -22 ? -83 : -62) - random() * 16 : random() * 117 - 72
    if (z < -6 && z > -40 && x > 55 && x < 75) continue
    const h = groundAt(x, z)
    const size = 0.7 + random() * 1.09
    if (i % 5 === 1) {
      firTree(b, x, h, z, size)
      continue
    }
    b.push(x, h, z, 0, random() * TAU, 0, size)
    b.part('taper', '#532b30', 0, 2, 0, 0.42, 5, 0.38)
    const color = leaves[i % leaves.length]
    for (const side of [-1, 1]) b.part('rock', color, side * 1.42, 4.39, 0, 2, 2.32, 2.3)
    b.part('crown', i % 4 === 0 ? '#ffab16' : color, 0, 5.9, 0, 2.52, 2.63, 2.51)
    b.pop()
  }

  // Corn stubble in rows beyond the pit and on the outside of the chute.
  for (const [x, z, angle, count] of [
    [-55, 44, 0, 42],
    [1, 48, 0, 39],
    [-61, 27, Math.PI / 2, 20],
  ]) {
    b.push(x, 0, z, 0, angle)
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) {
        const X = i * 1.3 + j * 0.33,
          Z = j * 1.75,
          h = 1.08 + random() * 0.82
        b.box('#875328', X, h * 0.5, Z, 0.127, h, 0.14)
        b.part('taper', j % 2 ? '#d39a25' : '#efbc39', X, h * 0.89, Z, 0.26, h * 0.78, 0.28, 0.11, 0.26, 0.28)
        for (const d of [-1, 1])
          b.box(i % 3 ? '#c6802a' : '#997726', X + d * 0.28, h * 0.59, Z, 0.73, 0.085, 0.34, 0, 0.22, d * 0.53)
      }
    }
    b.pop()
  }

  // Fair entrance, feed zone and a small grove behind the crest.
  for (const [x, z, k] of [
    [27, -14, 1.07],
    [27, 1, 0.8],
    [50, -3, 1.1],
    [21, 23, 1.23],
    [-36, -73, 1.2],
    [-62, -72, 1],
    [-71, -53, 1.1],
    [-73, -40, 0.91],
    [-24, -47, 0.88],
    [-17, -36, 1.3],
    [-38, -2, 0.68],
    [5, -45, 0.86],
    [34, -48, 0.94],
    [-24, 33, 0.78],
  ]) {
    if (space(x, z, 2.1 * k)) {
      firTree(b, x, groundAt(x, z), z, k, true)
      reserve(x, z, 2 * k)
    }
  }
  // Painted timer boards and a row of stalls, facing the cameras.
  for (const [x, z, msg] of [
    [-49, -75, 'MT KRUMPIT'],
    [14, 21, 'DOUBLE PIT'],
    [14, -47, 'NORTH LAWN'],
  ] as const) {
    const y = groundAt(x, z)
    const width = msg === 'MT KRUMPIT' ? 12.5 : 8.3
    for (const dir of [-1, 1]) {
      const px = x + dir * width * 0.44
      b.box(ink, px, y + 1.3, z, 0.21, 4.3, 0.26)
      bale(b, px, groundAt(px, z), z, 0, 0.92)
    }
    signs.put(msg, [x, y + 2.7, z], 0, width, 2.12, oxblood, cream, -0.37)
    stringLights(b, [x - width / 2, y + 1.81, z + 0.2], [x + width / 2, y + 1.81, z + 0.2], 11)
    reserve(x, z, width / 2)
  }
  // Stake out small stacks only where there is room behind the tape.
  for (let i = 0; i < 44; i++) {
    const s = ((i + 0.3) * course.length) / 44
    const side = i % 2 ? 1 : -1
    if (
      course.deckAt(s, 5) ||
      course.launches.some((p) => Math.abs(p - s) < 5) ||
      course.handups.some((p) => Math.abs(p - s) < 4)
    )
      continue
    const f = course.frame(s, side * (course.width(s) + 2.4))
    if (!space(f.x, f.z, 1.63) || Math.abs(f.slope) > 0.29 || Math.abs(f.bend) > 0.11) continue
    const y = groundAt(f.x, f.z)
    if (Math.abs(y - f.y) > 1.6) continue
    bale(b, f.x, y, f.z, -f.yaw)
    if (i % 3 === 0) bale(b, f.x, y + 0.95, f.z, -f.yaw + 0.11, 0.92)
    reserve(f.x, f.z, 1.56)
  }
  return props
}
