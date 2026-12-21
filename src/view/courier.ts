import { mix, smooth, TAU } from '../game/math.ts'
import type { FinishPose } from './finish.ts'
import { roster } from '../game/profile.ts'
import { Batch, type XYZ } from './batch.ts'

const black = '#161523',
  leather = '#292631',
  denim = '#36415b',
  chalk = '#fff1cd',
  enamel = '#e7cea4',
  steel = '#b7cbd7'
const sides = [-1, 1]
const brown = '#3b2329',
  brass = '#ffb731',
  cherry = '#e9314a'
const boot = '#994331'
const styles = [
  {
    id: 'trackstand',
    hair: '#2d1e24',
    shirt: '#454052',
    pants: '#2c364c',
    shoes: '#ee3557',
    width: 1,
    sleeve: 0.54,
  },
  {
    id: 'jett',
    hair: '#1f1424',
    shirt: '#292936',
    pants: '#202531',
    shoes: '#b33143',
    width: 0.97,
    sleeve: 0.14,
  },
  {
    id: 'mika',
    hair: '#211921',
    shirt: '#2c2c39',
    pants: '#2b303a',
    shoes: '#242132',
    width: 0.94,
    sleeve: 0.14,
  },
  {
    id: 'bonk',
    hair: '#b44921',
    shirt: '#363435',
    pants: '#84714f',
    shoes: boot,
    width: 1.17,
    sleeve: 0.62,
  },
  {
    id: 'lola',
    hair: '#7134a4',
    shirt: '#362940',
    pants: '#2e263a',
    shoes: '#571453',
    width: 1,
    sleeve: 1,
  },
  {
    id: 'neeko',
    hair: '#181521',
    shirt: '#312c34',
    pants: '#534552',
    shoes: '#8fd72f',
    width: 0.91,
    sleeve: 0.19,
  },
  {
    id: 'kit',
    hair: '#6b3a2e',
    shirt: '#27202e',
    pants: '#221b2e',
    shoes: '#fa568b',
    width: 0.96,
    sleeve: 1,
  },
  {
    id: 'diesel',
    hair: '#fdb64a',
    shirt: '#2948bf',
    pants: '#394258',
    shoes: boot,
    width: 1.11,
    sleeve: 1,
  },
] as const
const mid = (a: XYZ, b: XYZ, t: number): XYZ => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// The brim is a short, upturned piece of canvas with a two-part bolt on it.
function cap(b: Batch, color: string, detail: boolean) {
  b.ball(color, -0.048, 0.222, 0, 0.381, 0.22, 0.359)
  b.ball(black, -0.008, 0.155, 0, 0.356, 0.084, 0.351)
  b.ball(color, -0.006, 0.177, 0, 0.367, 0.095, 0.36)
  b.ball(black, 0.372, 0.223, 0, 0.218, 0.039, 0.301, 0, 0, 0.52)
  b.ball(color, 0.371, 0.244, 0, 0.225, 0.039, 0.308, 0, 0, 0.52)
  if (!detail) return
  b.ball(black, -0.046, 0.444, 0, 0.037, 0.015, 0.037)
  b.ball(leather, -0.065, 0.299, 0, 0.311, 0.148, 0.013)
  for (const z of sides) {
    b.ball(black, -0.131, 0.286, z * 0.336, 0.029, 0.021, 0.019)
    b.ball(chalk, -0.129, 0.286, z * 0.35, 0.013, 0.011, 0.009)
  }
  b.push(0.401, 0.226, 0, 0, 0, 0.55)
  b.box(black, 0.042, 0, 0.024, 0.119, 0.018, 0.039, 0, 0.39)
  b.box(black, -0.035, 0, -0.016, 0.128, 0.018, 0.039, 0, 0.51)
  b.pop()
}

// Printed strokes follow the sloping jaw. A positive height lifts the
// corners. Flipping the strip about X gives a clenched expression.
function mouth(b: Batch, beard: boolean, y: number, width: number, height: number, color = black) {
  const pitch = beard ? 0.14 : 0.265
  const x = (beard ? 0.392 : 0.293) + Math.tan(pitch) * (y + 0.2) + (color === black ? 0 : 0.002)
  const depth = (beard ? 2.35 : 3.65) * width * width * Math.cos(pitch)
  b.part('mouth', color, x, y, 0, depth, Math.abs(height), width, height < 0 ? Math.PI : 0, 0, -pitch)
}

// Give the locks different lengths and phases. At rest they drape over
// the shoulders. On the bike they stream behind the head like the mascot's.
function neekoHair(b: Batch, hair: string, time: number, speed: number) {
  const wind = smooth(speed / 16)
  b.ball(hair, -0.089, 0.211, 0, 0.353, 0.221, 0.299, 0, 0, -0.15)
  b.ball(hair, -0.24, 0.066, 0, 0.231, 0.314, 0.282)
  b.part('lock', hair, -0.16, 0.115, 0, 0.195, 1.32, 0.217, 0, 0, mix(2.46, 1.66, wind))
  for (const sign of sides) {
    for (let i = 0; i < 4; i++) {
      const phase = i * 2.07 + sign
      const wave = 0.034 * Math.sin(3 * time + phase) + wind * 0.079 * Math.sin(6 * time + phase)
      const sweep = mix(2.27 + i * 0.16, 1.58 + i * 0.052, wind) + wave
      const spread = sign * (0.08 + i * 0.063) + wave * 0.47
      const length = 1.31 + 0.19 * Math.cos(phase + sign * 0.8)
      const tint = i === 1 ? '#332a35' : i === 3 ? '#27202b' : hair
      b.part(
        'lock',
        tint,
        -0.085 - i * 0.044,
        0.283 - i * 0.114,
        sign * (0.105 + 0.041 * i),
        0.133 - i * 0.012,
        length,
        0.155 - 0.016 * i,
        0,
        spread,
        sweep,
      )
    }
    b.part('lock', '#2c2330', 0.14, 0.195, sign * 0.163, 0.075, 0.83, 0.104, 0, sign * 0.29, 1.91 - wind * 0.23)
  }
}

export function face(
  b: Batch,
  id: number,
  detail: boolean,
  time: number,
  finish: FinishPose | undefined,
  sprint: boolean,
  shout: number,
  { laugh = 0, speed = 0 } = {},
) {
  const { skin, color } = roster[id]
  const { hair, id: style } = styles[id]
  const glasses = style === 'jett' || style === 'bonk'
  const beard = style === 'bonk'
  const curls = style === 'lola' || style === 'diesel'
  b.part('face', skin, 0, 0, 0, 1, 1, 1)
  const reaction = finish && finish.amount > 0.28 ? finish : undefined
  const celebrate = reaction?.happy
  const y = beard ? -0.238 : -0.202
  if (reaction && (!reaction.angry || reaction.jaw > 0.24)) {
    const open = 0.031 + 0.024 * reaction.amount * reaction.jaw + 0.018 * laugh
    const wide = reaction.tired ? 0.06 : celebrate ? 0.13 : 0.106
    const h = celebrate ? open : -open
    mouth(b, beard, y, wide, h)
    if (celebrate) mouth(b, beard, y + open * 0.42, wide * 0.82, h * 0.22, enamel)
    else if (reaction.angry) mouth(b, beard, y + open * 0.18, wide * 0.68, h * 0.22, enamel)
    mouth(b, beard, y - open * 0.53, wide * 0.48, h * 0.18, '#b94149')
  } else if (sprint || reaction?.angry) {
    mouth(b, beard, y, 0.119, -0.033)
    mouth(b, beard, y - 0.001, 0.096, -0.013, enamel)
  } else {
    const smile = style === 'jett' || style === 'trackstand'
    const open = shout > 0 ? 0.017 + shout * (0.034 + 0.018 * Math.sin(time * 32)) : style === 'neeko' ? 0.022 : 0.01
    mouth(b, beard, y, 0.093, smile ? open : -open)
  }
  if (style === 'trackstand' || style === 'diesel') {
    b.ball('#74452c', 0.231, -0.307, 0, 0.034, 0.038, 0.083)
  }
  for (const sign of sides) {
    if (b.compact) {
      // At race distance one ink stroke reads as the whole eye and brow.
      b.ball(skin, -0.069, -0.051, sign * 0.227, 0.064, 0.09, 0.035)
      if (glasses) b.beam(beard ? steel : black, [0.26, 0.047, sign * 0.17], [-0.084, 0.067, sign * 0.25], 0.029)
      if (style !== 'kit') b.ball(black, 0.264, 0.023, sign * 0.113, 0.031, 0.036, 0.093, -sign * 0.3, -sign * 0.411)
      continue
    }
    b.ball(skin, -0.069, -0.051, sign * 0.227, 0.061, 0.092, 0.033, 0, 0, 0.242)
    b.ball('#843827', -0.069, -0.048, sign * 0.254, 0.027, 0.049, 0.012)
    if (style !== 'kit') {
      b.push(0.249, 0.006, sign * 0.104, 0, -sign * 0.411)
      const lift =
        sign *
        (reaction?.angry
          ? 0.36
          : reaction?.tired
            ? -0.23
            : celebrate
              ? -0.035
              : sprint
                ? 0.252
                : style === 'mika'
                  ? 0.04
                  : style === 'lola'
                    ? 0.248
                    : 0.162)
      const eye = reaction?.tired ? 0.49 + reaction.breath * 0.36 : 1 - 0.97 * laugh
      const tense = sprint || reaction?.angry
      b.ball(black, 0.001, 0, 0, 0.022, 0.01 + 0.014 * eye, 0.079, -lift + sign * laugh * 0.14)
      b.ball(chalk, 0.009, -0.003, 0, 0.02, 0.016 * eye, 0.064, -lift)
      b.ball(black, 0.025, -0.003, -sign * 0.015, 0.008, 0.019 * eye, 0.021)
      b.ball(black, 0.028, tense ? 0.032 : 0.049, 0, 0.028, tense ? 0.025 : 0.016, 0.092, -lift * 1.67)
      if (detail) {
        b.ball(brown, 0.012, -0.039, sign * 0.013, 0.008, 0.005, 0.047, lift)
        if (glasses) {
          const rim = beard ? steel : black
          if (beard) b.part('rim', rim, 0.073, 0, 0, 0.083, 0.074, 0.104, 0, Math.PI / 2)
          else {
            for (const d of sides) {
              b.box(rim, 0.067, 0.059 * d, 0, 0.027, 0.019, 0.189)
              b.box(rim, 0.067, 0, 0.084 * d, 0.023, 0.123, 0.019)
            }
          }
          b.beam(rim, [0.068, 0.029, sign * 0.085], [-0.283, 0.054, sign * 0.054], 0.012)
        }
      }
      b.pop()
    }
    if (!detail) continue
    if (style === 'trackstand' || style === 'jett' || style === 'lola') {
      const size = style === 'jett' ? 0.093 : 0.046
      b.part('rim', brass, -0.063, -0.163, sign * 0.26, size, size * 1.24, 0.141)
    } else if (style === 'mika' || style === 'neeko') {
      b.ball(black, -0.056, -0.095, sign * 0.254, 0.043, 0.043, 0.018)
      b.ball(steel, -0.056, -0.095, sign * 0.27, 0.022, 0.022, 0.009)
    }
    if (style === 'trackstand' || style === 'mika') {
      b.part('ring', steel, 0.351, -0.117, sign * 0.032, 0.026, 0.026, 0.112, 0, -sign * 0.4)
    }
    if (style === 'trackstand' || style === 'neeko' || style === 'diesel')
      for (let j = 0; j < 7; j++) {
        const x = 0.206 - j * 0.029
        b.box(
          brown,
          x,
          -0.182 - (j % 3) * 0.023,
          sign * (0.197 - 0.0019 * (j - 5) ** 2),
          0.006,
          0.033,
          0.012,
          0,
          0,
          0.47,
        )
      }
  }
  if (glasses) b.beam(beard ? steel : black, [0.333, 0.014, -0.067], [0.333, 0.014, 0.067], 0.013)
  if (beard) {
    b.ball('#69291c', 0.12, -0.267, 0, 0.24, 0.246, 0.26)
    for (const sign of sides) {
      b.ball(hair, 0.127, -0.18, sign * 0.173, 0.17, 0.237, 0.095, 0, 0, 0.44)
      b.ball(hair, 0.287, sprint || reaction ? -0.143 : -0.176, sign * 0.085, 0.112, 0.069, 0.136, sign * 0.37)
    }
    for (let i = -3; i < 4; i++) {
      const j = Math.abs(i)
      b.part(
        'rock',
        j % 2 ? hair : '#933419',
        0.229,
        -0.322 + 0.022 * j,
        i * 0.055,
        0.133,
        0.194,
        0.102,
        0.09 * i,
        0,
        0.27,
      )
    }
  }
  if (style === 'jett') {
    b.ball(hair, -0.137, 0.167, 0, 0.363, 0.292, 0.373)
    for (let i = 0; i < 10; i++) {
      const a = (TAU * i) / 10
      const root: XYZ = [-0.061, 0.141 + 0.199 * Math.cos(a), 0.279 * Math.sin(a)]
      const mid: XYZ = [-0.471, 0.233 + 0.251 * Math.cos(a), 0.361 * Math.sin(a)]
      const tip: XYZ = [
        -0.802 - Math.cos(i * 17) * 0.159,
        0.076 + 0.38 * Math.cos(a) + 0.057 * Math.sin(7 * time + i),
        0.497 * Math.sin(a),
      ]
      b.beam(hair, root, mid, 0.088)
      b.beam(i % 3 ? hair : '#402533', mid, tip, 0.077, 'taper')
      if (detail && i % 2 === 0) b.ball(brass, ...mid, 0.042, 0.089, 0.082)
    }
    b.ball(color, -0.048, 0.18, 0, 0.42, 0.114, 0.398, 0, 0, -0.05)
    b.ball(color, -0.364, 0.132, 0.283, 0.112, 0.097, 0.103)
    b.box(color, -0.612, 0.132, 0.373, 0.515, 0.049, 0.113, 0, 0.35, 0.22)
  } else if (style === 'kit') {
    b.ball(black, -0.183, 0.024, 0, 0.389, 0.49, 0.436)
    b.ball('#40334a', -0.104, 0.212, 0, 0.423, 0.347, 0.445)
    b.ball(black, 0.026, 0.287, 0, 0.394, 0.234, 0.426)
    for (const sign of sides) {
      b.ball(leather, -0.022, -0.021, sign * 0.337, 0.287, 0.371, 0.116, -sign * 0.16)
      b.beam(hair, [0.13, -0.137, sign * 0.289], [0.085, -0.514, sign * 0.313], 0.057, 'taper')
    }
    b.ball(color, 0.225, 0.237, 0, 0.184, 0.14, 0.343)
    b.ball(black, 0.388, 0.169, 0, 0.223, 0.036, 0.36, 0, 0, -0.07)
    b.ball(color, 0.388, 0.193, 0, 0.219, 0.028, 0.352, 0, 0, -0.07)
    b.ball(black, 0.244, 0.009, 0, 0.164, 0.148, 0.367)
    b.ball('#ff901a', 0.272, 0.008, 0, 0.149, 0.122, 0.345)
    b.ball('#fff4a5', 0.311, 0.061, 0, 0.099, 0.038, 0.307)
  } else if (style === 'neeko') {
    neekoHair(b, hair, time, speed)
  } else if (curls) {
    const puff = style === 'lola'
    b.ball(hair, -0.124, 0.228, 0, 0.396, 0.252, 0.361)
    const count = detail ? 32 : 14
    for (let j = 0; j < count; j++) {
      const a = j * 2.39996,
        t = j / count
      const radius = Math.sqrt(1 - t * t) * 0.339
      const tone = puff ? (j % 3 ? hair : color) : j % 3 ? hair : '#ffdf82'
      const size = (puff ? 0.158 : 0.129) + 0.03 * Math.sin(j * 72)
      b.part(
        'round',
        tone,
        -0.058 + Math.cos(a) * radius - (puff ? 0.189 * t : 0),
        0.202 + t * (puff ? 0.378 : 0.214),
        Math.sin(a) * radius,
        size,
        size * 1.11,
        size,
        0,
        j * 1.13,
      )
    }
  } else {
    b.ball(hair, -0.146, 0.119, 0, 0.256, 0.269, 0.319)
    for (let j = 0; j < 10; j += b.compact ? 2 : 1) {
      const a = 1.18 + j * 0.416
      b.part(
        'round',
        hair,
        -0.047 + 0.309 * Math.cos(a),
        0.075 + 0.047 * Math.sin(j * 17.32),
        0.29 * Math.sin(a),
        0.084,
        0.132,
        0.097,
        0,
        j,
      )
    }
    if (style === 'mika') {
      b.ball(color, -0.081, 0.259, 0, 0.425, 0.344, 0.368, 0, 0, -0.25)
      b.ball('#0f76a2', -0.039, 0.188, 0, 0.425, 0.14, 0.389, 0, 0, 0.082)
      b.ball(color, -0.044, 0.205, 0, 0.425, 0.139, 0.393, 0, 0, 0.082)
      b.ball(color, -0.321, 0.517, 0, 0.19, 0.132, 0.229)
      b.box(black, 0.209, 0.212, 0.29, 0.13, 0.122, 0.055, 0, 0.61)
    } else cap(b, color, detail)
  }
}

// Local +Y follows the spine. The bag, flapping shirt tail and shoulder
// webbing stay attached during the sprint, on foot and on the podium.
export function jacket(b: Batch, id: number, hip: XYZ, shoulders: XYZ, detail: boolean, time: number, build: number) {
  const { color } = roster[id]
  const { shirt, id: style, width } = styles[id]
  const dx = shoulders[0] - hip[0],
    dy = shoulders[1] - hip[1],
    dz = shoulders[2] - hip[2]
  const length = Math.hypot(dx, dy, dz)
  const tilt = Math.atan2(dy, dx) - Math.PI / 2
  const thick = width * 0.304
  b.push(...hip, Math.atan2(dz, Math.hypot(dx, dy)), 0, tilt)
  b.stretch(build, 1, build)
  b.part('coat', shirt, 0, 0, 0, thick, length, 0.291 * width)
  const sleeveless = style === 'jett' || style === 'mika' || style === 'neeko'
  if (style === 'trackstand') {
    // The open flannel hangs free over a striped tee.
    b.ball(color, 0.104, length * 0.541, 0, 0.226, length * 0.511, 0.269)
    for (let j = 0; j < 4; j++) b.box(black, 0.318, length * (0.264 + j * 0.174), 0, 0.019, 0.069, 0.274)
    for (const sign of sides) {
      b.box(shirt, 0.183, length * 0.564, 0.223 * sign, 0.194, length * 0.95, 0.147, sign * 0.15, sign * 0.22)
      b.box(
        shirt,
        -0.156,
        0.041,
        sign * 0.251,
        0.325,
        0.363,
        0.109,
        sign * 0.25,
        0,
        -0.414 + Math.sin(time * 6) * 0.085,
      )
      b.box(black, 0.234, length * 0.931, 0.188 * sign, 0.114, 0.265, 0.178, -sign * 0.23, sign * 0.42, 0.18)
      if (detail) {
        for (let j = 0; j < 5; j++)
          b.box(black, 0.001, length * (0.157 + j * 0.176), sign * 0.343, 0.418, 0.038, 0.032)
        for (let j = -1; j <= 1; j++)
          b.box(black, j * 0.129, length * 0.545, sign * 0.345, 0.03, length * 0.937, 0.031)
      }
    }
  } else if (style === 'lola' || style === 'diesel') {
    b.part('tube', style === 'diesel' ? color : leather, 0, length + 0.13, 0, 0.29, 0.216, 0.327)
    b.box(steel, thick, length * 0.573, 0, 0.032, length, 0.028)
    for (const sign of sides) {
      b.box(leather, 0.221, length * 0.98, sign * 0.215, 0.131, 0.363, 0.24, sign * 0.51, 0, -0.192)
      b.ball(steel, 0.292, length * 0.917, 0.178 * sign, 0.028)
    }
    if (style === 'diesel') b.part('tube', steel, 0, length * 0.745, 0, thick * 1.04, 0.108, 0.406)
  } else if (style === 'bonk') {
    b.box('#70523e', 0.26, 0.401, 0, 0.124, 0.73, 0.407)
    b.box('#905a38', 0.312, 0.245, 0, 0.062, 0.24, 0.356)
    b.box(black, 0.344, 0.342, 0, 0.051, 0.037, 0.354)
  } else if (sleeveless) {
    b.part('tube', black, 0, length * 0.99, 0, 0.201, 0.217, 0.214)
    b.box(color, 0.29, length * 0.715, 0.116, 0.049, 0.176, 0.209, 0, -0.19)
    b.box(chalk, 0.317, length * 0.691, 0.116, 0.014, 0.054, 0.162, 0, -0.19)
    for (const sign of sides) b.box(shirt, 0.12, length * 0.83, sign * 0.233, 0.236, 0.41, 0.125, sign * 0.408)
  }

  // Tools ride low on the mechanic's belt. The punk has a patched vest
  // instead of a delivery bag. A different silhouette helps at race scale.
  if (style === 'bonk' || style === 'neeko') {
    const mechanic = style === 'bonk'
    b.part('tube', black, 0, 0.087, 0, thick + 0.032, 0.129, width * 0.392)
    if (mechanic) {
      for (const sign of sides) {
        b.box('#9d5435', -0.188, 0.035, sign * 0.369, 0.356, 0.318, 0.169)
        b.box(color, -0.188, 0.101, sign * 0.432, 0.334, 0.124, 0.071)
        b.ball(steel, -0.188, 0.105, sign * 0.472, 0.031)
        b.beam(steel, [-0.218, 0.173, sign * 0.384], [-0.329, 0.504, sign * 0.359], 0.044)
        b.part('rim', steel, -0.335, 0.547, sign * 0.359, 0.064, 0.064, 0.45)
      }
      b.box(color, -thick, length * 0.677, 0, 0.048, 0.318, 0.487, 0.15)
      b.box(black, -thick - 0.027, length * 0.677, 0, 0.048, 0.116, 0.339, 0.15)
    } else {
      b.box(color, -thick, length * 0.638, 0, 0.056, 0.569, 0.421, 0.05)
      b.box(black, -thick - 0.021, length * 0.646, 0, 0.057, 0.442, 0.318, 0.05)
      for (const sign of sides) {
        b.box(color, -thick - 0.066, length * 0.646, 0, 0.029, 0.417, 0.075, sign * 0.51)
        b.box(color, 0.051, length * 0.929, sign * 0.308, 0.375, 0.147, 0.085)
        for (let j = 0; j < 5; j++) b.ball(steel, 0.11 * j - 0.22, 0.083, sign * 0.355, 0.034)
      }
    }
    b.pop()
    return
  }
  if (style !== 'trackstand') {
    // These are stitched into the jacket, so you can read a kit at race distance.
    if (style === 'kit' || style === 'diesel') {
      b.part('tube', color, 0, length * 0.32, 0, thick + 0.01, 0.083, width * 0.362)
      for (const sign of sides) b.box(color, -0.06, length * 0.92, 0.302 * sign, 0.41, 0.14, 0.108)
    } else {
      for (const sign of sides)
        b.box(
          color,
          -thick + 0.012,
          length * 0.62,
          0.105 * sign,
          0.052,
          0.42,
          0.1,
          sign * (sleeveless ? 0.56 : -0.56),
        )
      if (detail) b.ball(chalk, -thick - 0.009, length * 0.845, 0, 0.027, 0.087, 0.087)
    }
    b.pop()
    return
  }

  // Only Trackstand has shown up for a three-lap race packed for a week on the road.
  const size = 1.09
  const bag = '#ffcf14'
  const webbing = black
  for (const sign of sides) {
    const a: XYZ = [-0.39, length - 0.035, 0.251 * sign]
    const c: XYZ = [0.037, length + 0.195, 0.263 * sign]
    const d: XYZ = [0.256, length * 0.913, 0.252 * sign]
    const e: XYZ = [0.322, length * 0.63, 0.193 * sign]
    const f: XYZ = [0.236, 0.234, 0.282 * sign]
    b.beam(webbing, a, c, 0.112, 'box')
    b.beam(webbing, c, d, 0.104, 'box')
    b.beam(webbing, d, e, 0.099, 'box')
    b.beam(webbing, e, f, 0.093, 'box')
    if (detail) {
      b.box(steel, ...mid(d, e, 0.614), 0.131, 0.085, 0.141, 0, 0, 0.182)
      b.box(black, ...mid(d, e, 0.627), 0.135, 0.036, 0.081, 0, 0, 0.182)
    }
  }
  const swing = 0.029 * Math.cos(time * 6 + id)
  b.push(-thick - 0.216, 0.08 + size / 2, 0, swing, 0, 0.08 + swing * 0.5)
  b.box(black, 0, 0, 0, 0.389, size, 0.724)
  b.box(bag, -0.049, 0.018, 0, 0.342, size * 0.955, 0.749)
  b.box(black, -0.223, 0.061, 0, 0.058, size * 0.666, 0.725)
  b.box(bag, -0.232, size * 0.162, 0, 0.071, size * 0.588, 0.759)
  // A strapped bedroll with rolled ends, sticking out past both sides.
  b.box(black, 0, size / 2, 0, 0.4, 0.174, 0.841)
  b.beam('#ee4b28', [-0.12, 0.591, -0.53], [-0.12, 0.591, 0.53], 0.166)
  for (const sign of sides) {
    b.beam(black, [-0.12, 0.591, sign * 0.204], [-0.12, 0.591, sign * 0.292], 0.176)
    if (detail) {
      b.ball('#ff9054', -0.12, 0.591, 0.529 * sign, 0.144, 0.144, 0.025)
      b.ball(brown, -0.12, 0.591, 0.553 * sign, 0.068, 0.068, 0.014)
    }
    b.box(black, -0.275, 0, sign * 0.243, 0.04, size * 0.945, 0.065)
    b.box(steel, -0.293, -size * 0.109, sign * 0.243, 0.041, 0.086, 0.096)
    if (!detail) continue
    b.box(chalk, -0.059, -0.069, 0.384 * sign, 0.19, 0.075, 0.022, 0, 0, -0.33)
    b.box(black, -0.061, 0.147, 0.387 * sign, 0.205, 0.16, 0.026, 0, 0, -0.26)
    b.box(bag, -0.06, 0.146, 0.407 * sign, 0.136, 0.038, 0.018, 0, 0, 0.453)
  }
  if (detail) {
    b.box(chalk, -0.275, size * 0.211, 0, 0.02, 0.148, 0.253, 0.16)
    b.box(black, -0.291, size * 0.212, 0, 0.014, 0.062, 0.177, 0.16)
    b.box(steel, -0.289, -size * 0.319, 0, 0.02, 0.064, 0.681)
  }
  b.pop()
  b.pop()
}

function tattoo(b: Batch, top: XYZ, elbow: XYZ, side: number, color: string) {
  const center = mid(top, elbow, 0.49)
  center[2] += side * 0.088
  b.ball('#152b47', ...center, 0.103, 0.121, 0.041)
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5
    b.ball(
      color,
      center[0] + Math.cos(a) * 0.044,
      center[1] + Math.sin(a) * 0.046,
      center[2] + side * 0.027,
      0.041,
      0.047,
      0.024,
    )
  }
  b.ball('#203751', center[0], center[1], center[2] + 0.044 * side, 0.036)
}

export function sleeve(
  b: Batch,
  id: number,
  sign: number,
  top: XYZ,
  elbow: XYZ,
  hand: XYZ,
  detail: boolean,
  openHand = 0,
) {
  const { shirt, sleeve, width, id: style } = styles[id]
  const { color, skin } = roster[id]
  const radius = 0.118 * width
  const long = sleeve === 1
  const bare = sleeve <= 0.2
  const hem = mid(top, elbow, sleeve)
  b.ball(shirt, ...top, radius * 1.07)
  b.beam(shirt, top, hem, radius * 1.164, 'cloth')
  if (!long) b.beam(skin, hem, elbow, radius * 0.878, 'upperArm')
  b.ball(long ? shirt : skin, ...elbow, radius * (long ? 0.92 : 0.707))
  b.beam(long ? shirt : skin, elbow, hand, radius * (long ? 0.978 : 0.761), long ? 'cloth' : 'forearm')
  if (bare && detail) {
    tattoo(b, top, elbow, sign, style === 'mika' ? '#338396' : cherry)
    for (let k = 0; k < 4; k++) {
      b.beam(
        '#243349',
        mid(elbow, hand, 0.19 + k * 0.119),
        mid(elbow, hand, 0.25 + k * 0.122),
        radius * (0.753 - 0.023 * k),
      )
    }
  }
  if (!bare) {
    const tape = style === 'diesel' ? steel : style === 'trackstand' ? black : color
    b.beam(tape, mid(top, elbow, sleeve * 0.724), mid(top, elbow, sleeve * 0.927), radius * 1.036)
  }
  if (style === 'trackstand' && detail) {
    b.beam(black, mid(top, elbow, 0.184), mid(top, elbow, 0.236), radius * 1.075)
    b.beam(black, [top[0], top[1], top[2] + sign * radius], [hem[0], hem[1], hem[2] + sign * radius * 0.8], 0.026)
  }
  const glove = style === 'kit' ? color : style === 'bonk' ? skin : black
  b.beam(glove, mid(elbow, hand, 0.691), mid(elbow, hand, 0.85), radius * 0.636)
  b.ball(glove, ...hand, 0.101 - 0.021 * openHand, 0.074, 0.09 - 0.018 * openHand)
  const curl = 1 - openHand
  if (curl > 0.01)
    b.ball(
      style === 'kit' ? color : skin,
      hand[0] + 0.064 * curl,
      hand[1] - 0.046 * curl,
      hand[2],
      0.051 * curl,
      0.054 * curl,
      0.076 * curl,
    )
}

export function trousers(
  b: Batch,
  id: number,
  start: XYZ,
  knee: XYZ,
  ankle: XYZ,
  detail: boolean,
  mud: number,
  build: number,
  pitch = 0,
  yaw = 0,
  roll = 0,
) {
  const { skin, color } = roster[id]
  const { pants, shoes, width, id: style } = styles[id]
  const rolled = style === 'trackstand' || style === 'diesel' || style === 'lola'
  const boots = style === 'mika' || style === 'lola' || style === 'bonk' || style === 'diesel'
  const r = 0.15 * width * build
  const hem = rolled ? mid(knee, ankle, 0.337) : mid(start, knee, 0.778)
  b.beam(pants, start, rolled ? knee : hem, r * 1.2, 'cloth')
  if (!rolled) b.beam(skin, hem, knee, r * 0.79, 'taper')
  b.ball(rolled ? pants : skin, ...knee, r * (rolled ? 0.872 : 0.67))
  b.beam(skin, rolled ? hem : knee, ankle, r * 0.764, 'calf')
  if (rolled) {
    b.beam(pants, knee, hem, r * 0.91)
    b.beam(denim, mid(knee, ankle, 0.246), hem, r * 0.988)
  } else b.beam(style === 'bonk' ? '#aa8d59' : denim, mid(start, knee, 0.691), hem, r * 0.964)
  const sock = mud > 0.55 ? '#794737' : style === 'kit' ? black : chalk
  b.beam(sock, mid(knee, ankle, 0.519), ankle, 0.084, 'taper')
  if (detail)
    for (const d of [0.553, 0.658])
      b.beam(style === 'trackstand' ? cherry : color, mid(knee, ankle, d), mid(knee, ankle, d + 0.043), 0.088)
  b.beam(shoes, mid(knee, ankle, boots ? 0.7 : 0.835), ankle, 0.086)
  b.push(...ankle, roll, yaw, pitch)
  b.ball(boots ? black : chalk, 0.079, -0.064, 0, 0.239, 0.031, 0.101)
  b.part('boot', shoes, 0, 0, 0, 1, 1, 1)
  if (detail) {
    if (!boots) b.ball(chalk, 0.249, -0.019, 0, 0.066, 0.041, 0.084)
    for (let i = 0; i < 3; i++)
      b.box(boots ? black : chalk, 0.088 + i * 0.034, 0.096 - i * 0.024, 0, 0.017, 0.012, 0.124)
  }
  b.pop()
}
