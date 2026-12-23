import * as T from 'three'
import type { Course } from '../game/course.ts'
import { clamp, mix, randomSource, smooth } from '../game/math.ts'
import { canvasTexture, type Batch } from './batch.ts'

// The Sand Ladder overlooks the plank straight. Its seaward face drops
// almost from the tape. Keep props and spectator platforms off this lip.
export function duneEdge(course: Course, s: number, side: number) {
  const hill = course.hill
  if (course.stage !== 3 || !hill || s < hill.start || s > hill.end) return 0
  const p = course.frame(s)
  return smooth((-p.z + 1) / 5) * smooth((-side * Math.cos(p.yaw) - 0.13) / 0.38) * smooth((p.y - 2) / 2)
}

// The road supplies the elevations. Spread the hillside out from each
// shoulder, then carve it back at the *lower* road of every switchback.
// The apron of the track mesh covers the join, including the inside cuts.
export function hillside(course: Course) {
  const step = 1.25
  const samples = Array.from({ length: Math.ceil(course.length / 1.1) }, (_, i) => {
    const s = i * 1.1
    const p = course.frame(s)
    if (course.deckAt(s)) p.y = p.camber = 0
    return p
  })
  const xs = samples.map((p) => p.x),
    zs = samples.map((p) => p.z)
  const x0 = Math.floor(Math.min(...xs)) - 56,
    z0 = Math.floor(Math.min(...zs)) - 56
  const nx = Math.ceil((Math.max(...xs) + 56 - x0) / step)
  const nz = Math.ceil((Math.max(...zs) + 56 - z0) / step)
  const height = new Float32Array(nx * nz)
  const clearance = new Float32Array(nx * nz).fill(Infinity)
  const ceiling = new Float32Array(nx * nz).fill(Infinity)
  // Soft earth fans out into the infield. Rock holds a much steeper cut.
  const [grade, roughness] = [
    [0.39, 0.21],
    [0.69, 0.55],
    [0.45, 0.17],
    [0.33, 0.13],
    [0.61, 0.08],
    [0.59, 0.36],
    [0.32, 0.13],
    [0.63, 0.35],
    [0.41, 0.15],
    [0.22, 0.01],
  ][course.stage]
  for (const p of samples) {
    const dx = -Math.sin(p.yaw),
      dz = Math.cos(p.yaw)
    const radius = Math.ceil((p.width + Math.max(16, p.y / grade + 6)) / step)
    const ix = Math.round((p.x - x0) / step),
      iz = Math.round((p.z - z0) / step)
    for (let j = Math.max(0, iz - radius); j <= Math.min(nz - 1, iz + radius); j++) {
      const z = z0 + j * step - p.z
      for (let i = Math.max(0, ix - radius); i <= Math.min(nx - 1, ix + radius); i++) {
        const x = x0 + i * step - p.x
        const t = j * nx + i
        const distance = Math.sqrt(x * x + z * z) - p.width
        clearance[t] = Math.min(clearance[t], distance)
        const side = clamp(x * dx + z * dz, -p.width, p.width)
        const base = p.y + p.camber * side
        const run = Math.max(0, distance - 2)
        ceiling[t] = Math.min(ceiling[t], base - 1.1 + run * 1.08)
        // The grass continues beneath the tape, rolling over a convex
        // shoulder before it breaks into the valley. The lower road cuts
        // into this slope, leaving an uphill bank and a downhill view.
        const drop = grade * run * smooth((run + 4) / 11)
        height[t] = Math.max(height[t], base - 0.68 - drop)
      }
    }
  }
  // Cut rock shelves and irregular facets into the exposed valley faces.
  // Keep one grid point of clearance around the racing surface.
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const h = height[k]
      if (h === 0) continue
      const shelf = Math.sin(h * 1.85 + Math.sin(j * 0.51)) * 0.46
      const rock = 0.66 * Math.sin(i * 1.3 + j * 0.73) + 0.55 * Math.cos(j * 1.16 - i * 0.52)
      const fold = Math.sin(i * 0.29 + j * 0.13) * Math.cos(j * 0.33 - 0.16 * i)
      height[k] = Math.max(0, Math.min(ceiling[k], h + smooth(h / 2.8) * (shelf + rock + 2.2 * fold) * roughness))
      // Krumpit's east bluff ends at the level silo yard. Preserve the
      // smaller spur south of the yard and the climb's full grassy verge.
      if (course.sandBarn) {
        const x = x0 + i * step,
          z = z0 + j * step
        const bluff = Math.max(0, -x - 20) * 2.1
        height[k] = mix(height[k], Math.min(height[k], bluff), smooth((-z - 25) / 12))
      }
      // Cricket Hill ends at the pavement on the east and the lake on
      // the north. The two edges of the park are level with the road.
      if (course.beach) {
        const x = x0 + i * step,
          z = z0 + j * step
        height[k] *= smooth((75.9 - x) / 5.5) * smooth((z + 34) / 7)
      }
    }
  }
  const at = (x: number, z: number) => {
    const u = (x - x0) / step,
      v = (z - z0) / step
    const i = Math.floor(u),
      j = Math.floor(v)
    if (i < 0 || j < 0 || i + 1 >= nx || j + 1 >= nz) return 0
    const k = j * nx + i
    return mix(mix(height[k], height[k + 1], u - i), mix(height[k + nx], height[k + nx + 1], u - i), v - j)
  }
  return { x0, z0, step, nx, nz, height, at, clearance }
}

export type TerrainMesh = { points: number[]; indices: number[]; colors: number[]; uv: number[] }
// Turf, exposed soil, bedrock, fissures. Colour stays local to each venue.
const rock = [
  ['#a5bd42', '#c7924e', '#814633', '#432534'],
  ['#79973f', '#b99c72', '#796856', '#48394a'],
  ['#c5b05b', '#dc9855', '#a54e39', '#543146'],
  ['#ffdc86', '#edaa54', '#b55d36', '#8e3f26'],
  ['#949947', '#805232', '#54342e', '#2f2530'],
  ['#f7fbff', '#aabee2', '#696d95', '#3e405d'],
  ['#88b849', '#af9c50', '#546632', '#322832'],
  ['#70536a', '#a05445', '#613546', '#281730'],
  ['#7e9445', '#bd824b', '#514736', '#362838'],
  ['#665866', '#976e55', '#4d5364', '#30263b'],
]
export function rockPalette(stage: number) {
  return rock[stage].map((hex) => new T.Color(hex))
}

// Exposed shelves break up the steep faces. Plant short clumps of grass
// in the soil between them. All placement happens once per course.
function outcrop(
  b: Batch,
  stage: number,
  random: () => number,
  x: number,
  y: number,
  z: number,
  slope: number,
  angle: number,
) {
  const snow = stage === 5
  const palette = rock[stage]
  const size = 0.54 + random() * 0.72
  b.push(x, y, z, 0, angle, 0, size)
  if (slope > 0.56 || snow) {
    for (let j = 0; j < 3; j++) {
      const left = (j - 1) * 0.68,
        height = 0.26 + random() * 0.48,
        depth = 0.36 + random() * 0.6
      b.part('rock', palette[1 + (j % 2)], left, -0.14, -0.08, 0.79, height, depth, 0, random() * 0.4, 0.13)
      if (j !== 1 || snow)
        b.part(
          'rock',
          snow ? '#e9f4ff' : palette[0],
          left,
          height * 0.74,
          -0.13,
          0.76,
          height * 0.46,
          0.68 * depth,
          0.15,
          0.08,
          0.18,
        )
    }
  } else {
    const highlight = [
      '#d5cf43',
      '#b9be4b',
      '#f8b346',
      '#ffc861',
      '#cee55d',
      '',
      '#afbe4a',
      '#e98254',
      '#f9aa47',
      '#c39b82',
    ][stage]
    b.part('rock', palette[2], 0, -0.06, 0, 0.57, 0.19, 0.39)
    for (let j = -2; j <= 2; j++) {
      b.part(
        'cone',
        j % 2 ? palette[2] : highlight,
        j * 0.14,
        0.12,
        0,
        0.095,
        0.62 + random() * 0.56,
        0.12,
        -0.39,
        0,
        -j * 0.38,
      )
    }
  }
  b.pop()
}

export function addHills(
  course: Course,
  mesh: TerrainMesh,
  land: ReturnType<typeof hillside>,
  top: number,
  b: Batch,
) {
  const { points, indices, colors, uv } = mesh
  const { x0, z0, step, nx, nz, height } = land
  const first = points.length / 3
  const palette = rockPalette(course.stage)
  const random = randomSource(7765)
  const scatter = randomSource(1906)
  const color = new T.Color()
  // Feather the foot of the low Brabant ridge into the lighter field.
  const meadow = course.grove ? new T.Color('#8d9751') : undefined
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const x = x0 + i * step,
        z = z0 + j * step
      const y = height[k] || -0.24
      const dx = (height[k + 1] - height[k - 1]) / (2 * step) || 0
      const dz = (height[k + nx] - height[k - nx]) / (2 * step) || 0
      const slope = Math.hypot(dx, dz)
      if (y > 0.32 && land.clearance[k] > 4.2 && slope > 0.14 && slope < 1.7 && scatter() < 0.075) {
        outcrop(b, course.stage, scatter, x, y, z, slope, Math.atan2(dx, dz))
      }
      const bare = smooth((slope - 0.4) * 2)
      const sun = smooth(0.42 + dx * 0.57 + dz * 0.25)
      const hollow = smooth(((height[k - 1] + height[k + 1] + height[k - nx] + height[k + nx]) * 0.25 - y) * 1.7 || 0)
      const shade = (0.44 + 0.72 * sun + random() * 0.16) * (1 - hollow * 0.49)
      color
        .copy(palette[0])
        .lerp(palette[1], bare)
        .lerp(palette[2], smooth((slope - 0.7) * 2.4))
        .lerp(palette[3], smooth(slope - 0.9))
      const sky = smooth(y / top)
      color.r *= shade * (0.63 + 0.64 * sky)
      color.g *= shade * (0.76 + 0.44 * sky)
      color.b *= shade * (1.06 - 0.12 * sky)
      if (meadow && y < 1.35) color.lerp(meadow, 1 - smooth(y / 1.35))
      colors.push(color.r, color.g, color.b)
      points.push(x, y, z)
      uv.push(bare, (x - z * 0.48) / 18)
      if (!i || !j || Math.max(height[k], height[k - 1], height[k - nx], height[k - nx - 1]) <= 0) continue
      const a = first + k
      indices.push(a - nx - 1, a - 1, a, a - nx - 1, a, a - nx)
    }
  }
}

// Two ink plates in one texture. The red channel holds chipped stone
// seams and the green channel contains loose pen strokes for turf.
function strata() {
  const random = randomSource(688)
  const map = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 512, 512)
    const stroke = (color: string, w: number, coords: number[]) => {
      c.beginPath()
      for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
      c.strokeStyle = color
      c.lineWidth = w
      c.stroke()
    }
    for (const y of [9, 65, 84, 155, 247, 275, 359, 419]) {
      const seam = [0, y]
      for (let x = 8; x < 508; x += 16 + random() * 33) {
        const v = y + random() * 11 - 5.5
        seam.push(x, v, x + 6, v - 2)
        const cut = x + random() * 23 - 14
        if (random() < 0.42)
          stroke('#28ffff9c', 2 + random() * 3, [x, v, cut, v + 13, cut - 8, v + 21, cut + 4, v + 26 + 25 * random()])
        if (random() < 0.52) {
          for (let k = 0; k < 6; k++)
            stroke('#19ffff68', 1 + random() * 2, [x + k * 4, v, x + k * 4 + random() * 11, v + 5 + random() * 23])
        }
      }
      seam.push(512, y)
      stroke('#39ffff40', 7, seam)
      stroke('#12ffffaa', 2.6, seam)
    }
    c.globalCompositeOperation = 'multiply'
    for (let i = 0; i < 690; i++) {
      const x = random() * 512,
        y = random() * 512
      const length = 2 + random() * 15
      for (let j = 0; j < 4; j++) {
        const u = x + j * 3.5
        stroke('#ff1fff52', 0.8 + random() * 2.8, [u, y, u + 4, y - length * random(), u + 7, y - length])
      }
    }
    for (let i = 0; i < 1900; i++) {
      const x = random() * 512,
        y = random() * 512
      stroke('#251b3240', 0.7 + random() * 4, [x, y, x + random() * 8, y + random() * 3])
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export function bankMaterial() {
  const material = new T.MeshLambertMaterial({ map: strata(), vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 land;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n land=position;')
    // Rock beds follow the water level even around a climbing hairpin.
    // Project the grass vertically, so the two systems meet at the cut.
    shader.fragmentShader =
      'varying vec3 land;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      float stone = texture2D(map,vec2(vMapUv.y, land.y/10.6)).r;
      float grass = texture2D(map,land.xz/14.).g;
      float pigment = mix(grass,stone,vMapUv.x);
      diffuseColor.rgb *= mix(vec3(.08,.09,.15),vec3(1.07),pigment);
    `,
      )
  }
  return material
}
