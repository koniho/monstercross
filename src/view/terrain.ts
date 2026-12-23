import * as T from 'three'
import { stages } from '../game/stages.ts'
import { Course, surfaces } from '../game/course.ts'
import { clamp, mix, randomSource, smooth, TAU } from '../game/math.ts'
import { Batch, canvasTexture } from './batch.ts'
import { lakeLight } from './montrose.ts'
import { cityPlane, tunnelLight } from './wacker.ts'
import { cityFloor, riverLight } from './alley.ts'
import { blackwater, polder, waterLight } from './wetland.ts'
import { mudPrint } from './mud.ts'
import { addHills, bankMaterial, duneEdge, hillside, rockPalette } from './hills.ts'

type Paint = CanvasRenderingContext2D
function oval(c: Paint, color: string, x: number, y: number, rx: number, ry: number, angle = 0) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, rx, ry, angle, 0, TAU)
  c.fill()
}

function path(c: Paint, color: string, width: number, points: number[]) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let j = 2; j < points.length; j += 2) c.lineTo(points[j], points[j + 1])
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

const grounds = [
  ['#90ba4c', '#3e8935', '#ffd964', '#225836', '#fffc9f'],
  ['#63874b', '#304e35', '#d0b742', '#1f3718', '#e5d481'],
  ['#72a056', '#325539', '#f8b435', '#413b28', '#ffe78b'],
  ['#e3b96e', '#b8894d', '#ffeaa9', '#875431', '#fff3c7'],
  ['#788346', '#404c2f', '#a98c4a', '#39371a', '#d2d78e'],
  ['#bbd6e8', '#8aa6d2', '#ffffff', '#6a86be', '#ffffff'],
  ['#6b9957', '#3c6239', '#e6bb4b', '#32452f', '#ead27a'],
  ['#5e4e64', '#22172e', '#cd9280', '#352638', '#ffca92'],
  ['#809454', '#385543', '#dcad5a', '#2e2830', '#fff0a5'],
  ['#646371', '#272539', '#b19a99', '#3a3746', '#dcdddd'],
]
function grass(stage: number) {
  const [base, deep, light, dark, specks] = grounds[stage]
  const random = randomSource(41)
  const texture = canvasTexture(1024, 1024, (c) => {
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 700; i++) {
      const x = random() * 1024,
        y = random() * 1024
      const color = random() < 0.57 ? deep + '25' : light + '27'
      const size = 12 + random() * 65
      for (let u = -1; u <= 1; ++u)
        for (let v = -1; v <= 1; ++v) {
          oval(c, color, x + u * 1024, y + v * 1024, size, 0.44 * size, 0.32)
        }
    }
    for (let i = 0; i < 26000; ++i) {
      const x = random() * 1024,
        y = random() * 1024
      c.fillStyle = random() < 0.5 ? dark + '36' : specks + '54'
      c.fillRect(x, y, random() * 5 + 0.8, random() * 3 + 0.9)
      if (i % 18 === 0) {
        path(c, dark + '70', 2, [x - 4, y - 5, x, y, x + 4, y - 6])
        path(c, specks + '8c', 2, [x - 4, y - 8, x, y - 3, x + 3, y - 9])
      }
    }
  })
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  // Three times the ground area per axis keeps even a portrait overview
  // on grass, with the same texture size and alignment at the origin.
  texture.repeat.set(33, 33)
  return texture
}

export function lawn(
  stage: number,
  geometry = stage === stages.length ? cityPlane() : new T.PlaneGeometry(1020, 1020),
) {
  const plane = new T.Mesh(
    geometry,
    new T.MeshLambertMaterial({
      map: stage === 4 ? blackwater() : stage === stages.length ? cityFloor() : grass(stage),
    }),
  )
  const ripple =
    stage === 4
      ? waterLight(plane.material)
      : stage === 6
        ? lakeLight(plane.material)
        : stage === stages.length
          ? riverLight(plane.material)
          : undefined
  plane.rotation.x = -Math.PI / 2
  plane.position.y = -0.09
  plane.receiveShadow = true
  return Object.assign(plane, { ripple })
}

const atlasWidth = 384,
  atlasLength = 8192

// Lengthwise maple strips, stayer's line, sprinter's lane and blue apron.
// The apron always follows the lower, inside edge of the wooden turn.
function velodrome(c: Paint, start: number, end: number, grade: number) {
  const random = randomSource(715)
  const w = atlasWidth
  c.save()
  if (grade > 0) {
    c.translate(w, 0)
    c.scale(-1, 1)
  }
  c.beginPath()
  c.rect(0, start, w, end - start)
  c.clip()
  for (let x = 0; x < w; x += 12) {
    c.fillStyle = '#663532'
    c.fillRect(x, start, 12, end - start)
    for (let y = start - random() * 85; y < end; y += 90) {
      c.fillStyle = ['#f3bb76', '#ce8c4d', '#f0ae65', '#e09e58'][Math.floor(4 * random())]
      c.fillRect(x + 1, y, 11, 88.5)
      c.fillStyle = '#85453270'
      for (let i = 0; i < 7; i++) c.fillRect(x + 1 + random() * 10, y + random() * 56, 1, 8 + random() * 23)
    }
  }
  c.fillStyle = '#0bccddcc'
  c.fillRect(w * 0.88, start, w * 0.12, end - start)
  for (const [x, color] of [
    [0.36, '#073b91'],
    [0.68, '#f42235'],
    [0.84, '#24142b'],
  ] as const) {
    c.fillStyle = color
    c.fillRect(w * x, start, 6, end - start)
  }
  c.restore()
}

function* paintRoad(c: Paint, course: Course) {
  const random = randomSource(237)
  const W = atlasWidth,
    H = atlasLength
  const yAt = (s: number) => (H * s) / course.length
  const xAt = (s: number, side: number) => W * (0.5 + side / (2 * course.width(s)))
  // Draw each edge from metres, not a fixed number of texture pixels.
  // The tread and the handling zone stay together as the road narrows.
  const ribbon = (start: number, end: number, at: (s: number) => number, width: number, color: string) => {
    const n = Math.max(1, Math.ceil((end - start) * 6))
    c.beginPath()
    for (const side of [-1, 1]) {
      for (let i = 0; i <= n; i++) {
        const s = start + ((end - start) * (side < 0 ? i : n - i)) / n
        c.lineTo(xAt(s, at(s) + width * 0.5 * side), yAt(s))
      }
    }
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  const grit = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x - w * 0.5, y)
    c.lineTo(x + w * 0.42, y - h)
    c.lineTo(x + w * 0.5, y + h)
    c.fill()
  }
  c.fillStyle = surfaces.dirt.color
  c.fillRect(0, 0, W, H)
  // Keep the same seeded artwork when drawing the atlas over several
  // frames. Thousands of tiny marks dominate the CPU cost of a new venue.
  let grains = 0
  for (let i = 0; i < course.segments.length; ++i) {
    const segment = course.segments[i],
      field = segment.surface
    const a = yAt(segment.start),
      b = yAt(course.segments[i + 1]?.start ?? course.length)
    const paved = field === 'asphalt' || ((course.beach || course.vegas || course.alley) && field === 'cobbles')
    const base = paved
      ? course.alley
        ? '#465571'
        : '#535b66'
      : course.alley && field === 'dirt'
        ? '#dcc093'
        : field === 'ice'
          ? '#4cb6df'
          : surfaces[field].color
    c.fillStyle = base
    c.fillRect(0, a, W, b - a + 2)
    if (field === 'wood') {
      const bank = course.deckAt(segment.start + 0.1)?.bank
      if (bank) {
        velodrome(c, a, b, bank)
        continue
      }
      for (let y = a; y < b; y += 14) {
        c.fillStyle = random() > 0.5 ? '#e4aa68' : '#cb894e'
        c.fillRect(0, y, W, 14)
        c.fillStyle = '#75412c'
        c.fillRect(0, y, W, 2)
        c.fillStyle = '#ffe199'
        c.fillRect(0, y + 2, W, 1.2)
        for (let j = 0; j < 15; ++j) {
          c.fillStyle = '#73372740'
          c.fillRect(random() * W, y + 3 + random() * 11, random() * 50, 1)
        }
        c.fillStyle = '#533730'
        for (const x of [15, 32, W - 32, W - 15]) c.fillRect(x, y + 5, 3.5, 3.5)
      }
      continue
    }
    for (let j = 0; j < 150 && i > 0; j++) {
      oval(c, base, random() * W, a + random() * 10 - 6, random() * 21, random() * 30)
    }
    for (let j = 0; j < (b - a) * 0.55; ++j) {
      const x = random() * W,
        y = a + random() * (b - a)
      const color =
        course.alley && paved
          ? random() > 0.5
            ? '#abceec0b'
            : '#1319320e'
          : random() > 0.45
            ? '#ffe7a919'
            : '#622a2712'
      oval(c, color, x, y, 6 + random() * 26, 12 + random() * 62, random() * 0.42 - 0.21)
    }
    if (paved && course.vegas) {
      // The gold kerbs follow the same smooth tarmac the wheels feel.
      const start = segment.start,
        end = course.segments[i + 1]?.start ?? course.length
      const strip = (s: number) => course.stripLine(s)
      for (let y = a, j = 0; y < b; y += 11, j++) {
        for (let x = -(j % 2) * 15; x < W; x += 30) {
          c.fillStyle = ['#957787', '#836c7c', '#a17d77', '#867386'][Math.floor(random() * 4)]
          c.fillRect(x, y, 28, 9.75)
          c.fillStyle = '#ffdcc947'
          c.fillRect(x, y, 28, 1)
        }
      }
      ribbon(start, end, strip, 2.74, '#3b3542')
      ribbon(start, end, strip, 2.42, '#565e73')
      for (const sign of [-1, 1]) {
        const edge = (s: number) => strip(s) + sign * 1.18
        ribbon(start, end, edge, 0.17, '#ffbf31')
        ribbon(start, end, (s) => strip(s) + sign * 0.4, 0.22, '#3431444f')
        for (let s = start + 0.5; s < end; s += 1.44) {
          c.fillStyle = '#fff6ac'
          c.fillRect(xAt(s, edge(s)) - 3.5, yAt(s), 7, 5)
        }
      }
    } else if (paved) {
      // Double centre lines and a broken edge stripe on the park drives.
      for (const sign of [-1, 1]) {
        c.fillStyle = '#ffcf55'
        c.fillRect(W / 2 + sign * 6 - 2, a, 4, b - a)
        c.fillStyle = '#efe6ca'
        const interval = course.alley ? 13 : 37
        for (let y = a; y < b; y += interval)
          c.fillRect(sign < 0 ? 13 : W - 18, y, 5, Math.min(interval * 0.73, b - y))
      }
      if (course.alley) {
        // Patch seams and cast-iron drains along the two gutters.
        for (let y = a + 33; y < b; y += 106) {
          const x = random() > 0.5 ? 22 : W - 53
          c.fillStyle = '#252834'
          c.fillRect(x, y, 30, 5)
          c.fillStyle = '#8b9396'
          for (let i = 0; i < 6; i++) c.fillRect(x + i * 5 + 1, y + 1, 2, 3)
        }
      }
    } else if (field === 'cobbles') {
      for (let y = a, j = 0; y < b; y += 13, j++) {
        for (let x = -(j % 2) * 13; x < W; x += 26) {
          c.fillStyle = '#624e4d'
          c.fillRect(x, y, 26, 13)
          c.fillStyle = ['#b39986', '#c2a68c', '#cea782', '#a18a7a'][Math.floor(random() * 4)]
          c.fillRect(x + 1, y + 1, 24.5, 11.5)
          c.fillStyle = '#ffdaa7aa'
          c.fillRect(x + 2, y + 1, 22, 1.8)
        }
      }
    }
    if (field === 'ice' || field === 'snow') {
      const icy = field === 'ice'
      for (let j = 0; j < b - a; j += 3) {
        const x = random() * W,
          y = a + random() * (b - a)
        const r = random() * 42
        path(c, icy ? '#f1fffdbb' : '#93b4d84d', 1 + random() * 4, [x - r, y + r * 0.4, x + r, y - r * 0.4])
        if (icy && j % 21 === 0) {
          const crack = [x - 39, y - 58, x - 10, y - 24, x - 16, y - 13, x + 19, y + 6, x + 30, y + 27]
          path(c, '#4781b781', 3.5, crack)
          path(
            c,
            '#eeffffb8',
            2,
            crack.map((u) => u + 2),
          )
        }
      }
    }
    if (field === 'mud' || field === 'water') {
      for (let j = 0; j < (b - a) * 0.076; ++j) {
        const x = random() * W,
          y = a + random() * (b - a),
          r = 8 + random() * 36
        oval(c, field === 'mud' ? '#542f31' : '#247795', x, y, r, r * 0.82)
        oval(c, field === 'mud' ? '#93574a' : '#58c5ca', x + 1, y + 4, r * 0.96, r * 0.78)
        oval(c, '#fff5cbad', x - r * 0.15, y + r * 0.5, r * 0.52, 1.8, -0.02)
        oval(c, '#fff5cb99', x + r * 0.12, y + r * 0.5 + 5, r * 0.22, 1.3)
      }
    }
    if (field === 'sand') {
      const ripples = course.beach ? 16 * (course.beach.end - course.beach.start) : 500
      for (let j = 0; j < ripples; ++j) {
        const x = random() * W,
          y = a + random() * (b - a)
        path(c, '#ac663c62', 1.9, [x, y, x + 14, y + 3, x + 39, y - 4])
        path(c, '#fff0abbd', 2.5, [x, y + 2, x + 14, y + 5, x + 39, y - 2])
      }
    }
    if (field === 'ice') {
      const start = segment.start
      const end = course.segments[i + 1]?.start ?? course.length
      const at = (s: number) => course.snowLine(s)
      // Keep the inner pair of ruts on firm snow and the outer pair on the slippery edges.
      ribbon(start, end, at, 2.86, '#cce8fa7f')
      ribbon(start, end, at, 2.28, '#effaff')
      for (const side of [-1, 1]) {
        const lip = (s: number) => at(s) + side * (1.1 + 0.08 * Math.sin(s * 2.3 + side))
        ribbon(start, end, lip, 0.19, '#ffffff')
        for (const offset of [0.27, 0.76]) {
          const rut = (s: number) => at(s) + side * (offset + 0.08 * Math.sin(s * 0.9 + offset * 5))
          ribbon(start, end, rut, 0.16, '#8bb6d5')
          ribbon(start, end, (s) => rut(s) + 0.072, 0.064, '#ffffff')
        }
        for (let s = start; s < end; s += 0.084) {
          const x = xAt(s, lip(s) + (random() - 0.5) * 0.73)
          grit(x, yAt(s), 7 + random() * 19, 1 + random() * 4, '#e0f4ffdf')
        }
      }
    }
    for (let j = 0; j < (b - a) * 8; ++j) {
      if (++grains % 4096 === 0) yield
      const x = random() * W,
        y = a + random() * (b - a)
      const size = random() ** 4 * 4.9 + 0.4
      grit(x, y, size, size * 0.47, j % 2 ? '#ffefb554' : '#63311d57')
      if (size > 4.7) grit(x, y - 1, size * 0.78, size * 0.34, '#ffefa774')
    }
  }
  if (course.beach) {
    // The plywood curb ramps sit at the exact road seams on both sides
    // of the grid. The first one in the direction of travel narrows uphill.
    for (const seam of [course.segments[1].start, course.segments.at(-1)!.start]) {
      const y = yAt(seam)
      const half = yAt(1.4)
      c.fillStyle = '#332b29'
      c.fillRect(0, y - half, W, 2 * half)
      for (let j = 0; j < 14; j++) {
        c.fillStyle = j % 2 ? '#c28c4d' : '#dfae68'
        c.fillRect((j * W) / 14 + 1, y - half + 3, W / 14 - 2, 2 * half - 6)
        for (const d of [-1, 1]) {
          c.fillStyle = '#3c3a3c'
          c.fillRect(((j + 0.5) * W) / 14, y + d * (half - 9), 3, 3)
        }
      }
      for (const x of [0, W - 20]) {
        c.fillStyle = '#221e2c'
        c.fillRect(x, y - half, 20, half * 2)
        for (let k = -1; k <= 1; k++) path(c, '#ffd21a', 7, [x, y + 12 * k - 4, x + 20, y + 12 * k + 4])
      }
    }

    const { end } = course.beach
    // Remove the ragged grass spill at the exit, right up to the stripe.
    c.fillStyle = surfaces.sand.color
    c.fillRect(0, yAt(end) - 36, W, 36)
    // Keep the exit threshold visible as tyres pack the sand.
    const y = yAt(end)
    c.fillStyle = '#282532'
    c.fillRect(0, y - 5, W, 22)
    c.fillStyle = '#ffd016'
    c.fillRect(0, y - 2, W, 15)
    for (let x = 0; x < W; x += 32) path(c, '#342532', 8, [x, y - 1, x + 9, y + 12])
  }
  for (const deck of course.flyovers) {
    if (deck.bank) continue
    // A transverse black seam and two thin highlights mark the launch
    // lip. The yellow stair treads are reserved for timing the remount.
    const y = yAt(deck.lip)
    c.fillStyle = '#251925'
    c.fillRect(0, y - 5, W, 10)
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i % 2 ? '#fff1c5' : '#ed4933'
      c.fillRect((i * W) / 14 + 1, y - 3, W / 14 - 2, 6)
    }
    const divide = () => 0
    ribbon(deck.foot - 2, deck.crest, divide, 0.25, '#402635')
    for (let s = deck.foot - 1.9; s < deck.crest - 0.6; s += 1.32) ribbon(s, s + 0.71, divide, 0.14, '#fff4bc')
  }
  for (const bend of course.bends) {
    const turn = Math.sign(course.curvature(bend))
    const apex = (s: number) => turn * (course.width(s) - 0.57)
    ribbon(bend - 8, bend + 8, apex, 0.86, '#341b29')
    for (let i = -6; i < 6; i++) {
      const s = bend + i * 1.31
      ribbon(s, s + 1.28, apex, 0.68, i % 2 ? '#f8f2db' : '#ec4626')
    }
  }
  for (const traverse of course.traverses) {
    c.save()
    if (traverse.grade < 0) {
      c.translate(W, 0)
      c.scale(-1, 1)
    }
    // Read the bank from the surface itself. Wheel tracks wear through the
    // sunlit turf at the crown. Water cuts across it and pools at the foot.
    const rand = randomSource(119)
    const edgeX = W * (0.5 + traverse.gutter * 0.5)
    const a = yAt(traverse.start),
      b = yAt(traverse.end)
    const wash = c.createLinearGradient(0, 0, W, 0)
    wash.addColorStop(0, '#ffd35ba6')
    wash.addColorStop(0.28, '#fff7b94b')
    wash.addColorStop(0.51, '#57784c59')
    wash.addColorStop(0.77, '#152d26b8')
    wash.addColorStop(1, '#221225ce')
    c.fillStyle = wash
    for (let y = Math.floor(a); y < b; y++) {
      c.globalAlpha = smooth(Math.abs(course.camber((y * course.length) / H)) / Math.abs(traverse.grade))
      c.fillRect(0, y, W, 1)
    }
    const crown = (y: number) => 96 + 8 * Math.cos(y / 51) + 4 * Math.sin(y / 23)
    for (let y = a; y < b; y += 1.5) {
      const s = (y * course.length) / H
      c.globalAlpha = clamp(Math.abs(course.camber(s)) * 4, 0, 1)
      const high = crown(y)
      oval(c, '#d9bb66ad', high, y, 37 + rand() * 23, 3.7)
      for (let k = 0; k < 8; k++) {
        const x = high + (rand() - 0.5) * 119
        grit(x, y, 2 + rand() * 8, 1 + rand() * 5, k % 2 ? '#59392785' : '#ffe398a6')
      }
      for (const track of [-18, 19]) {
        oval(c, '#5c4626a1', high + track + rand() * 6, y, rand() * 6 + 2, 4)
        oval(c, '#fff4aba1', high + track - 5, y, 2.5, 3.4)
      }
      if (course.surface(s, course.width(s) * Math.sign(traverse.grade)) !== 'mud') continue
      const edge = edgeX + (rand() - 0.5) * 20
      c.fillStyle = '#63352a'
      c.fillRect(edge, y, W - edge, 3)
      for (let k = 0; k < 6; k++) {
        const x = edge + rand() * (W - edge)
        oval(c, k % 2 ? '#241827a8' : '#bf784488', x, y, 4 + rand() * 12, 2 + rand() * 6)
      }
      if (rand() < 0.28) {
        const x = 146 + rand() * 92,
          dy = (rand() - 0.5) * 22
        path(c, '#353421ac', 2 + rand() * 6, [x, y, x + 25, y + dy, 244, y + 2 * dy, edge + 16, y + dy + 8])
        path(c, '#d7c67c82', 2, [x, y + 2, x + 25, y + dy + 2, 244, y + 2 * dy + 3])
      }
      if (rand() < 0.15) {
        const x = W - 22 - rand() * 30
        oval(c, '#281e2d', x, y, 21, 13)
        oval(c, '#726a58', x, y, 19, 10)
        path(c, '#f8e3b6a9', 2, [x - 9, y + 5, x - 10, y, x - 7, y - 5])
      }
    }
    c.restore()
  }
  if (course.sandBarn) {
    // Light through the barn doors and high windows stays on the sand even
    // when the camera hides the roof. Tyre tracks are drawn over this layer.
    const a = yAt(course.sandBarn.start),
      b = yAt(course.sandBarn.end)
    const shade = c.createLinearGradient(0, a, 0, b)
    shade.addColorStop(0, '#38213a00')
    shade.addColorStop(0.14, '#38213a53')
    shade.addColorStop(0.86, '#38213a53')
    shade.addColorStop(1, '#38213a00')
    c.fillStyle = shade
    c.fillRect(0, a, W, b - a)
    for (let i = 1; i < 5; i++) {
      const y = a + (i * (b - a)) / 5
      const x = course.reverse ? W : 0
      path(c, '#fff4ae4c', 17, [x, y, W - x, y - 14])
      path(c, '#fff8cd51', 2, [x, y + 7, W - x, y - 7])
    }
  }
  // The boost is a ribbed brass mat, with its timing strip at the centre.
  for (const at of course.launches) {
    const side = course.launchLine(at)
    const lane = () => side
    ribbon(at - 2.47, at + 2.47, lane, 3.12, '#271a28')
    ribbon(at - 2.32, at + 2.32, lane, 2.86, '#ef7a12')
    for (let i = -4; i <= 4; ++i) {
      const s = at + i * 0.51
      ribbon(s - 0.22, s + 0.22, lane, 2.65, '#833217')
      ribbon(s - 0.22, s + 0.12, lane, 2.65, i ? '#ffde12' : '#fffce6')
      ribbon(s - 0.22, s - 0.14, lane, 2.65, '#fff6bf')
    }
  }
  for (const bog of course.bogs) {
    const edgeRandom = randomSource(131)
    // No racing line is painted into fresh mud. Tire pressure changes
    // its appearance in the road shader as the race unfolds.
    for (let s = bog.start; s <= bog.end; s += 0.1) {
      for (let i = 0; i < 6; i++) {
        const u = edgeRandom() * W
        oval(c, i % 3 === 0 ? '#ffe89984' : '#311d2577', u, yAt(s), edgeRandom() * 9, edgeRandom() * 2)
      }
    }
    if (course.bogs.length > 1) {
      const ink = '#2f2022',
        yellow = '#ffda27'
      // A shoulder run can end anywhere across this yellow box.
      const y = yAt(bog.end - 4),
        end = yAt(bog.end)
      c.fillStyle = '#ffd40042'
      c.fillRect(0, y, W, end - y)
      for (const p of [y, end]) {
        c.fillStyle = ink
        c.fillRect(0, p - 8, W, 16)
        for (let x = -4; x <= W; x += 28) path(c, yellow, 13, [x, p - 4, x + 8, p + 4])
      }
      c.fillStyle = yellow
      for (const x of [0, W - 11]) c.fillRect(x, y, 11, end - y)
    }
  }
  // The long street circuit stretches a single atlas over nearly 3 km.
  // Leave the asphalt markings clear between the occasional tyre tracks.
  for (let n = 0; n < (course.alley ? 16 : 88); ++n) {
    if (n % 16 === 0) yield
    const center = random() * W
    const phi = random() * 7
    const w = 0.6 + random() * 3.4
    for (let y = 0; y < H; y += 28) {
      const surface = course.surface((y * course.length) / H)
      if (random() < 0.1 || surface === 'mud' || surface === 'sand') continue
      const line = (t: number) => center + 14 * Math.sin(t / 159 + phi) + 9 * Math.cos(t / 78 + phi)
      path(c, n % 4 ? '#50221e21' : '#ffeaa42b', w, [line(y), y, line(y + 14), y + 14, line(y + 28), y + 28])
    }
  }
  const shade = c.createLinearGradient(0, 0, W, 0)
  shade.addColorStop(0, '#40222399')
  shade.addColorStop(0.095, '#54292322')
  shade.addColorStop(0.45, '#ffdc8f0d')
  shade.addColorStop(0.9, '#54292312')
  shade.addColorStop(1, '#41212396')
  c.fillStyle = shade
  c.fillRect(0, 0, W, H)
  for (let i = 0; i < 6300; ++i) {
    const x = random() ** 3 * 56
    grit(i % 2 ? x : W - x, random() * H, 1 + random() * 10, 1 + random() * 6, i % 3 ? '#53362783' : '#fff59c8f')
  }
  if (course.alley) {
    if (course.park) {
      const from = yAt(course.park.start),
        to = yAt(course.park.end)
      for (const left of [0, W - 26]) {
        c.fillStyle = '#875039'
        c.fillRect(left, from, 26, to - from)
        for (let y = from; y < to - 2; y += 3.7) {
          c.fillStyle = '#da8951'
          c.fillRect(left + 1, y, 24, 2.7)
        }
      }
      for (let y = from + 5; y < to - 2; y += 14.6) {
        c.fillStyle = '#88543164'
        c.fillRect(26, y, W - 52, 0.72)
      }
    }
    // Ladder crosswalks continue the grid of side streets on the plaza.
    for (const mark of [
      25,
      course.length - 25,
      ...course.river.flatMap((s) => [s - 16, s + 16]),
      ...course.bends
        .filter((s) => course.surface(s) === 'cobbles' && !course.shortcut(s))
        .flatMap((s) => [s - 10, s + 10]),
    ]) {
      const y = yAt(mark)
      c.fillStyle = '#38394d'
      c.fillRect(0, y - 5, W, 10)
      c.fillStyle = '#e9ebd6'
      for (let i = 0; i < 11; i++) c.fillRect(7 + i * 34, y - 4, 19, 8)
    }
    for (const edge of [0, H - 4]) {
      c.fillStyle = '#141426'
      c.fillRect(0, edge, W, 4)
      c.fillStyle = '#fff5ce'
      for (let x = edge === 0 ? 0 : 16; x < W; x += 32) c.fillRect(x, edge, 16, 4)
    }
  }
}

export type Track = ReturnType<typeof track> extends Generator<void, infer Mesh> ? Mesh : never

export function* track(course: Course, b: Batch) {
  const points: number[] = [],
    indices: number[] = [],
    uv: number[] = []
  const n = Math.ceil(course.length * 4)
  const top = course.hill ? course.height(course.hill.crest) : 2.2
  const land = !course.practice && !course.alley ? hillside(course) : undefined
  yield
  const natural = (s: number) => (course.deckAt(s) ? 0 : course.height(s))
  const colors: number[] = []
  for (let i = 0; i <= n; ++i) {
    if (i && i % 3072 === 0) yield
    const s = (course.length * i) / n,
      width = course.width(s)
    for (const side of [-1, 1]) {
      const f = course.frame(s, side * width)
      points.push(f.x, f.y, f.z)
      if (course.practice || course.deckAt(s)) colors.push(1, 1, 1)
      else {
        // Contrast opposing faces in the same sunlight. A concave hollow
        // gets less sky than an exposed crest, even on a small roller.
        const dx = f.slope * Math.cos(f.yaw) - f.camber * Math.sin(f.yaw)
        const dz = f.slope * Math.sin(f.yaw) + f.camber * Math.cos(f.yaw)
        const facing = course.stage === 2 ? -dx - dz * 0.46 : dx + dz * 0.47
        const relief = (2 * natural(s) - natural(s - 10) - natural(s + 10)) / Math.min(3, top)
        const sun = smooth(f.y / top)
        const bank = f.camber * side
        const light = clamp(
          (course.stage === 1 ? 1.12 : 0.94) + 0.31 * sun + 0.41 * clamp(relief, -1, 1) + 0.72 * facing + bank * 0.68,
          0.37,
          1.72,
        )
        const cool = 1 - smooth(light - 0.35)
        if (course.lower && f.y < 0) {
          const { dark, lamp } = tunnelLight(course, s)
          colors.push(
            mix(light, 0.21 + 2.66 * lamp, dark),
            mix(light, 0.23 + 0.94 * lamp, dark),
            mix(light, 0.49 + 0.13 * lamp, dark),
          )
        } else colors.push(light * (1.05 - 0.25 * cool), light, light * (0.86 + 0.46 * cool))
      }
      uv.push((side + 1) / 2, 1 - i / n)
    }
    const a = i * 2
    if (i < n) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
  }
  // Broad grass verges support the moving crowd on the hilltops. Taper
  // the bank into the infield, tightening its footprint inside a turn.
  // A high verge must taper before the next lane, especially where
  // the ski lodge is almost directly above the starting grid.
  const lanes = Array.from({ length: Math.ceil(course.length / 1.5) }, (_, i) => ({
    s: i * 1.5,
    ...course.frame(i * 1.5),
  }))
  const roadEnd = indices.length
  const rock = rockPalette(course.stage)
  const color = new T.Color()
  if (!course.practice && !course.alley)
    for (const side of [-1, 1]) {
      const start = points.length / 3
      const rows = 9
      for (let i = 0; i <= n; i++) {
        if (i % 512 === 0) yield
        const s = (i * course.length) / n
        const f = course.frame(s)
        const edge = side * f.bend
        const room = edge > 0 ? Math.max(0.28, 0.95 / edge - f.width) : 8
        let extent = Math.min(room, mix(6.2, 0.34, duneEdge(course, s, side)))
        if (f.y > 0.02 && lanes.length) {
          const rim = course.frame(s, side * f.width)
          for (const lane of lanes) {
            const dx = rim.x - lane.x,
              dz = rim.z - lane.z
            if (Math.abs(dx) > 14 || Math.abs(dz) > 14 || Math.abs(course.gap(s, lane.s)) < 14) continue
            // Cut the upper flank back behind spectators on the lower switchback.
            const margin = course.bowl && lane.y < f.y - 2 ? 3.35 : 0.6
            extent = Math.min(extent, Math.max(0.35, Math.sqrt(dx * dx + dz * dz) - lane.width - margin))
          }
        }
        if (course.beach && -Math.sin(f.yaw) * side > 0.01) {
          const dx = -Math.sin(f.yaw) * side
          extent = Math.min(extent, Math.max(0.3, (75.8 - f.x) / dx - f.width))
        }
        const height = course.deckAt(s) ? 0 : f.y + f.camber * f.width * side
        const base = start + rows * i
        // The inside of a hairpin meets the next lane almost immediately.
        // Leave a narrow footing for the crowd, then blend into the parent
        // hillside. On the open side, let the sod break off in jagged clods.
        const rough =
          0.54 * Math.sin(f.x * 0.58 + f.z * 0.71) +
          0.31 * Math.sin(f.z * 1.96 - f.x * 1.34) +
          0.15 * Math.sin(f.x * 4 + f.z * 6)
        const flooded = course.bowl && (course.inBog(s, 4) || course.surface(s) === 'water')
        const shoulder = Math.min(flooded ? 1.08 + 0.42 * rough : 2.99 + 0.51 * rough, extent * 0.6)
        const outer = course.frame(s, side * (f.width + extent))
        const ground = land?.at(outer.x, outer.z) ?? 0
        const drop = height - ground
        const exposure = smooth(height / Math.min(top, 2.5))
        const bank = f.camber * side
        const lip = height + exposure * (0.22 * rough + 0.35 * bank) - 0.05
        const soil = smooth((drop - 0.72) / 2.3)
        let offsets = [0, 0.11, 0.51, 0.85, 1, 1.04, 1.38, 1.72, 2].map((a) =>
          a <= 1 ? a * shoulder : mix(shoulder, extent, a - 1),
        )
        let levels = [
          height,
          height - 0.029,
          height + exposure * 0.09 * rough - 0.035,
          mix(height, lip, 0.64),
          lip,
          lip - 0.09 - soil * 0.21,
          mix(lip, ground, 0.32) - 0.16,
          mix(lip, ground, 0.72) - 0.23,
          Math.min(lip, ground) - 0.44,
        ]
        if (flooded) {
          // The water is level. More peat and a wider fringe of exposed
          // roots appear as the banks roll up out of the marsh.
          const water = shoulder + 0.47 + height * 2.2
          offsets = [
            0,
            0.21 * shoulder,
            0.5 * shoulder,
            0.89 * shoulder,
            shoulder,
            water - 0.23,
            water,
            water + 0.12,
            water + 0.44,
          ]
          levels = [
            height,
            height - 0.018,
            height - 0.024,
            height - 0.033,
            height - 0.051,
            0.14 * height - 0.058,
            -0.069,
            -0.083,
            -0.26,
          ]
        }
        for (let j = 0; j < rows; j++) {
          const p = course.frame(s, (f.width + Math.min(extent, offsets[j])) * side)
          points.push(p.x, levels[j], p.z)
          const face = j >= 5
          uv.push(face ? (flooded ? 0.34 : soil) : 0, (course.reverse ? course.length - s : s) / 16)
          const shade = 0.84 + 0.4 * smooth(height / top) + 0.27 * rough + bank * 0.48
          if (flooded) {
            color.copy(rock[[1, 2, 0, 0, 1, 2, 3, 1, 2][j]])
            if (j === 7) color.set('#efc679')
          } else if (face) {
            color.copy(rock[0]).lerp(rock[[3, 1, 2, 3][j - 5]], soil)
          } else {
            color.copy(rock[0]).lerp(rock[1], j === 0 ? 0.86 : j === 1 ? 0.72 : 0.15 * (1 + rough))
          }
          const light = shade * [0.59, 0.45, 0.89, 1, 1.29, 0.52, 1.06, 0.86, 0.56][j]
          colors.push(color.r * light, color.g * light, color.b * (light * 0.9 + 0.12))
          if (j === 0 || !i || course.deckAt(s)) continue
          const k = base + j
          if (!flooded && height <= 0 && points[(base - rows) * 3 + 1] <= 0) continue
          if (side > 0) indices.push(k - rows - 1, k - rows, k - 1, k - 1, k - rows, k)
          else indices.push(k - rows - 1, k - 1, k - rows, k - 1, k, k - rows)
        }
      }
    }
  yield
  const terrain = { points, indices, colors, uv }
  if (land) addHills(course, terrain, land, top, b)
  if (course.bowl) polder(terrain)
  const g = new T.BufferGeometry()
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  yield
  const map = canvasTexture(atlasWidth, atlasLength)
  const paint = () => paintRoad((map.image as HTMLCanvasElement).getContext('2d')!, course)
  yield* paint()
  const main = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide })
  // One material per deck. The road atlas is shared, visibility is local.
  const decks = course.flyovers.map(() => main.clone())
  const banks = bankMaterial()
  let cursor = 0
  for (const [index, deck] of course.flyovers.entries()) {
    const first = Math.round((deck.foot * n) / course.length) * 6
    const last = Math.round((deck.end * n) / course.length) * 6
    g.addGroup(cursor, first - cursor, 0)
    g.addGroup(first, last - first, 2 + index)
    cursor = last
  }
  g.addGroup(cursor, roadEnd - cursor, 0)
  if (indices.length > roadEnd) g.addGroup(roadEnd, indices.length - roadEnd, 1)
  const m = new T.Mesh(g, [main, banks, ...decks])
  m.receiveShadow = true
  m.castShadow = true
  // A fully opened cutaway only needs the lower road's triangles.
  const start = course.lower ? Math.round((course.lower.start * n) / course.length) * 6 : 0
  const end = course.lower ? Math.round((course.lower.end * n) / course.length) * 6 : 0
  const underground = (below: boolean) => g.setDrawRange(below ? start : 0, below ? end - start : Infinity)
  return Object.assign(m, {
    paint,
    mud: mudPrint(main, course),
    decks,
    banks,
    groundAt: land?.at ?? (() => 0),
    underground,
  })
}

export function groundDetails(b: Batch, course: Course) {
  if (course.alley) return
  const random = randomSource(7304)
  const [base, deep, light, dark] = grounds[course.stage]
  // Uneven banks around rollers and the run-up.
  for (let s = 0; s < course.length; s += 0.31) {
    const f = course.frame(s)
    const bridge = course.deckAt(s, 0.5)
    if (f.y > 0.14 || bridge || (course.beach && course.surface(s) === 'cobbles')) continue
    for (const side of [-1, 1]) {
      b.push(f.x, 0, f.z, 0, -f.yaw)
      const size = random() * 0.35 + 0.08
      b.part(
        'rock',
        course.beach && f.z < -26
          ? '#dcb66d'
          : course.stage === 5
            ? random() > 0.45
              ? deep
              : light
            : random() > 0.45
              ? '#99603a'
              : '#b27b43',
        random() * 0.45,
        -0.038,
        (f.width + size * 0.5) * side,
        size,
        0.04 + random() * 0.08,
        size * 1.12,
        0,
        random(),
      )
      if (random() < 0.32) b.part('rock', '#d4bd83', 0, 0.024, (f.width - random() * 0.67) * side, 0.11, 0.076, 0.128)
      if (random() < 0.26) {
        for (let i = 0; i < 3; i++)
          b.part(
            'cone',
            i === 1 ? dark : base,
            0,
            0.082,
            (f.width + 0.63 + random() * 0.2) * side,
            0.064,
            0.36 + random() * 0.25,
            0.113,
            0,
            0,
            0.5 * i - 0.5,
          )
      }
      b.pop()
    }
  }
  // Starting grid and painted, double chequered line.
  for (let i = 0; i < 8; i++) {
    const s = -2.8 - Math.floor(i / 4) * 5.5 - (i % 4) * 0.36
    const f = course.frame(s, ((i % 4) - 1.5) * 3.1)
    b.push(f.x, f.y + 0.024, f.z, 0, -f.yaw, Math.atan(f.slope))
    b.box('#ffefc0', 1.83, 0, 0, 0.125, 0.02, 2.32)
    for (const side of [-1, 1]) b.box('#ffefc0', 1.46, 0, side * 1.09, 0.756, 0.02, 0.133)
    b.pop()
  }
  const start = course.frame(0)
  b.push(start.x, 0.05, start.z, 0, -start.yaw)
  for (let i = 0; i < 22; i++)
    for (let j = 0; j < 3; j++) {
      b.box((i + j) % 2 ? '#182037' : '#fff9dc', 0.58 * j - 0.58, 0, (i - 10.5) * 0.58, 0.589, 0.056, 0.586)
    }
  b.pop()
}
