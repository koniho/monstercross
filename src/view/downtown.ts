import * as T from 'three'
import { randomSource, smooth, TAU } from '../game/math.ts'
import type { Race } from '../game/race.ts'
import { canvasTexture, type XYZ } from './batch.ts'
import { celMaterial } from './print.ts'

type Style = 'glass' | 'stone' | 'brick' | 'marina' | 'deco'
type Lot = [x: number, z: number, width: number, depth: number, height: number, style: Style]

// Fixed city blocks, independent of race direction. The three very thin
// buildings are the islands between the street and the service alley.
export const lots: Lot[] = [
  [-9, -24.5, 14, 14, 44, 'marina'],
  [9, -24.5, 14, 14, 44, 'marina'],
  [-22, -26, 9, 16, 23, 'stone'],
  [22, -25, 9, 14, 26, 'glass'],
  [16, -45.5, 20, 16, 48, 'deco'],
  [-5, -42, 13, 10, 19, 'brick'],
  [-17, 25.5, 17, 16, 37, 'glass'],
  [1, 26, 13, 16, 24, 'stone'],
  [18, 25, 14, 14, 42, 'deco'],
  [15, 48.5, 21, 17, 23, 'brick'],
  [-15, 47, 18, 19, 35, 'stone'],
  [0, 49, 8, 14, 14, 'glass'],
  [47, 44.5, 14, 20, 30, 'stone'],
  [62.5, 45, 10, 25, 35, 'glass'],
  [78.95, 46, 3.95, 8.45, 13, 'brick'],
  [-47, 45, 13, 23, 43, 'glass'],
  [-62, 46, 11, 26, 23, 'brick'],
  [-78.95, 46, 3.95, 8.45, 16, 'stone'],
  [47, -45, 15, 22, 39, 'glass'],
  [62, -46, 11, 26, 16, 'brick'],
  [78.95, -46, 3.95, 8.45, 18, 'glass'],
  [96, -21, 15, 12, 25, 'brick'],
  [99, -43, 14, 23, 48, 'stone'],
  [99, -64, 17, 12, 43, 'glass'],
  [98, 24, 18, 14, 32, 'deco'],
  [100, 47, 16, 25, 53, 'glass'],
  [95, 70, 16, 14, 21, 'stone'],
  [-97, 25, 17, 15, 22, 'stone'],
  [-99, 46, 14, 22, 39, 'deco'],
  [-99, 69, 19, 16, 38, 'glass'],
  [-97, -32, 18, 24, 42, 'glass'],
  [-97, -62, 17, 23, 25, 'stone'],
  [-67, -87, 23, 16, 34, 'glass'],
  [-45, -89, 15, 19, 41, 'stone'],
  [-18, -87, 26, 18, 56, 'deco'],
  [10, -86, 19, 15, 34, 'glass'],
  [34, -89, 20, 24, 41, 'brick'],
  [55, -87, 15, 17, 61, 'glass'],
  [77, -85, 19, 13, 38, 'stone'],
  [-68, 87, 18, 17, 19, 'brick'],
  [-41, 88, 17, 18, 24, 'glass'],
  [46, 87, 20, 16, 22, 'stone'],
  [69, 88, 14, 19, 18, 'brick'],
]

const charcoal = '#243043',
  limestone = '#eadbbd',
  rim = '#c7d4ce',
  slate = '#738296'

// One texture and one draw per visible building, including all of its
// fittings. Cut the window grid to the number of bays and floors per wall.
function facade(style: Style) {
  const random = randomSource(258)
  const masonry = style === 'stone' || style === 'deco'
  const brick = style === 'brick'
  const glass = style === 'glass'
  return canvasTexture(512, 1024, (c) => {
    c.fillStyle = masonry ? '#e0cfaa' : glass ? '#456382' : brick ? '#ad5b49' : '#5f6978'
    c.fillRect(0, 0, 512, 1024)
    if (brick) {
      for (let row = 0; row < 160; row++) {
        for (let i = -1; i < 32; i++) {
          c.fillStyle = random() > 0.5 ? '#43264140' : '#ffb15951'
          c.fillRect(i * 16 + 8 * (row % 2), row * 6.4, 15, 5.6)
        }
      }
    }
    for (let row = 0; row < 20; ++row) {
      const top = 1000 - 50 * (row + 1)
      for (let col = 0; col < 12; col++) {
        const x = col * 42,
          lit = random() < 0.075
        const margin = glass ? 1 : brick ? 7 : masonry ? 6 : 2
        const y = top + (glass ? 3 : 8),
          w = 42 - 2 * margin,
          h = glass ? 44 : 33
        c.fillStyle = '#152237'
        c.fillRect(x + margin, y, w, h)
        const bright = Math.sin((col + row * 0.54) * 0.99)
        c.fillStyle = lit
          ? '#ffcb66'
          : glass
            ? bright > 0.38
              ? '#77c8d7'
              : bright > -0.2
                ? '#4387aa'
                : '#2d5276'
            : masonry
              ? '#416483'
              : '#344759'
        c.fillRect(x + margin + 2, y + 3, w - 4, h - 5)
        c.fillStyle = random() > 0.44 ? '#12173356' : '#cdf2fa49'
        c.fillRect(x + margin + 2, y + 3, w - 4, random() * h * 0.6)
        c.fillStyle = '#222841'
        c.fillRect(x + 20, y, 2, h)
        c.fillRect(x + margin, y + (glass ? 31 : 14), w, 2)
        c.fillStyle = brick ? limestone : glass ? '#a4dee9' : '#e3e6d8'
        c.fillRect(x + margin - 1, y + h, w + 2, 2)
        if (masonry) {
          c.fillStyle = '#ad936d'
          c.fillRect(x + 1, top, 2, 50)
          c.fillStyle = '#fcf5d4'
          c.fillRect(x + 3, top, 2, 50)
        }
      }
      if (glass || row % 4 === 0) {
        c.fillStyle = glass ? '#253c57' : '#40374575'
        c.fillRect(0, top, 512, 3)
      }
    }
    // Solid swatch for roof details, crisp edges and the plinth.
    c.fillStyle = '#ffffff'
    c.fillRect(0, 1001, 512, 23)
  })
}

class Block {
  private points: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  private paint = new T.Color()

  private face(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: string, bays = 0, floors = 0) {
    const i = this.points.length / 3
    this.points.push(...a, ...b, ...c, ...d)
    const { r, g, b: blue } = this.paint.set(color)
    for (let j = 0; j < 4; j++) this.colors.push(r, g, blue)
    if (!bays) this.uv.push(0.5, 0.011, 0.5, 0.011, 0.5, 0.011, 0.5, 0.011)
    else {
      const u = (Math.min(12, bays) * 42) / 512,
        y = 24 / 1024,
        v = y + (Math.min(20, floors) * 50) / 1024
      this.uv.push(0, y, u, y, u, v, 0, v)
    }
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  box(x: number, base: number, z: number, w: number, h: number, d: number, color: string, windows = false, cap = 1) {
    const bottom: XYZ[] = [],
      top: XYZ[] = []
    for (const [i, j] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      bottom.push([x + i * w * 0.5, base, z + j * d * 0.5])
      top.push([x + i * w * cap * 0.5, base + h, z + j * d * cap * 0.5])
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(
        bottom[i],
        bottom[j],
        top[j],
        top[i],
        color,
        windows ? Math.max(2, Math.round((i % 2 ? d : w) / 1.8)) : 0,
        Math.max(1, Math.round(h / 2.5)),
      )
    }
    this.face(top[0], top[1], top[2], top[3], windows ? slate : color)
  }

  // Projecting scalloped balconies on the riverfront twins.
  cylinder(y: number, radius: number, h: number, color: string, scallop = false) {
    const n = scallop ? 56 : 24
    const point = (i: number, up: number): XYZ => {
      const a = (TAU * i) / n
      const r = radius - (scallop ? 0.47 * (1 + Math.cos(a * 14)) : 0)
      return [Math.sin(a) * r, up, Math.cos(a) * r]
    }
    for (let i = 0; i < n; i++) {
      this.face(point(i, y), point(i + 1, y), point(i + 1, y + h), point(i, y + h), color)
      this.face(point(i, y + h), point(i + 1, y + h), [0, y + h, 0], [0, y + h, 0], color)
    }
  }

  build([, , w, d, h, style]: Lot) {
    this.box(0, -0.13, 0, w + 0.65, 0.35, d + 0.65, slate)
    if (style === 'marina') {
      this.cylinder(0, 5.65, h, charcoal)
      for (let y = 2; y < h; y += 2) {
        this.cylinder(y, 7.1, 0.42, limestone, true)
        this.cylinder(y + 0.42, 5.69, 1.09, y < 12 ? '#36485a' : '#527e9b')
      }
      this.cylinder(h, 7.15, 0.55, rim, true)
      this.cylinder(h + 0.55, 3.85, 0.5, slate)
      this.cylinder(h + 1, 1.85, 3.9, limestone)
      this.cylinder(h + 4.9, 1.95, 0.28, slate)
      return
    }
    const ledge = style === 'brick' ? '#c67c5f' : style === 'glass' ? '#99d0d7' : limestone
    this.box(0, 0.12, 0, w, 3, d, '#c4dbed', true)
    this.box(0, 3.12, 0, w + 0.52, 0.49, d + 0.52, charcoal)
    this.box(0, 3.61, 0, w, h - 3.61, d, '#ffffff', true)
    this.box(0, h, 0, w + 0.42, 0.35, d + 0.42, ledge)
    this.box(0, h + 0.35, 0, w - 0.58, 0.075, d - 0.58, slate)
    const piers = style === 'deco' ? 4 : 1
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= piers; ++i) {
        this.box((i / piers - 0.5) * (w - 0.33), 0.2, sign * d * 0.5, 0.36, h, 0.39, ledge)
        this.box(sign * w * 0.5, 0.2, (i / piers - 0.5) * (d - 0.33), 0.39, h, 0.36, ledge)
      }
      // Recessed shop doors, striped awnings and high contrast lintels.
      const span = Math.min(w * 0.66, 6.4)
      this.box(0, 0.2, sign * (d * 0.5 + 0.035), span * 0.65, 2.48, 0.2, charcoal)
      for (const side of [-1, 1])
        this.box(side * span * 0.146, 0.35, sign * (d * 0.5 + 0.15), span * 0.261, 1.95, 0.07, '#659db7')
      if (style === 'brick') {
        for (let i = -4; i <= 4; i++)
          this.box((i * span) / 9, 2.67, sign * (d * 0.5 + 0.34), span / 9, 0.44, 0.83, i % 2 ? '#fe4860' : limestone)
      } else this.box(0, 2.7, sign * (d * 0.5 + 0.32), span, 0.27, 0.9, ledge)
    }
    if (style === 'deco') {
      this.box(0, h + 0.35, 0, w * 0.79, 3, d * 0.78, limestone)
      this.box(0, h + 3.35, 0, w * 0.82, 5.2, d * 0.82, '#47a395', false, 0.22)
      this.box(0, h + 8.55, 0, w * 0.2, 0.37, d * 0.2, '#99cfc4')
      this.box(0, h + 8.9, 0, 0.16, 5, 0.16, charcoal)
    } else {
      this.box(-w * 0.18, h + 0.4, -d * 0.19, w * 0.36, 1.66, d * 0.33, rim)
      this.box(-w * 0.18, h + 2.06, -d * 0.19, w * 0.38, 0.17, d * 0.35, charcoal)
      for (let i = 0; i < 3; i++) {
        this.box(w * 0.23, h + 0.4, (i - 1) * 2, 1.6, 1.1, 1.68, limestone)
        this.box(w * 0.23, h + 1.5, (i - 1) * 2, 1.25, 0.08, 1.33, charcoal)
      }
    }
  }

  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingBox()
    return g
  }
}

// Trace from the bike to the actual lens. Orthographic rays stay parallel
// even when the camera leads the rider around a turn. Use a modest margin
// for the front wheel, jump and a little visibility before contact.
export class Downtown extends T.Group {
  private maps = new Map<Style, T.CanvasTexture>()
  private towers = lots.map((lot) => {
    const [x, z, , , , style] = lot
    const block = new Block()
    block.build(lot)
    if (!this.maps.has(style)) this.maps.set(style, facade(style))
    const material = new T.MeshLambertMaterial({ map: this.maps.get(style), vertexColors: true })
    celMaterial(material)
    const mesh = new T.Mesh(block.geometry(), material)
    mesh.position.set(x, 0, z)
    this.add(mesh)
    return { mesh, bounds: mesh.geometry.boundingBox!.clone().translate(mesh.position) }
  })
  private ray = new T.Ray()
  private box = new T.Box3()
  private hit = new T.Vector3()

  update(camera: T.OrthographicCamera | T.PerspectiveCamera, race: Race) {
    const { player, course } = race
    const here = course.frame(player.position, player.side)
    const { origin, direction } = this.ray
    origin.set(here.x, here.y + 1.3 + player.jump, here.z)
    const ortho = camera instanceof T.OrthographicCamera
    if (ortho) camera.getWorldDirection(direction).negate()
    else direction.copy(camera.position).sub(origin).normalize()
    const length = ortho ? Infinity : camera.position.distanceTo(origin)
    for (const { bounds, mesh } of this.towers) {
      // Distance to the sight line in metres makes the fade reversible
      // during a pause, camera cut or photo, without leaving a ghost tower.
      const blocks = (radius: number) => {
        this.box.copy(bounds).expandByScalar(radius)
        return (
          this.box.containsPoint(origin) ||
          (!!this.ray.intersectBox(this.box, this.hit) && this.hit.distanceTo(origin) <= length)
        )
      }
      let opacity = 1
      if (blocks(4.8)) {
        let low = 0,
          high = 1
        for (let i = 0; i < 7; i++) {
          const t = (low + high) * 0.5
          if (blocks(1.8 + 3 * t)) high = t
          else low = t
        }
        opacity = 0.066 + 0.934 * smooth(low)
      }
      const m = mesh.material
      m.opacity = opacity
      if (m.transparent !== opacity < 1) {
        m.transparent = opacity < 1
        m.depthWrite = !m.transparent
        m.needsUpdate = true
      }
    }
  }

  dispose() {
    for (const { mesh } of this.towers) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    for (const map of this.maps.values()) map.dispose()
  }
}
