import { photoSpots, nearRail } from '../game/photos.ts'
import { treads, type Course, type Flight, type Flyover, type RunUp } from '../game/course.ts'
import { releaseLead } from '../game/physics.ts'
import type { Material } from 'three'
import { smooth } from '../game/math.ts'
import { Batch, type XYZ } from './batch.ts'
import { liveries } from './scenery.ts'
import type { Signs } from './venue.ts'

const ink = '#192139',
  cream = '#fff4cf',
  yellow = '#ffdb1b'

// Each tread sits level with its uphill edge. Split the tread across
// the bend so that the inside and outside rails can turn at different
// radii without a square stair jutting across the rideable half.
function steps(b: Batch, course: Course, run: RunUp) {
  flight(b, course, run)
  flight(b, course, run.descent)
}

function flight(b: Batch, course: Course, run: Flight) {
  const { count, step, cap } = treads(run)
  const direction = Math.sign(step)
  const caps = ['#e99b49', '#c6b697', '#67dad6', '#ffb869', '', '#c5e6ff', '', '#93f5ff', '#ffc368']
  const face = ['#693927', '#56444c', '#153147', '#80442f', '', '#3e4c76', '', '#452552', '#5d3228']
  for (let i = 0; i < count; i++) {
    const s = run.foot + (i + 0.5) * step
    const go = direction > 0 && run.crest - s <= releaseLead
    const rise = course.height(s + step * 0.5) - course.height(s - step * 0.5)
    const back = course.height(s + step * 0.5)
    const width = course.width(s)
    const pieces = Math.abs(course.curvature(s)) > 0.045 ? 3 : 1
    const treadWidth = width / pieces
    for (let j = run.fullStairs ? -pieces : 0; j < pieces; j++) {
      const side = -direction * (j + 0.5) * treadWidth
      const f = course.frame(s, side)
      const depth = Math.abs(step) * (1 - f.bend * side + (Math.abs(f.bend) * treadWidth) / 2) + 0.04
      b.push(f.x, back, f.z, 0, -f.yaw)
      b.box(face[course.stage], 0, -rise * 0.5 - 0.04, 0, depth, rise + 0.14, treadWidth + 0.035)
      b.box(go ? yellow : caps[course.stage], 0, cap - 0.037, 0, depth, 0.074, treadWidth + 0.04)
      b.box(
        go ? ink : cream,
        -direction * depth * 0.403,
        0.094,
        0,
        depth * (go ? 0.225 : 0.129),
        0.051,
        treadWidth + 0.038,
      )
      b.pop()
    }
    if (run.fullStairs) continue
    const f = course.frame(s)
    b.box(ink, f.x, back + 0.059, f.z, Math.abs(step) + 0.07, 0.121, 0.18, 0, -f.yaw)
    if (i % 2 === 0)
      b.box(go ? yellow : cream, f.x, back + 0.134, f.z, Math.abs(step) * 0.82, 0.042, 0.148, 0, -f.yaw)
  }
}

function span(b: Batch, c: Course, d: Flyover, signs: Signs) {
  const { stage } = c
  const press = photoSpots(c)
  const tone = liveries[stage] ?? { tape: '#e54327', accent: '#ffd256' }
  const leg = ['#793a24', '#5c5056', '#812131', '#894934', '', '#2c4569', '', '#282541', '#17284c'][stage]
  const cap = ['#efb472', '#ccb796', '#ffda67', '#ffe4a9', '', '#ffffff', '', '#ff77ac', '#ffa225'][stage]
  const length = d.end - d.foot
  const sections = Math.ceil(length / 1.7)
  const far = d.bank ? Math.sign(d.bank) : Math.cos(c.yaw(d.top)) > 0 ? -1 : 1
  const at = (s: number, side: number, up: number): XYZ => {
    const f = c.frame(s, (c.width(s) + 0.09) * side)
    return [f.x, f.y + up, f.z]
  }

  // Braced trestles outside the lower lane. Leave a clear span for
  // both tapes, including the oblique crossing in Namur.
  const lane = d.tunnel === undefined ? [] : Array.from({ length: 41 }, (_, i) => c.frame(d.tunnel! + i - 20))
  for (const side of [-1, 1]) {
    let last: XYZ | undefined
    for (let i = 0; i <= sections; i++) {
      const s = d.foot + (length * i) / sections
      const [x, h, z] = at(s, side, 0)
      const f = c.frame(s)
      b.occluder = nearRail(press, s, side)
      b.push(x, h, z, 0, -f.yaw)
      b.box(leg, 0, 0.186, 0, 0.215, 2.32, 0.238)
      b.box(i % 3 === 0 ? tone.tape : cap, 0, 1.315, 0, 0.255, 0.23, 0.26)
      if (stage === 5) b.part('rock', cream, 0, 1.48, 0, 0.17, 0.091, 0.18)
      b.pop()
      if (i < sections) {
        const e = s + length / sections
        b.beam(leg, at(s, side, -0.374), at(e, side, -0.374), 0.61, 'box')
        b.beam(i % 4 === 0 ? cream : tone.tape, at(s, side, 0.59), at(e, side, 0.59), 0.166, 'box')
        b.beam(cap, at(s, side, 1.21), at(e, side, 1.21), 0.19, 'box')
        if (d.bank && side === far) {
          // The transverse joists rise with the banking. Keep the bright
          // outside guardrail in this batch so it fades along with the deck.
          b.beam(leg, at(s, -side, -0.27), at(s, side, -0.27), 0.34, 'box')
          b.beam(tone.accent, at(s, side, 0.15), at(e, side, 0.15), 0.21, 'box')
        }
        if (stage === 5 || stage === 2) {
          b.beam(tone.accent, at(s, side, i % 2 ? 0.57 : 1.21), at(e, side, i % 2 ? 1.21 : 0.57), 0.084, 'box')
        }
      }
      b.occluder = undefined
      if (h < 1.22 || i % 2 !== 0 || lane.some((p) => Math.hypot(x - p.x, z - p.z) < p.width + 1.2)) continue
      const stone = stage === 1
      const wide = stone ? 1.01 : 0.46
      b.box(leg, x, (h - 0.26) / 2, z, wide, h - 0.21, wide, 0, -f.yaw)
      b.box(cap, x, 0.23, z, wide + 0.41, 0.6, wide + 0.41, 0, -f.yaw)
      if (stone) for (let k = 1; k < h - 0.8; k += 1.13) b.box('#968679', x, k, z, 1.08, 0.16, 1.08, 0, -f.yaw)
      const under: XYZ = [x, h - 0.48, z]
      const foot: XYZ = [x, 0.47, z]
      if (last && Math.hypot(x - last[0], z - last[2]) < 6.2) {
        b.beam(leg, last, foot, 0.279, 'box')
        b.beam(stage === 2 ? tone.accent : leg, under, [last[0], 0.47, last[2]], 0.267, 'box')
      }
      last = under
    }
  }
  // Keep raised towers behind the racers. The front rail stays low.
  const tower = stage === 1 || stage === 2
  for (const s of [d.crest, d.drop]) {
    b.occluder = nearRail(press, s, far)
    const [x, h, z] = at(s, far, 0)
    const mast = tower ? 4.6 : 2.6
    b.box(leg, x, h + mast * 0.47, z, 0.28, mast + 0.37, 0.28)
    b.box(tone.tape, x, h + mast - 0.15, z, 0.36, 0.4, 0.36)
    if (tower) {
      const anchor: XYZ = [x, h + mast - 0.27, z]
      for (let i = 1; i < 4; i++) {
        const place = s + (s === d.crest ? -1 : 1) * 3.22 * i
        b.beam(stage === 2 ? cap : ink, anchor, at(place, far, 0.36), 0.077)
      }
      if (stage === 1) {
        b.box('#90826c', x, h + 0.75, z, 1.12, 2.61, 1.12)
        b.box('#d1c3a0', x, h + 2.16, z, 1.42, 0.32, 1.42)
        for (const dir of [-1, 1]) b.box('#a99c87', x + 0.5 * dir, h + 2.49, z, 0.39, 0.39, 1.29)
      }
    }
    if (stage === 3) {
      b.part('tire', '#ed4928', x, h + 1.67, z, 1.14, 1.14, 1.14)
      b.box(cream, x, h + 1.67, z, 0.142, 1.39, 0.136)
    }
    for (let k = 0; k < 4; k++)
      b.box(
        k < 3 ? tone.tape : tone.accent,
        x + 0.33 * (k + 0.5),
        h + mast - 0.28 + 0.09 * Math.sin(k * 1.7),
        z,
        0.36,
        0.64,
        0.102,
      )
  }
  b.occluder = undefined
  // The Velodrome crosses the lower road end-on. Mount its sign farther
  // round the high rail so no outrigger support stands on the road below.
  const signAt = d.bank ? (c.reverse ? d.drop + 4 : d.crest - 4) : d.top
  const p = at(signAt, far, 1.76)
  const along = Math.abs(Math.cos(c.yaw(signAt)))
  // On crosswise decks the sign is on the railing. When the road
  // runs away from the camera put it on an outrigger past the tape.
  const width = Math.min(8.15, 4.3 + d.name.length * 0.33)
  if (!d.bank && along < 0.64) {
    const signSide = Math.sign(p[0] - c.frame(d.top).x)
    b.box(leg, p[0] + signSide * width * 0.49, p[1] - 0.43, p[2], width, 0.21, 0.23)
    p[0] += signSide * (width * 0.5 + 0.34)
    b.box(leg, p[0], p[1] * 0.5, p[2], 0.24, p[1], 0.24)
  }
  return signs.put(d.name.toUpperCase(), p, 0, width, 1.38, ink, stage === 2 ? cap : yellow, -0.77)
}

// Distance along the lower route distinguishes passing under the span
// from riding over the very same patch of ground. Include the shadow of
// the raised rail in the lead, so even the far tape clears the player.
export function bridgeOpacity(course: Course, deck: Flyover, position: number) {
  if (deck.tunnel === undefined) return 1
  const gap = Math.abs(course.gap(position, deck.tunnel))
  const clearance = course.width(deck.top) + deck.height * 0.8 + 3
  return 0.26 + 0.74 * smooth((gap - clearance) / 8)
}

export function flyovers(venue: Batch, course: Course, signs: Signs, roads: Material[]) {
  for (const run of course.runUps) if (!('top' in run)) steps(venue, course, run)
  return course.flyovers.map((deck, i) => {
    const batch = new Batch()
    if (!deck.bank) steps(batch, course, deck)
    const sign = span(batch, course, deck, signs)
    // Stage adds the access walk before closing the batch.
    const parts = [roads[i], batch.material, sign.material]
    if (deck.tunnel !== undefined) {
      for (const part of parts) {
        part.transparent = true
        part.forceSinglePass = true
      }
    }
    return {
      batch,
      update(position: number) {
        const opacity = bridgeOpacity(course, deck, position)
        for (const part of parts) {
          part.opacity = opacity
          part.depthWrite = opacity === 1
        }
      },
    }
  })
}
