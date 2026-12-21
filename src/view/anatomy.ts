import * as T from 'three'
import { TAU } from '../game/math.ts'

// Cross sections go from the lower end of a segment to its upper end.
// Each row gives height, front-to-back radius, width radius, forward offset.
// In the rider's local frame +X is forward, +Y up and +Z to the right.
type Section = [number, number, number, number?]
function contour(sections: Section[], sides = 14, fabric = false, face = false) {
  const vertices: number[] = [],
    indices: number[] = []
  sections.forEach(([y, depth, width, offset = 0], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (TAU * i) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      const fold = fabric ? 0.045 * Math.sin(a * 5 + j * 2.023) + 0.019 * Math.cos(a * 9 + j) : 0
      let x = offset + c * depth * (1 + fold)
      const z = s * width * (1 + fold)
      if (face && c > 0) {
        // Recess the sockets under the brow. A narrow bridge flares at
        // the tip of the nose and a broad plane carries both cheekbones.
        const nose = y >= -0.111 && y <= 0.064 ? Math.min(1, (0.077 - y) / 0.15) * 0.096 : 0
        x += nose * Math.pow(c, 20)
        const plane = Math.min(1, c * 1.7)
        if (y >= -0.02 && y < 0.052) x -= plane * 0.027
        if (y < -0.035 && y > -0.124) x += plane * Math.abs(s) * 0.029
        if (y < -0.114) x += plane * 0.022
      }
      vertices.push(x, y + (fabric ? fold * 0.29 : 0), z)
      const k = j * sides + i,
        n = j * sides + ((i + 1) % sides)
      if (j > 0) indices.push(k - sides, k, n - sides, n - sides, k, n)
    }
  })
  const top = vertices.length / 3 - sides
  for (let i = 1; i < sides - 1; i++) indices.push(0, i, i + 1, top, top + i + 1, top + i)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const body = (build: typeof contour) => ({
  face: build(
    [
      [-0.364, 0.056, 0.076, 0.176],
      [-0.32, 0.14, 0.129, 0.096],
      [-0.269, 0.198, 0.171, 0.046],
      [-0.202, 0.237, 0.188, 0.023],
      [-0.153, 0.257, 0.203, 0.019],
      [-0.123, 0.264, 0.216, 0.012],
      [-0.101, 0.276, 0.227, 0.009],
      [-0.066, 0.274, 0.234, 0.005],
      [-0.034, 0.275, 0.234],
      [-0.006, 0.283, 0.226, -0.006],
      [0.032, 0.293, 0.221, -0.006],
      [0.066, 0.316, 0.231, -0.011],
      [0.12, 0.309, 0.239, -0.023],
      [0.237, 0.241, 0.203, -0.061],
      [0.304, 0.133, 0.144, -0.081],
      [0.342, 0.061, 0.073, -0.099],
    ],
    28,
    false,
    true,
  ),
  // Tapered wave from the hairline to a wispy tip. The same contour
  // survives the half-density silhouette used for distant riders.
  lock: build(
    [
      [0, 0.74, 0.82],
      [0.08, 0.93, 0.97, 0.34],
      [0.16, 1, 1, 0.47],
      [0.26, 0.94, 0.97, 0.17],
      [0.37, 0.87, 0.91, -0.37],
      [0.46, 0.79, 0.82, -0.56],
      [0.55, 0.72, 0.75, -0.31],
      [0.66, 0.62, 0.64, 0.31],
      [0.74, 0.51, 0.54, 0.48],
      [0.82, 0.4, 0.44, 0.31],
      [0.91, 0.27, 0.31, -0.23],
      [0.96, 0.14, 0.19, -0.32],
      [1, 0.025, 0.03, -0.15],
    ],
    8,
  ),
  coat: build(
    [
      [0, 0.85, 1.04],
      [0.08, 0.86, 1.03],
      [0.106, 0.796, 0.942],
      [0.19, 0.876, 1.024],
      [0.24, 0.829, 0.98],
      [0.32, 0.873, 0.97],
      [0.44, 0.844, 0.968],
      [0.65, 1.04, 1.176],
      [0.846, 1.113, 1.33, -0.06],
      [0.937, 1.019, 1.409, -0.056],
      [1.039, 0.801, 1.154, -0.031],
      [1.142, 0.461, 0.543],
    ],
    20,
    true,
  ),
  upperArm: build([
    [-0.5, 0.782, 0.91],
    [-0.369, 1.055, 1.013],
    [-0.214, 1.044, 0.986],
    [0.021, 0.923, 0.83],
    [0.197, 0.979, 0.922],
    [0.399, 0.743, 0.72],
    [0.5, 0.72, 0.665],
  ]),
  forearm: build([
    [-0.5, 0.78, 0.789],
    [-0.373, 1.02, 0.973],
    [-0.227, 0.96, 1],
    [0.133, 0.623, 0.695],
    [0.42, 0.503, 0.622],
    [0.5, 0.549, 0.621],
  ]),
  cloth: build(
    [
      [-0.5, 0.91, 0.936],
      [-0.37, 1, 1],
      [-0.299, 0.956, 1.041],
      [0.004, 0.893, 0.939],
      [0.223, 0.796, 0.842],
      [0.311, 0.921, 0.908],
      [0.375, 0.724, 0.799],
      [0.432, 0.883, 0.833],
      [0.5, 0.755, 0.773],
    ],
    12,
    true,
  ),
  calf: build([
    [-0.5, 0.743, 0.727],
    [-0.36, 0.944, 0.793],
    [-0.205, 1, 0.886],
    [-0.041, 0.847, 0.759],
    [0.288, 0.437, 0.499],
    [0.391, 0.392, 0.401],
    [0.5, 0.472, 0.442],
  ]),
  boot: build(
    [
      [-0.065, 0.21, 0.086, 0.076],
      [-0.027, 0.227, 0.093, 0.094],
      [0.006, 0.219, 0.089, 0.096],
      [0.039, 0.186, 0.085, 0.066],
      [0.076, 0.143, 0.081, 0.023],
      [0.144, 0.102, 0.086, -0.012],
    ],
    12,
  ),
})

// A single strip from corner to corner. Its depth follows the cheeks
// and its height tapers to a point at each end.
function mouthStrip() {
  const strip = new T.PlaneGeometry(2, 2, 12, 1)
  const p = strip.getAttribute('position')
  const normal = strip.getAttribute('normal')
  for (let i = 0; i < p.count; i++) {
    const z = -p.getX(i)
    const t = z * z
    p.setXYZ(i, -t, 0.76 * t + p.getY(i) * (1 - t) * (1 + 0.26 * t), z)
    const nx = 1 / Math.sqrt(1 + 4 * t)
    normal.setXYZ(i, nx, 0, 2 * z * nx)
  }
  return strip
}

export const human = { ...body(contour), mouth: mouthStrip() }
// Sample the same silhouettes at wider intervals when the whole head
// is only a few pixels tall. Preserve both ends of every limb.
export const distant = body((sections, sides = 14, fabric, face) =>
  contour(
    sections.filter((_, i) => i % 2 === 0 || i === sections.length - 1),
    Math.min(9, Math.ceil(sides / 2)),
    fabric,
    face,
  ),
)
