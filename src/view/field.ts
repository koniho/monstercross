import { tr } from '../i18n/index.ts'
import * as T from 'three'
import type { Course } from '../game/course.ts'
import { randomSource, TAU } from '../game/math.ts'
import {
  aidStation,
  cones,
  fence,
  fieldExit,
  fieldStart,
  planks,
  practiceHill,
  sideline,
  sandEdge,
  sandPit,
} from '../game/field.ts'
import { turnTape, turnLine, turnsStart } from '../game/turns.ts'
import { aqua, dark, gold, paper, pink, teal } from '../palette.ts'
import { canvasTexture, type Batch } from './batch.ts'
import { plank, type Signs, tent } from './venue.ts'
import type { CourseTape } from './tape.ts'
import { mudPrint } from './mud.ts'
import { provision } from './handups.ts'

// Share the same half-metre grid between the solid grass and chalk overlay.
// Stretch the outer edges to cover the rest of each flat sheet in one span.
export function fieldPlane(course: Course, w = 1020, h = w) {
  const hill = practiceHill
  const cols = 4 * hill.half + 2
  const rows = 4 * hill.run + 2
  const plane = new T.PlaneGeometry(w, h, cols, rows)
  const { position, uv } = plane.attributes
  for (let j = 0; j <= rows; j++) {
    const z = j === 0 ? -h / 2 : j === rows ? h / 2 : (j - rows / 2) / 2
    for (let i = 0; i <= cols; i++) {
      const x = i === 0 ? -w / 2 : i === cols ? w / 2 : hill.x + (i - cols / 2) / 2
      const index = j * (cols + 1) + i
      position.setXYZ(index, x, -z, course.height(x, z))
      uv.setXY(index, x / w + 0.5, 0.5 - z / h)
    }
  }
  plane.computeVertexNormals()
  return plane
}

function printHill(c: CanvasRenderingContext2D) {
  const { x, run, half } = practiceHill
  const rand = randomSource(739)
  c.save()
  c.translate(x, 0)
  // Worn twin ruts, a ragged shoulder and tufts catching the light.
  // The cross-hatching tightens towards the high ground.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 170; i++) {
      const centre = sign * (0.15 + rand() ** 1.4 * 3.4)
      const offset = rand() * 5
      c.lineWidth = 0.03 + rand() * 0.33
      c.strokeStyle = i % 5 ? '#daa44532' : '#5e392232'
      c.beginPath()
      for (let z = -run + rand() * 4; z < run - 2; z += 0.5)
        c.lineTo(centre + 0.16 * Math.sin(z * 0.58 + offset) + rand() * 0.08, z)
      c.stroke()
    }
    for (let i = 0; i < 1100; i++) {
      const across = 3.4 + rand() * (half - 3.4)
      const z = (rand() - 0.5) * 2 * run * (1 - (across / half) ** 3)
      c.strokeStyle = i % 4 ? '#2548314d' : '#fff58984'
      c.lineWidth = 0.04 + rand() * 0.1
      c.beginPath()
      c.moveTo(sign * across, z)
      c.lineTo(sign * (across + 0.27 + rand() * 0.66), z + 0.12 + rand() * 0.31)
      c.stroke()
    }
    for (let z = -run; z < run; z += 0.8) {
      c.fillStyle = '#fff4beac'
      c.fillRect(sign * 3.55 + rand() * 0.16, z, 0.13, rand() * 0.48 + 0.38)
    }
  }
  c.restore()
}

function summit(b: Batch, course: Course) {
  for (const sign of [-1, 1]) {
    const x = practiceHill.x + sign * 4.1
    for (let z = -18; z <= 18; z += 6) {
      const y = course.height(x, z)
      const h = z === 0 ? 4.7 : 1.17
      b.box(dark, x, y + h / 2 - 0.1, z, 0.15, h + 0.2, 0.15)
      b.box(z === 0 ? gold : pink, x, y + h - 0.18, z, 0.19, 0.34, 0.19)
      if (z) continue
      // Checker pennants sit clear of the riding line and frame the drop.
      for (let i = 0; i < 7; i++) {
        const wave = 0.25 * Math.sin(i * 0.88)
        for (let j = 0; j < 4; j++)
          b.box(
            (i + j) % 2 ? dark : gold,
            x + sign * (0.21 + i * 0.38),
            y + h - 0.39 - j * 0.38 - i * 0.04,
            wave,
            0.41,
            0.4,
            0.09,
            0,
            -sign * Math.cos(i * 0.88) * 0.5,
          )
      }
    }
  }
}

// Print the chalk, torn-up turf and sand on one transparent sheet over the
// actual grass. Only actual wheel traffic leaves a groove.
function fieldPrint(c: CanvasRenderingContext2D) {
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
    [fieldStart.x, fieldStart.z, 4.9],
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
    c.fillText(tr(label), 0, 0, 24 * 14)
    c.restore()
  }
  stencil('PRACTICE', fieldStart.x, fieldStart.z - 6.75)
  printHill(c)
  for (const side of [-1, 1]) stencil('HILL', practiceHill.x, side * (practiceHill.run + 2.4), '#fff1be', 2.4)
  stencil('SINGLE', 8, 7.5)
  stencil('DOUBLES', (planks[1].x + planks[2].x) * 0.5, -23.8)
  stencil('HANDUPS', -19, -26.9, '#ffdf65')
  stencil('SAND PIT', 16.5, 27)
  stencil('FIGURE 8', -20, 25)
  stencil('TAPED TURNS', turnsStart.x + 12, turnsStart.z + 7, '#fff1be', 1.87)
  c.save()
  c.translate(fieldExit.x, fieldExit.z)
  for (const z of [2.1, 8.7]) {
    c.beginPath()
    c.moveTo(-3, z + 1.4)
    c.lineTo(0, z)
    c.lineTo(3, z + 1.4)
    c.lineWidth = 1.26
    c.strokeStyle = dark
    c.stroke()
    c.lineWidth = 0.78
    c.strokeStyle = gold
    c.stroke()
  }
  // The overhead banner can sit behind Mika's callout on a short phone screen.
  c.rotate(-0.044)
  c.fillStyle = dark
  c.fillRect(-3, 4.35, 6, 3.55)
  c.restore()
  stencil('EXIT', fieldExit.x + 0.26, fieldExit.z + 6.2, gold, 3.25)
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
    const lane = (rng() * 2 - 1) * 7
    const a = rng() * TAU
    c.lineWidth = 0.04 + rng() ** 2 * 0.31
    c.strokeStyle = i % 2 ? '#e9a56269' : '#fff2b68a'
    for (let x = start - 1; x <= end + 1; x += 0.38) {
      c.lineTo(x, z + lane + 0.23 * Math.sin(x * 0.65 + a))
    }
    c.stroke()
  }
  for (let i = 0; i < 13600; i++) {
    c.fillStyle = i % 3 ? '#ffeabb88' : '#88492e4d'
    c.fillRect(start + rng() * (end - start), z + rng() * 14 - 7, rng() * 0.27, 0.024 + rng() * 0.058)
  }
}

function exitGate(b: Batch, signs: Signs) {
  const { x, z, half } = fieldExit
  b.push(x, 0, z)
  for (const side of [-half, half]) {
    b.box(dark, side, 2.45, 0, 0.8, 4.9, 0.8)
    b.box(pink, side, 0.5, 0, 1.1, 1, 1.1)
    for (const y of [1.4, 2.2, 3]) b.box(gold, side, y, 0.42, 0.78, 0.42, 0.08, 0, 0, 0.35)
  }
  const pitch = -0.52
  b.box(pink, 0.34, 4.72, -0.32, half * 2 + 1.4, 3.3, 0.32, pitch)
  b.box(dark, 0, 5, 0, half * 2 + 1.4, 3.3, 0.45, pitch)
  b.pop()
  signs.put(tr('EXIT'), [x, 5.13, z + 0.24], 0, half * 2 + 0.9, 2.86, gold, dark, pitch)
}

export function trainingGround(b: Batch, signs: Signs, course: Course, tape: CourseTape) {
  const map = canvasTexture(48 * fence.x, 48 * fence.z, fieldPrint)
  const turf = new T.Mesh(
    fieldPlane(course, 2 * fence.x, 2 * fence.z),
    new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
  )
  turf.rotation.x = -Math.PI / 2
  turf.receiveShadow = true
  turf.renderOrder = -1
  summit(b, course)
  exitGate(b, signs)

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
        if (!axis && side < 0 && x >= fieldExit.x - fieldExit.half && x < fieldExit.x + fieldExit.half) continue
        b.box(dark, x, 0.57, 0, 0.18, 1.2, 0.18)
        if (x >= span) continue
        b.box(dark, x + 2, 0.78, 0, 4, 0.36, 0.109)
        b.box(x % 8 ? teal : pink, x + 2, 0.79, 0, 4, 0.18, 0.126)
        b.box(paper, x + 2, 0.39, 0, 4, 0.077, 0.082)
      }
      b.pop()
    }
    for (let x = -56; x <= 56; x += 14) {
      if (side < 0 && (x < 0 || Math.abs(x - fieldExit.x) < fieldExit.half + 4.55)) continue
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
    const text = item.kind === 'drink' ? 'CROSSED HEART' : item.kind === 'waffle' ? tr('WAFFLES') : tr('COWBELLS')
    signs.put(text, [x, 3.8, z - 2.4], 0, 6.9, 1.56, dark, color, -0.63)
    b.box(color, x, 0.016, z + 1.73, 3.15, 0.032, 0.15)
    for (const side of [-1, 1]) b.box(color, x + 1.5 * side, 0.016, z + 1, 0.15, 0.032, 1.5)
  }
  return Object.assign(turf, { mud: mudPrint(turf.material, course) })
}
