import * as T from 'three'
import { randomSource, TAU } from '../game/math.ts'
import { dark, gold, paper, pink, teal } from '../palette.ts'
import { stepHeights, type PerStage } from './podium.ts'
import { celMaterial } from './print.ts'
import { Model } from './rostrumGeometry.ts'

const iron = '#303039'
const oak = ['#a95826', '#cd762d', '#94451f', '#bd6631', '#dc8c39']
type Builder = (m: Model, h: number, rank: number) => number

function barrel(m: Model, h: number, rank: number) {
  const delta = TAU / 20
  m.drum('#49212a', -h * 0.5 - 0.018, 1.46, h - 0.036)
  for (let i = 0; i < 20; i++) {
    const a = i * delta
    m.arc(
      oak[(i + rank) % oak.length],
      [
        [1.44, -h],
        [1.54, -h],
        [1.67, -h * 0.78],
        [1.74, -h * 0.5],
        [1.67, -h * 0.22],
        [1.54, 0],
        [1.44, 0],
      ],
      a + 0.006,
      delta - 0.012,
    )
    const groove = a + (i % 2 ? 0.072 : 0.21)
    m.arc(
      i % 3 ? '#703522' : '#ef9944',
      [
        [1.698, -h * 0.72],
        [1.752, -h * 0.48],
        [1.677, -h * 0.24],
      ],
      groove,
      0.016,
    )
  }
  for (const sign of [-1, 1]) {
    const y = -h * (0.5 + sign * 0.338)
    m.drum(dark, y, 1.687, 0.257)
    m.drum(iron, y, 1.7, 0.204)
    m.ring('#797276', y + 0.087, 1.697, 0.022)
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.42
      m.bolt(1.7 * Math.sin(a), y, 1.7 * Math.cos(a))
    }
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.312
    m.box(oak[(i + 6) % 5], x, -0.047, 0, 0.293, 0.085, 2 * Math.sqrt(1.48 ** 2 - x ** 2))
  }
  m.ring('#75351c', -0.025, 1.506, 0.045)
  return 1.74
}

function battlement(m: Model, h: number, rank: number) {
  const stone = ['#756f77', '#988d82', '#877e79', '#a09b9c']
  m.box('#2e2a3a', 0, -h / 2, 0, 3.24, h - 0.06, 2.49)
  const rows = rank ? 4 : 5
  const height = h / rows
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < 3 + (j % 2); i++) {
      const left = Math.max(-1.7, (i - (j % 2) * 0.5) * 1.14 - 1.71)
      const right = Math.min(1.7, (i + 1 - (j % 2) * 0.5) * 1.14 - 1.71)
      m.box(
        stone[(i + rank + 3 * j) % 4],
        (left + right) / 2,
        -(j + 0.5) * height,
        0,
        right - left - 0.035,
        height - 0.031,
        2.64 + ((i + j) % 3) * 0.047,
      )
    }
  }
  for (const sign of [-1, 1]) {
    for (const z of [-1, 0, 1]) m.box(stone[z + 1], sign * 1.48, 0.153, z, 0.46, 0.38, 0.55)
    m.box(stone[3], sign * 0.66, 0.175, -1, 0.52, 0.39, 0.55)
    m.box(dark, sign * 1.17, -0.53 * h, 1.38, 0.1, 0.59, 0.048)
    m.box(dark, sign * 1.17, -0.48 * h, 1.38, 0.33, 0.089, 0.05)
  }
  // Pennant down the front of the keep.
  m.box('#691832', 0, -h * 0.45, 1.391, 1.45, h * 0.87, 0.13)
  for (const sign of [-1, 1]) {
    m.box('#de303a', sign * 0.615, -h * 0.45, 1.464, 0.088, h * 0.855, 0.025)
    m.bolt(sign * 0.61, -0.16, 1.49, 0.06, gold)
  }
  return 1.473
}

function showCrate(m: Model, h: number) {
  // Stack the fair's red-and-cream stock panels under a spruce plank deck.
  m.box('#5f1b2d', 0, -h / 2, 0, 3.26, h, 2.58)
  for (let i = -4; i <= 4; i++) {
    m.box(i % 2 ? '#b42134' : '#df2e43', i * 0.35, -h / 2, 1.3, 0.331, h - 0.26, 0.098)
    m.box(i % 2 ? '#106653' : '#135045', i * 0.35, -0.058, 0, 0.338, 0.12, 2.62)
  }
  const rise = h - 0.4,
    width = 2.94
  for (const side of [-1, 1]) {
    m.box(paper, side * 1.53, -h / 2, 1.38, 0.16, h - 0.3, 0.13)
    m.box('#ffdf98', 0, -h / 2, 1.369, 0.144, Math.hypot(width, rise), 0.079, 0, side * Math.atan2(width, rise))
    const y = side < 0 ? -0.118 : -h + 0.118
    m.box('#0a4239', 0, y, 0, 3.4, 0.227, 2.93)
    m.box(paper, 0, y - 0.042, 1.466, 3.4, 0.047, 0.048)
    for (const x of [-1.48, 1.48]) m.bolt(x, y + 0.014, 1.51, 0.064, gold)
  }
  m.add(new T.CylinderGeometry(0.82, 0.88, 0.125, 12), '#112f34', 0, -h / 2, 1.49, Math.PI / 2)
  // Holly leaves and berries frame the number without hiding it.
  for (const side of [-1, 1]) {
    for (const t of [-1, 1])
      m.box('#169760', side * 0.88, -h / 2 + 0.11 * t, 1.49, 0.4, 0.149, 0.095, 0, side * t * 0.58)
    m.bolt(side * 0.75, -h / 2, 1.55, 0.133, '#f0183a')
  }
  return 1.56
}

function pier(m: Model, h: number, rank: number) {
  for (let i = -3; i <= 3; i++) m.box(oak[(i + 3 + rank) % 5], 0, -0.095, i * 0.39, 3.18, 0.19, 0.369)
  for (const sign of [-1, 1]) {
    for (const z of [-1, 1]) {
      const x = sign * 1.49
      m.add(new T.CylinderGeometry(0.22, 0.246, h + 0.31, 10), '#613930', x, 0.155 - h / 2, z)
      for (let i = 0; i < 3; i++) m.ring(i % 2 ? '#cf9045' : '#ffdf91', 0.017 + i * 0.068, 0.22, 0.038, x, z)
      m.add(new T.CylinderGeometry(0.21, 0.21, 0.026, 10), '#d69a5d', x, 0.315, z)
    }
    const slope = Math.atan2(h - 0.32, 2.68)
    m.box('#834328', 0, -h / 2 - 0.06, sign * 0.13, Math.hypot(h - 0.32, 2.68), 0.24, 0.17, 0, sign * slope)
    // A length of hawser drapes from each piling over the timber face.
    const path = new T.CatmullRomCurve3([
      new T.Vector3(sign * 1.59, 0.138, 1.12),
      new T.Vector3(sign * 1.575, -0.18, 1.49),
      new T.Vector3(sign * 1.105, -0.41 * h, 1.44),
      new T.Vector3(sign * 1.32, -h, 1.423),
    ])
    m.add(new T.TubeGeometry(path, 12, 0.076, 6), '#e9b566', 0, 0, 0)
    for (let j = 2; j < 15; j++) {
      const p = path.getPointAt(j / 15)
      m.add(new T.CylinderGeometry(0.081, 0.081, 0.032, 7), '#874222', p.x, p.y, p.z, 0, 0, -sign * 0.47)
    }
  }
  const plank = (h - 0.48) / 3
  for (let j = 0; j < 3; j++) {
    const y = -0.28 - (j + 0.5) * plank
    m.box(['#0b7685', '#0d5264', '#165876'][j], 0, y, 1.281, 3.18, plank - 0.025, 0.17, 0, 0.011 * (j - 1))
    for (const sign of [-1, 1]) m.bolt(sign * 1.427, y, 1.372)
  }
  return 1.38
}

function stump(m: Model, h: number, rank: number) {
  const rng = randomSource(815 + rank)
  m.drum('#472127', -h / 2, 1.49, h)
  for (let j = 0; j < 24; j++) {
    const a = (j * TAU) / 24
    const r = 1.53 + rng() * 0.12
    m.arc(
      ['#75402d', '#ab5827', '#6e3723', '#8e4828'][j % 4],
      [
        [1.476, -h],
        [r + 0.12, -h],
        [r - 0.02, -h * (0.46 + rng() * 0.31)],
        [r, 0],
        [1.47, 0],
      ],
      a,
      TAU / 24 - 0.025,
    )
    if (Math.cos(a) > 0.68 || rng() < 0.35) continue
    m.add(
      new T.IcosahedronGeometry(1, 0).scale(0.26, 0.12 + rng() * 0.26, 0.22),
      rng() < 0.5 ? '#91aa27' : '#537820',
      1.56 * Math.sin(a),
      -0.058,
      1.56 * Math.cos(a),
    )
  }
  m.drum('#ecac60', -0.019, 1.492, 0.042)
  for (let j = 1; j <= 5; j++) m.ring('#945328', 0.001, 0.268 * j, 0.022, 0.056, 0.06)
  for (const side of [-1, 1]) {
    m.add(new T.CylinderGeometry(0.125, 0.25, 0.84, 7), '#552525', side * 1.44, -h * 0.46, 0.29, 0, 0, -side * 0.58)
  }
  return 1.606
}

function glacier(m: Model, h: number, rank: number) {
  const rng = randomSource(102 + rank)
  const ice = new T.CylinderGeometry(1.53, 1.76, h - 0.072, 9).toNonIndexed()
  ice.computeVertexNormals()
  m.add(ice, '#256396', 0, -h / 2 - 0.036, 0)
  m.drum('#cef5f7', -0.09, 1.68, 0.18, 1.704, 11)
  for (let j = 0; j < 19; j++) {
    const a = (TAU * j) / 19
    const x = 1.56 * Math.sin(a),
      z = 1.61 * Math.cos(a)
    const len = (0.3 + 0.55 * rng()) * (Math.cos(a) > 0.8 ? 0.45 : 1)
    m.add(
      new T.ConeGeometry(0.108 + rng() * 0.12, len, 5),
      j % 2 ? '#b9faf9' : paper,
      x,
      -0.12 - len / 2,
      z,
      Math.PI,
      0,
      rng() * 0.24 - 0.12,
    )
    if (Math.abs(Math.sin(a)) < 0.56 || Math.cos(a) < 0.12) continue
    m.add(
      new T.OctahedronGeometry(1).scale(0.25 + rng() * 0.15, h * (0.28 + rng() * 0.14), 0.29),
      j % 2 ? '#14adcf' : '#4780bc',
      x * 0.862,
      -h * 0.58,
      z * 1.124,
      0,
      a,
      rng() * 0.24 - 0.12,
    )
  }
  return 1.65
}

function chicago(m: Model, h: number) {
  m.box('#18425c', 0, -h / 2, 0, 3.37, h, 2.52)
  m.box('#08a8af', 0, -h / 2, 1.28, 3.25, h - 0.16, 0.135)
  for (const y of [-0.11, -h + 0.12]) {
    m.box(iron, 0, y, 0, 3.48, 0.245, 2.93)
    m.box('#a2bbc7', 0, y, 0, 3.5, 0.145, 2.95)
  }
  for (const side of [-1, 1]) {
    const x = side * 1.56
    m.box('#415373', x, -h / 2, 1.391, 0.175, h - 0.21, 0.161)
    for (let i = 1; i <= 4; i++) m.bolt(x, (-i * h) / 5, 1.49, 0.047, paper)
    m.box('#ede4cc', side * 1.04, -h / 2, 1.36, 0.777, 0.79, 0.072)
    for (const a of [0, Math.PI])
      m.add(
        new T.CylinderGeometry(0.353, 0.353, 0.07, 3),
        '#ea214c',
        side * 1.04,
        -h / 2,
        a ? 1.424 : 1.421,
        Math.PI / 2,
        0,
        a,
      )
    m.box('#22263b', side * 0.798, -0.226, 1.48, 0.265, 0.349, 0.123)
    m.box('#acb7b7', side * 0.798, -0.2, 1.558, 0.145, 0.224, 0.089)
  }
  for (let i = -5; i <= 5; i++) m.box('#6b8797', i * 0.283, -0.005, 0, 0.124, 0.035, 2.72)
  return 1.373
}

function chips(m: Model, h: number, rank: number) {
  const count = 5 - rank
  const d = h / count
  m.drum(dark, -h / 2, 1.65, h - 0.025)
  for (let i = 0; i < count; i++) {
    const y = -i * d
    const rim = i % 2 ? iron : pink
    m.drum(rim, y - d / 2, 1.727, d - 0.046)
    m.ring('#fff0aa', y - d + 0.084, 1.724, 0.019)
    for (let j = 0; j < 10; j++) {
      const a = (j * TAU) / 10 + i * 0.196 + rank * 0.16
      m.arc(
        i % 2 ? '#ffbf21' : paper,
        [
          [1.69, y - d + 0.08],
          [1.737, y - d + 0.08],
          [1.737, y - 0.019],
          [1.35, y - 0.019],
        ],
        a,
        0.201,
      )
    }
  }
  m.drum(dark, -0.029, 1.276, 0.058)
  m.ring(gold, -0.018, 1.17, 0.032)
  m.ring(pink, -0.009, 0.953, 0.024)
  const radius = rank === 2 ? 0.783 : 0.937
  m.add(new T.CylinderGeometry(radius, radius + 0.023, 0.164, 24), dark, 0, -h * 0.5 + 0.109, 1.734, Math.PI / 2)
  m.add(new T.TorusGeometry(radius - 0.059, 0.038, 5, 32), teal, 0, -h * 0.5 + 0.109, 1.824)
  return 1.821
}

// A miniature grandstand built from the stair timbers. Dutch tricolour
// risers face the crowd, with the same orange nosing as the last climb.
function grandstand(m: Model, h: number, rank: number) {
  const orange = '#fe6614'
  const depth = 0.36
  const rise = (h - 0.32) / 3
  m.box(iron, 0, -h / 2, -0.34, 3.27, h - 0.04, 2.02)
  for (const side of [-1, 1]) m.box(oak[2], side * 1.65, -h / 2, -0.34, 0.1, h - 0.02, 0.31)
  for (let j = 0; j < 6; j++) m.box(oak[(j + rank) % 5], 0, -0.066, -1.21 + j * 0.332, 3.38, 0.13, 0.315)
  m.box(orange, 0, -0.112, 0.717, 3.43, 0.22, 0.126)
  m.box('#ffda86', 0, -0.028, 0.79, 3.43, 0.054, 0.035)
  for (let j = 0; j < 3; j++) {
    const z = 0.77 + j * depth
    const y = -0.23 - (j + 0.5) * rise
    m.box(['#c12229', paper, '#183d80'][j], 0, y, z, 3.3, rise, 0.18)
    m.box('#663928', 0, y - rise / 2, z + 0.06, 3.42, 0.144, depth + 0.24)
    m.box(orange, 0, y - rise / 2 + 0.043, z + 0.34, 3.44, 0.09, 0.058)
    for (const sign of [-1, 1]) {
      m.box(iron, sign * 1.48, y, z + 0.084, 0.16, rise, 0.05)
      m.bolt(sign * 1.48, y, z + 0.115)
    }
  }
  m.box(iron, 0, -h * 0.53, 1.44, 1.44, h * 0.66, 0.55)
  m.box(orange, 0, -h * 0.53, 1.744, 1.31, h * 0.62, 0.064)
  for (const x of [-0.56, 0.56]) {
    for (const y of [-0.28, -0.78]) m.bolt(x, y * h, 1.783)
  }
  return 1.792
}

const build: PerStage<Builder> = [barrel, battlement, showCrate, pier, stump, glacier, grandstand, chips, chicago]
function stepGeometry(stage: number, rank: number) {
  const m = new Model()
  const h = stepHeights[rank]
  const front = build[stage](m, h, rank)
  m.place(rank, h, front)
  return m.geometry()
}

export class Rostrum extends T.Group {
  private stage = -1
  private readonly material = new T.MeshLambertMaterial({ vertexColors: true })
  private steps: T.Mesh<T.BufferGeometry>[] = []
  constructor() {
    super()
    celMaterial(this.material)
  }
  draw(stage: number, poses: { x: number; y: number; rank: number }[]) {
    if (this.stage !== stage) {
      this.stage = stage
      for (const step of this.steps) step.geometry.dispose()
      this.clear()
      this.steps = stepHeights.map((_, rank) => new T.Mesh(stepGeometry(stage, rank), this.material))
      this.add(...this.steps)
    }
    for (const { x, y, rank } of poses) this.steps[rank].position.set(x, y, 0)
  }
  dispose() {
    for (const step of this.steps) step.geometry.dispose()
    this.material.dispose()
  }
}
