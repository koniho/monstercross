import { dark, gold, paper, pink, teal, aqua, rose, type Ink } from './ink.ts'

export function lapBell(g: Ink, x: number, y: number, size: number, swing: number) {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(size / 64, size / 64)
  c.rotate(-0.25 + swing)
  g.circle(0, -18, 10, dark, paper, 6)
  g.circle(3 - 9 * swing, 20, 8, gold, dark, 6)
  g.poly([-12, -15, 12, -15, 22, 16, -22, 16], gold, dark, 7)
  g.poly([6, -14, 12, -14, 21, 15, 9, 15], pink)
  g.line([-8, -9, -12, 7], paper, 4)
  g.line([-21, 14, 21, 14], dark, 4)
  for (const d of [-1, 1]) {
    g.line([d * 21, -9, d * 28, -16], paper, 4)
    g.line([d * 25, 0, d * 33, -2], paper, 4)
  }
  c.restore()
}

// Small ink stamps on the route cards, drawn at the same scale as the bell.
export function stageBadge(g: Ink, stage: number, x: number, y: number, size: number, beat: number) {
  if (!stage) return lapBell(g, x, y, size, beat * 0.14)
  const { c } = g
  c.save()
  c.translate(x, y)
  c.scale(size / 64, size / 64)
  c.rotate(-0.12 + beat * 0.07)
  switch (stage) {
    case 1:
      // Pennant at the top of a steep, stepped skyline.
      g.line([3, -7, 3, -32], paper, 4)
      g.poly([4, -32, 29, -24, 4, -18], pink, dark, 4)
      g.poly([-32, 22, -16, 0, -10, 5, 3, -16, 30, 22], aqua, dark, 7)
      g.poly([3, -16, 30, 22, 6, 22, -1, 14, 6, 12, 1, 3, 6, 2], teal)
      g.line([-31, 21, -16, 0, -9, 6, 3, -16, 29, 21, -31, 21], paper, 3)
      break
    case 2:
      for (const d of [-12, 10]) {
        g.poly([d - 15, -23, d + 1, -23, d + 19, 0, d, 22, d - 16, 22, d + 2, 0], d < 0 ? pink : gold, dark, 7)
        g.line([d - 11, -20, d, -20, d + 9, -9], paper, 3)
      }
      break
    case 3:
      g.line([-16, 26, -16, -22], paper, 4)
      g.circle(-16, -22, 4, gold)
      g.line([-28, -12, -15, -14, -3, -20], paper, 3)
      g.line([-16, -14, -1, 0], paper, 3)
      g.poly([-4, -25, 31, -17, 29, -6, -3, 0], pink, dark, 6)
      g.poly([5, -23, 13, -21, 12, -3, 5, -1], paper)
      g.poly([21, -19, 28, -18, 27, -6, 20, -5], paper)
      g.line([-6, 9, 22, 8], paper, 3)
      g.line([1, 18, 14, 17], paper, 3)
      break
    case 4:
      g.poly([-32, 17, -16, 9, -26, -10, -6, 4, 1, -21, 10, 4, 29, -13, 18, 9, 32, 18, 12, 23, -9, 23], pink, dark, 7)
      g.poly([-28, 17, -11, 12, 2, 15, 12, 10, 27, 17, 13, 21, -12, 21], rose)
      g.line([-13, 15, -1, 17, 7, 15], paper, 3)
      for (const [x, y, r] of [
        [-19, -19, 4],
        [14, -12, 3],
        [24, -24, 3],
        [-9, -9, 2],
      ])
        g.circle(x, y, r, gold)
      break
    case 6:
      // Chicago flag, with four six-point stars between the blue stripes.
      g.poly([-36, -24, 36, -24, 36, 24, -36, 24], paper, dark, 6)
      for (const y of [-15, 9]) g.rect(-33, y, 66, 6, '#43bce4')
      for (const x of [-24, -8, 8, 24]) {
        const points: number[] = []
        for (let j = 0; j < 12; j++) {
          const angle = (j * Math.PI) / 6
          const r = j % 2 ? 3.2 : 8
          points.push(x + r * Math.sin(angle), r * Math.cos(angle))
        }
        g.poly(points, '#d12b3b')
      }
      break
    case 7:
      // Flaming pair of dice on the night race poster.
      g.poly([-24, 11, -32, -14, -19, -8, -22, -28, -4, -18, 7, -35, 11, -16, 29, -22, 20, 13], pink, dark, 5)
      g.poly([-18, 7, -18, -14, -5, -4, 4, -23, 7, -3, 20, -10, 13, 11], gold)
      c.rotate(-0.21)
      g.rect(-31, -6, 29, 29, paper)
      for (const n of [-8, 0, 8]) g.circle(-16 + n, 9 + n, 3.2, dark)
      c.rotate(0.55)
      g.rect(-1, -12, 29, 29, rose)
      for (const n of [-7, 7]) for (const m of [-7, 7]) g.circle(14 + n, 3 + m, 3.3, dark)
      break
    case 5:
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3)
        g.line([0, 0, 0, -29], aqua, 5)
        g.line([-9, -21, 0, -13, 9, -21], paper, 4)
      }
      g.circle(0, 0, 6, paper, dark, 4)
      break
  }
  c.restore()
}
