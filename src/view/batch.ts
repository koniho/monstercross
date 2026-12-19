import * as T from 'three'
import { celMaterial } from './print.ts'
import type { Quality } from './frameBudget.ts'
import { distant, human } from './anatomy.ts'

export type XYZ = [number, number, number]

// Frayed silhouettes for the clumps of leaves along the edge of the fair.
function crown(sides = 13, rows = 10) {
  const mesh = new T.SphereGeometry(1, sides, rows)
  const p = mesh.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const k = 0.97 + 0.173 * Math.sin(x * 16 + y * 28) * Math.cos(19 * z + 7 * y) + 0.127 * Math.sin(41 * x + 16 * z)
    p.setXYZ(i, x * k, y * k, z * k)
  }
  mesh.computeVertexNormals()
  return mesh
}

const geometry = {
  ...human,
  crown: crown(),
  box: new T.BoxGeometry(),
  ball: new T.SphereGeometry(1, 12, 8),
  round: new T.IcosahedronGeometry(1, 1),
  rock: new T.DodecahedronGeometry(1, 0),
  tube: new T.CylinderGeometry(1, 1, 1, 8),
  taper: new T.CylinderGeometry(0.74, 1, 1, 9),
  cone: new T.ConeGeometry(1, 1, 9),
  tire: new T.TorusGeometry(0.49, 0.149, 10, 40),
  rim: new T.TorusGeometry(1, 0.06, 6, 36),
  ring: new T.TorusGeometry(1, 0.023, 4, 36),
  disc: new T.CylinderGeometry(1, 1, 1, 24),
  plane: new T.PlaneGeometry(1, 1),
}
// Keep the same transforms and contact radii on small screens. At race
// distance a round hub and a handlebar bend span only a couple of pixels.
const compactGeometry = {
  ...geometry,
  ...distant,
  crown: crown(7, 5),
  rock: new T.IcosahedronGeometry(1, 0),
  cone: new T.ConeGeometry(1, 1, 6),
  taper: new T.CylinderGeometry(0.74, 1, 1, 6),
  ball: new T.SphereGeometry(1, 6, 4),
  tube: new T.CylinderGeometry(1, 1, 1, 6),
  tire: new T.TorusGeometry(0.49, 0.149, 6, 20),
  rim: new T.TorusGeometry(1, 0.06, 4, 24),
  disc: new T.CylinderGeometry(1, 1, 1, 10),
}
// On Balanced, retain every rider part, the detailed body contours and
// both rims. Reduce subdivisions on round hardware and unseen seams.
const shapes = {
  high: geometry,
  balanced: {
    ...geometry,
    ball: new T.SphereGeometry(1, 8, 5),
    tube: compactGeometry.tube,
    taper: compactGeometry.taper,
    disc: compactGeometry.disc,
    tire: new T.TorusGeometry(0.49, 0.149, 8, 32),
    rim: compactGeometry.rim,
  },
  performance: compactGeometry,
}
export const tyreProfile = geometry.tire.parameters
type Shape = keyof typeof geometry
const shades = new Map<string, T.Color>()
function paint(value: string) {
  if (!shades.has(value)) shades.set(value, new T.Color(value))
  return shades.get(value)!
}

interface Pool {
  shape: Shape
  count: number
  retained: number
  transforms: Float32Array
  colors: Float32Array
  mesh?: T.InstancedMesh
}

const up = new T.Vector3(0, 1, 0)
const temp = new T.Matrix4(),
  position = new T.Vector3(),
  scale = new T.Vector3()
const euler = new T.Euler(),
  rotation = new T.Quaternion()

/** A matrix stack with one draw per shape, even for an entire grandstand. */
export class Batch extends T.Group {
  private readonly stack = [new T.Matrix4()]
  private depth = 0
  private readonly pools = new Map<string, Pool>()
  // Group venue pieces by location so the camera can skip distant patches.
  spatial = false
  private geometry = shapes.high
  get compact() {
    return this.geometry === shapes.performance
  }
  set quality(level: Quality) {
    if (this.geometry === shapes[level]) return
    this.geometry = shapes[level]
    for (const p of this.pools.values()) if (p.mesh) p.mesh.geometry = this.geometry[p.shape]
  }
  readonly material: T.Material
  private readonly shadows: boolean

  // A short run of rails can be in front of a trackside lens. Mark their
  // instances during construction, keeping them in the usual gameplay draws.
  occluder?: number
  private readonly occluders: { mark: number; pool: Pool; offset: number; y: number }[] = []
  showRail(mark: number, visible: boolean) {
    for (const entry of this.occluders) {
      if (entry.mark !== mark) continue
      const { pool, offset } = entry
      // Tape may be flexing when the photographer hides this span.
      if (!visible) entry.y = pool.transforms[offset]
      pool.transforms[offset] = visible ? entry.y : -1000
      const matrix = pool.mesh!.instanceMatrix
      matrix.addUpdateRange(offset, 1)
      matrix.needsUpdate = true
    }
  }

  constructor(shadows = true, material: T.Material = new T.MeshLambertMaterial()) {
    super()
    this.material = material
    if (material instanceof T.MeshLambertMaterial) celMaterial(material)
    this.shadows = shadows
  }

  begin(reuse = false) {
    for (const pool of this.pools.values()) pool.count = reuse ? pool.retained : 0
  }

  fade(opacity: number) {
    this.visible = opacity > 0.006
    if (!this.visible) return
    const m = this.material
    m.opacity = opacity
    const transparent = opacity < 1
    if (m.transparent !== transparent) {
      m.transparent = transparent
      m.depthWrite = !transparent
      m.needsUpdate = true
    }
  }

  // Preserve the first group of instances while rebuilding the rest.
  // Spectators and handups can then share draws at different animation rates.
  retain() {
    for (const pool of this.pools.values()) pool.retained = pool.count
  }

  end() {
    if (this.depth !== 0) throw new Error('Unbalanced scene transform')
    for (const p of this.pools.values()) {
      if (!p.mesh || p.count > p.mesh.instanceMatrix.count) {
        if (p.mesh) {
          this.remove(p.mesh)
          p.mesh.dispose()
        }
        const m = (p.mesh = new T.InstancedMesh(this.geometry[p.shape], this.material, p.transforms.length / 16))
        m.castShadow = m.receiveShadow = this.shadows
        m.frustumCulled = this.spatial
        m.instanceColor = new T.InstancedBufferAttribute(p.colors, 3)
        m.instanceMatrix.setUsage(T.DynamicDrawUsage)
        m.instanceColor.setUsage(T.DynamicDrawUsage)
        this.add(m)
      }
      const mesh = p.mesh
      mesh.count = p.count
      mesh.visible = !!p.count
      mesh.instanceMatrix.array = p.transforms
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.array = p.colors
      mesh.instanceColor!.needsUpdate = true
      if (this.spatial) {
        mesh.computeBoundingSphere()
        // A tyre can stretch tape and posts beyond their resting bounds.
        mesh.boundingSphere!.radius += 2
      }
    }
  }

  dispose() {
    for (const p of this.pools.values()) p.mesh?.dispose()
    this.material.dispose()
    this.clear()
  }

  push(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, size = 1) {
    const current = this.stack[this.depth]
    const next = (this.stack[++this.depth] ??= new T.Matrix4())
    temp.compose(position.set(x, y, z), rotation.setFromEuler(euler.set(rx, ry, rz, 'YZX')), scale.setScalar(size))
    next.multiplyMatrices(current, temp)
  }
  pop() {
    this.depth--
  }
  stretch(x: number, y: number, z: number) {
    this.stack[this.depth].scale(scale.set(x, y, z))
  }

  instances(shape: Shape) {
    return this.pools.get(shape)?.mesh
  }

  // Reserve a world-space part in a static batch. Repositioning it only
  // uploads this instance, even when the pool also holds the entire venue.
  movable(shape: Shape, color: string, origin: XYZ) {
    temp.makeTranslation(...origin)
    const pool = this.addPart(shape, color)
    const offset = (pool.count - 1) * 16
    return (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, pitch: number) => {
      rotation.setFromEuler(euler.set(0, yaw, pitch, 'YZX'))
      temp.compose(position.set(x, y, z), rotation, scale.set(w, h, d)).toArray(pool.transforms, offset)
      if (pool.mesh) {
        const matrix = pool.mesh.instanceMatrix
        matrix.addUpdateRange(offset, 16)
        matrix.needsUpdate = true
      }
    }
  }

  private addPart(shape: Shape, color: string) {
    temp.premultiply(this.stack[this.depth])
    let key: string = shape
    if (this.spatial) {
      const e = temp.elements
      key += ':' + Math.floor(e[12] / 36) + ':' + Math.floor(e[14] / 36)
    }
    let p = this.pools.get(key)
    if (!p) {
      p = { shape, count: 0, retained: 0, transforms: new Float32Array(1024), colors: new Float32Array(192) }
      this.pools.set(key, p)
    }
    if (p.count * 16 === p.transforms.length) {
      const old = p.transforms,
        colors = p.colors
      p.transforms = new Float32Array(old.length * 2)
      p.colors = new Float32Array(colors.length * 2)
      p.transforms.set(old)
      p.colors.set(colors)
    }
    temp.toArray(p.transforms, p.count * 16)
    if (this.occluder !== undefined) {
      const offset = p.count * 16 + 13
      this.occluders.push({ mark: this.occluder, pool: p, offset, y: p.transforms[offset] })
    }
    paint(color).toArray(p.colors, p.count * 3)
    p.count++
    return p
  }
  part(
    shape: Shape,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    if (rx || ry || rz) {
      rotation.setFromEuler(euler.set(rx, ry, rz, 'YZX'))
      temp.compose(position.set(x, y, z), rotation, scale.set(w, h, d))
    } else temp.makeScale(w, h, d).setPosition(x, y, z)
    this.addPart(shape, color)
  }

  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
    this.part('box', color, x, y, z, w, h, d, rx, ry, rz)
  }
  ball(color: string, x: number, y: number, z: number, w: number, h = w, d = w, rx = 0, ry = 0, rz = 0) {
    this.part('ball', color, x, y, z, w, h, d, rx, ry, rz)
  }
  beam(
    color: string,
    from: XYZ,
    to: XYZ,
    radius: number,
    shape: 'box' | 'tube' | 'taper' | 'upperArm' | 'forearm' | 'cloth' | 'calf' = 'tube',
  ) {
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      dz = to[2] - from[2]
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (length < 0.0001) return
    rotation.setFromUnitVectors(up, position.set(dx / length, dy / length, dz / length))
    position.set(from[0] + dx / 2, from[1] + dy / 2, from[2] + dz / 2)
    temp.compose(position, rotation, scale.set(radius, length, radius))
    this.addPart(shape, color)
  }
}

export function canvasTexture(width: number, height: number, draw?: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw?.(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
