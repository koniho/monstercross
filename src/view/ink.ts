import { locale } from '../i18n/index.ts'
import { randomSource, TAU } from '../game/math.ts'
import { portraits, sprintFaces, canArt } from './art.ts'
import { playable } from '../game/profile.ts'
import type { Action, UICommand } from '../game/session.ts'

import { dark, paper, gold, pink, teal } from '../palette.ts'
export { dark, paper, gold, pink, teal, rose, aqua, shade, muted, empty } from '../palette.ts'

export const flyerFont = '"MonsterCross Cut"',
  titleFont = 'Bangers',
  labelFont = '"Barlow Condensed"',
  bodyFont = 'Barlow'
export const money = (n: number) => '$' + n.toLocaleString(locale())
export function duration(t: number) {
  const ticks = Math.floor(t * 100 + 0.000001)
  return (
    Math.floor(ticks / 6000) +
    ':' +
    String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
    '.' +
    String(ticks % 100).padStart(2, '0')
  )
}
export function ordinal(n: number) {
  switch (locale()) {
    case 'de':
      return n + '.'
    case 'fr':
      return n + (n === 1 ? 'ER' : 'E')
    case 'nl':
      return n + 'E'
    case 'it':
      return n + '°'
    case 'es':
      return n + '.º'
    case 'en':
      return n + (['', 'ST', 'ND', 'RD'][n] || 'TH')
  }
}
type Paint = string | CanvasGradient | CanvasPattern
export type Hit = UICommand & { x: number; y: number; w: number; h: number }

export class Ink {
  readonly c: CanvasRenderingContext2D
  readonly hits: Hit[] = []
  pointer = [-1, -1]
  showButtonKeys = true
  safeLeft = 0
  safeRight = 0
  safeBottom = 0
  constructor(c: CanvasRenderingContext2D) {
    this.c = c
  }

  hot(x: number, y: number, w: number, h: number) {
    return this.pointer[0] >= x && this.pointer[0] < x + w && this.pointer[1] >= y && this.pointer[1] < y + h
  }
  hit(action: Action, x: number, y: number, w: number, h: number, index?: number) {
    this.hits.push({ x, y, w, h, action, index })
    return this.hot(x, y, w, h)
  }
  rect(x: number, y: number, w: number, h: number, color: Paint) {
    this.c.fillStyle = color
    this.c.fillRect(x, y, w, h)
  }
  line(points: number[], color: Paint, weight = 2, close = false) {
    const c = this.c
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    if (close) c.closePath()
    c.strokeStyle = color
    c.lineWidth = weight
    c.stroke()
  }
  poly(points: number[], color: Paint, border?: Paint, weight = 3) {
    const c = this.c
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.closePath()
    if (border) {
      c.lineWidth = weight
      c.strokeStyle = border
      c.stroke()
    }
    c.fillStyle = color
    c.fill()
  }
  panel(x: number, y: number, w: number, h: number, color: Paint = dark, skew = 9, border?: Paint, weight = 5) {
    this.poly([x + skew, y, x + w, y, x + w - skew, y + h, x, y + h], color, border, weight)
  }
  // Offset ink, a thin keyline and a flat face keep text legible over terrain.
  plate(x: number, y: number, w: number, h: number, face: string, accent: string, skew = 10, depth = 6, edge = 4) {
    this.panel(x + depth * 0.8, y + depth, w, h, accent, skew, dark, edge)
    this.panel(x, y, w, h, face, skew, face === dark ? paper : dark, edge)
  }
  headline(value: string, x: number, y: number, size: number, max: number, align: CanvasTextAlign = 'left') {
    this.text(value, x - size * 0.041, y + size * 0.047, size, teal, align, flyerFont, max)
    this.text(value, x, y, size, dark, align, flyerFont, max)
  }
  circle(x: number, y: number, r: number, color: Paint, stroke?: Paint, weight = 2) {
    const c = this.c
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    if (stroke) {
      c.lineWidth = weight
      c.strokeStyle = stroke
      c.stroke()
    }
    c.fillStyle = color
    c.fill()
  }
  text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: Paint = paper,
    align: CanvasTextAlign = 'left',
    font = titleFont,
    max = 3000,
    outline = 0,
    stroke: Paint = dark,
  ) {
    const c = this.c
    c.textAlign = align
    c.font =
      (font === titleFont || font === flyerFont ? '400 ' : font === labelFont ? '800 ' : '700 ') +
      size +
      'px ' +
      font +
      (font === flyerFont ? ', Bangers' : '') +
      ', sans-serif'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    const baseline = y + size * (font === flyerFont ? 0.018 : 0.055)
    if (outline) {
      c.strokeStyle = stroke
      c.lineWidth = outline
      c.strokeText(value, x, baseline, max)
    }
    c.fillStyle = color
    c.fillText(value, x, baseline, max)
  }
  label(
    value: string,
    x: number,
    y: number,
    size = 22,
    color: Paint = paper,
    align: CanvasTextAlign = 'left',
    max = 3000,
  ) {
    this.text(value.toUpperCase(), x, y, size, color, align, labelFont, max)
  }
  key(value: string, x: number, y: number, w = 65, h = 32, face = paper, fg = dark) {
    const c = this.c
    c.beginPath()
    c.roundRect(x - w / 2, y - h / 2 + 3, w, h, 5)
    c.fillStyle = dark
    c.fill()
    c.beginPath()
    c.roundRect(x - w / 2, y - h / 2, w, h, 5)
    c.fillStyle = face
    c.fill()
    this.label(value, x, y - 1, h * 0.69, fg, 'center', w - 8)
  }
  dots(x: number, y: number, w: number, h: number, color: string, step = 10, r = 3) {
    const c = this.c
    c.fillStyle = color
    c.beginPath()
    for (let j = 0; j < h / step; ++j)
      for (let i = 0; i < w / step; ++i) {
        const xx = x + (i + 0.5 * (j % 2)) * step,
          yy = y + j * step
        c.moveTo(xx, yy)
        c.arc(xx, yy, Math.max(0.25, r * (1 - (0.8 * i * step) / w)), 0, TAU)
      }
    c.fill()
  }
  checkers(x: number, y: number, count: number, size: number, col = paper) {
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) this.rect(x + i * size, y + j * size, size, size, col)
  }
  can(x: number, y: number, height: number, angle = 0) {
    const c = this.c
    const width = (height * canArt.naturalWidth) / canArt.naturalHeight
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.drawImage(canArt, -width / 2, -height / 2, width, height)
    c.restore()
  }
  chevron(x: number, y: number, w: number, h: number, color: Paint) {
    this.poly(
      [x, y, x + w * 0.53, y, x + w, y + h * 0.5, x + w * 0.53, y + h, x, y + h, x + w * 0.46, y + h * 0.5],
      color,
    )
  }
  burst(x: number, y: number, w: number, h: number, col: Paint, border: Paint = dark, count = 14) {
    const random = randomSource(735),
      points: number[] = []
    for (let i = 0; i < count * 2; ++i) {
      const a = (i * Math.PI) / count
      const s = i % 2 === 0 ? 1 + random() * 0.25 : 0.62 + random() * 0.18
      points.push(x + Math.cos(a) * w * s, y + Math.sin(a) * h * s)
    }
    this.poly(points, col, border, 7)
  }
  button(action: Action, title: string, x: number, y: number, w: number, h: number, key = '', selected = false) {
    if (!this.showButtonKeys) key = ''
    const over = this.hit(action, x, y, w, h)
    const bg = over ? (selected ? paper : teal) : selected ? gold : dark
    const fg = over || selected ? dark : paper
    const top = y - (over ? 4 : 0)
    this.plate(x, top, w, h, bg, selected ? pink : teal, 16, Math.min(h * 0.084, 12), Math.min(h * 0.05, 6))
    const space = key ? Math.max(42, key.length * 11 + 15) : 0
    const margin = Math.min(26, w * 0.094)
    const gap = Math.min(14, w * 0.045)
    const left = x + margin + space
    const right = x + w - margin - 18
    if (key) this.key(key, left - space / 2, top + h * 0.5, space, h * 0.49, fg, bg)
    this.text(title, (left + right) / 2, top + h * 0.5, h * 0.62, fg, 'center', titleFont, right - left - 2 * gap)
    this.chevron(right, top + h * 0.27, 18, h * 0.46, fg)
  }

  // The sprint strip follows the playable lineup. The full roster stays
  // available for results and the in-race HUD.
  portrait(i: number, x: number, y: number, w: number, h = w, slant = 6, sprint = false) {
    const c = this.c
    const slot = sprint ? playable.indexOf(i) : -1
    const sheet = slot < 0 ? portraits : sprintFaces
    const cell = slot < 0 ? i : slot
    const size = sheet.width / 3
    const shape = [x + slant, y, x + w, y, x + w - slant, y + h, x, y + h]
    this.poly(shape, dark, paper, 9)
    this.poly(shape, dark, dark, 6)
    c.save()
    c.clip()
    c.drawImage(sheet, (cell % 3) * size + 11, Math.floor(cell / 3) * size + 11, size - 22, size - 22, x, y, w, h)
    c.restore()
  }

  splatter(x: number, y: number, radius: number, color: Paint) {
    const random = randomSource(3385)
    for (let i = 0; i < 96; i++) {
      const a = random() * TAU
      const d = random() * radius
      const r = 0.36 + random() ** 5 * (radius - d) * 0.23
      this.circle(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.61, r, color)
    }
  }
}

// Two rows of hand-set sorts. Lowercase selects an alternate cut of the
// same capital. Values are type width, cap height, baseline shift and tilt.
const masthead: [string, number, number[][]][] = [
  [
    'mOnSter',
    -98,
    [
      [112, 131, -3, -0.045],
      [95, 124, -4, 0.07],
      [92, 128, 2, -0.043],
      [82, 122, -1, 0.063],
      [94, 131, 3, 0.009],
      [80, 129, 2, -0.049],
      [96, 128, -5, 0.04],
    ],
  ],
  [
    'cRoSs',
    72,
    [
      [122, 157, 0, -0.056],
      [128, 169, 1, -0.071],
      [129, 157, -3, 0.073],
      [114, 163, 1, -0.046],
      [119, 162, -4, 0.079],
    ],
  ],
]
export function drawLogo(g: Ink, x: number, y: number, scale: number, beat = 0, onDark = false) {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.rotate(-0.079)
  c.font = '400 140px ' + flyerFont
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  for (const [line, [letters, center, face]] of masthead.entries()) {
    for (const offset of [true, false]) {
      c.fillStyle = line ? (offset ? dark : '#f92d69') : offset ? '#06c5bf' : onDark ? paper : dark
      let dx = -face.reduce((sum, [width]) => sum + width + 8, -8) / 2
      for (const [i, [width, height, shift, angle]] of face.entries()) {
        c.save()
        c.translate(
          dx + width / 2 + (offset ? (line ? 7 : -4) : 0),
          center + shift + (offset ? (line ? 7 : 4) : 0) + Math.sin(3 * i + line) * 2.4 * beat,
        )
        c.rotate(angle + Math.cos(2 * i - line) * 0.031 * beat)
        c.scale(width / c.measureText(letters[i]).width, height / 105)
        c.fillText(letters[i], 0, 52)
        c.restore()
        dx += width + 8
      }
    }
  }
  c.restore()
}
