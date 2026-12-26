import * as T from 'three'
import type { Course } from '../game/course.ts'
import { randomSource, smooth, TAU } from '../game/math.ts'
import { dumpster, type Shortcut } from '../game/shortcut.ts'
import { Batch, canvasTexture, type XYZ } from './batch.ts'

const iron = '#232131',
  rust = '#8c4935',
  lamp = '#fadc99'
type Paint = CanvasRenderingContext2D

// Weather the masonry at the scale of individual bricks. The old Chicago
// pavers run across the service lane, perpendicular to the street asphalt.
function brickwork(c: Paint, rows: number, cols: number, palette: string[]) {
  const rand = randomSource(421)
  const width = c.canvas.width,
    height = c.canvas.height
  const dx = width / cols,
    dy = height / rows
  c.fillStyle = '#392e34'
  c.fillRect(0, 0, width, height)
  for (let j = 0; j < rows; j++)
    for (let i = -1; i < cols; i++) {
      const x = (i + (j % 2) / 2) * dx,
        y = j * dy
      c.fillStyle = palette[Math.floor(rand() * palette.length)]
      c.fillRect(x, y, dx - 1.2, dy - 1)
      c.fillStyle = '#ffe3b843'
      c.fillRect(x + 0.6, y, dx - 2, 1.3)
      c.fillStyle = '#241e3560'
      c.fillRect(x + dx - 2.3, y + 1.2, 1.6, dy - 1.6)
    }
  for (let i = 0; i < 5300; i++) {
    c.fillStyle = i % 3 ? '#1515225a' : '#f4e0c963'
    c.fillRect(rand() * width, rand() * height, rand() * 3.3, 0.6 + rand() * 1.7)
  }
}

function pavers() {
  const map = canvasTexture(1024, 256, (c) => {
    const rand = randomSource(18)
    brickwork(c, 21, 91, ['#ab8e77', '#8e766b', '#a38f85', '#967969', '#8f7e7a', '#927d74'])
    for (let n = 0; n < 100; n++) {
      c.fillStyle = n % 3 ? '#2a222e13' : '#68575518'
      c.beginPath()
      c.ellipse(rand() * 1024, rand() * 256, rand() * 97, rand() * 30, 0.21, 0, TAU)
      c.fill()
    }
    const shade = c.createLinearGradient(0, 0, 0, 256)
    shade.addColorStop(0, '#191726dc')
    shade.addColorStop(0.24, '#1b13253b')
    shade.addColorStop(0.5, '#debfa410')
    shade.addColorStop(0.76, '#1e1f2b42')
    shade.addColorStop(1, '#211c29ea')
    c.fillStyle = shade
    c.fillRect(0, 0, 1024, 256)
    // Deckle the two darker tyre paths, leaking out towards the drains.
    for (const y of [52, 194]) {
      for (let j = 0; j < 64; j++) {
        const x = rand() * 1024
        c.fillStyle = j % 4 ? '#221c2d27' : '#8b96a540'
        c.beginPath()
        c.ellipse(x, y + rand() * 19, rand() * 77, 2 + rand() * 6, 0.03, 0, TAU)
        c.fill()
      }
    }
    for (const y of [11, 235]) {
      c.fillStyle = '#302834'
      c.fillRect(0, y, 1024, 9)
      for (let j = 0; j < 32; j++) {
        c.fillStyle = '#695d56'
        c.fillRect(j * 32, y + 1, 31, 7)
      }
    }
    // Cast iron access cover with concentric rings and stamped slots.
    for (const [x, y] of [
      [224, 82],
      [730, 175],
    ]) {
      for (const [i, r] of [21, 19, 16, 14, 5].entries()) {
        c.fillStyle = i % 2 ? '#776c63' : '#2b2730'
        c.beginPath()
        c.arc(x, y, r, 0, TAU)
        c.fill()
      }
      for (let i = 0; i < 12; i++) {
        c.save()
        c.translate(x, y)
        c.rotate((i * TAU) / 12)
        c.fillStyle = '#151724'
        c.fillRect(-1.4, 7, 3, 5)
        c.restore()
      }
    }
    for (let j = 0; j < 160; j++) {
      c.fillStyle = j % 5 ? '#20172995' : '#fff0b2a1'
      c.fillRect(rand() * 1024, rand() ** 2 * (j % 2 ? 73 : -73) + (j % 2 ? 0 : 256), rand() * 9, rand() * 3)
    }
  })
  map.wrapS = T.RepeatWrapping
  return map
}

function masonry(court = false) {
  const map = canvasTexture(1024, 512, (c) => {
    brickwork(
      c,
      44,
      50,
      court
        ? ['#927c60', '#98886f', '#9d8a66', '#867c70', '#8d7b66', '#736558']
        : ['#95604a', '#9d644a', '#ad7353', '#875341', '#794b42', '#986047'],
    )
    const rand = randomSource(6519)
    for (let i = 0; i < 60; i++) {
      const x = rand() * 1024
      const streak = c.createLinearGradient(0, 0, 0, 512)
      streak.addColorStop(0, '#22202b9b')
      streak.addColorStop(0.48, '#3f272314')
      streak.addColorStop(1, '#150d24ac')
      c.fillStyle = streak
      c.fillRect(x, 0, rand() * 46, 512)
    }
    for (let x = 28; x < 1024; x += 204) {
      c.fillStyle = '#431f23'
      c.fillRect(x - 4, 33, 158, 153)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++) {
          c.fillStyle = rand() < 0.13 ? '#fac35d' : rand() < 0.76 ? '#211c28' : '#475163'
          c.fillRect(x + 37 * i, 38 + j * 48, 34, 43)
          c.fillStyle = '#19122150'
          c.fillRect(x + 37 * i, 38 + j * 48, 34, 12)
        }
      c.fillStyle = '#bc9c76'
      c.fillRect(x - 8, 186, 168, 7)
      c.fillStyle = '#23191d'
      c.fillRect(x - 8, 193, 168, 7)
    }
    for (const x of [56, 826]) {
      c.fillStyle = '#1f1d27'
      c.fillRect(x, 280, 142, 232)
      c.fillStyle = court ? '#366c68' : '#6e3835'
      c.fillRect(x + 5, 288, 131, 224)
      c.fillStyle = '#2a2632'
      c.fillRect(x + 20, 302, 100, 60)
      c.fillStyle = '#5a6266'
      c.fillRect(x + 23, 307, 94, 51)
      for (let j = 0; j < 5; j++) {
        c.fillStyle = '#25252c'
        c.fillRect(x + 33 + j * 17, 300, 4, 64)
      }
      c.fillStyle = '#e8c570'
      c.fillRect(x + 107, 393, 18, 6)
    }
    // A tagged corrugated loading door in the gaps between the murals.
    c.fillStyle = '#211f2b'
    c.fillRect(374, 263, 276, 249)
    for (let i = 0; i < 28; i++) {
      c.fillStyle = i % 4 ? '#6a6c71' : '#63646b'
      c.fillRect(385, 275 + i * 8.5, 254, 7.8)
      c.fillStyle = '#bdb9a6'
      c.fillRect(385, 275 + i * 8.5, 254, 1.2)
    }
    for (let j = 0; j < 18; j++) {
      const x = 35 + rand() * 944,
        y = 322 + rand() * 151
      c.strokeStyle = ['#191423', '#252230', '#a02e50', '#f2eacd', '#0d8e89'][j % 5]
      c.lineWidth = 2.2 + rand() * 2
      c.beginPath()
      for (let i = 0; i < 5; i++) {
        c.moveTo(x + i * 11, y)
        c.lineTo(x + i * 11 - 9 + rand() * 32, y - 19 - rand() * 28)
        c.quadraticCurveTo(x + i * 11 + 28, y - 30, x + i * 11 + 4, y - 7)
      }
      c.stroke()
    }
  })
  map.wrapS = T.RepeatWrapping
  return map
}

// The raised walkways have open slats and angle braces. Nothing crosses
// the racing line at rider height.
function fireEscape(b: Batch, x: number, z: number) {
  b.push(x, 4.47, z + 0.58)
  for (const s of [-1, 1]) {
    b.box(iron, s * 2.32, 0, 0, 0.12, 0.17, 1.31)
    b.beam(iron, [s * 2.32, -0.94, -0.53], [s * 2.32, 0, 0.66], 0.12, 'box')
  }
  for (let i = -9; i <= 9; i++) {
    b.box(iron, i * 0.28, 0, 0, 0.18, 0.094, 1.22)
    if (i % 2) b.box(iron, i * 0.28, 0.55, 0.6, 0.05, 1.12, 0.054)
  }
  for (const up of [0, 0.55, 1.12]) b.box(iron, 0, up, 0.61, 5.22, 0.088, 0.084)
  for (let i = 0; i < 9; i++) b.box(iron, 2.3 + i * 0.27, -i * 0.22, 0, 0.28, 0.086, 0.93)
  for (const s of [-1, 1]) b.beam(iron, [2.3, 0, s * 0.44], [4.68, -1.97, s * 0.44], 0.13, 'box')
  b.beam(iron, [2.3, 1.1, 0.44], [4.68, -0.87, 0.44], 0.11, 'box')
  b.pop()
}

// The loading crew left these broadside in the lane. Paint the open
// side on both steel faces so it reads on a return trip, too.
export function roadBin(
  b: Batch,
  bin: { x: number; z: number; side: number },
  paint: string,
  yaw: number,
  y = 0,
  pitch = 0,
) {
  const { halfLength: l, halfWidth: w, height: h } = dumpster
  const open = -Math.sign(bin.side)
  const yellow = '#ffc425'
  b.push(bin.x, y, bin.z, 0, -yaw, pitch)
  b.box('#25212c', 0.08, 0.015, 0.04, 2 * l + 0.25, 0.025, 2 * w + 0.16)
  b.box(iron, 0, 0.34, 0, 1.47, 0.25, 2.28)
  b.box(paint, 0, 1.04, 0, 2 * l - 0.22, 1.37, 2 * w - 0.18)
  b.box(iron, 0, 1.72, 0, 2 * l, 0.14, 2 * w)
  b.box('#94a39b', 0, 1.78, 0, 2 * l, 0.052, 2 * w)
  for (const s of [-1, 1]) {
    // Split, ribbed lids and lifting pockets at the ends.
    b.box('#23232e', 0, h - 0.16, s * w * 0.5, 2 * l - 0.08, 0.16, w - 0.025, 0.067 * s)
    for (let i = 0; i < 4; ++i) b.box('#49464e', 0, h - 0.068, s * (0.19 + 0.28 * i), 1.55, 0.092, 0.093)
    b.box('#303240', 0, 1.28, s * (w - 0.035), 1.8, 0.24, 0.17)
    b.box('#a69c89', 0, 1.4, s * (w - 0.035), 1.81, 0.04, 0.17)
    b.box(iron, s * (l - 0.065), 0.57, 0, 0.109, 0.33, 2 * w - 0.105)
    for (let i = -3; i <= 3; ++i) b.box(yellow, s * (l - 0.005), 0.57, i * 0.335, 0.035, 0.34, 0.169, -0.48 * open)
    for (const end of [-1, 1]) {
      b.box(iron, s * 0.65, 0.17, end * 0.96, 0.32, 0.31, 0.19)
      b.box('#43434a', s * (l - 0.082), 1.19, end * 1.09, 0.122, 0.94, 0.098)
      b.box('#ff335d', s * (l - 0.008), 1.71, end * 1.03, 0.045, 0.11, 0.37)
      b.beam('#fff3c9', [s * 0.868, 1.17, 0.89 * open], [s * 0.868, 1.17 + 0.32 * end, 0.38 * open], 0.076, 'box')
    }
    // Crooked warning decal and the last scraps of a torn poster.
    b.box('#e5d6ae', s * 0.841, 1.16, -0.48 * open, 0.035, 0.52, 0.72, 0.09)
    b.box('#cf3452', s * 0.866, 1.29, -0.49 * open, 0.031, 0.13, 0.61, 0.09)
    for (const y of [1.04, 1.13]) b.box(iron, s * 0.866, y, -0.47 * open, 0.028, 0.05, 0.47, 0.09)
  }
  b.pop()
}

function skip(b: Batch, x: number, z: number, tone: string, angle: number) {
  b.push(x, 0, z, 0, angle)
  b.box(iron, 0, 0.25, 0, 2.08, 0.3, 1.08)
  b.box(tone, 0, 0.8, 0, 2.22, 1.08, 1.17)
  for (const y of [0.48, 1.27]) b.box('#433f42', 0, y, 0, 2.29, 0.081, 1.21)
  for (const s of [-1, 1]) {
    b.box(iron, 0.55 * s, 1.43, 0, 1.14, 0.18, 1.25, 0, 0, 0.072 * s)
    for (let i = 0; i < 4; i++) b.box('#33323a', s * (0.2 + i * 0.23), 1.51, 0, 0.073, 0.11, 1.07)
    b.part('rock', '#272536', 1.47 * s, 0.3, 0, 0.53, 0.51, 0.4)
  }
  b.box('#dfd1b8', -0.25, 0.86, 0.59, 0.71, 0.35, 0.02, 0, 0, -0.12)
  b.box('#bc3829', -0.25, 0.91, 0.607, 0.56, 0.07, 0.02)
  b.pop()
}

function wires(b: Batch, x: number, z: number, width: number) {
  b.box('#544035', x, 3.83, z, 0.21, 7.68, 0.21)
  b.box(iron, x, 6.79, z, 0.21, 0.18, 1.81)
  for (const h of [3.3, 5.7, 6.4]) b.box(iron, x, h, z, 0.265, 0.095, 0.26)
  b.box('#746966', x, 5.58, z + 0.21, 0.46, 0.88, 0.49)
  for (let j = 0; j < 3; j++) {
    let p: XYZ = [x, 6.83, z - 0.63 + 0.61 * j]
    b.box(iron, ...p, 0.15, 0.35, 0.14)
    for (let i = 1; i <= 6; i++) {
      const t = i / 6
      const q: XYZ = [x + width * t, 6.83 - (0.43 + 0.28 * j) * Math.sin(Math.PI * t), p[2]]
      b.beam(iron, p, q, 0.045, 'box')
      p = q
    }
  }
}

// The street camera can see either face as it swings out of the alley.
function exitSign(b: Batch, x: number, z: number, width: number, heading: number, turn: number) {
  b.push(x, 0, z, 0, -heading)
  const back = width + 0.52
  for (const s of [-1, 1]) b.box(iron, back, 0.91, s * 1.23, 0.13, 1.85, 0.13)
  b.box('#f6c820', back, 1.46, 0, 0.24, 1.68, 3.74)
  // Only the depth changes. Both faces point along the same outgoing street.
  for (const face of [-1, 1]) {
    b.box(iron, back + face * 0.14, 1.46, 0, 0.074, 1.53, 3.56)
    const arrowX = back + face * 0.2
    for (let i = -1; i <= 1; i++) {
      const k = i * 1.08
      for (const s of [-1, 1])
        b.beam('#ffdb29', [arrowX, 1.46 + s * 0.53, k - turn * 0.26], [arrowX, 1.46, k + turn * 0.33], 0.21, 'box')
    }
  }
  b.pop()
}

export class Backstreets extends T.Group {
  private readonly inner = new Batch(false)
  private readonly warehouse = new T.MeshLambertMaterial({ map: masonry(true) })
  private readonly road = new T.MeshLambertMaterial({ map: pavers() })
  private readonly bricks = new T.MeshLambertMaterial({ map: masonry() })
  private readonly paint: T.MeshBasicMaterial
  private readonly panels: T.PlaneGeometry[] = []

  constructor(course: Course, b: Batch, url: string) {
    super()
    const murals = new T.TextureLoader().load(url)
    murals.colorSpace = T.SRGBColorSpace
    murals.anisotropy = 4
    this.paint = new T.MeshBasicMaterial({ map: murals, color: 0xeee9df })
    const inner = this.inner
    inner.spatial = true
    this.add(inner)
    const alleys = course.reverse ? [...course.cuts].reverse() : course.cuts
    for (const [n, cut] of alleys.entries()) {
      const a = course.frame(cut.enter),
        d = course.frame(cut.leave)
      exitSign(b, d.x, d.z, d.width, cut.yaw, cut.sign)
      for (const bin of cut.dumpsters) roadBin(b, bin, n % 2 ? '#ae4e2c' : '#087460', cut.yaw)
      // Build in street coordinates, always looking at the same facade
      // even when this season runs the course backwards.
      const group = new T.Group()
      group.position.set((a.x + d.x) / 2, 0, (a.z + d.z) / 2)
      group.rotation.y = Math.abs(a.x - d.x) < 1 ? Math.PI / 2 : 0
      this.add(group)
      b.push(group.position.x, 0, group.position.z, 0, group.rotation.y)
      inner.push(group.position.x, 0, group.position.z, 0, group.rotation.y)
      const plane = (
        material: T.Material,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        u: number,
        v = 1,
        offsetX = 0,
        offsetY = 0,
      ) => {
        const geom = new T.PlaneGeometry(w, h)
        const uv = geom.attributes.uv
        for (let i = 0; i < 4; i++) uv.setXY(i, offsetX + u * uv.getX(i), offsetY + v * uv.getY(i))
        this.panels.push(geom)
        const face = new T.Mesh(geom, material)
        face.position.set(x, y, z)
        group.add(face)
        return face
      }
      const length = Math.hypot(a.x - d.x, a.z - d.z) - a.width - d.width
      const bays = Math.round((length - 3) / 13)
      const span = (length - 3) / bays
      const z = -cut.halfLane - 1.36
      const near = cut.halfLane + 1.44
      plane(this.road, 0, -0.013, 0, length + 0.04, 2 * (cut.halfLane + 1.48), length / 31).rotation.x = -Math.PI / 2
      const facade = length - 3
      plane(this.bricks, 0, 3.59, z, facade, 7.3, bays).receiveShadow = true
      // The opposite wall faces into the lane. Back-face culling opens
      // it naturally for the regular view from above the buildings.
      plane(this.warehouse, 0, 3.8, near, facade, 7.76, bays).rotation.y = Math.PI
      b.box('#473a3e', 0, 3.59, z - 0.28, facade, 7.1, 0.51)
      inner.box('#332b32', 0, 7.61, near, facade, 0.22, 0.61)
      const tag = (x: number, wall: number, w: number, tile: number) => {
        // Stay a few texels inside the atlas tile at distant mip levels.
        const face = plane(
          this.paint,
          x,
          2.06,
          wall,
          w,
          3.91,
          0.487,
          0.233,
          0.5 * (tile % 2) + 0.0065,
          0.75 - 0.25 * Math.floor(tile / 2) + 0.0085,
        )
        if (wall > 0) face.rotation.y = Math.PI
      }
      for (let i = 0; i < bays; i++) {
        const x = (i - (bays - 1) / 2) * span
        const mural = (n * 5 + i) % 8
        const painted = (i + n) % 3 !== 1 || i === 0
        if (painted) tag(x, z + 0.06, span - 0.36, mural)
        // The service side has fewer murals, exposed steel and banks of
        // air conditioners set in old yellow stock brick.
        if ((i + n) % 2 === 0) tag(x, near - 0.045, span - 0.5, (mural + 5) % 8)
        inner.box('#4a3f36', x - span / 2, 3.8, near - 0.08, 0.43, 7.5, 0.3)
        inner.box(iron, x + span / 2 - 0.62, 3.78, near - 0.17, 0.13, 7.62, 0.14)
        for (const y of [0.52, 2.45, 4.16, 6.19])
          inner.box('#856455', x + span / 2 - 0.62, y, near - 0.19, 0.19, 0.22, 0.22)
        inner.box(iron, x, 4.32, near - 0.19, span, 0.16, 0.33)
        inner.box('#8a5f45', x, 4.53, near - 0.23, span, 0.14, 0.16)
        if ((i + n) % 3 === 1) {
          inner.push(x, 0, near, 0, Math.PI)
          fireEscape(inner, 0, 0)
          inner.pop()
        } else {
          inner.box(iron, x, 4.05, near - 0.58, 4.63, 0.17, 1.17)
          inner.box(lamp, x, 3.97, near - 1.01, 1.47, 0.08, 0.14)
          for (const side of [-1, 1]) {
            inner.box(iron, x + side * 1.84, 4.42, near - 0.7, 0.094, 1.22, 0.091, 0.92)
            inner.box('#8e8c7e', x + side * 2.69, 5.39, near - 0.31, 1.41, 0.9, 0.69)
            for (let j = 0; j < 4; j++)
              inner.box('#34323b', x + side * 2.69, 5.14 + 0.16 * j, near - 0.67, 1.23, 0.09, 0.14)
          }
        }
        b.box(iron, x, 7.23, z - 0.18, span + 0.035, 0.21, 0.64)
        b.box('#49373c', x, 0.11, z + 0.06, span, 0.21, 0.18)
        b.box('#312a32', x - span / 2, 3.61, z + 0.14, 0.17, 7.34, 0.15)
        for (const h of [0.74, 3.6, 6.8]) b.box(rust, x - span / 2, h, z + 0.14, 0.26, 0.16, 0.25)
        if ((i + n) % 2 === 0) fireEscape(b, x - 1.15, z)
        else {
          // Wall fan, bent exhaust stack and a steel hood over the dock.
          b.box('#545051', x + 1.6, 5.31, z + 0.4, 1.35, 1.02, 0.84)
          for (let j = 0; j < 5; j++) b.box(iron, x + 1.6, 4.96 + j * 0.18, z + 0.84, 1.21, 0.083, 0.086)
          b.box(iron, x, 4.16, z + 0.35, 4.9, 0.14, 0.81)
          b.box(lamp, x, 4.08, z + 0.73, 1.34, 0.098, 0.087)
        }
        if (i % 2 === 0 && i < bays - 1) wires(b, x - span / 2 + 0.22, z + 0.71, span * 2)
        if ((i + n) % 2 || !painted) skip(b, x - 2.5, z + 0.72, i % 2 ? '#086052' : '#794633', 0.04)
        b.box('#594d49', x, 0.18, near, span + 0.015, 0.54, 0.91)
        b.box('#b89874', x, 0.49, near, span + 0.02, 0.084, 0.98)
        if ((n + i) % 3 === 0) skip(b, x + 2.18, near - 0.68, '#41545f', Math.PI - 0.06)
        if (i % 3 === 1) {
          // Bent conduit above the bin and a tangle of service leads.
          const loose: XYZ = [x + 1.8, 5.04, near - 0.42]
          for (const rise of [0, 0.44]) {
            inner.beam(iron, loose, [x + 1, 5.68 + rise, near], 0.047, 'box')
            inner.beam(iron, loose, [x + 3.5, 5.4 + rise, near - 0.51], 0.036, 'box')
          }
        }
        if (i % 2 === 1) {
          b.box(iron, x, 2.92, z, 0.16, 5.93, 0.14)
          b.box(iron, x + 1, 2.83, near, 0.13, 5.81, 0.13)
          b.beam(iron, [x, 5.9, z], [x + 1, 5.7, near], 0.052, 'box')
          b.beam(iron, [x, 5.87, z], [x + 0.4, 5.28, 0], 0.037, 'box')
          b.beam(iron, [x + 0.4, 5.28, 0], [x + 1, 5.61, near], 0.037, 'box')
        }
      }
      b.pop()
      inner.pop()
    }
    inner.end()
  }

  update(camera: T.Camera, lane?: Shortcut) {
    // Wait for the lens to clear the kerb before revealing the pipes
    // and fire escapes on the camera side of the street.
    const { x, z } = camera.position
    this.inner.fade(lane ? smooth((lane.halfLane - Math.abs(lane.local(x, z).across)) / 2) : 0)
  }

  dispose() {
    this.inner.dispose()
    for (const g of this.panels) g.dispose()
    for (const m of [this.road, this.bricks, this.warehouse, this.paint]) {
      m.map?.dispose()
      m.dispose()
    }
  }
}
