import { tr } from '../i18n/index.ts'
import type { Photograph } from '../game/album.ts'
import { Course } from '../game/course.ts'
import { stages } from '../game/stages.ts'
import { photoSpots } from '../game/photos.ts'
import { randomSource, smooth, TAU } from '../game/math.ts'
import type { Session } from '../game/session.ts'
import { flyerFont, dark, pink, gold, teal, paper, type Ink } from './ink.ts'
import { leafWidth, halfHeight, tape } from './binding.ts'
import { openBook } from './cover.ts'
import { print } from './photos.ts'
import { printWidth, printHeight } from './stock.ts'
import { inscribe } from './lettering.ts'

const blue = '#22386f',
  black = '#231e1c',
  red = '#ad3224'
type Ctx = CanvasRenderingContext2D

function hand(c: Ctx, word: string, x: number, y: number, height: number, width: number, color = blue) {
  c.save()
  c.translate(x, y)
  c.rotate(-0.022)
  c.font = height + 'px "MonsterCross Ballpoint", Bangers, sans-serif'
  c.fillStyle = color
  c.textBaseline = 'middle'
  c.textAlign = 'center'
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

// The first spread has space for a route sketch. Trace the actual spline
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

function doodle(g: Ink, x: number, y: number, k: number) {
  const { c } = g
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.rotate(-0.088)
  const r = randomSource(7823)
  for (const side of [-1, 1]) {
    const x = side * 99
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.ellipse(x, 40, 64 + i * 3, 63 + i * 3, -0.085, 0, TAU + 0.56)
      c.lineWidth = i === 2 ? 6 : 1.8
      c.strokeStyle = blue
      c.stroke()
    }
    for (let i = 0; i < 20; i++) {
      const angle = (TAU * (i + r() * 0.12)) / 20
      g.line([x, 40, x + 63 * Math.cos(angle), 40 + 62 * Math.sin(angle)], '#293375b2', 1.28)
    }
  }
  for (const points of [
    [-99, 40, -54, -34, 68, -63, 77, -34, -13, 40, -99, 40],
    [-13, 40, -68, -76],
    [-93, -75, -45, -78],
    [99, 40, 60, -79, 102, -84, 113, -107],
    [97, -85, 119, -80, 122, -61, 105, -55],
    [-24, 14, -3, 66, 16, 65],
  ]) {
    g.line(points, blue, 6.2)
    g.line(
      points.map((v) => v + 5 * r() - 2),
      '#2c337c88',
      2.7,
    )
  }
  g.circle(-13, 40, 14, blue)
  g.circle(-13, 40, 9, '#f4e2bd')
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
  const single = h > w * 0.93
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
    action: 'closePhotos' | 'download' | 'flip' | 'holdPrint',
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
  const contacts = count > 2 ? [-1, 1] : count === 2 ? [1] : []
  if (!single) {
    if (!photo) doodle(g, left, -4, 1.16)
    else if (count === 1) sketch(g, photo, left, -38, 1.14)
    else {
      if (count === 2) sketch(g, photo, -454, -46, 0.56)
      for (const d of contacts) {
        const x = left + 126 * d
        const prev = album.preview(d)
        if (!prev) continue
        const hot = hit('flip', x, -52, 216, 249, d)
        mount(c, prev, x, -52 - (hot && !input.usingTouch ? 10 : 0), 206, true)
      }
    }
  }
  if (photo) {
    if (count > 1) hit('holdPrint', right, cy, size * 1.07, size * 1.21)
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
  } else {
    c.save()
    c.translate(right, cy)
    c.rotate(0.034)
    c.setLineDash([11, 12])
    c.strokeStyle = '#4e372b73'
    c.lineWidth = 2.7
    c.strokeRect(-size / 2, -size * 0.55, size, size * 1.1)
    c.restore()
    tape(c, right - size * 0.39, cy - size * 0.55, 143, 43, -0.54, 107)
    tape(c, right + size * 0.39, cy + size * 0.55, 148, 41, -0.55, 191)
    if (single) doodle(g, right, cy - 100, 1.02)
    hand(
      c,
      album.loading ? tr('Developing...') : album.error ? tr(album.error) : tr('No photos yet'),
      right,
      cy + (single ? 100 : -15),
      58,
      size * 0.94,
    )
    if (!album.loading && !album.error)
      g.label(
        tr('Finish a race and save a shot'),
        right,
        cy + (single ? 158 : 47),
        single ? 34 : 27,
        black,
        'center',
        size * 0.91,
      )
  }

  if (count) {
    const at = single ? 423 : 155
    const num = (n: number) => String(n).padStart(2, '0')
    hand(c, num(index + 1) + ' / ' + num(count), left, at, single ? 67 : 52, single ? 219 : 180)
    if (count > 1)
      for (const d of [-1, 1]) {
        const x = left + d * (single ? 187 : 149)
        const radius = single ? 44 : 34
        const hot = hit('flip', x, at, 2.76 * radius, 2.55 * radius, d)
        c.save()
        c.translate(x, at - 2)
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
  function label(action: 'download' | 'closePhotos', name: string, key: string, x: number, width: number) {
    const y = single ? 552 : 261
    const height = single ? 85 : 70
    const hot = hit(action, x, y, width + 9, height + 18)
    c.save()
    c.translate(x, y - (hot && !input.usingTouch ? 3 : 0))
    c.rotate(action === 'download' ? -0.034 : 0.036)
    const bg = hot ? paper : action === 'download' ? gold : dark
    const fg = bg === dark ? paper : dark
    const X = width / 2,
      Y = height / 2
    c.shadowColor = '#35190978'
    c.shadowBlur = 5
    c.shadowOffsetY = 4
    g.rect(-X + 4, -Y + 5, width, height, action === 'download' ? pink : teal)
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
    photo ? left - (single ? 156 : 137) : left,
    single ? 222 : 181,
  )
  if (photo)
    label('download', tr('Download'), input.usingPad ? 'A' : 'Enter', left + (single ? 122 : 101), single ? 297 : 268)
  if (photo)
    turn(g, single, age / 0.385, game.albumDirection, () => {
      const previous = game.albumDirection > 0
      const leaf = album.preview(previous ? -1 : 0)
      if (leaf) mount(c, leaf, right, cy, size, true)
    })
}
