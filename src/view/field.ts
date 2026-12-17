import * as T from 'three'
import type { Course } from '../game/course.ts'
import { randomSource, TAU } from '../game/math.ts'
import { aidStation, cones, fence, planks, sideline, sandEdge, sandPit } from '../game/field.ts'
import { turnTape, turnLine, turnsStart } from '../game/turns.ts'
import { drills } from '../game/training.ts'
import { aqua, dark, gold, paper, pink, teal } from '../palette.ts'
import { canvasTexture, type Batch } from './batch.ts'
import { plank, type Signs, tent } from './venue.ts'
import type { CourseTape } from './tape.ts'
import { provision } from './handups.ts'

// Print the chalk, torn-up turf and sand on one transparent sheet over the
// actual grass. The edge and the compacted strip follow the grip samples.
function fieldPrint(c: CanvasRenderingContext2D, course: Course) {
  const rng = randomSource(2731)
  c.scale(24, 24)
  c.translate(fence.x, fence.z)
  for (let i = -Math.ceil(fence.x / 8); i <= Math.ceil(fence.x / 8); ++i) {
    c.fillStyle = i % 2 ? '#2e54261c' : '#ecff7b14'
    c.fillRect(i * 8 - 4, -32, 8, 64)
  }
  c.strokeStyle = '#fff2cf91'
  c.lineWidth = 0.15
  c.strokeRect(1.4 - fence.x, 1.4 - fence.z, 2 * fence.x - 2.8, 2 * fence.z - 2.8)
  for (const [x, z, r] of [
    [drills[0].x, drills[0].z, 4.9],
    [-22, 18, 4.3],
  ]) {
    c.beginPath()
    c.arc(x, z, r, 0, TAU)
    c.stroke()
    // Rings worn in by riders practising tight turns.
    for (let i = 0; i < 38; i++) {
      c.beginPath()
      c.strokeStyle = i % 3 ? '#5c321821' : '#f4bf7329'
      c.lineWidth = 0.06 + rng() * 0.34
      const angle = rng() * TAU
      c.ellipse(x + rng() - 0.5, z + rng() - 0.5, r + rng(), r + rng(), 0, angle, angle + 3 * rng())
      c.stroke()
    }
    c.strokeStyle = '#fff2cf91'
    c.lineWidth = 0.15
  }
  // A worn ribbon of grass reads from above even when the stakes are
  // subpixel. Both margins come from the actual tape collision geometry.
  c.save()
  c.beginPath()
  for (const p of [...turnTape[0], ...turnTape[1].slice().reverse()]) c.lineTo(p.x, p.z)
  c.closePath()
  c.fillStyle = '#bd884763'
  c.fill()
  c.clip()
  for (const edge of turnTape) {
    c.beginPath()
    for (const p of edge) c.lineTo(p.x, p.z)
    c.strokeStyle = '#fff4cfb0'
    c.lineWidth = 0.64
    c.stroke()
  }
  for (let i = 0; i < 115; i++) {
    const bias = (rng() + rng() - 1) * 0.9
    const start = Math.floor(rng() * turnLine.length)
    const end = Math.min(turnLine.length, start + 4 + Math.floor(rng() * 38))
    c.beginPath()
    for (let j = start; j < end; j++) {
      const p = turnLine[j],
        edge = turnTape[Number(bias > 0)][j]
      c.lineTo(p.x + (edge.x - p.x) * Math.abs(bias), p.z + (edge.z - p.z) * Math.abs(bias))
    }
    c.lineWidth = 0.045 + rng() * 0.29
    c.strokeStyle = i % 3 ? '#60311a1e' : '#ffd78927'
    c.stroke()
  }
  c.restore()
  for (const p of planks) {
    for (let i = 0; i < 180; i++) {
      const z = p.z + (rng() + rng() - 1) * p.half
      c.lineWidth = 0.025 + rng() * 0.31
      c.strokeStyle = i % 3 ? '#7542272e' : '#f7c87740'
      c.beginPath()
      c.moveTo(p.x - 1 - rng() * 12, z + rng() * 1.5)
      c.quadraticCurveTo(p.x, z - rng(), p.x + 1 + rng() * 10, z + rng() - 0.5)
      c.stroke()
    }
  }
  function stencil(label: string, x: number, z: number, color = '#fff8dbd6', size = 2.15) {
    c.save()
    c.translate(x, z)
    c.rotate(-0.044)
    c.scale(1, 1.2)
    c.font = size * 24 + 'px Bangers'
    c.scale(1 / 24, 1 / 24)
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(label, 0, 0)
    c.restore()
  }
  stencil('PRACTICE', drills[0].x, drills[0].z - 6.75)
  stencil('SINGLE', 8, 7.5)
  stencil('DOUBLES', (planks[1].x + planks[2].x) * 0.5, -23.8)
  stencil('HANDUPS', -19, -26.9, '#ffdf65')
  stencil('SAND PIT', 16.5, 27)
  stencil('FIGURE 8', -20, 25)
  stencil('TAPED TURNS', turnsStart.x + 12, turnsStart.z + 7, '#fff1be', 1.87)
  // Distress the chalk before laying down sand.
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = '#000000b0'
  for (let i = 0; i < 22000; i++)
    c.fillRect((2 * rng() - 1) * fence.x, (2 * rng() - 1) * fence.z, rng() * 0.28, rng() * 0.108)
  c.globalCompositeOperation = 'source-over'
  const { start, end, z } = sandPit
  for (let i = 0; i < 5700; i++) {
    const x = start + rng() * (end - start)
    c.fillStyle = i % 3 ? '#efbb6f77' : '#8947317a'
    c.fillRect(
      x + rng() * 1.7 - 0.7,
      z + (i % 2 ? 1 : -1) * (sandEdge(x) + rng() ** 3 * 1.5),
      rng() * 0.32,
      rng() * 0.19,
    )
  }
  c.beginPath()
  for (let i = 0; i <= 160; i++) {
    const x = start + ((end - start) * i) / 160
    c.lineTo(x, z - sandEdge(x) + rng() * 0.19)
  }
  for (let i = 160; i >= 0; i--) {
    const x = start + ((end - start) * i) / 160
    c.lineTo(x, z + sandEdge(x) - rng() * 0.19)
  }
  c.closePath()
  c.fillStyle = '#ffc877'
  c.fill()
  c.clip()
  c.lineCap = 'round'
  for (let i = 0; i < 260; i++) {
    c.beginPath()
    const loose = i > 90
    const lane = (rng() + rng() - 1) * (loose ? 9 : 1.93)
    const a = rng() * TAU
    c.lineWidth = 0.04 + rng() ** 2 * (loose ? 0.31 : 0.82)
    c.strokeStyle = loose ? (i % 2 ? '#e9a56269' : '#fff2b68a') : i % 3 ? '#9b503741' : '#ffdc9460'
    for (let x = start - 1; x <= end + 1; x += 0.38) {
      c.lineTo(x, (loose ? z : course.sandLine(x)) + lane + 0.23 * Math.sin(x * 0.65 + a))
    }
    c.stroke()
  }
  for (let i = 0; i < 13600; i++) {
    c.fillStyle = i % 3 ? '#ffeabb88' : '#88492e4d'
    c.fillRect(start + rng() * (end - start), z + rng() * 14 - 7, rng() * 0.27, 0.024 + rng() * 0.058)
  }
}

export function trainingGround(b: Batch, signs: Signs, course: Course, tape: CourseTape) {
  const map = canvasTexture(48 * fence.x, 48 * fence.z, (c) => fieldPrint(c, course))
  const turf = new T.Mesh(
    new T.PlaneGeometry(2 * fence.x, 2 * fence.z),
    new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
  )
  turf.rotation.x = -Math.PI / 2
  turf.receiveShadow = true
  turf.renderOrder = -1

  // A painted touchline marks the west edge of the drills.
  for (let z = -fence.z; z < fence.z; z += 4) {
    b.box(dark, -fence.x, 0.012, z + 2, 0.68, 0.03, 4)
    b.box(z % 8 ? teal : pink, -fence.x, 0.035, z + 2, 0.49, 0.024, 4)
  }
  for (const side of [-1, 1]) {
    for (const axis of [0, 1]) {
      const span = axis ? fence.z : fence.x
      const across = axis ? side * fence.x - (side < 0 ? sideline : 0) : 0
      b.push(across, 0, axis ? 0 : side * fence.z, 0, axis ? Math.PI / 2 : 0)
      for (let x = -span - (axis ? 0 : sideline); x <= span; x += 4) {
        b.box(dark, x, 0.57, 0, 0.18, 1.2, 0.18)
        if (x >= span) continue
        b.box(dark, x + 2, 0.78, 0, 4, 0.36, 0.109)
        b.box(x % 8 ? teal : pink, x + 2, 0.79, 0, 4, 0.18, 0.126)
        b.box(paper, x + 2, 0.39, 0, 4, 0.077, 0.082)
      }
      b.pop()
    }
    for (let x = -56; x <= 56; x += 14) {
      if (side < 0 && x < 0) continue
      const z = (fence.z + 0.42) * side
      b.box(dark, x, 0.84, z, 9.1, 1.76, 0.24)
      signs.put(
        x % 28 ? 'CROSSED HEART' : 'MONSTERCROSS',
        [x, 1.18, z + 0.25],
        0,
        9,
        1.77,
        dark,
        x % 28 ? gold : aqua,
        -0.52,
      )
    }
  }
  for (const edge of turnTape) {
    const knots = edge.map(({ x, z }, i) => tape.knot([x, 0.89 - 0.11 * Math.sin(((i % 4) * Math.PI) / 4), z]))
    for (const [i, p] of knots.entries()) {
      if (i % 4 === 0) {
        const cap = i === 0 || i === knots.length - 1
        tape.stake(p, dark, cap ? gold : paper, true)
        if (cap) b.box(gold, p.x, 0.23, p.z, 0.27, 0.46, 0.27)
      }
      if (i) tape.ribbon(knots[i - 1], p, i % 4 === 2 ? paper : pink, 0.235, dark)
    }
  }
  for (const p of planks) {
    plank(b, { ...course.frame(p.x, p.z), width: p.half })
    signs.put(String(p.number), [p.x, 1.56, p.z - p.half - 0.48], 0, 2.21, 1.85, '#d62724', paper, -0.9)
  }
  const cone = (x: number, z: number) => {
    b.box(dark, x, 0.055, z, 0.78, 0.11, 0.78)
    b.part('cone', '#f04d19', x, 0.63, z, 0.39, 1.22, 0.39)
    b.part('taper', paper, x, 0.63, z, 0.226, 0.208, 0.226)
  }
  for (const [x, z] of cones) cone(x, z)
  for (const x of [sandPit.start, sandPit.end]) {
    for (const sign of [-1, 1]) cone(x, sandPit.z + sign * (sandPit.half + 0.48))
    for (let i = 0; i < 18; i++) {
      const z = sandPit.z + (i - 8.5) * 0.69
      b.box(i % 2 ? gold : dark, x, 0.019, z, 0.29, 0.038, 0.69)
    }
  }
  for (const item of aidStation()) {
    const x = item.s,
      z = -fence.z
    const color = item.kind === 'drink' ? pink : item.kind === 'waffle' ? gold : teal
    tent(b, x, z - 4.43, color, 0)
    b.box(dark, x, 1.02, z - 1.91, 4.92, 0.22, 1.02)
    for (const sign of [-1, 1]) b.box(paper, x + 2.1 * sign, 0.53, z - 1.95, 0.16, 1.08, 0.16)
    for (const side of [-2, -1, 1, 2]) {
      b.push(x + side * 0.93, 1.48, z - 1.92, 0, 0, 0, 0.87)
      provision(b, item.kind)
      b.pop()
    }
    const text = item.kind === 'drink' ? 'CROSSED HEART' : item.kind === 'waffle' ? 'WAFFLES' : 'HOT SAUCE'
    signs.put(text, [x, 3.8, z - 2.4], 0, 6.9, 1.56, dark, color, -0.63)
    b.box(color, x, 0.016, z + 1.73, 3.15, 0.032, 0.15)
    for (const side of [-1, 1]) b.box(color, x + 1.5 * side, 0.016, z + 1, 0.15, 0.032, 1.5)
  }
  return turf
}
