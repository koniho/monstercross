import { coverLift } from '../game/album.ts'
import { mix, randomSource, smooth, TAU } from '../game/math.ts'
import { drawDesk, fibre, fleck, halfHeight, leafWidth, paper, shade, surface, tape, wire } from './binding.ts'
import { flyerFont } from './ink.ts'

type Context = CanvasRenderingContext2D
let jacket: { single: boolean; canvas: HTMLCanvasElement } | undefined

// The closed cover uses the same stock, dirt and stitch spacing as the
// open binding. Make the worn spots once so they stay put as it turns.
function cover(single: boolean) {
  if (jacket?.single === single) return jacket.canvas
  const w = leafWidth(single) + 26
  const height = halfHeight(single) * 2 + 56
  const r = randomSource(1949)
  const c = surface(Math.ceil(w * 1.4), Math.ceil(height * 1.4))
  c.scale(c.canvas.width / w, c.canvas.height / height)
  c.beginPath()
  c.roundRect(0, 0, w, height, [6, 19, 19, 6])
  c.clip()
  c.fillStyle = shade(c, 0, 0, w, height, '#3f6255', '#254945', '#143534', '#31594f')
  c.fillRect(0, 0, w, height)
  c.fillStyle = shade(c, 0, 0, 88, 0, '#121c1f', '#4c6b58', '#182d28', '#34534800')
  c.fillRect(0, 0, 88, height)

  // A frayed strip of finish tape and a faded chainring patch.
  c.save()
  c.translate(w * 0.6, height * 0.915)
  c.rotate(-0.23)
  c.fillStyle = '#111c1e'
  c.fillRect(-w, -35, 2 * w, 70)
  c.fillStyle = '#dbc999'
  for (let i = -40; i < 40; i++)
    for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) c.fillRect(i * 20, -30 + j * 20, 20, 20)
  c.restore()
  c.save()
  c.translate(w * 0.537, height * 0.555)
  const rad = Math.min(0.274 * w, 0.227 * height)
  c.scale(rad, rad)
  c.rotate(-0.11)
  c.fillStyle = '#c69e54'
  for (let i = 0; i < 38; i++) {
    c.rotate(TAU / 38)
    c.fillRect(-0.05, -1.035, 0.1, 0.102)
  }
  for (const [radius, ink] of [
    [0.978, '#dfba6b'],
    [0.854, '#1b3837'],
    [0.802, '#c7a364'],
    [0.782, '#173231'],
  ] as const) {
    c.fillStyle = ink
    c.beginPath()
    c.arc(0, 0, radius, 0, TAU)
    c.fill()
  }
  c.fillStyle = '#e7c474'
  c.beginPath()
  c.moveTo(0.11, -0.72)
  c.lineTo(-0.46, 0.105)
  c.lineTo(-0.048, 0.063)
  c.lineTo(-0.26, 0.711)
  c.lineTo(0.494, -0.173)
  c.lineTo(0.063, -0.113)
  c.lineTo(0.36, -0.72)
  c.fill()
  c.restore()

  // Hand-cut label under two strips of tape.
  c.save()
  c.translate(w * 0.53, height * 0.165)
  c.rotate(-0.057)
  c.fillStyle = '#f1dfb7'
  c.beginPath()
  for (let i = 0; i <= 40; i++) c.lineTo(-w * 0.392 + (w * 0.784 * i) / 40, -65 + r() * 5)
  for (let i = 40; i >= 0; i--) c.lineTo(-w * 0.393 + (w * 0.78 * i) / 40, 61 + r() * 5)
  c.closePath()
  c.shadowColor = '#120c08ad'
  c.shadowBlur = 9
  c.shadowOffsetY = 6
  c.fill()
  c.shadowColor = 'transparent'
  c.font = '400 103px ' + flyerFont
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillStyle = '#da5f45'
  c.fillText('PALMARÈS', 3, 6, w * 0.714)
  c.fillStyle = '#21171b'
  c.fillText('PALMARÈS', 0, 2, w * 0.714)
  tape(c, -w * 0.367, -54, 125, 39, -0.57, 567)
  tape(c, w * 0.365, 41, 140, 37, -0.83, 741)
  c.restore()

  for (let i = 0; i < 4400; i++) {
    const x = r() * w,
      y = r() * height
    const rim = Math.min(x, w - x, y, height - y) < 32
    fleck(c, x, y, 0.47 + r() ** 5 * (rim ? 6.3 : 2.75), r() < 0.33 ? '#fbdda76a' : '#0b171748')
  }
  fibre(c, r, w, height)
  c.lineWidth = 8
  c.strokeStyle = '#141c1b'
  c.strokeRect(0, 0, w, height)
  c.lineWidth = 2
  c.strokeStyle = '#d6ba83bb'
  c.setLineDash([5, 5])
  c.beginPath()
  c.roundRect(12, 12, w - 24, height - 24, 13)
  c.stroke()
  jacket = { single, canvas: c.canvas }
  return jacket.canvas
}

// Orthographic rotation about the wire. The camera is just off vertical:
// the outer edge rises as the cover turns and its thickness comes into view.
export function openBook(
  c: Context,
  width: number,
  height: number,
  single: boolean,
  progress: number,
  opacity: number,
  contents: () => void,
) {
  if (progress <= 0) return
  c.save()
  c.globalAlpha = opacity
  drawDesk(c, width, height)
  c.restore()
  const w = leafWidth(single) + 26
  const h = halfHeight(single)
  const top = -h - 24
  const bottom = h + 32
  const arrive = smooth(progress / coverLift)
  const travel = 1 - arrive
  const turn = smooth((progress - coverLift) / (1 - coverLift))
  // On a narrow screen the cover swings all the way behind the wire.
  const angle = Math.PI * (turn + (single ? smooth((turn - 0.5) * 2) : 0))
  const lift = Math.sin(angle)
  const span = Math.cos(angle)
  const tilt = single ? -0.009 : -0.014
  c.save()
  c.translate(w * 0.26 * travel, (height / 2 + h + 170) * travel + Math.abs(lift) * 26)
  c.rotate(tilt - 0.062 * (1 - turn) + 0.244 * travel)
  // Leave room for the tilted corners, particularly on a tall phone.
  const zoom = 1 - Math.abs(lift) * 0.045 - (1 - turn) * (single ? 0.095 : 0.036) - 0.08 * travel
  c.scale(zoom, zoom)
  c.translate(single ? -leafWidth(true) / 2 + 5 : mix(-w / 2, 0, turn), 0)
  if (progress >= 1) {
    paper(c, single)
    contents()
    wire(c, single)
    c.restore()
    return
  }

  // Stationary right half and the closed spine. Clip the left block
  // until its printed face actually turns towards the camera.
  c.save()
  if (!single) {
    c.beginPath()
    c.rect(-32, top - 60, w + 100, bottom - top + 120)
    c.clip()
  }
  paper(c, single)
  if (turn > 0) contents()
  c.restore()

  const rise = 0.099 * lift
  const edge = w * span
  const far = -rise * w
  const depth = 18 * Math.abs(lift)
  if (!single || angle < 1.5 * Math.PI) {
    c.save()
    c.shadowColor = '#0f0909a6'
    c.shadowBlur = 5 + Math.abs(lift) * 27
    c.shadowOffsetX = 6 + Math.abs(lift) * 39
    c.shadowOffsetY = 5 + Math.abs(lift) * 23
    c.fillStyle = '#1a2724'
    c.beginPath()
    c.moveTo(0, top)
    c.lineTo(edge, top + far)
    c.lineTo(edge, bottom + far)
    c.lineTo(0, bottom)
    c.closePath()
    c.fill()
    c.restore()
    if (Math.abs(span) > 0.001) {
      c.save()
      if (span > 0) {
        c.transform(span, -rise, 0, 1, 0, 0)
        c.drawImage(cover(single), 0, top, w, bottom - top)
        c.fillStyle = shade(c, 0, 0, w, 0, '#fee7ad00', '#ffe2ab38', '#ffe2ab00')
        c.globalAlpha = Math.abs(lift)
        c.fillRect(0, top, w, bottom - top)
      } else {
        c.transform(-span, rise, 0, 1, 0, 0)
        c.beginPath()
        c.rect(-w - 51, top - 54, w + 51, bottom - top + 110)
        c.clip()
        if (single) c.scale(-1, 1)
        paper(c, single)
        if (!single) contents()
        c.globalAlpha = 0.48 * Math.abs(lift)
        c.fillStyle = '#502e14'
        c.fillRect(single ? 0 : -w, top, w, bottom - top)
      }
      c.restore()
    }
    if (depth > 0.1) {
      c.fillStyle = shade(
        c,
        edge - depth / 2,
        0,
        edge + depth / 2,
        0,
        '#153834',
        '#81633e',
        '#dbba86',
        '#b2966d',
        '#224a41',
      )
      c.fillRect(edge - depth / 2, top + far + 8, depth, bottom - top - 16)
    }
  }
  wire(c, single)
  c.restore()
}
