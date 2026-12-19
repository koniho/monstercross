import * as T from 'three'
import { TAU } from '../game/math.ts'
import { dark, gold, paper } from '../palette.ts'

// Bake each static model into one coloured triangle mesh when the course
// changes. Only its world transform changes during the podium lift.
export class Model {
  private positions: number[] = []
  private colors: number[] = []
  private normals: number[] = []

  add(shape: T.BufferGeometry, paint: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    if (rx || ry || rz) shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YZX')))
    const { position, normal } = shape.attributes
    const color = new T.Color(paint)
    for (let i = 0; i < (shape.index?.count ?? position.count); i++) {
      const index = shape.index?.getX(i) ?? i
      this.positions.push(position.getX(index) + x, position.getY(index) + y, position.getZ(index) + z)
      this.normals.push(normal.getX(index), normal.getY(index), normal.getZ(index))
      this.colors.push(color.r, color.g, color.b)
    }
    shape.dispose()
  }

  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, tilt = 0) {
    this.add(new T.BoxGeometry(w, h, d), color, x, y, z, 0, yaw, tilt)
  }

  drum(color: string, y: number, radius: number, height: number, bottom = radius, sides = 28) {
    this.add(new T.CylinderGeometry(radius, bottom, height, sides), color, 0, y, 0)
  }

  ring(color: string, y: number, radius: number, tube: number, x = 0, z = 0) {
    this.add(new T.TorusGeometry(radius, tube, 5, 28), color, x, y, z, -Math.PI / 2)
  }

  bolt(x: number, y: number, z: number, radius = 0.066, color = '#c7c2a8') {
    this.add(new T.CylinderGeometry(radius, radius * 1.1, 0.067, 6), color, x, y, z, Math.PI / 2)
  }

  // The three outlines are from the game's MonsterCross Cut typeface.
  // Extrude them with dark edges so the numbers read at phone size.
  place(rank: number, h: number, front: number) {
    const digits = [
      '0,14 28,-3 41,-1 38,79 53,77 51,99 0,101 1,80 15,81 17,27 3,34',
      '3,5 48,-1 66,11 63,43 25,70 23,82 65,76 63,98 0,101 4,58 42,32 43,20 5,26',
      '0,2 52,-1 65,14 60,43 46,49 66,57 63,89 50,102 0,98 4,76 41,82 43,60 14,59 16,40 40,37 42,20 2,24',
    ]
    const size = Math.min(1.27, (h - 0.28) * 0.66)
    const outline = new T.Shape(
      digits[rank].split(' ').map((point) => {
        const [x, y] = point.split(',').map(Number)
        return new T.Vector2(((x - (rank ? 33 : 26)) * size) / 100, ((50 - y) * size) / 100)
      }),
    )
    for (const edge of [true, false]) {
      const mesh = new T.ExtrudeGeometry(outline, {
        depth: edge ? 0.145 : 0.1,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSegments: 1,
        bevelSize: edge ? 0.071 : 0.008,
      })
      this.add(
        mesh,
        edge ? dark : rank ? paper : gold,
        0,
        -h * 0.5 + 0.075,
        front + (edge ? -0.065 : 0.074),
        0,
        0,
        [0.069, -0.042, 0.03][rank],
      )
    }
  }

  // A wedge with a curved outer face, for individual barrel staves,
  // sections of bark, and contrasting inserts in the casino chip edges.
  arc(color: string, profile: [number, number][], angle: number, length: number) {
    const outline = profile.map(([r, y]) => new T.Vector2(r, y))
    this.add(new T.LatheGeometry(outline, Math.max(2, Math.ceil((36 * length) / TAU)), angle, length), color, 0, 0, 0)
  }

  geometry() {
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    mesh.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    mesh.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    return mesh
  }
}
