import { randomSource, TAU } from '../game/math.ts'

type Ctx = CanvasRenderingContext2D
type Roll = () => number

// Book coordinates start on the wire at the middle of the page. The
// phone folds the front cover back and uses one longer sheet.
export const leafWidth = (single: boolean) => (single ? 694 : 627)
export const halfHeight = (single: boolean) => (single ? 646 : 345)

export function surface(w: number, h: number) {
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  return sheet.getContext('2d')!
}

export function shade(c: Ctx, x: number, y: number, X: number, Y: number, ...inks: string[]) {
  const g = c.createLinearGradient(x, y, X, Y)
  inks.forEach((ink, i) => g.addColorStop(i / (inks.length - 1), ink))
  return g
}

export function fleck(c: Ctx, x: number, y: number, r: number, ink: string) {
  c.fillStyle = ink
  c.beginPath()
  c.ellipse(x, y, r, 0.73 * r, x, 0, TAU)
  c.fill()
}

export function fibre(c: Ctx, r: Roll, w: number, h: number) {
  const strip = surface(233, 239)
  const bits = strip.createImageData(233, 239)
  const d = bits.data
  for (let i = 0; i < d.length; i += 4) {
    const v = r()
    d[i] = d[i + 1] = d[i + 2] = v < 0.5 ? 0 : 255
    d[i + 3] = Math.abs(v - 0.5) * 33
  }
  strip.putImageData(bits, 0, 0)
  c.fillStyle = c.createPattern(strip.canvas, 'repeat')!
  c.fillRect(0, 0, w, h)
}

let desk: HTMLCanvasElement | undefined
function bench() {
  if (desk) return desk
  const w = 1092,
    h = 680,
    c = surface(w, h),
    r = randomSource(96844)
  for (let n = 0; n < 4; n++) {
    const y = (h * n) / 4
    c.save()
    c.translate(0, y)
    c.fillStyle = shade(c, 0, 0, 0, h / 4, '#372117', '#422c23', '#33211c', '#472d24')
    c.fillRect(0, 0, w, h / 4)
    for (let j = 0; j < 1600; j++) {
      const a = r() * 180,
        x = r() * w,
        len = 22 + r() * 320
      c.strokeStyle = r() < 0.5 ? '#11070734' : '#cf805f1c'
      c.lineWidth = r() * 1.42
      c.beginPath()
      c.moveTo(x - len, a)
      c.quadraticCurveTo(x, a + Math.sin(a * 0.12) * 12, x + len, a + r() * 5)
      c.stroke()
    }
    c.fillStyle = '#1b1211'
    c.fillRect(0, 0, w, 3)
    c.fillStyle = '#825742'
    c.fillRect(0, 3, w, 1.4)
    c.restore()
  }
  fibre(c, r, w, h)
  return (desk = c.canvas)
}

function stain(c: Ctx, x: number, y: number, radius: number, r: Roll) {
  c.save()
  c.translate(x, y)
  const tea = c.createRadialGradient(0, 0, 3, 0, 0, radius)
  tea.addColorStop(0, '#b8793900')
  tea.addColorStop(0.85, '#b259260c')
  tea.addColorStop(0.94, '#a259273a')
  tea.addColorStop(1, '#c6762700')
  c.fillStyle = tea
  c.fillRect(-radius, -radius, radius * 2, radius * 2)
  for (let i = 0; i < 560; i++) {
    const t = r() * TAU,
      d = radius * (0.931 + r() * 0.056)
    fleck(c, d * Math.cos(t), d * Math.sin(t), 0.4 + r() * 2.8, '#7c3e140c')
  }
  c.restore()
}

function sheet(c: Ctx, r: Roll, w: number, h: number, left: boolean) {
  c.save()
  if (left) c.scale(-1, 1)
  c.translate(0, -h)
  const H = 2 * h
  // Uneven page block, with torn corners and a dark strip at the spine.
  for (let layer = 8; layer >= 0; layer--) {
    c.save()
    c.translate(layer * 1.9, layer * 1.6)
    c.beginPath()
    c.moveTo(4, 1)
    for (let x = 7; x < w - 9; x += 7) c.lineTo(x, 2 * r() + 1.5 * Math.sin(x * 0.03))
    c.lineTo(w, 7)
    for (let j = 10; j < H - 72; j += 5) c.lineTo(w - 1.6 * r() - Math.sin(j * 0.057), j)
    c.lineTo(w - 3, H - 32)
    c.lineTo(w - (layer > 0 ? 10 : 39), H - 1)
    for (let x = w - 48; x > 5; x -= 10) c.lineTo(x, H - r() * 2 + 1.4 * Math.cos(x * 0.048))
    c.lineTo(5, H)
    c.closePath()
    c.fillStyle = layer
      ? layer % 2
        ? '#ac8658'
        : '#dbbf8d'
      : shade(c, 0, 30, w, H, '#dbbd8b', '#f1dfb4', '#f8ebc8', '#e5c598')
    c.fill()
    c.strokeStyle = '#64472980'
    c.lineWidth = 1
    c.stroke()
    if (layer) {
      c.restore()
      continue
    }
    c.clip()
    // Loose blue squares and a faded margin printed slightly out of true.
    c.strokeStyle = '#55818640'
    c.lineWidth = 0.93
    c.beginPath()
    for (let k = 0; k < w; k += 27) {
      c.moveTo(k + 3, 0)
      c.lineTo(k, H)
    }
    for (let k = 10; k < H; k += 27) {
      c.moveTo(0, k)
      c.lineTo(w, k - 2)
    }
    c.stroke()
    c.fillStyle = '#d83e3a52'
    c.fillRect(51, 0, 1.45, H)
    c.fillRect(56, 0, 0.78, H)
    c.fillStyle = shade(c, 0, 0, 88, 0, '#24100adc', '#643f2074', '#7d501d23', '#b8864b00')
    c.fillRect(0, 0, 88, H)
    c.fillStyle = shade(c, w - 44, 0, w, 0, '#d5964d00', '#91542116', '#66300f42')
    c.fillRect(w - 44, 0, 46, H)
    c.fillStyle = shade(c, 0, H - 68, 0, H, '#c6975900', '#7c3a1038')
    c.fillRect(0, H - 68, w, 70)
    stain(c, w - 14, left ? H - 118 : 56, left ? 107 : 87, r)
    for (let k = 0; k < 1960; k++) {
      const x = r() * w,
        y = r() * H
      const rad = r() ** 4 * (x > w - 64 || y < 54 || y > H - 72 ? 2.6 : 0.96)
      fleck(c, x, y, rad + 0.2, r() < 0.27 ? '#fffada6d' : '#6c361232')
    }
    // Dirt blown from the course, with a broken crease across each corner.
    for (const [x, y] of [
      [w - 13, 47],
      [36, H - 78],
      [w - 17, H - 54],
      [102, 13],
    ]) {
      for (let i = 0; i < 142; i++) {
        const d = r() ** 2 * 84,
          t = r() * TAU
        fleck(c, x + d * Math.cos(t), y + d * Math.sin(t), 0.32 + 4.5 * r() ** 5, i % 5 ? '#471e103e' : '#47291265')
      }
    }
    for (let i = 0; i < 8; i++) {
      c.save()
      c.translate(w, i % 2 ? H : 0)
      c.rotate((i % 2 ? 1 : -1) * (0.42 + r() * 0.89))
      const y = (i % 2 ? -1 : 1) * (18 + r() * 74)
      c.fillStyle = shade(c, 0, y, 0, y + 9, '#e2b98300', '#96643836', '#fff5c978', '#ecc48700')
      c.fillRect(-211, y, 238, 9)
      c.restore()
    }
    fibre(c, r, w, H)
    c.restore()
  }
  c.shadowColor = '#311c13aa'
  c.shadowBlur = 6
  c.shadowOffsetY = 3
  c.fillStyle = shade(c, w - 4, H - 8, w - 44, H - 48, '#93602f', '#ffe6aa', '#d1ac71')
  c.beginPath()
  c.moveTo(w - 42, H)
  c.quadraticCurveTo(w - 39, H - 21, w - 31, H - 35)
  c.lineTo(w - 2, H - 37)
  c.closePath()
  c.fill()
  c.restore()
}

function binding(c: Ctx, h: number, single: boolean) {
  c.save()
  const n = single ? 24 : 14
  for (let i = 0; i < n; i++) {
    const y = ((i - (n - 1) / 2) * (h * 2 - 80)) / (n - 1)
    c.save()
    c.translate(0, y)
    for (const direction of [-1, 1]) {
      const x = direction * (single && direction < 0 ? 21 : 25)
      fleck(c, x, 2, 10.7, '#fff2d7a3')
      fleck(c, x, 0, 10.2, '#7c5332')
      fleck(c, x, -1, 8.2, '#261e18')
    }
    // Twin wire loops. Offset the two highlights to catch the bench light.
    for (const dy of [-3.8, 3.8]) {
      c.beginPath()
      c.moveTo(single ? -21 : -25, dy)
      c.bezierCurveTo(-24, dy - 17, 23, dy - 17, 25, dy)
      c.lineCap = 'round'
      c.strokeStyle = '#191512'
      c.lineWidth = 6.35
      c.shadowColor = '#260e06d6'
      c.shadowBlur = 4
      c.shadowOffsetY = 7
      c.shadowOffsetX = 2
      c.stroke()
      c.shadowColor = 'transparent'
      c.lineWidth = 4.2
      c.strokeStyle = shade(
        c,
        -25,
        0,
        26,
        3,
        '#4f4330',
        '#d7bc9b',
        '#473e30',
        '#cdbfae',
        '#fff8df',
        '#827869',
        '#524337',
      )
      c.stroke()
    }
    c.restore()
  }
  c.restore()
}

let cached: { single: boolean; back: HTMLCanvasElement; wire: HTMLCanvasElement } | undefined
function bind(single: boolean) {
  if (cached?.single === single) return cached
  const w = leafWidth(single),
    h = halfHeight(single),
    r = randomSource(86254)
  const width = single ? 812 : 1400
  const ratio = 1.28
  const c = surface(Math.ceil(width * ratio), Math.ceil((2 * h + 120) * ratio))
  c.scale(ratio, ratio)
  c.translate(single ? 59 : width / 2, h + 60)
  c.save()
  const x = single ? -32 : -w - 26,
    length = w + 26 - x
  c.beginPath()
  c.roundRect(x, -h - 24, length, 2 * h + 56, 18)
  c.fillStyle = shade(c, x, -h, w, h, '#42564a', '#284943', '#153031', '#32574f')
  c.shadowColor = '#0b0706eb'
  c.shadowBlur = 31
  c.shadowOffsetX = 6
  c.shadowOffsetY = 15
  c.fill()
  c.shadowColor = 'transparent'
  c.lineWidth = 6
  c.strokeStyle = '#192826'
  c.stroke()
  c.lineWidth = 2
  c.strokeStyle = '#928266'
  c.stroke()
  c.clip()
  c.beginPath()
  c.roundRect(x + 9, -h - 14, length - 18, 2 * h + 36, 12)
  c.setLineDash([5, 5])
  c.strokeStyle = '#d8bc84a6'
  c.lineWidth = 1.9
  c.stroke()
  for (let i = 0; i < 1300; i++) {
    const Y = i % 2 ? h + 31 : -h - 23
    fleck(c, x + r() * length, Y + (r() - 0.5) * 8, 0.4 + r() ** 4 * 3, '#dcc78a8f')
    fleck(c, (i % 2 ? x : w + 26) + (r() - 0.5) * 8, r() * h * 2 - h, 0.3 + r() ** 5 * 4, '#d8b78788')
  }
  c.translate(x, -h - 26)
  fibre(c, r, length, 2 * h + 58)
  c.restore()
  if (!single) sheet(c, r, w, h, true)
  sheet(c, r, w, h, false)
  const wire = surface(106, Math.ceil(h * ratio * 2))
  wire.scale(ratio, ratio)
  wire.translate(41, h)
  binding(wire, h, single)
  return (cached = { single, back: c.canvas, wire: wire.canvas })
}

export function drawDesk(c: Ctx, w: number, h: number) {
  c.save()
  c.rotate(0.047)
  c.fillStyle = c.createPattern(bench(), 'repeat')!
  c.fillRect(-w, -h, w * 2, h * 2)
  c.restore()
  const shade = c.createRadialGradient(0, 0, 115, 0, 0, Math.max(w, h) * 0.68)
  shade.addColorStop(0, '#180b0400')
  shade.addColorStop(1, '#090507b8')
  c.fillStyle = shade
  c.fillRect(-w, -h, w * 2, h * 2)
}

export function paper(c: Ctx, single: boolean) {
  const H = halfHeight(single)
  c.drawImage(bind(single).back, single ? -59 : -700, -H - 60, single ? 812 : 1400, 2 * H + 120)
}

export function wire(c: Ctx, single: boolean) {
  const H = halfHeight(single)
  c.drawImage(bind(single).wire, -41, -H, 83, 2 * H)
}

// Hand-torn semi-transparent masking tape with fibres along the long edge.
export function tape(c: Ctx, x: number, y: number, length: number, height: number, rotation: number, seed: number) {
  const r = randomSource(seed)
  c.save()
  c.translate(x, y)
  c.rotate(rotation)
  c.translate(-length / 2, -height / 2)
  c.beginPath()
  c.moveTo(0, 0)
  for (let i = 0; i <= 16; i++) c.lineTo(length - 6 * r(), (height * i) / 16)
  for (let i = 16; i >= 0; i--) c.lineTo(6 * r(), (height * i) / 16)
  c.closePath()
  c.fillStyle = shade(c, 0, 0, 0, height, '#fff4cae5', '#d3b37dad', '#ead09ed9', '#d7c080cc', '#fff4c8c5')
  c.shadowColor = '#200f0566'
  c.shadowBlur = 2
  c.shadowOffsetY = 1.7
  c.fill()
  c.shadowColor = 'transparent'
  c.clip()
  for (let i = 0; i < 27; i++) {
    c.fillStyle = i % 2 ? '#fffede28' : '#6a411a11'
    c.fillRect(0, height * r(), length, 0.74 * r())
  }
  for (let i = 0; i < 16; i++) fleck(c, length * r(), r() * height, 0.4 + r(), i % 2 ? '#88674733' : '#ffeaaf44')
  c.restore()
}
