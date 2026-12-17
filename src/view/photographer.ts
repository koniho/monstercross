import { photoSpots } from '../game/photos.ts'
import { crossing, pressPath, pressPoint, type Photographer } from '../game/photographer.ts'
import { mix, smooth, TAU } from '../game/math.ts'
import type { Race } from '../game/race.ts'
import type { Course } from '../game/course.ts'
import type { PhotoSpot } from '../game/photos.ts'
import type { Batch, XYZ } from './batch.ts'

const ink = '#151825',
  rim = '#343842',
  cream = '#fff0c7'
const half = Math.PI * 0.5

// Attach every raised press stand and its access walk to the bridge it
// sits on. They fade with the deck when the player passes underneath.
export function pressAccess(
  venue: Batch,
  course: Course,
  bridges: { batch: Batch }[],
  groundAt: (x: number, z: number) => number,
) {
  const sites = photoSpots(course)
  const gate = crossing(course, sites)
  if (gate === undefined) return
  const walkway = (s: number) => {
    const deck = course.deckAt(s)
    if (deck) return bridges[course.flyovers.indexOf(deck)].batch
  }
  for (const site of sites) {
    const stand = walkway(site.station) ?? venue
    stand.occluder = site.mark
    photoStand(stand, course, site, groundAt)
    stand.occluder = undefined
    const points = pressPath(course, site, gate)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        d = points[i]
      const b = walkway(a.s) ?? walkway(d.s)
      if (!b || i === 1) continue
      const dx = d.x - a.x,
        dy = d.y - a.y,
        dz = d.z - a.z
      b.occluder = site.mark
      b.push(
        (a.x + d.x) / 2,
        (a.y + d.y) / 2,
        (a.z + d.z) / 2,
        0,
        -Math.atan2(dz, dx),
        Math.atan2(dy, Math.hypot(dx, dz)),
      )
      const length = d.distance - a.distance
      b.box(ink, 0, -0.163, 0, length + 0.14, 0.17, 1.27)
      b.box(i % 2 ? '#9e6b45' : '#b2805a', 0, -0.044, 0, length - 0.016, 0.082, 1.25)
      b.pop()
      b.occluder = undefined
    }
  }
}

// A plank outboard of the tape. Cantilever it from flyovers rather than
// driving posts through the route underneath.
function photoStand(b: Batch, course: Course, site: PhotoSpot, groundAt: (x: number, z: number) => number) {
  const f = pressPoint(course, site)
  const side = site.side
  const deck = course.deckAt(site.station)
  b.push(f.x, f.y, f.z, 0, -f.yaw)
  b.box(ink, 0, 0.016, 0, 1.97, 0.16, 2.36)
  for (let j = -2; j <= 2; j++) b.box(j % 2 ? '#ad7657' : '#da9a65', j * 0.39, 0.118, 0, 0.375, 0.058, 2.32)
  for (const sign of [-1, 1]) {
    if (deck) {
      b.beam(ink, [sign * 0.74, 0, 1.1 * side], [sign * 0.74, -1.02, -1.95 * side], 0.109)
      b.box(ink, sign * 0.74, -0.119, -0.61 * side, 0.19, 0.2, 3.72)
    } else {
      const height = Math.max(0.34, f.y - groundAt(f.x, f.z) + 1.5)
      for (const corner of [-1, 1]) b.box('#564143', 0.78 * sign, -height / 2, 0.88 * corner, 0.21, height, 0.21)
    }
    b.box(ink, sign * 0.87, 0.65, 1.08 * side, 0.087, 1.12, 0.092)
  }
  b.box('#ffcd1e', 0, 1.21, 1.08 * side, 1.84, 0.12, 0.12)
  b.box(ink, 0.61, 0.35, 0.49 * side, 0.74, 0.4, 0.5)
  b.box('#6a6762', 0.61, 0.52, 0.49 * side, 0.77, 0.075, 0.54)
  b.pop()
}

// A rain shell under a fluorescent press bib, a second body on a strap,
// and a white telephoto barrel. Both hands follow the moving camera.
export function photographer(b: Batch, race: Race, runner: Photographer, motion: boolean) {
  const { course, player } = race
  const { site, position: f } = runner
  const gap = course.gap(player.position, site.mark)
  const ready = (1 - smooth((Math.abs(gap) - 6) / 14)) * (1 - runner.lower)
  const focus = course.frame(site.mark + gap * ready, player.side * ready)
  const dx = focus.x - f.x,
    dz = focus.z - f.z
  const angle = runner.aiming ? Math.atan2(dz, dx) : runner.heading
  const shell = '#312d5c',
    bib = '#d5fc22',
    skin = '#e9a478'
  const run = motion ? runner.stride : 0
  const phase = (runner.distance / 5.35) * TAU
  const scale = 1.16
  const flash = motion ? Math.max(0, 1 - (race.time - runner.lastShot) / 0.185) : 0
  const crouch = 0.35 * ready + 0.09 + run * (0.09 + 0.062 * Math.cos(2 * phase))
  const hip = 1.17 - crouch,
    shoulder = hip + 0.79,
    eye = shoulder + 0.262
  const pitch =
    ready * Math.atan2(focus.y + 1.64 + player.jump * ready - f.y - eye * scale, Math.hypot(dx, dz)) -
    0.58 * (1 - ready)
  b.push(f.x, f.y, f.z, 0, -angle, 0, scale)
  for (const s of [-1, 1]) {
    const lift = run * Math.max(0, Math.cos(phase) * s)
    const x = mix(0.33 * s, 0.79 * Math.sin(phase) * s, run)
    const foot: XYZ = [x, 0.084 + 0.625 * lift, (0.26 - run * 0.084) * s]
    const knee: XYZ = [
      x * 0.47 + 0.14 + crouch * 0.71 + lift * 0.25,
      0.51 - crouch * 0.19 + lift * 0.397,
      (0.245 - run * 0.087) * s,
    ]
    b.beam(ink, [-0.09, hip, 0.123 * s], knee, 0.151, 'taper')
    b.beam('#313242', knee, foot, 0.115, 'taper')
    b.box(ink, foot[0] + 0.061, foot[1], foot[2], 0.39, 0.172, 0.24)
    b.box(cream, foot[0] + 0.061, foot[1] - 0.044, foot[2], 0.4, 0.052, 0.242)
  }
  b.part('coat', shell, -0.09, hip, 0, 0.262, 0.79, 0.241, 0, 0, -0.21)
  b.box(bib, 0.018, hip + 0.436, 0, 0.474, 0.663, 0.527, 0, 0, -0.204)
  b.box(cream, 0.039, hip + 0.482, 0, 0.5, 0.09, 0.543, 0, 0, -0.204)
  b.box(ink, -0.155, hip + 0.41, 0, 0.188, 0.61, 0.506, 0, 0, -0.21)
  b.box(bib, -0.249, hip + 0.452, 0, 0.038, 0.315, 0.313, 0, 0, -0.21)
  b.beam(skin, [0.129, shoulder - 0.108, 0], [0.24, eye, 0], 0.11)
  b.push(0.224, eye, 0, 0, motion ? -runner.scan : 0)
  b.part('face', skin, 0, -0.044, 0, 0.61, 0.617, 0.62)
  b.ball(ink, -0.039, 0.061, 0, 0.23, 0.206, 0.215)
  b.box(ink, 0.096, 0.111, 0, 0.448, 0.062, 0.401, 0, 0, -0.057)
  b.box(bib, 0.114, 0.169, 0, 0.065, 0.114, 0.195)
  b.pop()
  b.push(0, shoulder, 0, 0, 0, run * 0.36 * Math.sin(phase))
  b.push(0, -shoulder, 0)
  b.beam(ink, [-0.051, shoulder, -0.221], [0.096, hip - 0.18, 0.302], 0.04)
  b.box(ink, 0.102, hip - 0.113, 0.317, 0.434, 0.355, 0.196)
  b.part('tube', rim, 0.149, hip - 0.114, 0.49, 0.124, 0.204, 0.124, half)
  b.pop()
  b.pop()
  const lensY = eye - 0.37 * (1 - ready)
  for (const s of [-1, 1]) {
    const elbow: XYZ = [s < 0 ? 0.47 : 0.32, shoulder - 0.3, 0.39 * s]
    const reach = s < 0 ? 0.445 : 0.065
    const hand: XYZ = [
      0.5 + reach * Math.cos(pitch),
      lensY - 0.094 + reach * Math.sin(pitch),
      s * (s < 0 ? 0.084 : 0.183),
    ]
    b.beam(shell, [0.084, shoulder - 0.1, s * 0.221], elbow, 0.119, 'taper')
    b.beam(shell, elbow, hand, 0.098, 'taper')
    b.ball(skin, ...hand, 0.097)
  }
  b.push(0.511, lensY, 0, 0, 0, pitch)
  b.box(ink, 0, 0, 0, 0.267, 0.38, 0.522)
  b.box(rim, 0, 0.275, 0, 0.177, 0.251, 0.105)
  b.box(ink, 0.039, 0.411, 0, 0.31, 0.168, 0.352)
  b.box(cream, 0.198, 0.411, 0, 0.014, 0.111, 0.303)
  for (const [j, col] of [ink, cream, cream, ink, cream, ink, ink].entries()) {
    const r = j < 5 ? 0.148 : 0.19
    b.part('tube', col, 0.176 + j * 0.116, 0, 0, r, 0.121, r, 0, 0, half)
  }
  b.part('tube', '#4c8abe', 0.936, 0, 0, 0.138, 0.015, 0.138, 0, 0, half)
  b.ball(cream, 0.953, 0.054, 0.041, 0.027)
  if (flash > 0) {
    b.ball('#fffddb', 0.23, 0.411, 0, 0.26 * flash, 0.29 * flash, 0.35 * flash)
    for (let i = 0; i < 6; i++)
      b.box('#fffddb', 0.23, 0.411, 0, 0.047, (i % 2 ? 1.27 : 2.19) * flash, 0.056, (i * Math.PI) / 6)
  }
  b.pop()
  b.pop()
  if (flash > 0) {
    const reach = scale * (0.511 + 0.23 * Math.cos(pitch) - 0.411 * Math.sin(pitch))
    const height = scale * (lensY + 0.23 * Math.sin(pitch) + 0.411 * Math.cos(pitch))
    return { x: f.x + reach * Math.cos(angle), y: f.y + height, z: f.z + reach * Math.sin(angle), strength: flash }
  }
}
