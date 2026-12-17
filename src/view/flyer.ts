import { randomSource, TAU } from '../game/math.ts'
import { dark, paper, teal, pink, rose, flyerFont, type Ink } from './ink.ts'

export function disc(g: Ink, t = 0, beat = 0) {
  const c = g.c
  g.circle(0, 0, 439 + beat * 5, pink)
  c.save()
  c.beginPath()
  c.arc(0, 0, 438, 0, TAU)
  c.clip()
  c.rotate(-t * 0.074)
  for (let i = 0; i < 54; ++i) {
    c.rotate(TAU / 54)
    g.line([0, 0, 446, 11], rose, i % 3 ? 2 : 6)
  }
  c.restore()
  c.beginPath()
  c.arc(0, 0, 454, -3.1, 0.33)
  c.lineWidth = 7
  c.strokeStyle = pink
  c.stroke()
}

export function mesh(g: Ink, tall = false) {
  const c = g.c
  // The corner is screened with a coarse square mesh like a race flyer.
  c.save()
  c.rotate(-0.176)
  const mesh = tall ? 25 : 13
  c.fillStyle = teal
  c.beginPath()
  for (let row = 0; row < 17; row++)
    for (let col = -2; col < 33; col++) {
      const s = mesh * (0.95 - row * 0.054 - col * 0.015)
      if (s > 1) c.rect(col * mesh, row * mesh, s, s)
    }
  c.fill()
  c.restore()
}

export function tear(g: Ink, w: number, h: number, y: number, tall = false) {
  const rng = randomSource(2379)
  const points = [0, h, 0, y]
  for (let i = 0; i <= 154; ++i) {
    const x = (w * i) / 154
    const offset = (Math.sin(i * 0.21) * 2 + rng() * 7 + rng() ** 16 * 13) * (tall ? 1.83 : 1)
    points.push(x, y + offset)
  }
  points.push(w, h)
  g.poly(points, dark)
}

// The spotlight and the angled road use the same plates as the title.
export function spotlight(g: Ink, w: number, h: number, x: number, y: number, size: number, t = 0, beat = 0) {
  const c = g.c
  g.rect(0, 0, w, h, paper)
  c.save()
  c.translate(x, y)
  c.rotate(-0.16)
  c.scale(size / 878, size / 878)
  disc(g, t, beat)
  c.rotate(-0.102)
  g.poly([-3600, 209, 3600, 65, 3600, 3600, -3600, 3600], teal)
  for (const [offset, weight] of [
    [28, 9],
    [51, 3],
  ])
    g.line([-3600, 209 - offset, 3600, 65 - offset], teal, weight)
  for (let i = 0; i < 13; i++) {
    const start = (i - 6) * 121
    g.line([start, 139 - start * 0.02, start * 3 + 390, 1600], paper, i % 3 === 0 ? 6 : 2.3)
  }
  c.restore()
}

export function splitFlyer(
  g: Ink,
  w: number,
  h: number,
  x: number,
  cx: number,
  cy: number,
  diameter: number,
  t = 0,
  beat = 0,
) {
  spotlight(g, w, h, cx, cy, diameter, t, beat)
  mesh(g)
  g.poly([x - 20, 0, w, 0, w, h, x - 90, h], paper)
  g.line([x - 25, 0, x - 95, h], dark, 11)
  g.line([x - 38, 0, x - 108, h], pink, 6)
}

export function riderName(g: Ink, name: string, x: number, y: number, size: number, max: number) {
  g.text(name, x + size * 0.045, y + size * 0.055, size, pink, 'center', flyerFont, max, size * 0.14)
  g.text(name, x, y, size, paper, 'center', flyerFont, max, size * 0.09)
}
