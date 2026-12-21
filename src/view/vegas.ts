import * as T from 'three'
import type { Course } from '../game/course.ts'
import { randomSource, TAU } from '../game/math.ts'
import { Batch, canvasTexture, type XYZ } from './batch.ts'
import { Burners, NightLight, type Pool } from './night.ts'

const ink = '#131127',
  steel = '#838397',
  pink = '#ff267c',
  ice = '#42f6ff',
  gold = '#ffce44'
type Ground = (x: number, z: number) => number

// Mast bases are outside the tape. Their pools alternate between the
// apex and the exit of the bends, in the same places in both directions.
const rigs = [
  [-20, 15, -6, 26],
  [17, 14, 20, 26],
  [71, 13, 52, 21],
  [74, -11, 62, 2],
  [48, -26, 53, -15],
  [33, -7, 42, -1],
  [13, 5, 28, 9],
  [17, -16, 25, -13],
  [16, -49, 17, -36],
  [-36, -49, -36, -37],
  [-56, -44, -57, -31],
  [-74, -20, -59, -20],
  [-84, -4, -70, 2],
  [-50, 20, -56, 10],
  [-33, -24, -44, -7],
  [-21, -22, -17, -5],
  [9, -29, 1, -19],
  [6, 9, 0, -7],
  [-36, 16, -26, 14],
]

export function palm(b: Batch, x: number, y: number, z: number, size: number) {
  b.push(x, y, z, 0, x + z, 0.075 * Math.sin(x), size)
  b.part('taper', '#a16c5a', 0, 3.5, 0, 0.24, 7.4, 0.24)
  for (let i = 0; i < 14; i++)
    b.part('taper', i % 2 ? '#533449' : '#714141', 0, 0.32 + i * 0.48, 0, 0.29 - i * 0.005, 0.24, 0.29 - i * 0.005)
  b.part('rock', '#6f432b', 0, 6.94, 0, 0.64, 0.93, 0.64)
  for (let i = 0; i < 10; i++) {
    b.push(0, 7, 0, 0, i * 2.4, 0.15 + i * 0.072)
    b.part('rock', i % 2 ? '#337771' : '#19726a', 1.21, 0, 0, 1.72, 0.22, 0.58)
    b.part('rock', i % 2 ? '#266e56' : '#314858', 2.79, -0.68, 0, 1.48, 0.121, 0.39, 0, 0, -0.72)
    b.pop()
  }
  b.pop()
}

export function desert(
  b: Batch,
  course: Course,
  clear: (x: number, z: number, r: number) => boolean,
  ground: Ground,
) {
  const random = randomSource(7031)
  const props = rigs.map(([x, z]) => ({ x, z, radius: 1.95 }))
  const side = course.reverse ? 1 : -1
  props.push({ x: side * 10, z: 16.6, radius: 2.25 })
  props.push({ x: -29, z: -17, radius: 7.25 }) // Infield bleachers
  for (const [x, z, size] of [
    [-26, 14, 0.79],
    [24, 17, 0.85],
    [-37, 35, 0.95],
    [32, 36, 0.84],
    [-23, -48, 1.06],
    [4, -50, 1.22],
    [9, -49, 0.76],
    [-29, -48, 0.84],
    [-72, -29, 1.19],
    [-76, -4, 0.94],
    [40, -30, 0.97],
    [66, -23, 1.29],
    [-8, -25, 0.66],
    [16, -28, 0.77],
    [-47, 13, 1.12],
  ]) {
    if (!clear(x, z, 1.15)) continue
    props.push({ x, z, radius: 1.12 })
    palm(b, x, ground(x, z), z, size)
  }
  for (let i = 0; i < 420; i++) {
    const x = 160 * random() - 80,
      z = 96 * random() - 49
    if (!clear(x, z, 2.65) || props.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + 1.2) ** 2)) continue
    const y = ground(x, z)
    const h = 0.29 + random() ** 3 * 1.05
    b.part('rock', i % 2 ? '#995951' : '#965b67', x, y, z, 0.92 * h, 0.64 * h, 0.76 * h, 0, x)
    if (i % 3 === 0) {
      b.push(x - 0.59, y, z + 0.46, 0, x)
      for (let j = 0; j < 6; j++) {
        b.push(0, 0, 0, 0, j * 2.4, 0.32 + j * 0.18)
        b.part('cone', j % 2 ? '#698761' : '#649185', 0, h * 0.63, 0, 0.139, h * 1.39, 0.183)
        b.pop()
      }
      b.pop()
    }
  }
  return props
}

function generator(
  b: Batch,
  lights: Batch,
  glow: Burners,
  x: number,
  y: number,
  z: number,
  height: number,
  angle: number,
) {
  b.push(x, y, z, 0, angle)
  b.box(ink, 0, 0.36, 0, 2.4, 0.21, 1.32)
  b.box('#b1b6c3', 0, 0.98, 0, 2.27, 1.05, 1.26)
  for (const d of [-1, 1]) {
    b.part('disc', ink, d * 1.14, 0.43, 0.06, 0.39, 0.28, 0.39, 0, 0, Math.PI / 2)
    b.part('disc', steel, d * 1.3, 0.43, 0.06, 0.17, 0.05, 0.17, 0, 0, Math.PI / 2)
    b.box(ink, 0, 1, d * 0.63, 1.84, 0.55, 0.05)
    for (let i = 0; i < 6; i++) b.box(steel, i * 0.22 - 0.81, 1, d * 0.68, 0.06, 0.5, 0.04)
    b.beam(steel, [d * 0.95, 0.5, 0.44], [d * 1.48, 0.04, 0.59], 0.075)
  }
  b.part('tube', steel, 0, height / 2, 0, 0.119, height, 0.119)
  for (let j = 2; j < height; j += 2.4) b.part('tube', ink, 0, j, 0, 0.17, 0.27, 0.17)
  b.box(ink, 0, height, 0, 2.91, 0.16, 0.16)
  lights.push(x, y + height, z, 0, angle)
  for (const d of [-1, 1])
    for (const row of [-1, 1]) {
      b.box(ink, d * 0.69, height + row * 0.45, 0.13, 1.21, 0.84, 0.52, 0.43)
      lights.box('#f5ffff', d * 0.69, row * 0.45 - 0.12, 0.41, 1.1, 0.68, 0.11, 0.43)
      lights.box('#d8eaff', d * 0.69, row * 0.45 + 0.12, -0.12, 1.01, 0.53, 0.06, 0.43)
    }
  lights.pop()
  b.pop()
  glow.lamp([x, y + height, z], 5.9)
}

export function marquee() {
  return canvasTexture(1024, 512, (c) => {
    const trace = (color: string, weight: number) => {
      c.lineWidth = weight
      c.strokeStyle = color
      c.stroke()
    }
    c.lineJoin = 'round'
    c.beginPath()
    for (const [x, y] of [
      [45, 277],
      [500, 67],
      [977, 277],
      [512, 479],
    ])
      c.lineTo(x, y)
    c.closePath()
    trace(ink, 76)
    trace('#f24364', 58)
    trace('#ffac39', 34)
    c.fillStyle = '#fff4c5'
    c.fill()
    c.setLineDash([1, 29])
    c.lineCap = 'round'
    trace('#ffffeb', 13)
    c.setLineDash([])
    c.beginPath()
    for (let i = 0; i < 16; i++) {
      const radius = i % 2 ? 20 : i % 4 ? 55 : 87
      c.lineTo(291 + radius * Math.cos((i * TAU) / 16), 103 + radius * Math.sin((i * TAU) / 16))
    }
    c.closePath()
    trace(ink, 22)
    trace('#fff6cc', 14)
    c.fillStyle = '#ff2d60'
    c.fill()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 61px Bangers'
    c.fillStyle = '#086985'
    c.fillText('NIGHT CROSS', 506, 166)
    c.font = '150px Bangers'
    c.strokeStyle = ink
    c.lineWidth = 7
    c.strokeText('LAS VEGAS', 509, 288, 696)
    c.fillStyle = '#e91845'
    c.fillText('LAS VEGAS', 511, 283, 696)
    c.fillStyle = '#132558'
    c.font = '54px Bangers'
    c.fillText('NEVADA', 506, 391)
    for (const x of [110, 914]) {
      c.beginPath()
      c.arc(x, 276, 14, 0, TAU)
      c.fillStyle = '#159cbb'
      c.fill()
    }
  })
}

// A row of glass reels above the tape. Only repaint when a landing
// changes the player's total, never in response to an opponent.
function reels(c: CanvasRenderingContext2D, count: number) {
  c.clearRect(0, 0, 768, 256)
  const frame = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string,
    line: string,
    width: number,
  ) => {
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fillStyle = fill
    c.fill()
    c.lineWidth = width
    c.strokeStyle = line
    c.stroke()
  }
  const win = count === 3
  for (const d of [-1, 1]) {
    c.save()
    c.translate(384, 128)
    c.scale(d, 1)
    for (let j = 0; j < 3; j++) {
      frame(188, j * 33 - 42, 182 - j * 31, 18, 9, win ? gold : j === 1 ? ice : pink, ink, 6)
    }
    c.restore()
  }
  frame(131, 10, 506, 236, 44, ink, ink, 17)
  frame(131, 10, 506, 236, 44, ink, win ? gold : pink, 12)
  for (const y of [29, 227])
    for (let x = 180; x <= 590; x += 24) {
      c.beginPath()
      c.arc(x, y, 6.8, 0, TAU)
      c.fillStyle = win ? '#fffceb' : gold
      c.fill()
    }
  for (let j = 0; j < 3; j++) {
    const x = 163 + 150 * j,
      on = j < count
    frame(x, 49, 141, 158, 13, on ? '#fff4c5' : '#3e203b', on ? gold : '#ae6383', 5)
    c.save()
    c.translate(x + 73, 131)
    c.transform(1.46, 0, 0, 1, 0, 0)
    c.font = '165px Bangers'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.lineWidth = 9
    c.strokeStyle = on ? '#8f1737' : ink
    c.strokeText('7', 0, 0)
    c.fillStyle = on ? '#ff293a' : '#e5788f'
    c.fillText('7', 0, 0)
    c.restore()
  }
}

export function skyline(b: Batch, neon: Batch, glow: Burners) {
  const random = randomSource(384)
  // The south faces are visible above the fire lane, the side faces
  // through the long lens at the finish and in the rider's prints.
  for (let i = 0; i < 17; i++) {
    const x = -95 + i * 11.9,
      z = -58 - random() * 6
    const w = 9 + random() * 3,
      h = 7 + random() * 15
    const trim = [ice, pink, gold, '#c487ff'][i % 4]
    b.push(x, 0, z)
    neon.push(x, 0, z)
    b.box(i % 3 ? '#57455d' : '#775653', 0, h * 0.5, 0, w, h, 9)
    b.box(ink, 0, h, 0, w + 0.74, 1, 9.6)
    neon.box(trim, 0, h, 0, w + 0.77, 0.32, 9.7)
    for (const d of [-1, 1]) {
      neon.box(trim, d * (w / 2 - 0.17), h * 0.5, 4.52, 0.25, h, 0.23)
      for (let j = 0; j < 4; j++) neon.box(i % 2 ? pink : ice, d * (w / 2), h * 0.55 + j * 0.78, 0, 0.23, 0.26, 9)
    }
    for (let r = 1; r < h - 1; r += 1.35)
      for (let col = -4; col <= 4; col++) {
        if (random() < 0.38) continue
        neon.box(random() > 0.36 ? '#ffc68a' : trim, col * w * 0.098, r, 4.51, 0.54, 0.52, 0.12)
      }
    b.pop()
    neon.pop()
  }
  // Observation wheel, needle tower and the violet outline of a pyramid.
  b.beam(steel, [-53, 0, -52], [-44, 12, -52], 0.5)
  b.beam(steel, [-35, 0, -52], [-44, 12, -52], 0.5)
  neon.part('ring', ice, -44, 12, -52, 10.8, 10.8, 4)
  for (let j = 0; j < 24; j++) {
    const a = (TAU * j) / 24
    const p: XYZ = [-44 + 10.8 * Math.cos(a), 12 + 10.8 * Math.sin(a), -52]
    b.beam(steel, [-44, 12, -52], p, 0.073)
    neon.part('rock', j % 3 ? pink : gold, ...p, 0.69, 0.62, 0.7)
  }
  b.part('taper', steel, 26, 10, -53, 1.2, 20, 1.2)
  b.part('cone', '#f5eae3', 26, 22, -53, 0.98, 16, 0.98)
  b.part('disc', ink, 26, 17, -53, 3.41, 2.17, 3.41)
  for (let j = 0; j < 3; j++) neon.part('disc', [pink, ice, gold][j], 26, 16 + j, -53, 3.6, 0.27, 3.6)
  neon.ball(pink, 26, 30, -53, 0.47)
  glow.neon([26, 30, -53], 5)
  for (const d of [-1, 1]) {
    neon.beam('#e57afe', [45 + d * 9, 0, -52], [45, 13, -52], 0.15)
    neon.beam('#f0edbb', [45 + d * 8, 0, -52], [45, 12, -52], 0.06)
  }
  neon.beam('#93edf5', [45, 13, -52], [45, 56, -52], 0.24)
}

export class Vegas extends T.Group {
  readonly spill: NightLight
  private readonly neon = new Batch(false, new T.MeshBasicMaterial())
  private readonly board = new T.Mesh(
    new T.PlaneGeometry(12.9, 6.45),
    new T.MeshBasicMaterial({ map: marquee(), alphaTest: 0.42, side: T.DoubleSide }),
  )
  private readonly slots = new T.Mesh(
    new T.PlaneGeometry(16.8, 5.6),
    new T.MeshBasicMaterial({ map: canvasTexture(768, 256, (c) => reels(c, 0)), alphaTest: 0.5 }),
  )
  private clean = 0
  private readonly flames: ReturnType<Burners['build']>
  constructor(b: Batch, c: Course, ground: Ground) {
    super()
    const glow = new Burners()
    const pools: Pool[] = []
    for (const [x, z, atX, atZ] of rigs) {
      const h = 8 + Math.max(0, ground(atX, atZ) - ground(x, z))
      generator(b, this.neon, glow, x, ground(x, z), z, h, Math.atan2(atX - x, atZ - z))
      pools.push(['white', atX, atZ, 18.8, 14.8], ['white', x, z, 6.3, 5.5, 0.43])
    }
    const x = c.reverse ? 10 : -10
    this.board.position.set(x, 3.31, 16.6)
    this.slots.position.set(-10, 3.84, -47.8)
    this.slots.rotation.x = -0.64
    for (const side of [-1, 1]) {
      b.box(ink, -10 + side * 3.8, 1.3, -47.6, 0.46, 3.33, 0.44)
      this.neon.box(pink, -10 + side * 3.8, 1.3, -47.35, 0.18, 3.33, 0.07)
      glow.neon([-10 + side * 5.6, 3.84, -47.8], 4)
    }
    this.board.rotation.x = -0.57
    for (const d of [-1, 1]) {
      b.box(ink, x + d * 3.43, 1.39, 16.35, 0.45, 3.05, 0.43)
      this.neon.box(ice, x + d * 3.43, 1.39, 16.58, 0.16, 3.05, 0.11)
      glow.neon([x + d * 5.9, 3.45, 16.6], 2.8)
      pools.push(['neon', x + d * 3, 17, 9, 7, 0.54])
    }
    pools.push(['white', 0, 26, 11, 12, 0.73], ['neon', 0, 34, 26, 9, 0.62], ['neon', -12, -50, 36, 10, 0.93])
    pools.push(['white', -29, -16, 11, 8, 0.98], ['neon', -29, -14, 8, 5, 0.34])
    for (const s of c.boards) {
      const f = c.frame(s)
      pools.push(['fire', f.x, f.z, 5.58, 12.1])
      const n = Math.ceil((f.width - 0.22) / 0.48)
      for (let j = -n; j <= n; j++) {
        const p = c.frame(s, (j * (f.width - 0.22)) / n)
        glow.flame([p.x, p.y + 0.758, p.z], j % 3 === 0 ? 1.68 : 0.81 + 0.22 * Math.sin(j * 7.7))
      }
      for (const side of [-1, 1]) {
        const p = c.frame(s, side * (f.width + 0.46))
        this.neon.box('#ffa526', p.x, p.y + 1.15, p.z, 0.24, 0.52, 0.24)
      }
    }
    for (const offset of [-16.4, -5.1, 5.1, 16.4])
      for (const side of [-1, 1]) {
        const s = c.boards[1] + offset
        const p = c.frame(s, side * (c.width(s) + 0.75))
        b.part('taper', ink, p.x, 1.17, p.z, 0.143, 2.38, 0.143)
        b.part('taper', '#cf7132', p.x, 2.25, p.z, 0.36, 0.68, 0.36, Math.PI)
        this.neon.part('tube', '#ff741f', p.x, 2.56, p.z, 0.36, 0.21, 0.36)
        glow.flame([p.x, 2.61, p.z], 1.55)
        pools.push(['fire', p.x, p.z, 4.4, 4.4, 0.67])
      }
    skyline(b, this.neon, glow)
    this.spill = new NightLight(pools)
    this.flames = glow.build(this.spill.clock)
    this.neon.end()
    this.add(this.neon, this.board, this.slots, this.flames)
  }

  update(time: number, clean: number) {
    this.spill.clock.value = time
    if (this.clean === clean) return
    this.clean = clean
    const map = this.slots.material.map!
    reels((map.image as HTMLCanvasElement).getContext('2d')!, clean)
    map.needsUpdate = true
  }

  dispose() {
    this.spill.dispose()
    this.slots.material.map?.dispose()
    this.slots.material.dispose()
    this.slots.geometry.dispose()
    this.neon.dispose()
    this.board.material.map?.dispose()
    this.board.material.dispose()
    this.board.geometry.dispose()
    this.flames.geometry.dispose()
    this.flames.material.dispose()
  }
}
