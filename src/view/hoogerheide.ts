import type { Course } from '../game/course.ts'
import { tr } from '../i18n/index.ts'
import { randomSource, TAU } from '../game/math.ts'
import { brabantPoint, brabantYaw } from '../game/stages.ts'
import type { Batch } from './batch.ts'
import type { Signs } from './venue.ts'

const ink = '#182337',
  cream = '#fff2d6',
  orange = '#ff6816'
const red = '#cd2236',
  blue = '#163b81',
  bark = '#4b302b'
const copper = ['#c4772f', '#a75627', '#e49936', '#b24929', '#8b3a24']
type Random = () => number
type Ground = (x: number, z: number) => number

// A pleated Dutch flag, or North Brabant's red and white checks. Keep
// the poles outside the tape and let the cloth fold back over the crowd.
function flag(b: Batch, x: number, y: number, z: number, angle: number, checks: boolean, scale = 1) {
  b.push(x, y, z, 0, angle, 0, scale)
  b.part('tube', ink, 0, 2.15, 0, 0.075, 6.4, 0.075)
  b.part('rock', orange, 0, 5.37, 0, 0.145)
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      const color = checks ? ((i + j) % 2 ? cream : red) : [red, cream, blue][j]
      b.box(
        color,
        (i + 0.5) * 0.61,
        4.96 - j * 0.47 - 0.08 * i,
        (i % 2) * 0.12,
        0.63,
        0.5,
        0.08,
        -0.16,
        i % 2 ? 0.2 : -0.2,
        -0.115,
      )
    }
  }
  b.pop()
}

// One root ball, twelve twisting limbs. Leave the crown bare so the
// inside tape and the riders sweeping around the hairpin stay legible.
function apostelenboom(b: Batch, signs: Signs, x: number, y: number, z: number) {
  const random = randomSource(12012)
  b.push(x, y, z)
  b.part('rock', '#412b2a', 0, 0.06, 0, 1.85, 1.51, 1.62)
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.17 * random()) * TAU) / 12
    b.push(0, 0, 0, 0, a)
    const limb = i % 3 ? bark : '#674131'
    const reach = 2.1 + random() * 1.09
    const h = 5.24 + random() * 2.2
    b.beam(limb, [0.76, 1.27, 0], [2.32, -0.15, 0.14], 0.36, 'taper')
    b.beam(limb, [0.53, 0.62, 0], [1.22, 2.48, 0.26], 0.4, 'taper')
    b.beam(limb, [1.19, 2.33, 0.26], [reach, 4.2, 0], 0.29, 'taper')
    b.beam(bark, [reach, 4.08, 0], [reach - 0.13, h, 0.3], 0.186, 'taper')
    b.beam(bark, [reach, 4.65, 0.06], [reach + 1.24, h - 0.25, -0.52], 0.108, 'taper')
    for (const sign of [-1, 1])
      b.beam(bark, [reach - 0.1, h - 0.17, 0.28], [reach + sign * 0.8, h + 0.96, 0.59 * sign], 0.078, 'taper')
    if (i % 3 !== 0) b.part('rock', copper[i % 5], reach + 1.02, h - 0.26, -0.44, 0.78, 0.34, 0.46, 0, a, 0.5)
    for (let j = 0; j < 4; j++)
      b.part('rock', copper[(i + j) % 5], 1.4 + 1.58 * random(), 0.13, 0.6 * random(), 0.43, 0.2, 0.27)
    b.pop()
  }
  b.part('tube', orange, 0, 1.46, 0, 1.32, 0.35, 1.32)
  b.box(ink, 0, 1.54, 1.91, 5.3, 1.16, 0.2, -0.54)
  b.pop()
  signs.put('12 APOSTELEN', [x, y + 1.61, z + 2.02], 0, 5.18, 1.03, orange, ink, -0.54)
}

// Stagger the heights of the pollards and evergreen windbreaks. Pale cut
// branches and clumps of russet leaves break up the winter tree line.
function sapling(b: Batch, random: Random, x: number, y: number, z: number, k: number) {
  b.push(x, y, z, 0, random() * TAU, 0, k)
  if (random() < 0.29) {
    b.part('taper', bark, 0, 1.15, 0, 0.25, 3.3, 0.25)
    for (let j = 0; j < 3; j++) {
      const r = 1.82 - j * 0.32
      b.part('cone', ['#193d36', '#28583e', '#487048'][j], 0, 2.92 + j * 1.38, 0, r, 3.98, r)
    }
  } else {
    const color = random() < 0.36 ? '#bd9c76' : '#553731'
    b.beam(color, [0, -0.6, 0], [0.14, 3.61, 0], 0.31, 'taper')
    for (let j = 0; j < 3; j++) {
      b.push(0.11, 2.5 + j * 0.44, 0, 0, j * 2.09)
      const h = random() * 1.55 + 2.09
      b.beam(color, [0, 0, 0], [1.35, h, 0], 0.157, 'taper')
      b.beam(bark, [0.97, h * 0.75, 0], [2.18, h + 0.48, 0.26], 0.08, 'taper')
      b.beam(bark, [1.31, h - 0.09, 0], [1.25, h + 1.18, -0.24], 0.07, 'taper')
      if (random() < 0.57)
        b.part('rock', copper[Math.floor(random() * 5)], 1.47, h + 0.21, 0, 1.07, 0.55, 0.88, 0, 0, 0.27)
      b.pop()
    }
  }
  b.pop()
}

// The forester's orange blazes mark the smaller gaps in the trees. Keep
// branches on the outer side of the tape, clear of a rider's sightline.
function markedTrunk(b: Batch, x: number, y: number, z: number, angle: number) {
  b.push(x, y, z, 0, angle)
  b.part('taper', bark, 0, 1, 0, 0.48, 3.7, 0.48)
  for (const side of [-1, 1]) {
    b.beam('#543529', [0, 2.31, 0], [0.75 * side, 4.31, -0.57], 0.245, 'taper')
    b.beam(bark, [0.75 * side, 4.24, -0.57], [1.39 * side, 5.22, -1.22], 0.117, 'taper')
    b.beam(bark, [0.68 * side, 4.08, -0.52], [0.57 * side, 5.85, -0.42], 0.137, 'taper')
    b.beam('#623726', [0, 0.87, 0], [1.14 * side, -0.15, 0.06], 0.24, 'taper')
    b.part('tube', orange, 0, 1.9 + side * 0.25, 0, 0.43, 0.3, 0.43)
  }
  b.pop()
}

// Short rows of stepped brick gables behind the long Scheldeweg sprint.
function gable(b: Batch, x: number, z: number, angle: number, i: number) {
  const brick = ['#a54328', '#88332a', '#b46138', '#8d4737'][i % 4]
  const tile = i % 2 ? '#513742' : '#933025'
  b.push(x, 0, z, 0, angle)
  b.box(brick, 0, 2.86, 0, 6.55, 6.12, 7.42)
  b.box(ink, 0, 5.96, 0, 7.03, 0.34, 7.86)
  for (const side of [-1, 1]) b.box(tile, side * 1.7, 7.42, 0, 4.87, 0.31, 7.7, 0, 0, side * -0.746)
  b.box(brick, 1.92, 8.02, -1.8, 0.88, 3.55, 0.96)
  b.box(cream, 1.92, 9.8, -1.8, 1.02, 0.23, 1.06)
  for (let j = 0; j < 5; j++) {
    const w = 6.55 - j * 1.37
    b.box(brick, 0, 6.17 + j * 0.72, 3.84, w, 0.72, 0.48)
    b.box(cream, 0, 6.52 + j * 0.72, 3.89, w + 0.14, 0.136, 0.56)
  }
  for (const x of [-1.85, 0, 1.85])
    for (const y of [1.7, 4.37]) {
      b.box(cream, x, y, 3.79, 1.41, 2.08, 0.14)
      b.box(ink, x, y, 3.89, 1.11, 1.87, 0.12)
      b.box('#93b4c2', x, y + 0.6, 3.97, 1, 0.44, 0.09)
      b.box(cream, x, y, 4.03, 0.086, 1.86, 0.07)
    }
  b.box(orange, 0, 3.05, 4.22, 6.16, 0.21, 1.16, 0.35)
  b.pop()
}

export function hoogerheide(
  b: Batch,
  course: Course,
  signs: Signs,
  groundAt: Ground,
  clear: (x: number, z: number, r: number) => boolean,
) {
  const grove = course.grove!
  const random = randomSource(260126)
  const props: { x: number; z: number; radius: number }[] = []
  const reserve = (x: number, z: number, radius: number) => props.push({ x, z, radius })
  const space = (x: number, z: number, r: number) =>
    clear(x, z, r) && props.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > (p.radius + r) ** 2)
  const tree = course.frame(grove.tree, course.reverse ? -7.92 : 7.92)
  apostelenboom(b, signs, tree.x, groundAt(tree.x, tree.z), tree.z)
  reserve(tree.x, tree.z, 3.58)
  for (const [east, south, angle] of [
    [17.75, 25.7, -1.56],
    [9.1, 25.2, 1.6],
    [-8.5, 22.7, 1.3],
    [0.27, 24.2, -1.3],
    [-12.4, 31.1, -1.61],
    [-20.7, 31.7, 1.6],
    [-32.6, 23.5, 1.1],
    [-24.5, 26.4, -1.21],
    [-39.6, 19.7, 2.55],
  ]) {
    const { x, z } = brabantPoint(east, south)
    if (!space(x, z, 0.95)) continue
    markedTrunk(b, x, groundAt(x, z), z, angle + brabantYaw)
    reserve(x, z, 1.18)
  }
  for (let i = 0; i < 8; i++) {
    const { x, z } = brabantPoint(49.2 + i * 0.85, -48 + i * 7.15)
    gable(b, x, z, brabantYaw - 1.46, i)
  }
  for (let i = 0; i < 5; i++) {
    const { x, z } = brabantPoint(-40 + i * 7.18, -49)
    gable(b, x, z, brabantYaw, i)
  }
  // Pit row occupies the island between the outward and return legs.
  for (let i = 0; i < 3; i++) {
    const { x, z } = brabantPoint(34.62, 22.7 + i * 4.61)
    const y = groundAt(x, z)
    reserve(x, z, 2.23)
    b.push(x, y, z, 0, brabantYaw)
    for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(ink, 1.84 * s, 0.98, 1.88 * k, 0.11, 3.92, 0.11)
    b.box(cream, 0, 1, 0, 0.78, 2, 4.1)
    for (const s of [-1, 1]) b.box([blue, cream, orange][i], 1.12 * s, 3.3, 0, 2.76, 0.26, 4.53, 0, 0, -s * 0.37)
    b.box(ink, 0, 2.87, 0, 4.83, 0.47, 4.51)
    for (let j = -1; j <= 1; j++) b.part('ring', ink, 0.82, 1.34, 1.34 * j, 0.61, 0.61, 0.61, 0, Math.PI / 2)
    b.pop()
    if (i === 1) signs.put(tr('PITS'), [x, 4.52 + y, z], brabantYaw - Math.PI / 2, 4.64, 1.44, ink, cream, -1.11)
  }
  // Landmark the two wide hairpins and the low edges of the descent.
  for (const [east, south, angle, checks] of [
    [61, 53, -0.35, false],
    [54, 58, 0.29, true],
    [-76, -12, -0.7, true],
    [-77, -21, -0.46, false],
    [-71, -33, 0.42, true],
    [12, -50, -0.55, true],
    [3, -32, 0.4, false],
  ] as const) {
    const { x, z } = brabantPoint(east, south)
    flag(b, x, groundAt(x, z), z, angle, checks)
    reserve(x, z, 0.8)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const s = course.hill!.crest - 27 + i * 6.4
      const f = course.frame(s, side * (course.width(s) + 3.9))
      if (!space(f.x, f.z, 0.6)) continue
      // Keep the flags nearest the camera below the riders on the stairs.
      const foreground = f.z > course.frame(s).z
      flag(b, f.x, f.y, f.z, -f.yaw + side * 0.35, i % 2 === 1, foreground ? 0.68 : 1)
      reserve(f.x, f.z, 0.72)
    }
  }
  const apex = course.frame(course.hill!.crest)
  // The summit is now at the left of the screen. Face the banner toward
  // the camera from the outside of the hairpin, clear of both flights.
  const banner = course.frame(course.hill!.crest + (course.reverse ? -6 : 6), course.reverse ? 7.7 : -7.7)
  const yaw = 0.63
  signs.put('STAIRWAY TO HEAVEN', [banner.x, apex.y + 2.17, banner.z], yaw, 10.36, 1.42, blue, cream, -0.36)
  b.push(banner.x, apex.y, banner.z, 0, yaw)
  for (const side of [-1, 1]) b.box(ink, side * 4.33, -0.64, -0.07, 0.21, 5.51, 0.24)
  b.pop()
  // Take the tree line behind the ridge so its silhouette frames the summit.
  const skyline = randomSource(1996)
  for (let i = 0; i < 54; i++) {
    const x = apex.x - 13 - skyline() * 14
    const z = -45 + i * 1.61
    sapling(b, skyline, x, groundAt(x, z), z, 1.04 + skyline() * 0.93)
  }
  // A broken windbreak around the far meadow and behind pit row.
  const border = randomSource(148)
  for (const [east, south, dx, dz, count] of [
    [-82, -35, 0.28, 2.45, 17],
    [-79, -40, 2.4, -0.12, 14],
    [63, 24, 0.31, 2.56, 16],
    [36, 65, 2.85, -0.19, 11],
  ]) {
    for (let j = 0; j < count; j++) {
      const { x, z } = brabantPoint(east + j * dx + border() * 2.5, south + j * dz + border() * 2.5)
      sapling(b, border, x, groundAt(x, z), z, 0.8 + border() * 0.58)
    }
  }
  // Keep the tall trees behind the rider's sightline. A second check
  // reserves the projection of each crown, not just its trunk.
  for (let i = 0; i < 500; i++) {
    const { x, z } = brabantPoint(-56 + random() * 78, 6.4 + random() * 66)
    const k = 0.62 + random() * 0.75
    if (!space(x, z, 1.32 * k) || !clear(x, z - 5.6 * k, 2.2 * k) || !clear(x, z - 2.8 * k, 1.44 * k)) continue
    sapling(b, random, x, groundAt(x, z), z, k)
    reserve(x, z, 1.35 * k)
  }
  for (let s = grove.start; s < grove.end; s += 0.79 + random() * 0.42) {
    const side = random() < 0.5 ? -1 : 1
    const p = course.frame(s, side * (course.width(s) + 1.06 + random() * 0.86))
    if (!clear(p.x, p.z, 0.16)) continue
    const y = groundAt(p.x, p.z)
    for (let j = 0; j < 3; j++)
      b.part(
        'rock',
        copper[Math.floor(random() * 5)],
        p.x + random() - 0.5,
        y + 0.07,
        p.z + random() - 0.5,
        0.25 + 0.26 * random(),
        0.14,
        0.31,
        0,
        random() * TAU,
      )
  }
  return props
}
