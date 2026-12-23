import * as T from 'three'
import { randomSource, smooth, TAU } from '../game/math.ts'
import type { TerrainMesh } from './hills.ts'
import type { Spectator } from './venue.ts'
import { canvasTexture, type Batch } from './batch.ts'

// The outer channels wind past the willow roots. Keep the rushes on
// those same banks even where the water doubles back behind the fields.
export function creek(x: number, south: boolean) {
  return south
    ? 55 + 7 * Math.sin(x * 0.078 - 0.7) + 2.4 * Math.sin(x * 0.15 + 1.5)
    : -94 + 10 * Math.sin(x * 0.049 + 1.4) + 2.5 * Math.sin(x * 0.116 + 0.87)
}

// One continuous meadow dips below the animated water at the bogs.
// Place the pools in world space so both race directions see the same banks.
export function polder({ points, colors, indices, uv }: TerrainMesh) {
  const random = randomSource(207)
  const grass = new T.Color('#789145')
  const straw = new T.Color('#c6ab56')
  const rush = new T.Color('#416334')
  const peat = new T.Color('#593829')
  const paint = new T.Color()
  // Fine near the course, coarse beyond the treeline in the mist.
  const axis = (start: number, end: number) => {
    const a = [start - 140, start - 72, start - 32, start - 15, start - 6]
    for (let n = start; n <= end; n += 2) a.push(n)
    return a.concat(end + 6, end + 15, end + 32, end + 72, end + 140)
  }
  const xs = axis(-126, 100)
  const zs = axis(-104, 68)
  for (let j = 0; j < zs.length; ++j) {
    for (let i = 0; i < xs.length; ++i) {
      const x = xs[i] + random() - 0.5
      const z = zs[j] + random() - 0.5
      const u = x + 2.5 * Math.sin(0.23 * z + 0.05 * x)
      const v = z + 1.8 * Math.sin(0.24 * x - 0.08 * z)
      // The peat pits follow the flooded low roads, with smaller inlets
      // and spits of earth breaking up the waterline.
      const shore =
        Math.min(
          Math.abs(z - creek(x, true)) - 3,
          Math.abs(z - creek(x, false)) - 5,
          Math.hypot((u - 89) * 0.78, v + 6) - 8.5,
          Math.hypot(u + 124, (v + 50) * 0.7) - 9.5,
          Math.hypot((u + 6) * 0.49, (v - 7) * 1.24) - 10,
          Math.hypot((u - 26) * 0.64, v - 6) - 8,
          Math.hypot((u + 71) * 0.36, v + 69) - 11.5,
          Math.hypot(u + 51, (v - 9) * 0.5) - 10,
        ) +
        0.45 * Math.sin(x * 0.7 + z * 0.41)
      const bank = smooth(0.5 + shore / 6)
      const dry = smooth(shore / 7)
      const hay = smooth(0.47 * Math.sin(u * 0.071 + v * 0.09) + 0.49 * Math.cos(v * 0.17 - u * 0.053) + 0.15)
      const swath = Math.sin(x * 0.87 + z * 0.49 + Math.sin(z * 0.26))
      const light = 0.91 + random() * 0.15 + 0.12 * hay * swath
      paint
        .copy(grass)
        .lerp(straw, 0.67 * hay)
        .lerp(rush, 1 - dry)
        .lerp(peat, 1 - bank)
      points.push(x, -0.13 + 0.08 * bank, z)
      colors.push(paint.r * light, paint.g * light, paint.b * light)
      uv.push(0, 0)
      if (!i || !j) continue
      const k = points.length / 3 - 1
      indices.push(k - xs.length - 1, k - 1, k, k - xs.length - 1, k, k - xs.length)
    }
  }
}

// Low silhouettes in the harvested strips, visible under the mist from
// the stairs. Keep the farm buildings outside the return bends.
export function farms(b: Batch) {
  for (const [x, z, yaw] of [
    [-99, -20, 0.18],
    [55, -55, -0.21],
  ]) {
    b.push(x, -0.06, z, 0, yaw)
    b.box('#ac573e', 0, 1.67, 0, 13.2, 3.44, 7.2)
    b.box('#603933', 0, 0.28, 0, 13.37, 0.59, 7.36)
    for (let j = 0; j < 7; j++) b.box('#913f2e', 0, 3.54 + j * 0.33, 0, 13.2, 0.36, 6.88 - j * 0.97)
    for (const side of [-1, 1]) {
      b.box('#463c42', 0, 4.53, side * 1.96, 14, 0.37, 4.91, side * 0.591)
      b.box('#e3ccb1', 0, 3.03, side * 3.98, 14, 0.25, 0.21)
      b.box('#f3dfb9', side * 2.01, 1.51, 3.71, 0.22, 3.05, 0.24)
      b.box('#184442', side, 1.42, 3.69, 1.92, 2.83, 0.15)
      for (const dx of [3.3, 5.3]) {
        b.box('#f3dfb9', dx * side, 1.88, 3.66, 1.31, 1.46, 0.17)
        b.box('#1f3040', dx * side, 1.91, 3.76, 1.04, 1.14, 0.11)
      }
    }
    b.box('#282532', 0, 5.93, 0, 14.1, 0.22, 0.3)
    b.box('#803e31', -4.8, 5.53, 0.88, 0.81, 2.51, 0.87)
    b.pop()
  }
  const random = randomSource(83)
  for (const [x, z, n] of [
    [-93, -8, 3],
    [-82, 6, 2],
    [-82, -56, 4],
    [63, 9, 2],
    [60, -28, 3],
    [31, -57, 4],
    [-13, -79, 5],
  ]) {
    for (let i = 0; i < n; i++) {
      b.push(x + 2.4 * i, -0.05, z + random(), 0, random() * 0.9 - 0.45)
      b.part('disc', '#595229', 0, 0.015, 0, 1.14, 0.027, 1.12)
      b.part('tube', '#e6ad4f', 0, 0.82, 0, 0.89, 1.88, 0.89, Math.PI / 2)
      for (const side of [-1, 1]) {
        b.part('tube', '#8d5d2e', 0, 0.82, side * 0.57, 0.912, 0.078, 0.912, Math.PI / 2)
        b.part('tube', '#b97e33', 0, 0.82, side * 0.95, 0.69, 0.04, 0.69, Math.PI / 2)
        b.part('tube', '#ffd96c', 0, 0.82, side * 0.98, 0.49, 0.04, 0.49, Math.PI / 2)
      }
      b.pop()
    }
  }
}

// Print a seamless tile of dark water, broken reflections, duckweed
// and notched lily pads. World-space paint stays put as the lens moves.
export function blackwater() {
  const size = 1536
  const random = randomSource(4693)
  const map = canvasTexture(size, size, (c) => {
    c.fillStyle = '#145268'
    c.fillRect(0, 0, size, size)
    function scatter(count: number, paint: (x: number, z: number) => void) {
      for (let i = 0; i < count; i++) {
        const x = random() * size,
          z = random() * size
        paint(x, z)
      }
    }
    function fleck(x: number, z: number, color: string, w: number, h: number, notch = 0) {
      c.fillStyle = color
      for (const u of [x, x + (x < w ? size : -size)]) {
        if (u + w < 0 || u - w > size) continue
        for (const v of [z, z + (z < h ? size : -size)]) {
          if (v + h < 0 || v - h > size) continue
          c.beginPath()
          c.ellipse(u, v, w, h, 0, notch, notch + TAU - (notch ? 0.55 : 0))
          if (notch) c.lineTo(u, v)
          c.fill()
        }
      }
    }
    scatter(680, (x, z) => {
      const color = random() < 0.53 ? '#0c343c55' : '#67afa63d'
      const width = 32 + random() * 156
      fleck(x, z, color, width, width * 0.34)
      for (let i = 0; i < 9; i++) {
        fleck(
          x + width * (random() - 0.5) * 2,
          z + width * (random() - 0.5),
          color,
          random() * width * 0.65 + 4,
          1 + random() * 5,
        )
      }
    })
    scatter(2880, (x, z) => {
      const w = 2 + random() ** 3 * 47
      const color = random() < 0.61 ? '#102e424a' : random() < 0.92 ? '#8acfd898' : '#effaafca'
      fleck(x, z, color, w, 0.6 + random() * 2.8)
      if (w > 14) fleck(x + w * 0.6, z + 6, color, w * 0.44, 1.1)
    })
    scatter(85, (x, z) => {
      const r = 6 + random() * 46
      for (let i = 0; i < 70; i++) {
        const u = x + (random() - 0.5) * r * 3,
          v = z + (random() - 0.5) * r * 1.24
        const seed = random() * 4 + 0.6
        fleck(u, v, i % 4 ? '#689446a6' : '#d8d558c7', seed, seed * 0.66)
      }
    })
    scatter(28, (x, z) => {
      for (let i = 0; i < 6; i++) {
        const w = 6 + random() * 18
        const u = x + Math.sin(i * 2.4) * i * 16,
          v = z + Math.cos(i * 2.4) * i * 11
        const notch = 0.2 + random() * 5.3
        fleck(u, v + 4, '#112e36', w * 1.09, w * 0.98)
        fleck(u, v - 1, '#aebe45', w, w * 0.88, notch)
        fleck(u + 1, v + 2, i % 2 ? '#61953d' : '#398448', w * 0.93, w * 0.76, notch)
        if (i === 0 && w > 14) {
          for (let p = 0; p < 6; p++)
            fleck(u + Math.cos((p * TAU) / 6) * 6, v + Math.sin((p * TAU) / 6) * 6, '#fa9995', 5, 4.5)
          fleck(u, v, '#fff29b', 5, 4)
        }
      }
    })
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(23, 23)
  return map
}

// Short bands of reflected sky move across the open water. Limit
// highlights to the blue channel so the lilies stay anchored in place.
export function waterLight(material: T.MeshLambertMaterial) {
  const ripple = { value: 0 }
  material.customProgramCacheKey = () => 'water-light'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.eddy = ripple
    shader.fragmentShader =
      'uniform float eddy;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 pool = (vMapUv - 11.5) * (1020. / 23.);
      float crest = pool.y*6.8 + sin(pool.x*.63 + eddy*.65)*.73 + eddy*1.21;
      float caustic = sin(pool.x*1.33 + sin(pool.y*3.1) + eddy*.46);
      float day = smoothstep(.26,.91,caustic) * smoothstep(.76,.97,cos(crest));
      float openWater = smoothstep(.002,.07,diffuseColor.b-diffuseColor.r);
      float fade = 1.-smoothstep(.12,.27,fwidth(pool.y));
      outgoingLight += vec3(.19,.32,.28) * day * openWater * fade;
      #include <opaque_fragment>
    `,
      )
  }
  return ripple
}

// The low forks and hanging leaves let the pollarded willows read from
// above. Exposed buttress roots run into the water under the canopy.
export function willow(b: Batch, x: number, z: number, k: number, snag = false) {
  const random = randomSource(Math.round((x + 94) * 2489 + z * 119))
  const bark = '#3b302a'
  const dim = '#2d5039'
  b.push(x, -0.05, z, 0, random() * TAU, 0, k)
  b.part('disc', '#113d42', 0, -0.027, 0, 2.12, 0.047, 1.65)
  b.part('taper', '#56412b', 0, 1.38, 0, 0.59, 2.81, 0.54, 0, 0, -0.16)
  b.part('rock', bark, 0.27, 2.81, 0, 0.83, 0.57, 0.66)
  for (let i = 0; i < 6; i++) {
    b.push(0, 0, 0, 0, (TAU * i) / 6 + random() * 0.25)
    b.beam(bark, [0, 1.32, 0], [0.86, 0.39, 0.02], 0.25)
    b.beam(bark, [0.83, 0.43, 0.02], [1.62, -0.08, 0.31], 0.137)
    b.part('cone', bark, 1.66, 0.23, -0.18, 0.17, 0.97, 0.16, 0, 0, 0.16)
    const h = 3.57 + random() * 1.17
    const wood = i % 2 ? bark : '#674931'
    b.beam(wood, [0, 2.34, 0], [1.1, h - 0.66, 0], 0.181)
    b.beam(wood, [1.04, h - 0.7, 0], [1.48, h + 0.5, 0.34], 0.104)
    b.beam(bark, [1.12, h - 0.57, 0], [2.18, h - 0.29, -0.56], 0.071)
    if (snag) {
      b.beam(bark, [1.93, h - 0.31, -0.4], [2.15, h + 0.18, -0.26], 0.045)
      if (i % 2) b.part('cone', '#627333', 1.67, h - 0.87, -0.42, 0.13, 1.05, 0.1, Math.PI)
    } else {
      b.part('rock', dim, 1.5, h, 0, 1.62, 1.2, 1.38)
      b.part('rock', i % 2 ? '#829433' : '#639538', 1.39, h + 0.38, 0.16, 1.53, 0.93, 1.39)
      for (let j = 0; j < 5; j++) {
        const fall = 1.24 + random() * 2.24
        const d = 1.92 + random() * 0.67
        b.part(
          'rock',
          j % 2 ? '#718330' : '#456e3d',
          d,
          h + 0.57 - fall / 2,
          j * 0.46 - 1,
          0.43,
          fall * 0.61,
          0.4,
          0,
          0,
          0.14,
        )
        b.part(
          'cone',
          j % 2 ? '#afbc51' : '#8eac49',
          d + 0.24,
          h + 0.73 - fall * 0.44,
          j * 0.46 - 1,
          0.11,
          fall * 0.86,
          0.16,
          Math.PI,
          0,
          0.11,
        )
      }
    }
    b.pop()
  }
  b.pop()
}

// A passing rider startles a frog off its log. Drive the arc with the
// race clock so pausing, scenery redraws and frame rate can't retrigger it.
export function frog(b: Batch, s: number, x: number, z: number, yaw: number): Spectator {
  b.push(x, 0, z, 0, yaw)
  b.part('tube', '#634529', -0.26, 0.11, 0, 0.31, 2.86, 0.32, Math.PI / 2)
  b.beam('#403133', [-0.21, 0.11, 0.88], [-0.69, 0.66, 1.08], 0.13)
  b.part('rock', '#769435', -0.24, 0.37, 0.05, 0.36, 0.1, 1.18)
  b.pop()
  let start = -Infinity
  return {
    s,
    draw(batch, clock, volume, t) {
      if (t < start) start = -Infinity
      if (clock && volume > 0.54 && t - start > 6.4) start = t
      const age = clock ? t - start : Infinity
      batch.push(x, 0, z, 0, yaw)
      if (age < 0.46 || age > 4.5) {
        const u = age < 0.46 ? age / 0.46 : 0
        const rise = age > 4.5 ? Math.min(1, (age - 4.5) * 3) : 1
        const h = 0.58 * (1 - u) + 4.46 * u * (1 - u)
        batch.push(1.47 * u - 0.23, h, 0, 0, 0, (1 - 2 * u) * Math.sin(Math.PI * u), rise)
        batch.part('rock', '#92b531', 0, 0, 0, 0.47, 0.285, 0.32)
        batch.part('rock', '#bed750', 0.27, 0.12, 0, 0.32, 0.207, 0.32)
        for (const side of [-1, 1]) {
          batch.ball('#15192c', 0.37, 0.27, side * 0.185, 0.079)
          batch.part(
            'rock',
            '#537427',
            -0.23 - u * 0.32,
            -0.023,
            side * 0.26,
            0.29 + 0.29 * u,
            0.171,
            0.147,
            0,
            0,
            u * 0.47,
          )
        }
        batch.pop()
      }
      if (age >= 0.46 && age < 1.61) {
        const v = (age - 0.46) / 1.15
        const radius = 0.31 + v * 1.19
        for (let i = 0; i < 8; i++) {
          const a = (TAU * i) / 8
          const y = v < 0.4 ? Math.sin((v * Math.PI) / 0.4) * 0.56 : 0
          batch.box(
            '#ceeaa4',
            1.22 + Math.cos(a) * radius,
            0.01 + y,
            Math.sin(a) * radius,
            0.124 * (1 - v),
            0.034 + y * 0.19,
            0.56 * radius,
            0,
            -a,
          )
        }
      }
      batch.pop()
    },
  }
}
