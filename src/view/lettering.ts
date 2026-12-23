import { displayDate } from '../i18n/index.ts'
import drawings from '../art/fonts/ballpoint.json'
import { clamp, mix, randomSource } from '../game/math.ts'
import type { PrintInfo } from '../game/photos.ts'

// The TTF and WOFF2 are built from these very same pen strokes.
// 125 CSS px gives 1 px per drawing unit with an 800-unit cap height.
const face = '125px "MonsterCross Ballpoint"'
const alphabet: Record<string, (string | number)[]> = drawings
const lift = 18
interface Stroke {
  path: SVGPathElement
  length: number
}
const glyphs = new Map<string, { strokes: Stroke[]; duration: number }>()
let mask: CanvasRenderingContext2D | undefined

function penPath(letter: string) {
  let glyph = glyphs.get(letter)
  if (!glyph) {
    const strokes = String(alphabet[letter][1])
      .split('M')
      .slice(1)
      .map((line) => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        path.setAttribute('d', 'M' + line)
        return { path, length: path.getTotalLength() }
      })
    const duration = strokes.reduce((total, s) => total + s.length + lift, 0) - lift
    glyph = { strokes, duration }
    glyphs.set(letter, glyph)
  }
  return glyph
}

// Only the glyph being written needs a mask. The arc length of the path
// determines the nib position, even through loops, dots and crossed t's.
function trace(ctx: CanvasRenderingContext2D, letter: string, progress: number) {
  if (!mask) {
    const surface = document.createElement('canvas')
    surface.width = 202
    surface.height = 184
    mask = surface.getContext('2d')!
  }
  const c = mask
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  c.save()
  c.translate(33, 30)
  const { strokes, duration } = penPath(letter)
  let x = 0,
    y = 0,
    left = duration * progress
  c.beginPath()
  for (const { path, length } of strokes) {
    const a = path.getPointAtLength(0)
    if (left < 0) {
      const u = 1 + left / lift
      x = mix(x, a.x, u)
      y = mix(y, a.y, u) - 12 * Math.sin(u * Math.PI)
      break
    }
    c.moveTo(a.x, a.y)
    const stop = Math.min(length, left)
    const pieces = Math.ceil(stop / 2.4)
    for (let i = 1; i <= pieces; i++) {
      const p = path.getPointAtLength((stop * i) / pieces)
      x = p.x
      y = p.y
      c.lineTo(x, y)
    }
    if (left <= length) break
    left -= length + lift
  }
  c.lineWidth = 12
  c.lineJoin = c.lineCap = 'round'
  c.stroke()
  c.globalCompositeOperation = 'source-in'
  c.font = face
  c.textBaseline = 'alphabetic'
  c.fillStyle = ctx.fillStyle
  c.fillText(letter, 0, 100)
  c.restore()
  ctx.drawImage(c.canvas, -33, -30)
  return { x, y }
}

// The ball, brass cone, clear barrel, visible refill and push cap all
// travel together. Keep the point small enough to see wet ink behind it.
function pen(c: CanvasRenderingContext2D, angle: number) {
  c.save()
  c.rotate(-0.9 + angle)
  c.shadowColor = '#23110958'
  c.shadowOffsetX = 3
  c.shadowOffsetY = 6
  c.shadowBlur = 5
  c.fillStyle = '#282742'
  c.fillRect(-1.4, -1.6, 18, 3.2)
  c.fillStyle = '#bf873c'
  c.beginPath()
  c.moveTo(3, -1.5)
  c.lineTo(22, -6)
  c.lineTo(24, 6)
  c.lineTo(3, 1.5)
  c.fill()
  c.fillStyle = '#c3c4c5e8'
  c.fillRect(21, -7, 137, 14)
  c.shadowColor = 'transparent'
  c.fillStyle = '#203187'
  c.fillRect(21, -2, 115, 4)
  c.fillRect(149, -7.5, 18, 15)
  c.fillStyle = '#fff9e6ae'
  c.fillRect(24, -5.4, 125, 2.2)
  c.fillRect(7, -0.8, 12, 1)
  c.fillStyle = '#14224d73'
  c.fillRect(21, 4, 136, 2)
  c.fillRect(22, -7, 2, 14)
  c.restore()
}

function write(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  height: number,
  width: number,
  progress: number,
  seed: number,
) {
  c.save()
  c.translate(x, y)
  c.font = face
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  c.fillStyle = '#232739'
  // The two alphabets are alternate capitals, one a little taller.
  // Switch forms in double letters, as a hand does on the way out.
  const chars = Array.from(text, (letter, i) => (i && letter === text[i - 1] ? letter.toUpperCase() : letter))
  const w = (letter: string) => Number(alphabet[letter][0])
  const length = chars.reduce((a, b) => a + w(b), 0)
  const scaleX = Math.min(height * 0.0117, width / length),
    scaleY = height / 100
  c.scale(scaleX, scaleY)
  const rand = randomSource(seed)
  const phase = rand() * 6
  const baseline = (p: number) => 3.8 * Math.sin(p * 0.016 + phase) + 2.2 * Math.sin(p * 0.036 + phase)
  let at = 0
  for (const [i, letter] of chars.entries()) {
    const t = progress * text.length - i
    if (t <= 0) break
    const advance = w(letter)
    const shift = baseline(at)
    const slope = (baseline(at + advance) - shift) / advance
    // Pivot each stroke near its foot on a wandering baseline.
    c.save()
    c.translate(at, 94 + shift + (rand() - 0.5) * 6)
    c.transform(1, slope + 0.095 * (rand() - 0.5), 0.154 * (rand() - 0.5), 0.934 + rand() * 0.143, 0, 0)
    c.translate(0, -94)
    c.globalAlpha *= 0.88 + 0.12 * rand()
    if (t >= 1) c.fillText(letter, 0, 100)
    else {
      const point = letter === ' ' ? { x: advance * t, y: 76 - 38 * Math.sin(t * Math.PI) } : trace(c, letter, t)
      c.translate(point.x, point.y)
      c.scale(0.85 / scaleX, 0.85 / scaleY)
      pen(c, 0.043 * Math.sin((i + t) * 3))
    }
    c.restore()
    at += advance
  }
  c.restore()
}

const letterSeconds = 0.112,
  lineBreak = 0.115,
  dateSeconds = 1.14
export function captionTime(photo: PrintInfo) {
  return photo.course.length * letterSeconds + lineBreak + dateSeconds
}

export function inscribe(c: CanvasRenderingContext2D, photo: PrintInfo, seconds = captionTime(photo)) {
  const titleTime = photo.course.length * letterSeconds
  const date = displayDate(photo.date).replace(/[A-Z]{3}/, (month) => month[0] + month.slice(1).toLowerCase())
  c.save()
  c.translate(66, 901)
  c.rotate(-0.013 - (0.011 * ((photo.seed >>> 8) % 17)) / 16)
  write(c, photo.course, 0, 0, 73, 715, clamp(seconds / titleTime, 0, 1), photo.seed)
  write(c, date, 31, 99, 49, 546, clamp((seconds - titleTime - lineBreak) / dateSeconds, 0, 1), photo.seed ^ 53)
  c.restore()
}
