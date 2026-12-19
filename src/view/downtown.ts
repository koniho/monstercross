import * as T from 'three'
import { randomSource, smooth, TAU } from '../game/math.ts'
import { alleyLayout, cityBlocks } from '../game/stages.ts'
import type { Course } from '../game/course.ts'
import type { Race } from '../game/race.ts'
import { canvasTexture, type XYZ } from './batch.ts'
import { celMaterial } from './print.ts'

type Style = 'glass' | 'stone' | 'brick' | 'marina' | 'deco'
type Lot = [x: number, z: number, width: number, depth: number, height: number, style: Style, dock?: number]

// Rectangular parcels leave space for the streets, both riverbanks and
// the ramps. Fill the same lots in both directions of the race.
function blocks() {
  const lots: Lot[] = [
    [151, -25, 14.5, 14.5, 44, 'marina'],
    [133, -25, 14.5, 14.5, 44, 'marina'],
  ]
  const random = randomSource(129)
  const fill = (west: number, north: number, east: number, south: number, low = false, dock = 0) => {
    const columns = Math.max(1, Math.round((east - west) / 21))
    const rows = Math.max(1, Math.round((south - north) / 21))
    const dx = (east - west) / columns,
      dz = (south - north) / rows
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        const x = west + (col + 0.5) * dx,
          z = north + (row + 0.5) * dz
        const style = random()
        const kind = low
          ? style < 0.73
            ? 'brick'
            : 'stone'
          : style < 0.16
            ? 'deco'
            : style < 0.46
              ? 'stone'
              : style < 0.82
                ? 'glass'
                : 'brick'
        const h = low ? 8 + 10 * random() : (kind === 'deco' ? 30 : 16) + 22 * random()
        lots.push([x, z, dx - 1.5, dz - 1.65, h, kind, dock])
      }
  }
  // River North, the market and the park to its west.
  fill(-270, -181, 269, -165)
  fill(-272, -161, -248, -20)
  fill(-210, -137, -174, -58, true)
  fill(-237, -42, -179, -17)
  fill(-162, -43, -8, -17)
  fill(-7, -137, 20, -74)
  fill(36, -137, 92, -88, true)
  fill(108, -137, 166, -120)
  fill(182, -137, 212, -108, true)
  fill(108, -104, 212, -61)
  fill(253, -157, 278, -19)
  fill(180, -44, 244, -17, true)
  fill(5, -54, 91, -20)
  fill(101, -55, 119, -17)
  // South bank and the Loop. The riverside apron gives way to the
  // double-deck avenue, with stations and warehouses further west.
  fill(-274, 18, -248, 196)
  fill(-237, 18, -180, 68)
  fill(-162, 18, -144, 52)
  fill(-126, 58, 105, 70)
  fill(124, 17, 162, 66)
  fill(183, 17, 239, 28, true)
  fill(253, 24, 277, 201)
  fill(-237, 86, -212, 163)
  fill(-171, 86, -121, 163, true)
  fill(-102, 85, -39, 118)
  fill(-99, 137, 62, 158)
  fill(-20, 86, 65, 126)
  fill(74, 86, 143, 112)
  fill(90, 145, 144, 163, true)
  fill(161, 76, 208, 132)
  fill(161, 132, 174, 163, true)
  fill(190, 148, 235, 165, true)
  fill(180, 45, 207, 68)
  fill(-234, 181, -146, 212)
  fill(-130, 180, -60, 198, true)
  fill(-145, 214, -44, 236)
  fill(-42, 190, 39, 212)
  fill(45, 181, 242, 210)
  // Narrow rows of real buildings separate each pair of routes.
  for (const { node: first, offset, halfLane: half } of cityBlocks) {
    const [ax, az] = alleyLayout.nodes[first - 1]
    const [x, z, , width] = alleyLayout.nodes[first]
    const [bx, bz] = alleyLayout.nodes[first + 1]
    const from = width + 1,
      to = offset - half - 1
    const dx = Math.sign(ax - x),
      dz = Math.sign(az - z)
    if (dx)
      fill(
        x + Math.min(from * dx, to * dx),
        Math.min(z, bz) + 7,
        x + Math.max(from * dx, to * dx),
        Math.max(z, bz) - 7,
        true,
      )
    else
      fill(
        Math.min(x, bx) + 7,
        z + Math.min(from * dz, to * dz),
        Math.max(x, bx) - 7,
        z + Math.max(from * dz, to * dz),
        true,
        dz,
      )
  }
  return lots
}
export const lots = blocks()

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

  build([, , w, d, h, style, dock]: Lot) {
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
      if (sign === dock) continue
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

// Oil covers the same ellipse the tyres sample, with a broken, iridescent
// meniscus and flecks of grit. One cutout texture serves the entire city.
function oilSlicks(course: Course) {
  const random = randomSource(198)
  const map = canvasTexture(512, 192, (c) => {
    c.translate(256, 96)
    const pool = (x: number, y: number, w: number, h: number, color: string, noise: number) => {
      c.beginPath()
      for (let i = 0; i < 100; i++) {
        const a = (i * TAU) / 100
        const radius = 1 + noise * (Math.sin(a * 6) + 0.55 * Math.sin(a * 11) + random() - 0.5)
        c.lineTo(x + Math.cos(a) * w * radius, y + Math.sin(a) * h * radius)
      }
      c.closePath()
      c.fillStyle = color
      c.fill()
    }
    pool(0, 0, 223, 79, '#100f23', 0.046)
    pool(2, 0, 213, 75, '#573574', 0.04)
    pool(6, 5, 206, 70, '#151431', 0.04)
    pool(-15, 1, 177, 56, '#0c5a67', 0.06)
    pool(-18, -6, 166, 53, '#42d6c8', 0.05)
    pool(-22, -10, 166, 52, '#13213d', 0.04)
    pool(65, -7, 112, 38, '#bd427c', 0.05)
    pool(53, -1, 117, 35, '#432253', 0.05)
    pool(48, 2, 100, 28, '#110e23', 0.05)
    for (let i = 0; i < 84; i++) {
      const a = random() * TAU,
        r = 0.12 + random()
      const x = 222 * r * Math.cos(a),
        y = 77 * r * Math.sin(a)
      c.fillStyle = r > 0.95 ? '#141125' : i % 3 ? '#0a0e1e' : '#93f2df'
      c.beginPath()
      c.ellipse(x, y, r > 0.95 ? 2 + random() * 4 : 1 + random() * 16, 1.1 + random() * 1.6, -0.14, 0, TAU)
      c.fill()
    }
  })
  const spills = course.cuts.flatMap((cut) => cut.slicks.map((spot) => ({ spot, yaw: cut.yaw })))
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map, alphaTest: 0.45 }),
    spills.length,
  )
  for (const [i, { spot, yaw }] of spills.entries()) {
    const matrix = new T.Matrix4().makeRotationY(-yaw).multiply(new T.Matrix4().makeRotationX(-Math.PI / 2))
    matrix.scale(new T.Vector3((spot.halfLength * 512) / 222, (spot.halfWidth * 192) / 79, 1))
    mesh.setMatrixAt(i, matrix.setPosition(spot.x, 0.015, spot.z))
  }
  return mesh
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
  readonly spills: ReturnType<typeof oilSlicks>
  constructor(course: Course) {
    super()
    this.spills = oilSlicks(course)
    this.add(this.spills)
  }

  private ray = new T.Ray()
  private box = new T.Box3()
  private hit = new T.Vector3()

  update(camera: T.OrthographicCamera | T.PerspectiveCamera, race: Race, street = 1) {
    this.visible = street > 0.006
    if (!this.visible) return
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
        opacity = 0.012 + 0.988 * smooth(low)
      }
      opacity *= street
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
    this.spills.geometry.dispose()
    this.spills.material.map?.dispose()
    this.spills.material.dispose()
    this.spills.dispose()
    for (const { mesh } of this.towers) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    for (const map of this.maps.values()) map.dispose()
  }
}
