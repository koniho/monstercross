import { mix, randomSource, smooth, TAU } from '../game/math.ts'
import { Ink, dark, paper, gold, drawLogo, teal, pink, shade } from './ink.ts'

// Keep the original attacks from Monstercross.mp3 on the logo and ink.
const kicks = [0.868, 1.272]
function hit(t: number, at: number, duration = 0.205) {
  const p = (t - at) / duration
  return p < 0 || p > 1 ? 0 : (1 - p) ** 2
}
export function pulse(time: number) {
  if (time < 0.065) return 0
  return hit((time - 0.065) % 0.4, 0, 0.25)
}

function streaks(g: Ink, w: number, h: number, t: number, punch: number) {
  const random = randomSource(417)
  const c = g.c
  c.save()
  c.translate(w / 2, h * 0.49)
  for (let i = 0; i < 61; i++) {
    const angle = (i * TAU) / 61 + random() * 0.12
    const s = Math.sin(angle),
      co = Math.cos(angle)
    const outer = Math.min((0.57 * w) / Math.abs(co), (0.58 * h) / Math.abs(s))
    const inner = outer * (0.63 + ((random() + t * 0.52) % 1) * 0.33 - punch * 0.13)
    const width = 2.6 + 16 * random() ** 2
    g.poly(
      [co * inner, s * inner, co * outer - s * width, s * outer + co * width, co * outer, s * outer],
      i % 4 === 0 ? gold : i % 7 === 1 ? paper : dark,
    )
  }
  c.restore()
}

export function drawOpening(
  g: Ink,
  w: number,
  h: number,
  t: number,
  pad: boolean,
  start: { x: number; y: number; scale: number; tall: boolean },
) {
  const c = g.c
  const windUp = smooth((t - 0.042) / 0.32)
  const up = smooth((t - 0.543) / 0.29)
  const downbeat = hit(t, 0.065, 0.28) + hit(t, 0.574, 0.31) + hit(t, 1.666, 0.33)
  const accent = downbeat + Math.max(...kicks.map((a) => hit(t, a)))
  const fade = smooth((t - 0.1) / 0.45)
  const settled = Math.min(w / 952, h / 670)
  const middle = h / 2
  const reveal = Math.min(w / 818, h / 564)
  const titleY = middle - h * 0.031
  c.save()
  c.globalAlpha = fade * 0.77
  g.rect(0, 0, w, h, dark)
  g.dots(0, 0, w, h, shade, 15, 4)
  streaks(g, w, h, t, accent)
  c.restore()
  c.save()
  c.translate(
    mix(start.x, w / 2, windUp) + 5 * accent * Math.sin(t * 98),
    mix(mix(start.y, middle - 12, windUp), titleY, up) + accent * 6 * Math.cos(t * 68),
  )
  c.rotate(-0.049 * downbeat + hit(t, 0.249) * 0.042 - hit(t, 0.404) * 0.032)
  const scale =
    mix(mix(start.scale, reveal, windUp), settled, up) +
    (mix(0.015, 0.095, windUp) - up * 0.055) * downbeat +
    0.032 * accent
  drawLogo(g, 0, 0, scale, accent, t > 0.214)
  c.restore()
  if (t > 0.31) {
    c.save()
    c.translate(w, h)
    const size = g.showButtonKeys ? 1 : start.tall ? 2.44 : 1.25
    c.scale(size, size)
    g.panel(-180, -61, 174, 45, dark, 12)
    g.label(!g.showButtonKeys ? 'TAP TO SKIP' : pad ? 'A    SKIP' : 'J    SKIP', -94, -40, 23, paper, 'center')
    c.restore()
  }
  const wipe = smooth((t - 2.015) / 0.23)
  if (wipe > 0) {
    const edge = (w + h * 0.37 + 210) * wipe - 130
    for (const [j, color] of [teal, pink, dark].entries()) {
      const x = edge - j * 49
      g.poly([-10, 0, x, 0, x - h * 0.37, h, -10, h], color)
    }
  }
}
