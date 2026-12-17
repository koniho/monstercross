import { drinkSeconds, tabSnap } from '../game/feedback.ts'
import { clamp, mix, randomSource, smooth, TAU } from '../game/math.ts'
import { playable } from '../game/profile.ts'
import { chargeFaces } from './art.ts'
import { aqua, dark, gold, paper, pink, teal, type Ink } from './ink.ts'

// The lid, liquid and rider share local coordinates on a single ink panel.
// Register the stream to the mouth in each cell of the transparent strip.
const mouths = [
  [534, 263],
  [527, 264],
  [494, 260],
]
const frame = [25, 9, 398, 0, 378, 240, 4, 250]
const white = '#fffdf1'
const liftTime = 0.147
const exitTime = 0.142

// The can lifts out of its slot as the rack slips below the screen.
// Bring the rack back under the departing frame, only if cans remain.
export function rackSlide(age: number | undefined, motion: boolean) {
  if (age === undefined) return 0
  if (!motion) return 1
  return smooth(age / liftTime) * smooth((drinkSeconds - age) / exitTime)
}

const spray = (() => {
  const random = randomSource(216)
  return Array.from({ length: 43 }, () => {
    const delay = random()
    const { x, y } = pose(tabSnap + delay * 0.074)
    return {
      delay,
      x,
      y,
      angle: -3.3 + random() * 3.84,
      velocity: 145 + random() * 345,
      radius: 1.2 + random() ** 2 * 4.3,
    }
  })
})()

// Rigid motion about the body of the can. Keep the mouth of the can
// in panel space too, so a drop can leave it and fly independently.
function pose(t: number, rackX = 0, rackY = 0, scale = 1) {
  const up = smooth(t / liftTime)
  const tip = smooth((t - 0.265) / 0.214)
  const snap = Math.sin(Math.PI * smooth((t - tabSnap) / 0.117))
  const angle = 0.21 - 0.33 * up + 0.23 * snap - 1.99 * tip + tip * 0.038 * Math.sin(t * 22)
  const size = mix(0.264 / scale, 0.82, up) + 0.075 * snap - 0.195 * tip
  const cx = mix(rackX, 196, up) + 111 * tip
  const cy = mix(rackY, 149, up) - 94 * tip - 4 * snap
  const dx = size * Math.sin(angle)
  const dy = -size * Math.cos(angle)
  return { up, tip, angle, size, lidX: cx + 115 * dx, lidY: cy + 115 * dy, x: cx + 110 * dx, y: cy + 110 * dy }
}

function oval(g: Ink, x: number, y: number, w: number, h: number, face: string, stroke = dark, line = 2) {
  const c = g.c
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, TAU)
  c.fillStyle = face
  c.fill()
  c.lineWidth = line
  c.strokeStyle = stroke
  c.stroke()
}

// Flip the ring up about the rivet, punch in the scored lid, then
// let the ring settle back against the can. Draw the jet from the hole.
function tin(g: Ink, x: number, y: number, angle: number, size: number, time: number) {
  const c = g.c
  const lift = smooth((time - tabSnap + 0.077) / 0.097) * (1 - smooth((time - tabSnap - 0.028) / 0.135))
  const open = smooth((time - tabSnap + 0.015) / 0.053)
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(size, size)
  g.can(0, 115, 250)
  oval(g, 0, 0, 45, 13, '#b7b4a6', dark, 3)
  oval(g, 0, -2, 42, 12, '#736f67', paper, 2.5)
  oval(g, 0, -2, 38, 10, '#b8b7ae', '#464443', 1.5)
  oval(g, 0, 4, 16, 3 + open * 2.8, open ? dark : '#888780')
  g.line([-29, -6, -17, -8, 15, -8], white, 1.7)
  const lever = 11 + 26 * lift
  g.poly([-8, -2, -15, -lever + 3, 11, -lever, 7, -1], '#aaa99e', dark, 3)
  oval(g, -2, -lever, 14, 4 + lift * 5, paper, dark, 2.8)
  oval(g, -2, -lever, 8, 1.8 + lift * 3.2, dark, dark, 1)
  oval(g, 0, -3, 4, 2.3, white)
  c.restore()
}

function burst(g: Ink, x: number, y: number, time: number, fizz: boolean) {
  for (const p of spray) {
    const t = time - p.delay * (fizz ? 0.074 : 0.39)
    if (t <= 0 || t > 0.41) continue
    const a = fizz ? p.angle : p.angle + 0.22
    const v = p.velocity * (fizz ? 1.25 : 1)
    const dx = Math.cos(a) * v
    const dy = Math.sin(a) * v
    const px = (fizz ? p.x : x) + t * dx,
      py = (fizz ? p.y : y) + t * (dy + 690 * t)
    const r = p.radius * (1 - t / 0.41)
    const u = Math.min(0.032, t)
    if (r > 2.4) g.line([px - dx * u, py - (dy + 1380 * t) * u, px, py], paper, 1.6 * r)
    g.circle(px, py, r, p.radius > 3 ? aqua : white, dark, Math.min(1.7, r * 0.56))
  }
}

function pour(g: Ink, from: { x: number; y: number }, x: number, y: number, t: number) {
  // Each bead is in flight for 130 ms. After the source shuts off the
  // tail falls into the mouth while the last spray keeps travelling.
  const head = clamp((t - 0.42) / 0.13, 0, 1),
    tail = clamp((t - 0.91) / 0.13, 0, 1)
  if (head > tail) {
    const rim: number[] = []
    const foam: number[] = []
    const here = (u: number) => mix(from.y, y, u) - 58 * u * (1 - u)
    for (let i = 0; i <= 20; i++) {
      const u = mix(tail, head, i / 20)
      const pulse = Math.sin(13 * u - 72 * t)
      const width = (5 + 4 * u + pulse + Math.cos(25 * u - 81 * t)) * Math.min(1, (head - tail) * 6)
      const px = mix(from.x, x, u)
      const py = here(u) + 1.6 * pulse * Math.sin(Math.PI * u)
      rim.push(px, py - width)
      foam.unshift(px, py + width)
    }
    g.poly(rim.concat(foam), aqua, dark, 5)
    g.line(rim, teal, 2)
    for (let i = 0; i < 9; i++) {
      const u = (t / 0.13 + i / 9) % 1
      if (u <= tail || u >= head) continue
      const px = mix(from.x, x, u)
      if (i % 3 === 0) {
        const v = Math.min(head, u + 0.13)
        g.line([px, here(u) + 2, mix(from.x, x, v), here(v) + 3], white, 3.8)
      } else {
        const offset = (i % 2 ? -14 : 11) * Math.sin(u * Math.PI)
        g.circle(px, here(u) + offset, 1.4 + (i % 3), white, teal, 1.4)
      }
    }
  }
  burst(g, x, y, t - 0.55, false)
}

function panel(g: Ink, index: number, time: number, tip: number) {
  const c = g.c
  c.save()
  c.translate(6, 7)
  g.poly(frame, pink, dark, 11)
  c.restore()
  g.poly(frame, gold, dark, 14)
  c.save()
  c.clip()
  // Radial brush marks follow the pop, then converge on the drink.
  const cx = mix(190, 155, tip),
    cy = mix(60, 133, tip)
  g.rect(0, 0, 400, 250, tip > 0.5 ? pink : gold)
  for (let i = 0; i < 30; i++) {
    const a = (i * TAU) / 30
    const r = 46 + 30 * Math.sin(3 * i + time * 9)
    const b = a + 0.02 + (0.12 * (i % 4)) / 3
    g.poly(
      [
        cx + r * Math.cos(a),
        cy + r * Math.sin(a),
        cx + 510 * Math.cos(a),
        cy + 510 * Math.sin(a),
        cx + 510 * Math.cos(b),
        cy + 510 * Math.sin(b),
      ],
      i % 3 === 1 ? dark : paper,
    )
  }
  g.dots(2, 4, 405, 250, '#17131662', 7.8, 2.8)
  let lips
  const enter = smooth((time - 0.27) / 0.205)
  if (enter) {
    const size = 261
    const x = -21,
      y = 42 + 224 * (1 - enter) + Math.sin(time * 29) * 1.5
    const [mx, my] = mouths[index]
    const cell = chargeFaces.naturalWidth / 3
    // The far edge of each cell contains flyaway hair from its neighbour.
    c.drawImage(chargeFaces, cell * index, 0, cell * 0.949, cell, x, y, size * 0.949, size)
    lips = { x: x + (mx * size) / 724, y: y + (my * size) / 724 }
  }
  c.restore()
  g.line(frame, paper, 5, true)
  return lips
}

export function drinkInset(
  g: Ink,
  avatar: number,
  age: number,
  motion: boolean,
  touch: boolean,
  w: number,
  h: number,
) {
  const index = playable.indexOf(avatar)
  if (index < 0) return
  const c = g.c
  const t = motion ? age : 0.74
  const exit = smooth((t - drinkSeconds + exitTime) / exitTime)
  // Replace the rack in the corner. Touch controls still need the space
  // under the inset for the right thumb.
  const scale = touch ? Math.min((0.23 * w) / 400, (0.78 * h) / 810) : 1
  const x = w - 417 * scale,
    y = touch ? 252 : h - 272
  c.save()
  c.lineJoin = c.lineCap = 'round'
  c.translate(x + 410 * scale * exit, y + 22 * scale * exit)
  c.scale(scale, scale)
  const can = pose(t, ((touch ? w * 0.89 : w - 188) - x) / scale, ((touch ? h * 0.85 : h - 39) - y) / scale, scale)
  const { up, tip, lidX, lidY, angle, size } = can
  let lips
  if (up > 0) {
    c.save()
    c.globalAlpha *= up
    lips = panel(g, index, t, tip)
    c.restore()
  }
  tin(g, lidX, lidY, angle, size, t)
  c.save()
  g.poly(frame, 'transparent')
  c.clip()
  if (t < 0.6) burst(g, can.x, can.y, t - tabSnap, true)
  if (lips) pour(g, can, lips.x, lips.y, t)
  c.restore()
  c.restore()
}
