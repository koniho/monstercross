import { dark, gold, paper, pink, teal, aqua, rose, type Ink } from './ink.ts'

// Die-cut alley cat sticker. The split ear and the lightning bolt face
// the same way as the rider's cap on the training patch.
export function alleyBadge(g: Ink, x: number, y: number, size: number, beat: number, locked: boolean) {
  const { c } = g
  c.save()
  c.translate(x, y)
  c.scale(size / 120, size / 120)
  c.rotate(-0.12 + 0.05 * beat)
  const accent = locked ? '#8d8279' : pink
  const glow = locked ? '#c6bcae' : teal
  const face = locked ? '#554e4b' : dark
  const eyes = locked ? paper : gold
  g.circle(0, 2, 51, accent)
  const cut = [
    -42, -48, -15, -30, 13, -30, 43, -50, 41, -29, 34, -24, 41, -24, 38, -5, 46, 4, 39, 5, 46, 19, 32, 16, 35, 24, 10,
    41, -4, 46, -27, 32, -36, 22, -32, 18, -47, 22, -40, 8, -48, 5, -39, -6,
  ]
  g.poly(cut, face, paper, 7)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    g.poly([22, -26, 36, -37, 32, -15], glow)
    g.poly([5, 6, 29, -5, 25, 6, 17, 11, 9, 10], eyes)
    g.poly([16, -1, 20, -2, 17, 9, 15, 10], face)
    g.line([5, 19, 12, 23, 18, 19], paper, 2.5)
    g.poly([13, 23, 8, 25, 12, 31], paper)
    for (const dy of [0, 10]) {
      const whisker = [25, 14 + dy * 0.42, 58, 8 + dy * 1.8]
      g.line(whisker, face, 6)
      g.line(whisker, paper, 2.5)
    }
    c.restore()
  }
  g.poly([-6, 12, 6, 12, 0, 19], accent)
  g.poly([-1, -36, 14, -36, 2, -21, 12, -22, -9, -3, -4, -16, -13, -14], eyes)
  c.restore()
}

// A chainring, a cracked skull and a backwards courier cap, printed as one patch.
export function trainingBadge(g: Ink, x: number, y: number, size: number, beat: number) {
  const { c } = g
  c.save()
  c.translate(x, y)
  c.scale(size / 120, size / 120)
  c.rotate(-0.1 + beat * 0.055)
  c.save()
  c.rotate(beat * 0.12)
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8)
    g.poly([-7, -47, -5, -55, 5, -55, 7, -47], teal)
  }
  g.circle(0, 0, 50, teal)
  g.circle(0, 0, 42, dark)
  c.restore()
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, 1)
    g.poly([22, 6, 77, -27, 61, -2, 81, -7, 28, 31, 45, 9], gold, dark, 7)
    g.line([50, -24, 63, -36], paper, 4)
    g.line([54, 26, 66, 32], pink, 5)
    c.restore()
  }
  g.poly(
    [-34, -8, -25, -27, 12, -31, 32, -15, 34, 8, 27, 20, 20, 21, 15, 38, -12, 35, -19, 23, -29, 18],
    paper,
    dark,
    8,
  )
  g.poly([28, -12, 34, 8, 27, 20, 20, 21, 15, 38, 9, 37, 13, 18, 23, 14], rose)
  g.poly([-26, -5, -5, 2, -7, 11, -18, 13, -26, 7], dark)
  g.poly([6, 2, 26, -5, 25, 7, 17, 12, 8, 10], dark)
  g.poly([1, 9, -5, 20, 6, 20], dark)
  for (const i of [-1, 0, 1]) g.line([i * 8 - 1, 26, i * 8 - 2, 37], dark, 3)
  g.line([-27, -13, -17, -10, -11, -16, -4, -11], dark, 3)
  g.poly(
    [-34, -19, -29, -34, -12, -44, 12, -43, 30, -32, 35, -15, 9, -20, -39, -14, -59, -17, -49, -23],
    pink,
    dark,
    7,
  )
  g.poly([-15, -42, 9, -43, 20, -39, 1, -35, -7, -24, -28, -20], rose)
  g.poly([-3, -21, 3, -31, 13, -31, 19, -20], dark)
  g.line([-35, -18, -11, -22, 15, -22, 33, -16], aqua, 5)
  c.restore()
}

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
      // Iowa show barn with a brass loft window and cross-braced doors.
      g.poly([-26, 25, -26, -4, -16, -20, 0, -28, 18, -20, 26, -4, 26, 25], pink, dark, 6)
      g.line([-31, -2, -18, -20, 0, -29, 19, -20, 31, -2], dark, 10)
      g.line([-31, -2, -18, -20, 0, -29, 19, -20, 31, -2], paper, 4)
      g.circle(0, -12, 6, gold, dark, 3)
      g.poly([-15, 1, 15, 1, 15, 25, -15, 25], teal, paper, 4)
      g.line([-14, 2, 14, 24], paper, 4)
      g.line([-14, 24, 14, 2], paper, 4)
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
    case 8:
      // Silver antlers around an orange shield echo the forest prize.
      for (const s of [1, -1]) {
        c.save()
        c.scale(s, 1)
        g.line([8, 0, 20, -8, 30, -21, 30, -31], paper, 5)
        g.line([21, -11, 15, -19, 15, -29], paper, 5)
        g.line([11, -4, 4, -18], paper, 4)
        c.restore()
      }
      g.poly([-18, 1, 0, -10, 18, 1, 6, 30, -6, 30], '#ff7924', dark, 5)
      for (const s of [1, -1]) g.poly([13 * s, 2, 3 * s, 6, 7 * s, 13], dark)
      g.line([0, 15, 0, 25], dark, 4)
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
