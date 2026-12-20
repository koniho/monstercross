import type { Batch } from './batch.ts'
import type { Ink } from './ink.ts'
import { pink, empty, paper, gold, dark, aqua, rose, teal as inkTeal } from '../palette.ts'
import { TAU } from '../game/math.ts'
import type { HandupKind } from '../game/rider.ts'

const black = '#151825',
  steel = '#b5c3c2',
  cream = '#fff2c4',
  red = '#ed2d41',
  teal = '#13cab8',
  amber = '#ffb826'

// A simplified stamp for the can at racing scale. The same crossed
// spanners and red heart are embossed on both sides of its 3D model.
export function stamp(g: Ink, x: number, y: number, size: number, filled = true) {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(size / 32, size / 32)
  for (const sign of [-1, 1]) {
    g.line([-sign * 12, 12, sign * 12, -12], filled ? paper : empty, 3)
    g.circle(sign * 12, -12, 3, filled ? paper : empty)
    g.circle(sign * 12, -12, 1.3, black)
  }
  c.beginPath()
  c.moveTo(0, 11)
  c.bezierCurveTo(-4, 8, -13, 0, -12, -6)
  c.bezierCurveTo(-11, -13, -4, -12, 0, -7)
  c.bezierCurveTo(5, -14, 13, -12, 12, -5)
  c.bezierCurveTo(12, 1, 6, 6, 0, 11)
  c.closePath()
  c.lineWidth = 3.5
  c.strokeStyle = black
  c.stroke()
  c.fillStyle = filled ? pink : empty
  c.fill()
  if (filled) g.line([-8, -5, -6, -7, -4, -6], cream, 2)
  c.restore()
}

export function handupToken(g: Ink, kind: HandupKind, x: number, y: number, r: number) {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(r / 18, r / 18)
  const face = { cash: inkTeal, drink: dark, waffle: gold, donut: rose, bell: gold }[kind]
  g.circle(0, 1, 19, dark, paper, 3.6)
  g.circle(0, 0, 16, face)
  if (kind === 'drink') stamp(g, 0, 0, 28)
  if (kind === 'cash') g.text('$', 0, 0, 32, dark, 'center')
  if (kind === 'waffle') {
    for (let i = -1; i < 2; i++) {
      g.line([-10, 6 * i, 10, 6 * i], dark, 2)
      g.line([6 * i, -10, 6 * i, 10], dark, 2)
    }
  }
  if (kind === 'donut') {
    g.circle(0, 0, 6, dark)
    for (let i = 0; i < 9; ++i)
      g.circle(Math.cos((i * TAU) / 9) * 11, Math.sin((i * TAU) / 9) * 11, 1.6, i % 2 ? aqua : paper)
  }
  if (kind === 'bell') {
    g.poly([-11, 7, -8, 4, -6, -6, -2, -9, 2, -9, 6, -6, 8, 4, 11, 7], dark)
    g.circle(0, 9, 3, dark)
  }
  c.restore()
}

export function crossedHeart(b: Batch) {
  b.part('tube', '#102635', 0, 0, 0, 0.102, 0.408, 0.102)
  for (const sign of [-1, 1]) {
    b.part('tube', steel, 0, 0.211 * sign, 0, 0.097, 0.023, 0.097)
    b.part('tube', teal, 0, 0.183 * sign, 0, 0.104, 0.025, 0.104)
    b.part('tube', amber, 0, 0.153 * sign, 0, 0.103, 0.012, 0.103)
    for (const d of [-1, 1]) {
      b.box(cream, 0, -0.04, sign * 0.102, 0.019, 0.203, 0.008, 0, 0, d * 0.689)
      b.ball(red, d * 0.029, -0.031, sign * 0.105, 0.046, 0.053, 0.009)
    }
    b.box(red, 0, -0.063, sign * 0.106, 0.083, 0.083, 0.013, 0, 0, Math.PI / 4)
    b.box(cream, 0, 0.106, sign * 0.101, 0.139, 0.03, 0.011)
    b.box(cream, 0, 0.065, sign * 0.101, 0.122, 0.03, 0.011)
  }
  b.part('rim', steel, 0, 0.226, 0, 0.031, 0.049, 0.093, Math.PI / 2)
}

// Each item has a grip at its origin so it can change hands mid-stride.
export function provision(b: Batch, kind: HandupKind) {
  switch (kind) {
    case 'drink':
      return crossedHeart(b)
    case 'bell':
      b.part('taper', amber, 0, 0.045, 0, 0.16, 0.26, 0.132)
      b.part('tube', black, 0, -0.09, 0, 0.166, 0.03, 0.142)
      b.ball(steel, 0, -0.119, 0, 0.052)
      b.part('rim', amber, 0, 0.19, 0, 0.064, 0.071, 0.23)
      break
    case 'donut':
      b.part('tire', '#b75526', 0, 0.035, 0, 0.31, 0.31, 0.53)
      b.part('tire', '#ff72bb', 0, 0.043, 0.032, 0.31, 0.31, 0.43)
      for (let i = 0; i < 7; i++)
        b.box(
          i % 2 ? cream : teal,
          0.153 * Math.sin(i * 0.9),
          0.043 + 0.153 * Math.cos(i * 0.9),
          0.098,
          0.04,
          0.016,
          0.015,
          0,
          0,
          i * 1.75,
        )
      break
    case 'waffle':
      b.box('#ab451d', 0, 0.05, 0, 0.33, 0.33, 0.08)
      for (let i = -2; i <= 2; i++) {
        b.box(amber, i * 0.073, 0.05, 0, 0.025, 0.33, 0.1)
        b.box(amber, 0, 0.05 + i * 0.073, 0, 0.33, 0.025, 0.1)
      }
      break
    case 'cash':
      b.box('#089651', 0, 0.068, 0, 0.24, 0.43, 0.06)
      b.box('#8aff9e', 0, 0.068, 0, 0.204, 0.385, 0.066)
      b.ball('#089651', 0, 0.068, 0, 0.072, 0.093, 0.04)
      b.box(cream, 0, 0.028, 0, 0.249, 0.063, 0.086)
      break
  }
}
