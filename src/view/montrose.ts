import { tr } from '../i18n/index.ts'
import type * as T from 'three'
import type { Course } from '../game/course.ts'
import { randomSource, TAU } from '../game/math.ts'
import type { Batch } from './batch.ts'
import type { Signs, Spectator } from './venue.ts'

const ink = '#192237',
  blue = '#169fd0',
  cream = '#fff8df',
  red = '#ed2c3e',
  yellow = '#ffd216'

// Ground UVs repeat 33 times across the 1020 m field. The north shore
// stays fixed in world space when the riders race in the other direction.
export function lakeLight(material: T.MeshLambertMaterial) {
  const time = { value: 0 }
  material.customProgramCacheKey = () => 'montrose-shore'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swell = time
    shader.fragmentShader =
      'uniform float swell;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 shore = (vMapUv - 16.5) * (1020. / 33.);
      if (shore.y > 21.) {
        float x = shore.x;
        float fleck = diffuseColor.r + diffuseColor.g - .45;
        float beach = shore.y - 24. - 14.*smoothstep(31.,48.,abs(x + 8.)) + 1.35*sin(.51*x)+2.6*fleck;
        float coast = 44. + 1.6*sin((x+8.)*.095) + .54*sin(x*.75) + .21*sin(x*2.2);
        float water = shore.y - coast;
        float surge = water + sin(.31*x + swell*1.44)*.53 + sin(x*.72+swell*1.1)*.3;
        vec3 dune = vec3(.77,.527,.228) + .47*fleck;
        dune *= 1. - .18*smoothstep(-3.,-1.5,surge);
        diffuseColor.rgb = mix(diffuseColor.rgb, dune, smoothstep(-.4,.2,beach));
        if (surge > 0.) {
          float roll = water*2.4 + swell*2.1 + .41*sin(x*1.3 - swell) + sin(x*.55);
          float streak = sin(.84*x + 1.92*water + swell*.62);
          vec3 lake = mix(vec3(.048,.52,.55),vec3(.025,.18,.315), smoothstep(0.,11.,water));
          lake += .034*step(.38,sin(roll)) + .14*fleck;
          float foam = 1. - smoothstep(.38,.72,surge);
          foam += smoothstep(.83,.96,sin(roll)) * smoothstep(.13,.64,streak) * (.24+.52*exp(-.17*surge));
          diffuseColor.rgb = mix(lake,vec3(.88,.966,.93),min(1.,foam));
        }
      }`,
      )
  }
  return time
}

type Random = () => number

// A stepped, twin-mast tower and the tapering braces distinguish the
// Chicago silhouettes even when the skyline is only a few pixels tall.
function skyline(b: Batch, random: Random) {
  // Blocks on the other side of the park, with alleys and a paved
  // lakefront path between the towers and the slope.
  b.box('#555362', 105, -0.081, 14, 58, 0.078, 102)
  for (let j = 0; j < 5; j++) {
    const z = -27 + j * 15
    b.box('#8a8290', 106, -0.034, z, 59, 0.044, 11.7)
    for (let i = 0; i < 6; i++) {
      b.box('#cbc6b4', 77.08, -0.006, z - 5 + i * 2, 1.26, 0.04, 1.86)
      b.box(cream, 78.1 + i * 0.64, -0.022, z + 6.69, 0.31, 0.047, 1.07)
    }
    for (let i = 0; i < 7; i++) b.box('#ecb042', 85 + i * 6, -0.02, z + 7.42, 2.85, 0.055, 0.1)
  }
  for (let i = 0; i < 12; i++) {
    const z = -34 + i * 6.3
    const x = 78 + (i % 2) * 0.6
    if (z > -9 && z < 23) continue
    b.part('tube', ink, x, 2.2, z, 0.072, 4.48, 0.072)
    b.box(ink, x - 0.46, 4.42, z, 1.08, 0.15, 0.16)
    b.ball(cream, x - 0.96, 4.32, z, 0.26, 0.17, 0.25)
  }
  const block = (x: number, z: number, w: number, h: number, d: number, color: string, glass: string) => {
    b.box(color, x, h / 2 - 0.12, z, w, h, d)
    b.box(ink, x, h - 0.1, z, w + 0.14, 0.24, d + 0.15)
    b.box(glass, x, h + 0.04, z, w - 0.34, 0.085, d - 0.37)
    if (h > 5 && w > 3) {
      b.box('#566273', x + 0.15 * w, h + 0.38, z - 0.15 * d, w * 0.45, 0.74, d * 0.41)
      b.part('tube', ink, x + 0.15 * w, h + 0.8, z - 0.15 * d, w * 0.143, 0.15, w * 0.143)
      b.box(cream, x - 0.27 * w, h + 0.21, z + 0.19 * d, 0.45, 0.37, 1.52)
      for (let i = 0; i < 3; i++) b.box(ink, x + (i - 1) * w * 0.29, h / 2, z + d * 0.5 + 0.08, 0.12, h, 0.1)
    }
    for (let j = 1; j < h - 0.8; j += 1.27) {
      const shade = random() < 0.12 ? '#fed59a' : glass
      b.box(shade, x, j, z + d / 2, w - 0.43, 0.48, 0.08)
      b.box(shade, x - w / 2, j, z, 0.08, 0.48, d - 0.45)
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = 81 + (i % 4) * 7
    const z = -28 + Math.floor(i / 4) * 15 + (i % 4) * 1.16
    if (i === 4 || i === 8 || i === 12) continue
    block(
      x,
      z,
      4 + random() * 2,
      6 + random() * 13,
      4.6,
      i % 2 ? '#576479' : '#6b8896',
      i % 3 ? '#9abdc4' : '#596175',
    )
  }
  b.push(81, 0, 4, 0, -0.31)
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const h = i === 0 && j <= 0 ? 28 : j === -1 || i === 1 ? 22 : j === 0 ? 15 : 10
      block(i * 2.49, j * 2.49, 2.47, h, 2.47, '#182634', '#485468')
    }
  for (const z of [-2.45, 0]) {
    b.part('taper', cream, 0, 30.63, z, 0.156, 5.46, 0.156)
    b.ball(red, 0, 33.36, z, 0.17)
  }
  b.pop()
  b.push(80.2, 0, 22.5, 0, -0.27)
  for (let j = 0; j < 5; j++) {
    const w = 7 - j * 0.6
    block(0, 0, w, 4.3, w, '#20283b', '#537284')
    for (const sign of [-1, 1]) {
      b.beam(ink, [(sign * w) / 2, 0, w / 2], [(-sign * w) / 2, 4.3, w / 2], 0.18, 'box')
      b.beam(ink, [-w / 2, 0, (sign * w) / 2], [-w / 2, 4.3, (-sign * w) / 2], 0.18, 'box')
    }
    b.push(0, 4.25, 0)
  }
  for (const x of [-1.56, 1.56]) {
    b.part('taper', cream, x, 2.12, 0, 0.15, 4.38, 0.15)
    b.ball(red, x, 4.31, 0, 0.15)
  }
  for (let i = 0; i < 6; i++) b.pop()
}

function parkTree(b: Batch, x: number, z: number, size: number, random: Random) {
  b.push(x, -0.1, z, 0, random() * TAU, 0, size)
  b.part('taper', '#514138', 0, 1.98, 0, 0.39, 4.1, 0.39)
  const russet = random() > 0.65
  for (let i = 0; i < 5; i++) {
    b.push(0, 0, 0, 0, i * 2.42)
    const h = 3.72 + i * 0.48
    b.beam('#483637', [0, 1.7 + i * 0.4, 0], [1.43, h, 0], 0.17, 'taper')
    b.beam('#342a32', [1.43, h, 0], [2.66, h + 0.88, -0.35], 0.096, 'taper')
    b.beam('#342a32', [1.43, h, 0], [1.58, h + 1.85, 0.48], 0.098, 'taper')
    if (russet || random() < 0.4)
      b.part('crown', russet ? (i % 2 ? '#b24824' : '#df8126') : '#c29836', 1.24, h + 0.8, 0.18, 1.54, 1.37, 1.49)
    b.pop()
  }
  b.pop()
}

function cityFlag(b: Batch, x: number, y: number, z: number, size: number) {
  b.push(x, y, z, 0, 0, 0, size)
  b.part('tube', ink, -2.69, 1.52, 0, 0.094, 8.21, 0.094)
  b.ball(cream, -2.69, 5.69, 0, 0.17)
  b.push(0, 4.26, 0, -0.87)
  b.box(ink, 0, 0, -0.075, 5.52, 2.97, 0.1)
  b.box(cream, 0, 0, 0, 5.35, 2.81, 0.092)
  for (const y of [-0.89, 0.89]) b.box(blue, 0, y, 0.065, 5.32, 0.46, 0.04)
  for (const x of [-1.82, -0.61, 0.61, 1.82])
    for (let j = 0; j < 3; j++) b.box(red, x, 0, 0.107, 0.235, 1.03, 0.07, 0, 0, (j * Math.PI) / 3)
  b.pop()
  b.pop()
}

// Slatted rescue chair, grab rails, flotation ring and ladder.
function stand(b: Batch, x: number, z: number) {
  b.push(x, 0, z, 0, -0.32)
  for (const d of [-1, 1]) {
    b.beam(cream, [d * 1.28, -0.16, -1], [d * 0.91, 3.72, -0.74], 0.109, 'box')
    b.beam(cream, [d * 1.28, -0.16, 1.58], [d * 0.91, 3.72, 0.84], 0.109, 'box')
    b.beam(red, [d * 0.94, 3.62, -0.89], [d * 0.94, 3.62, 1.05], 0.13, 'box')
    b.beam(cream, [d * 1.1, 0.1, -0.96], [-d * 1.1, 2.74, -0.78], 0.085, 'box')
  }
  for (let j = 0; j < 5; j++) b.box(cream, 0, 0.31 + j * 0.48, 1.51 - j * 0.106, 2.4 - j * 0.1, 0.15, 0.29)
  b.box(red, 0, 2.72, 0, 2.64, 0.24, 2.31)
  for (let j = 0; j < 4; j++) b.box(cream, 0, 3 + j * 0.33, -1 - j * 0.04, 2.32, 0.285, 0.14)
  b.part('tire', red, 1.14, 2.38, 1.08, 1.17, 1.17, 1.17, -0.41)
  for (const d of [-1, 1]) b.box(cream, 1.14 + d * 0.56, 2.38, 1.08, 0.29, 0.27, 0.37)
  b.pop()
}

function wingbeats(trackside: Spectator[], s: number) {
  trackside.push({
    s,
    draw(b, t) {
      for (let i = 0; i < 7; i++) {
        const phase = i * 4.75 + t * 0.18
        b.push(-8 + Math.sin(phase) * 41, 2.2 + i * 0.54, -47 - 4.7 * Math.cos(phase * 2), 0, 0.29 + phase)
        const lift = 0.18 + 0.43 * Math.sin(5.12 * t + i)
        b.part('rock', cream, 0, 0, 0, 0.46, 0.15, 0.15)
        b.part('cone', yellow, 0.49, 0, 0, 0.088, 0.28, 0.086, 0, 0, -1.57)
        for (const side of [-1, 1]) {
          b.beam(cream, [0, 0, 0], [0.03, lift, 0.65 * side], 0.118, 'taper')
          b.beam(ink, [0.03, lift, 0.65 * side], [-0.16, lift * 1.37 - 0.16, 1.14 * side], 0.069, 'taper')
        }
        b.pop()
      }
    },
  })
}

export function montrose(
  b: Batch,
  course: Course,
  offRoad: (x: number, z: number, r: number) => boolean,
  trackside: Spectator[],
  signs: Signs,
) {
  const random = randomSource(644)
  const props: { x: number; z: number; radius: number }[] = []
  const beach = course.beach!
  skyline(b, random)
  for (let i = 0; i < 94; i++) {
    const x = random() * 155 - 76
    const z = random() * 82 - 31
    const size = 0.46 + random() * 0.85
    if (x > 71 || z < -22 || !offRoad(x, z, size * 3.2) || !offRoad(x, z - 4 * size, 3 * size)) continue
    if (z > 34 && Math.abs(x) < 29) continue
    if (x > 30 && z < 33 && x < 71) continue
    parkTree(b, x, z, size, random)
    props.push({ x, z, radius: size * 2.46 })
  }
  for (let i = 0; i < 40; i++) parkTree(b, -82 - random() * 23, random() * 67 - 22, 0.5 + 0.74 * random(), random)
  for (const [x, z] of [
    [-32, -39.5],
    [16, -43.1],
  ]) {
    stand(b, x, z)
    props.push({ x, z, radius: 2.1 })
  }
  // Keep the grass tufts and sand ridges outside both bends, even
  // where the course widens to give the pack room to pass.
  for (let i = 0; i < 105; i++) {
    const s = beach.start + random() * (beach.end - beach.start)
    const lake = i % 3 !== 0
    const side = (lake !== course.reverse ? 1 : -1) * (course.width(s) + 1.35 + random() * (lake ? 1.25 : 2.5))
    const { x, z } = course.frame(s, side)
    if (!offRoad(x, z, 0.85) || props.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius)) continue
    if (i % 4 === 0) {
      b.ball('#c58542', x, -0.21, z, 1.87, 0.51, 0.93)
      b.ball('#f6c776', x - 0.09, -0.18, z - 0.14, 1.68, 0.56, 0.85)
    }
    b.push(x, 0, z, 0, random() * 1.7)
    for (let j = -2; j <= 2; j++)
      b.part(
        'cone',
        j % 2 ? '#b68836' : '#ecd171',
        0.17 * j,
        0.16,
        0,
        0.13,
        0.65 + random() * 0.7,
        0.087,
        0,
        0,
        -0.3 * j,
      )
    b.pop()
  }
  wingbeats(trackside, beach.start)
  // The word boards, stakes and sand threshold reverse as one. Avoid a
  // gantry over the riders at the moment the player makes a line choice.
  for (const end of [false, true]) {
    const s = end ? beach.end : beach.start
    const color = end ? yellow : blue
    for (const side of [-1, 1]) {
      const f = course.frame(s, side * (course.width(s) + (side === (course.reverse ? -1 : 1) ? 0.56 : 1.3)))
      b.part('tube', ink, f.x, 1.27, f.z, 0.15, 2.69, 0.15)
      for (let k = 0; k < 4; k++) b.part('tube', color, f.x, 0.45 + k * 0.58, f.z, 0.168, 0.31, 0.168)
      if (f.z < -33) {
        const x = f.x + (end ? -1 : 1) * (course.reverse ? -1 : 1) * 3.69
        b.ball(color, f.x, 2.65, f.z, 0.21)
        b.box(ink, (x + f.x) * 0.5, 2.2, f.z, 3.8, 0.14, 0.18)
        signs.put(
          end ? tr('REMOUNT') : tr('PEDAL OR RUN'),
          [x, 2.34, f.z + 0.23],
          0,
          7.4,
          1.63,
          ink,
          end ? yellow : cream,
          -0.89,
        )
        props.push({ x, z: f.z, radius: 3.76 })
      }
    }
  }
  const summit = course.frame(course.hill!.crest, -course.lowSide * (course.width(course.hill!.crest) + 2.91))
  // The fabric projects east towards the descending riders. Set its
  // mast further into the bowl so the far tape stays visible on the climb.
  cityFlag(b, summit.x - 3.36, summit.y - 1.76, summit.z, 0.82)
  props.push({ x: summit.x, z: summit.z, radius: 3.1 })
  for (const d of [-1, 1]) {
    cityFlag(b, d * 14.6, 0, 16.9, 0.73)
    props.push({ x: d * 14.6, z: 16.9, radius: 2.4 })
  }
  signs.put('MONTROSE BEACH', [-8, 1.68, -41.7], 0, 11.4, 1.78, ink, cream, -0.87)
  for (const x of [-5.16, 5.16]) b.box(ink, x - 8, 0.76, -41.73, 0.15, 1.86, 0.18)
  props.push({ x: -8, z: -41.7, radius: 5.78 })
  return props
}
