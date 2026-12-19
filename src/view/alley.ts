import type { Batch } from './batch.ts'
import type { Signs } from './venue.ts'
import { randomSource } from '../game/math.ts'

const ink = '#252638',
  cream = '#ffebc3',
  steel = '#727888',
  yellow = '#ffc121',
  teal = '#13b5b1',
  red = '#cf3a54'

// Sunset behind Chicago's loading docks. Tall structures stay beyond the
// north kerb so the near side of each turn is visible from the race camera.
export function railYard(b: Batch, offRoad: (x: number, z: number, radius: number) => boolean, signs: Signs) {
  const random = randomSource(8805)
  const props: { x: number; z: number; radius: number }[] = []
  for (let i = -5; i <= 5; ++i) {
    const x = i * 14.6
    const z = -56 - random() * 4
    const h = 10 + random() * 15
    b.box(i % 2 === 0 ? '#673341' : '#96443e', x, h * 0.5, z, 14.5, h, 13)
    b.box(ink, x, h, z, 14.8, 0.54, 13.3)
    b.box(steel, x + 3, h + 0.95, z + 1, 3.5, 1.6, 3)
    for (let j = 1; j < h / 3.3; ++j) {
      for (let k = 0; k < 5; k++) {
        b.box(ink, x - 5.6 + k * 2.8, 3.15 * j, z + 6.51, 2.3, 2, 0.1)
        b.box(random() > 0.52 ? '#f99748' : '#4e546a', x - 5.6 + k * 2.8, 3.15 * j + 0.16, z + 6.59, 1.99, 1.47, 0.12)
      }
    }
    if (i % 3 === 0) {
      for (const dx of [-1, 1]) b.box(ink, x + dx * 1.1, h + 1.76, z, 0.3, 3.6, 0.37)
      b.part('tube', '#93513a', x, h + 5, z, 2.23, 4.2, 2.23)
      for (const dy of [-1.6, 0, 1.6]) b.part('tube', ink, x, h + 5 + dy, z, 2.31, 0.18, 2.31)
      b.part('cone', steel, x, h + 7.75, z, 2.52, 1.63, 2.52)
    }
  }
  // Elevated tracks with riveted columns and a silver train.
  b.box(ink, 0, 4.98, -44, 161, 0.54, 4.7)
  b.box('#ba7352', 0, 5.18, -41.6, 161, 0.38, 0.23)
  for (let i = -7; i <= 7; i++) {
    const x = i * 11
    b.box(ink, x, 2.45, -43, 0.62, 4.9, 0.74)
    for (const dir of [-1, 1]) b.box('#493547', x + dir * 1.15, 3.72, -43, 3.35, 0.34, 0.53, 0, 0, dir * 0.82)
  }
  for (let i = -3; i < 3; i++) {
    const x = 13 * i
    b.box('#acacb2', x, 7.12, -44, 12.6, 3.05, 3.8)
    b.box(steel, x, 8.69, -44, 12.56, 0.16, 3.65)
    b.box(teal, x, 6.24, -42.07, 12.6, 0.26, 0.09)
    for (let j = -3; j <= 3; j++) b.box(ink, x + j * 1.68, 7.57, -42.03, 1.32, 1.12, 0.13)
  }
  for (const [x, z, width] of [
    [-15, -18, 21],
    [16, 13, 28],
    [-3, 12, 8],
    [34, -10, 12],
    [-31, 1, 17],
  ]) {
    const bays = Math.floor(width / 5.5)
    b.box('#874036', x, 1.41, z, width, 2.86, 4.1)
    b.box(ink, x, 2.93, z, width + 0.22, 0.38, 4.36)
    b.box('#65616c', x, 3.14, z, width - 0.41, 0.08, 3.84)
    for (let j = 0; j < bays; j++) {
      const px = x + (j - (bays - 1) / 2) * 5.5
      props.push({ x: px, z, radius: 3.5 })
      b.box(ink, px, 1.24, z + 2.06, 4.78, 2.56, 0.09)
      b.box(steel, px, 1.21, z + 2.12, 4.4, 2.36, 0.09)
      for (let k = 1; k < 7; k++) b.box('#4f4958', px, k * 0.32, z + 2.19, 4.32, 0.06, 0.09)
      b.box(yellow, px, 2.57, z + 2.16, 2.14, 0.18, 0.28)
      for (const dir of [-1, 1]) b.part('tube', yellow, px + dir * 2.32, 0.5, z + 2.42, 0.105, 1, 0.105)
    }
  }
  signs.put('ALLEY CAT', [18, 3.63, 14.8], 0, 10, 2, ink, yellow, -0.78)
  signs.put('SAME DAY', [-15, 3.59, -16.3], 0, 9, 1.82, red, cream, -0.74)
  signs.put('DISPATCH', [-31, 3.62, 2.44], 0, 9, 1.75, ink, teal, -0.75)
  // Low corrugated freight containers frame the open blocks.
  for (let i = 0; i < 148; ++i) {
    const x = random() * 132 - 66,
      z = random() * 74 - 39
    if (!offRoad(x, z, 5.1) || props.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + 4.25)) continue
    const paint = [red, teal, yellow, '#bc5337'][i % 4]
    props.push({ x, z, radius: 4.12 })
    b.push(x, 0, z, 0, random() > 0.55 ? 0 : Math.PI / 2)
    b.box(ink, 0, 1, 0, 7.92, 2.07, 2.94)
    b.box(paint, 0, 1.08, 0, 7.82, 2, 3)
    for (let k = -8; k <= 8; ++k) {
      b.box(paint, k * 0.44, 2.09, 0, 0.19, 0.13, 2.94)
      b.box(paint, k * 0.44, 1.06, 1.5, 0.19, 1.84, 0.13)
    }
    for (const sign of [-1, 1]) b.box(cream, sign * 3.63, 1.13, 1.6, 0.15, 1.8, 0.06)
    b.pop()
  }
  return props
}
