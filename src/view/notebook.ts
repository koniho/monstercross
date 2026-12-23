import { tr } from '../i18n/index.ts'
import bikeURL from '../art/palmares-bike.webp'
import type { Album, Photograph } from '../game/album.ts'
import { Course } from '../game/course.ts'
import { stages } from '../game/stages.ts'
import { photoSpots } from '../game/photos.ts'
import { randomSource, smooth, TAU } from '../game/math.ts'
import type { Session } from '../game/session.ts'
import { flyerFont, dark, pink, gold, teal, paper, ordinal, type Ink } from './ink.ts'
import { leafWidth, halfHeight, tape } from './binding.ts'
import { openBook } from './cover.ts'
import { print } from './photos.ts'
import { printWidth, printHeight } from './stock.ts'
import { inscribe } from './lettering.ts'

const blue = '#22386f',
  black = '#231e1c',
  red = '#ad3224'
type Ctx = CanvasRenderingContext2D

function hand(
  c: Ctx,
  word: string,
  x: number,
  y: number,
  height: number,
  width: number,
  color = blue,
  align: CanvasTextAlign = 'center',
) {
  c.save()
  c.translate(x, y)
  c.rotate(-0.022)
  c.font = height + 'px "MonsterCross Ballpoint", Bangers, sans-serif'
  c.fillStyle = color
  c.textBaseline = 'middle'
  c.textAlign = align
  c.fillText(word, 0, 0, width)
  c.restore()
}

function header(g: Ink, x: number, y: number, single: boolean) {
  const { c } = g
  c.save()
  c.translate(x, y)
  c.rotate(-0.048)
  if (single) c.scale(1.1, 1.1)
  g.poly([-240, -15, 213, -17, 232, 21, -249, 32], gold + 'a6')
  g.poly([-247, -10, 218, -22, 237, 28, -243, 19], gold + 'a1')
  g.text(tr('PALMARÈS'), 4, 3, 99, pink + 'b8', 'center', flyerFont, 486)
  g.text(tr('PALMARÈS'), 0, 0, 99, black, 'center', flyerFont, 486)
  g.line([-232, 51, -124, 46, 138, 47, 223, 43, 170, 50], red, 3.4)
  g.line([-222, 56, -164, 52, 155, 47, 238, 50], red, 1.65)
  c.restore()
}

// A spare spot on the contact sheet gets a route sketch. Trace the actual spline
// and circle where this picture was taken, including for a reverse start.
let map: { key: string; points: number[]; spot: [number, number] } | undefined
function sketch(g: Ink, photo: Photograph, x: number, y: number, scale: number) {
  const key = photo.course + photo.location + photo.reverse
  if (map?.key !== key) {
    const index = stages.findIndex((s) => s.name === photo.course)
    if (index < 0) return
    const course = new Course(false, index, photo.reverse)
    const site = photoSpots(course).find((s) => s.name === photo.location)
    const p = Array.from({ length: 216 }, (_, i) => course.frame((i * course.length) / 216))
    const xs = p.map((f) => f.x),
      zs = p.map((f) => f.z)
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs)
    const k = Math.min(385 / (x1 - x0), 183 / (z1 - z0))
    const loc = (f: { x: number; z: number }): [number, number] => [
      (f.x - (x0 + x1) / 2) * k,
      (f.z - (z0 + z1) / 2) * k,
    ]
    map = { key, points: p.flatMap(loc), spot: loc(course.frame(site?.mark ?? 0)) }
  }
  const c = g.c,
    r = randomSource(photo.seed)
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.rotate(-0.082)
  g.line(
    map.points.map((v) => v + 4 * r() - 2),
    '#192f7299',
    4.6,
    true,
  )
  g.line(
    map.points.map((v) => v + 5 * r() - 2),
    blue,
    2.1,
    true,
  )
  c.translate(...map.spot)
  c.strokeStyle = red
  c.lineWidth = 4
  c.beginPath()
  c.ellipse(0, 0, 18, 15, -0.15, 0, TAU + 0.56)
  c.stroke()
  g.circle(1, 0, 4, red)
  c.restore()
}

// The ballpoint hatching sits directly on the ruled paper. The original
// drawing has more blank space above the bars than below the tyres.
let bike: HTMLImageElement | undefined
function doodle(c: Ctx, x: number, y: number, width: number) {
  if (!bike?.naturalWidth) return
  const height = (width * bike.naturalHeight) / bike.naturalWidth
  c.save()
  c.translate(x, y)
  c.rotate(-0.046)
  c.globalCompositeOperation = 'multiply'
  c.globalAlpha *= 0.9
  c.drawImage(bike, -width / 2, -height * 0.56, width, height)
  c.restore()
}

// Leave a little ink podium on the blank results sheet until a season is complete.
function podium(g: Ink) {
  const { c } = g
  c.save()
  c.rotate(-0.044)
  g.poly([-54, -21, 52, -27, 54, 75, -50, 76], gold + '91')
  g.line([-173, 78, -64, 76, 93, 80, 167, 77, 125, 83, -135, 82], blue, 3)
  for (const [x, y, n] of [
    [-101, 9, 2],
    [0, -29, 1],
    [101, 28, 3],
  ]) {
    g.line([x - 49, 78, x - 51, y, x + 50, y - 3, x + 49, 79], blue, 3.3)
    g.line([x - 52, y, x - 37, y - 12, x + 60, y - 13, x + 49, y], blue, 2.4)
    hand(c, String(n), x, (y + 78) * 0.5, n === 1 ? 85 : 54, 64)
  }
  for (let i = 0; i < 10; i++) g.line([145 + i * 1.5, 76 - i * 5, 165, 69 - i * 5], blue, 1.6)
  g.line([151, 77, 165, 71, 163, 15], blue, 2.2)
  c.translate(-18, -37)
  c.rotate(-0.13)
  g.line([0, 0, -2, -114, 2, -94], blue, 3.8)
  for (let i = 0; i < 6; i++) {
    const x = i * 15,
      y = -108 + 6 * Math.sin(i),
      next = -108 + 6 * Math.sin(i + 1)
    for (let j = 0; j < 4; j++)
      if ((i + j) % 2 === 0)
        g.poly([x, y + j * 14, x + 15, next + j * 14, x + 15, next + j * 14 + 14, x, y + j * 14 + 14], blue)
    for (const edge of [0, 56]) g.line([x, y + edge, x + 15, next + edge], blue, 2)
  }
  g.line([90, -110, 90, -53], blue, 2)
  g.line([-31, -57, -65, -69, -41, -39, -84, -42], red, 4)
  g.line([124, -39, 155, -58, 141, -30, 178, -36], red, 4)
  c.restore()
}

function standings(g: Ink, album: Album, x: number, y: number) {
  const { c } = g
  c.save()
  c.translate(x, y)
  c.rotate(0.013)
  g.poly([-231, -279, 237, -286, 225, -243, -240, -237], teal + '6e')
  g.text(tr('Season finishes'), 0, -266, 60, black, 'center', undefined, 466)
  g.line([-237, -222, -29, -224, 212, -227, 237, -225, 103, -221], blue, 2.8)
  if (!album.finishes.length) {
    podium(g)
    hand(c, tr('No completed seasons yet.'), 0, 158, 44, 467)
    g.line([-141, 194, 147, 185, 98, 191], red, 2.5)
  }
  album.finishes.forEach(({ place, rider, category, date, points }, i) => {
    const row = -157 + 89 * i
    const ink = place <= 3 ? red : blue
    if (place === 1) g.poly([-253, row - 15, -164, row - 22, -168, row + 18, -257, row + 24], gold + 'aa')
    g.text(ordinal(place), -208, row, 36, ink, 'center', undefined, 60)
    c.beginPath()
    c.ellipse(-208, row + 1, 38, 32, -0.18 + i * 0.08, -1.2 + i, TAU - 0.59 + i)
    c.strokeStyle = ink
    c.lineWidth = 3
    c.stroke()
    hand(c, rider, -147, row - 14, 39, 178, blue, 'left')
    hand(c, date, 233, row - 15, 32, 171, blue, 'right')
    g.label(category, -145, row + 19, 26, black, 'left', 247)
    g.label(points, 232, row + 18, 28, ink, 'right', 116)
    g.line([-244, row + 44, -78, row + 42, 243, row + 43], blue + '69', 1.7)
  })
  c.restore()
}

function mount(c: Ctx, photo: Photograph, x: number, y: number, width: number, small = false) {
  const k = width / printWidth
  const random = randomSource(photo.seed ^ 384)
  c.save()
  c.translate(x, y)
  c.rotate(small ? (x < -325 ? -0.104 : 0.094) : -0.042 + random() * 0.088)
  c.scale(k, k)
  c.translate(-printWidth / 2, -printHeight / 2)
  c.shadowColor = '#210e03a1'
  c.shadowBlur = small ? 6 : 10
  c.shadowOffsetX = small ? 2 : 4
  c.shadowOffsetY = small ? 4 : 9
  c.fillStyle = '#977551'
  c.fillRect(0, 5, printWidth, printHeight)
  c.shadowColor = 'transparent'
  if (small) {
    c.fillStyle = '#f4e6c9'
    c.fillRect(0, 0, printWidth, printHeight)
    c.drawImage(photo.image, 47, 38, 826, 826)
    inscribe(c, photo)
    tape(c, 465, 8, 372, 108, -0.03, photo.seed)
  } else {
    print(c, photo)
    tape(c, 60, 35, 257, 67, -0.59 - random() * 0.21, photo.seed)
    tape(c, 876, 1028, 235, 59, -0.88 + random() * 0.29, photo.seed ^ 33)
  }
  c.restore()
}

// Only the moving leaf casts this shadow. Leave the binding on top and
// keep the page stationary when reduced motion is enabled.
function turn(g: Ink, single: boolean, amount: number, direction: number, printOnLeaf: () => void) {
  if (amount >= 1 || !direction) return
  const w = leafWidth(single),
    h = halfHeight(single),
    c = g.c
  const t = smooth(amount),
    a = Math.sin(t * Math.PI)
  const sign = direction > 0 ? 1 : -1
  const width = w * Math.cos(t * Math.PI) * sign
  if (single && width < 0) return
  c.save()
  c.scale(width > 0 ? 1 : -1, 1)
  c.beginPath()
  c.moveTo(4, -h)
  c.lineTo(Math.abs(width), -h - a * 12)
  c.quadraticCurveTo(Math.abs(width) - a * 88, 0, Math.abs(width), h + a * 14)
  c.lineTo(4, h)
  c.closePath()
  c.shadowColor = '#1e0c02a6'
  c.shadowBlur = 40 * a
  c.shadowOffsetX = 50 * a * sign
  c.globalAlpha = Math.min(1, 8 * (1 - t), width > 0 ? 1 : 7 * t)
  const tone = c.createLinearGradient(0, 0, Math.abs(width) + 1, 19)
  tone.addColorStop(0, '#947345')
  tone.addColorStop(0.33, '#e4cd98')
  tone.addColorStop(0.74, '#faefc9')
  tone.addColorStop(1, '#c7a16f')
  c.fillStyle = tone
  c.fill()
  c.shadowColor = 'transparent'
  c.clip()
  for (let i = -h + 10; i < h; i += 27) g.line([0, i, w, i - 6 * a], '#477b7a38', 1)
  if (width > 20) {
    c.scale(width / w, 1 + a * 0.015)
    for (let i = 0; i < w; i += 27) g.line([i + 3, -h, i, h], '#477b7a38', 1)
    printOnLeaf()
  }
  c.restore()
}

export function notebook(g: Ink, game: Session, w: number, h: number) {
  const { c } = g
  if (!bike) {
    bike = new Image()
    bike.decoding = 'async'
    bike.src = bikeURL
  }
  const single = h > w
  const k = single ? Math.min(w / 785, h / 1380) : Math.min(w / 1380, h / 800)
  c.save()
  c.translate(w / 2, h / 2)
  c.scale(k, k)
  openBook(c, w / k, h / k, single, game.albumProgress, game.deskOpacity, () => {
    content(g, game, single, k)
  })
  c.restore()
}

function content(g: Ink, game: Session, single: boolean, k: number) {
  const { c } = g
  const { album, input } = game
  const { current: photo, index, count } = album
  // Use the same transform for rotated sheets, input and touch hit areas.
  const matrix = c.getTransform()
  const pixel = Math.hypot(matrix.a, matrix.b) / k
  function hit(
    action: 'closePhotos' | 'download' | 'flip' | 'holdPrint' | 'browse',
    x: number,
    y: number,
    w: number,
    h: number,
    step?: number,
  ) {
    if (game.albumProgress !== 1 || game.albumClosing) return false
    const point = matrix.transformPoint({ x, y })
    return g.hit(action, point.x / pixel - (k * w) / 2, point.y / pixel - (k * h) / 2, w * k, h * k, step)
  }
  const left = single ? 359 : -327
  const right = single ? 359 : 327
  const cy = single ? -108 : -25
  const size = single ? 551 : 472
  header(g, left, single ? -556 : -264, single)

  const age = game.profile.motion ? Math.max(0, game.clock - game.albumPageAt) : 6
  const front = album.front || (!photo && album.loading)
  const resultsY = single ? 148 : 0
  function pager(action: 'flip' | 'browse', center: number, at: number, page: number, total: number) {
    const large = single && action === 'flip'
    const num = (n: number) => String(n).padStart(2, '0')
    hand(c, num(page) + ' / ' + num(total), center, at, large ? 67 : 52, large ? 219 : 180)
    for (const d of [-1, 1]) {
      const x = center + d * (large ? 187 : 149)
      const radius = large ? 44 : 34
      const target = Math.max(2.7 * radius, 44 / k)
      const hot = hit(action, x, at, target, target, d)
      c.save()
      c.translate(x, at - 2)
      if (action === 'browse') c.rotate(Math.PI / 2)
      c.scale(d * radius, radius)
      c.rotate(d * 0.066)
      if (hot) g.circle(0, 0, 0.94, gold)
      c.beginPath()
      c.ellipse(0, 0, 1, 0.98, 0, -0.46, TAU + 0.53)
      c.strokeStyle = blue
      c.lineWidth = 0.094
      c.stroke()
      g.line([-0.54, 0.06, 0.57, -0.037, 0.099, -0.429, 0.57, -0.037, 0.113, 0.48], blue, 0.127)
      c.restore()
    }
  }

  function opening() {
    doodle(c, left, single ? -335 : count ? -4 : -26, single ? 389 : count ? 486 : 450)
    if (!count) {
      const msg = album.loading
        ? tr('Developing...')
        : album.error
          ? tr(album.error)
          : tr('Finish a race and save a shot')
      g.label(msg, left, single ? -182 : 168, 31, blue, 'center', 480)
    }
    standings(g, album, right, resultsY)
  }

  if (front) {
    opening()
    if (count || album.finishPages > 1) hit('holdPrint', right, resultsY, 530, 565)
    if (album.finishPages > 1) pager('browse', right, resultsY + 287, album.finishPage + 1, album.finishPages)
  } else {
    if (!single && photo) {
      if (count === 1) sketch(g, photo, left, -38, 1.14)
      else {
        for (const d of [-1, 1]) {
          const x = left + 126 * d
          if (index + d < 0 || index + d >= count) {
            sketch(g, photo, x, -46, 0.56)
            continue
          }
          const prev = album.preview(d)
          if (!prev) continue
          const hot = hit('flip', x, -52, 216, 249, d)
          mount(c, prev, x, -52 - (hot && !input.usingTouch ? 10 : 0), 206, true)
        }
      }
    }
    hit('holdPrint', right, cy, size * 1.07, size * 1.21)
    if (photo) {
      mount(c, photo, right, cy, size)
      hand(c, tr(album.note), right, single ? 283 : 293, single ? 41 : 35, size + 14)
      const lap = tr('Lap {n}', { n: photo.lap }) + (photo.reverse ? '  /  ' + tr('Reverse') : '')
      c.save()
      c.translate(right + size / 2 + 31, cy)
      c.rotate(Math.PI / 2 - 0.032)
      const stamp = photo.reverse ? 188 : 109
      c.strokeStyle = red
      c.lineWidth = 2.8
      c.strokeRect(-stamp / 2, -20, stamp, 40)
      g.label(lap, 0, -2, 26, red, 'center', stamp - 16)
      c.restore()
      if (album.temporary) g.label(tr('This session only'), left, single ? 343 : 104, single ? 28 : 22, red, 'center')
    } else hand(c, tr(album.error), right, cy, 44, size)
    pager('flip', left, single ? 423 : 155, index + 1, count)
  }
  function label(action: 'flip' | 'download' | 'closePhotos', name: string, key: string, x: number, width: number) {
    const y = single ? 552 : 261
    const height = single ? 85 : 70
    const hot = hit(action, x, y, width + 9, Math.max(height + 18, 44 / k))
    c.save()
    c.translate(x, y - (hot && !input.usingTouch ? 3 : 0))
    c.rotate(action !== 'closePhotos' ? -0.034 : 0.036)
    const bg = hot ? paper : action !== 'closePhotos' ? gold : dark
    const fg = bg === dark ? paper : dark
    const X = width / 2,
      Y = height / 2
    c.shadowColor = '#35190978'
    c.shadowBlur = 5
    c.shadowOffsetY = 4
    g.rect(-X + 4, -Y + 5, width, height, action !== 'closePhotos' ? pink : teal)
    g.poly([-X, -Y, X, -Y, X - 4, -11, X, 8, X - 5, Y, -X, Y, -X + 3, 8], bg, dark, 3)
    c.shadowColor = 'transparent'
    g.line([-X + 2, -Y + 3, X - 1, -Y + 3], '#fff0e431', 2)
    g.line([-X + 4, Y - 3, X - 5, Y - 3], '#1508004d', 3)
    const keyW = input.usingTouch ? 0 : Math.max(34, key.length * 11 + 12)
    if (keyW) {
      g.rect(-X + 13, -16, keyW, 32, fg)
      g.label(key, -X + 13 + keyW / 2, -1, 21, bg, 'center', keyW - 6)
    }
    g.label(name, keyW / 2 + (keyW ? 5 : 0), -2, single ? 45 : 37, fg, 'center', width - keyW - 35)
    c.restore()
  }
  label(
    'closePhotos',
    tr('Back'),
    input.usingPad ? 'B' : 'Esc',
    count ? left - (single ? 156 : 137) : left,
    single ? 222 : 181,
  )
  if (count && (front || photo))
    label(
      front ? 'flip' : 'download',
      front ? tr('Photos') + ' (' + count + ')' : tr('Download'),
      input.usingPad ? 'A' : 'Enter',
      left + (single ? 122 : 101),
      single ? 297 : 268,
    )
  turn(g, single, age / 0.385, game.albumDirection, () => {
    const previous = game.albumDirection > 0
    if (previous ? index === 0 : album.front) {
      if (single) {
        header(g, left, -556, true)
        opening()
      } else standings(g, album, right, resultsY)
      return
    }
    const leaf = album.preview(previous ? -1 : 0)
    if (leaf) mount(c, leaf, right, cy, size, true)
  })
}
