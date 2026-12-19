import type { Race } from '../game/race.ts'
import { busBody, type Bus } from '../game/traffic.ts'
import { fountain } from '../game/riverfront.ts'
import { TAU } from '../game/math.ts'
import type { Batch } from './batch.ts'

const ink = '#171729',
  glass = '#233852',
  cream = '#fff1cf',
  yellow = '#ffbf29'
const stripes = ['#ee2458', '#0bb5ad', '#ef462b', '#a362f2', '#ffbf29']

// Street buses and the shadows below them share the peloton batches.
// The outline, wheels and bumpers stay within the collision footprint.
function bus(b: Batch, vehicle: Bus) {
  const { halfLength: l, halfWidth: w, height: h } = busBody
  const red = stripes[vehicle.id % stripes.length]
  b.box(ink, 0, 0.54, 0, 2 * l - 0.32, 0.49, 2 * w - 0.16)
  b.box(cream, 0, 1.85, 0, 2 * l - 0.26, 2.89, 2 * w - 0.12)
  b.box('#234994', 0, 0.73, 0, 2 * l - 0.23, 0.61, 2 * w - 0.06)
  b.box(red, 0, 1.31, 0, 2 * l - 0.21, 0.29, 2 * w - 0.04)
  b.box(ink, 0, 2.34, 0, 2 * l - 0.2, 1.45, 2 * w - 0.04)
  b.box(cream, 0, h - 0.24, 0, 2 * l - 0.37, 0.39, 2 * w - 0.08)
  b.box('#cbc8b5', -1.86, h - 0.04, 0, 4.24, 0.23, 1.81)
  for (let i = 0; i < 2; i++) {
    const x = -2.81 + i * 1.96
    b.part('disc', ink, x, h + 0.08, 0, 0.71, 0.07, 0.71)
    for (let j = -2; j <= 2; j++) b.box('#757485', x + j * 0.23, h + 0.13, 0, 0.088, 0.04, 1.29 - Math.abs(j) * 0.18)
  }
  // The route colour turns the corner at the roof. Arrows point
  // towards the passing lane even from a high camera.
  for (const side of [-1, 1]) {
    b.box(red, 0, h - 0.08, side * (w - 0.12), 2 * l - 0.55, 0.17, 0.17)
    for (let j = 0; j < 7; j++) {
      const x = -4.51 + j * 1.51
      const door = side === 1 && (j === 3 || j === 6)
      b.box(door ? ink : glass, x, door ? 1.72 : 2.33, side * (w - 0.019), 1.38, door ? 2.62 : 1.19, 0.038)
      if (door) for (const half of [-1, 1]) b.box('#557689', x + half * 0.32, 1.85, side * w, 0.53, 1.84, 0.05)
      else {
        b.box('#50758b', x, 2.64, side * w, 1.35, 0.4, 0.036)
        b.box('#89bcd0', x - 0.24, 2.4, side * (w + 0.021), 0.14, 0.92, 0.04, 0, 0, -0.4)
      }
    }
    for (const x of [-3.48, 3.61]) {
      b.part('disc', ink, x, 0.68, side * (w - 0.105), 0.675, 0.32, 0.675, Math.PI / 2)
      b.part('disc', '#a3afb6', x, 0.68, side * (w + 0.07), 0.39, 0.09, 0.39, Math.PI / 2)
      b.box(ink, x, 0.68, side * (w + 0.125), 0.5, 0.12, 0.044, 0, 0, -(vehicle.s - vehicle.start) / 0.67)
    }
    b.box('#373947', side * (l - 0.06), 0.58, 0, 0.12, 0.3, w * 2)
    for (const edge of [-1, 1]) {
      b.box(side < 0 ? '#ff263b' : '#fffa9c', side * (l - 0.07), 1.11, edge * 1.07, 0.13, 0.42, 0.43)
      b.box(yellow, side * (l - 0.07), 3.17, edge * 1.04, 0.13, 0.15, 0.31)
    }
    b.box(glass, side * (l - 0.079), 2.18, 0, 0.085, 0.95, 2.54)
    for (let j = -2; j <= 2; j++) b.box(yellow, side * (l - 0.03), 2.856, 0.35 * j, 0.04, 0.16, 0.22)
  }
  // Two broad roof chevrons read from the street camera in either direction.
  for (const z of [-0.57, 0.35]) {
    for (const half of [-1, 1]) b.box('#194683', 2.16 + half * 0.59, h - 0.013, z, 1.53, 0.081, 0.34, 0, -half * 0.56)
  }
  b.box(ink, -l + 0.02, 2.1, 0, 0.06, 1.15, 2.14)
  for (const half of [-1, 1]) b.box(yellow, -l - 0.02, 2.1 + half * 0.21, 0, 0.08, 0.2, 1.42, -half * 0.34)
}

const coats = [
  ['#bd6328', '#432637', '#00ddcf'],
  ['#d9c6b6', '#6e4d48', '#f32c73'],
  ['#272032', '#191521', '#ff335f'],
  ['#855341', '#362132', '#ffca2b'],
  ['#e99736', '#ac4a22', '#2660cb'],
  ['#faefd8', '#232333', '#ef2252'],
  ['#483541', '#1d1524', '#2ef7e3'],
]

function dog(b: Batch, index: number, time: number, speed: number) {
  const [fur, ear, collar] = coats[index % coats.length]
  const phase = time * 15.6 + index * 1.7
  const run = Math.min(1, speed / 7)
  const bound = Math.sin(phase)
  const lift = run * Math.max(0, bound) * 0.17
  b.push(0, lift, 0, 0, 0, bound * 0.064)
  b.ball(fur, 0, 0.81, 0, 0.77, 0.37, 0.34)
  b.ball(index === 0 || index === 5 ? ear : fur, -0.23, 0.99, 0, 0.48, 0.206, 0.32)
  b.ball(cream, 0.42, 0.86, 0, 0.31, 0.39, 0.31)
  b.beam(collar, [0.45, 0.96, 0], [0.54, 1.12, 0], 0.355)
  b.ball(yellow, 0.73, 0.947, 0, 0.106)
  b.ball(fur, 0.67, 1.29, 0, 0.4, 0.375, 0.35)
  b.ball(cream, 0.952, 1.22, 0, 0.3, 0.19, 0.235)
  b.ball(ink, 1.193, 1.289, 0, 0.116, 0.105, 0.149)
  b.ball('#ff5278', 1.062, 1.018, 0, 0.115, 0.157, 0.071, 0, 0, 0.26)
  const wag = 0.39 * Math.sin(phase * 0.63)
  b.beam(fur, [-0.58, 0.89, 0], [-1.04, 1.24, wag], 0.11)
  b.beam(cream, [-1.04, 1.24, wag], [-1.16, 1.47 + bound * 0.093, wag * 1.35], 0.097)
  for (const side of [-1, 1]) {
    b.ball(ink, 0.913, 1.399, side * 0.224, 0.074)
    b.ball(ear, 0.46, 1.38 + 0.062 * bound, side * 0.309, 0.194, 0.256, 0.102, side * 0.19, 0, -0.69 + 0.46 * bound)
    for (const end of [-1, 1]) {
      const z = side * 0.195
      const cycle = phase + side * 0.58 + (end < 0 ? 2.47 : 0)
      const swing = run * Math.sin(cycle)
      const paw = 0.47 * end + swing * 0.445
      const rise = Math.max(0, Math.cos(cycle)) * run * 0.32
      const knee = 0.48 * end + swing * 0.21 - 0.13 * end
      b.beam(fur, [end * 0.432, 0.736, z], [knee, 0.39 + rise * 0.4, z], 0.136)
      b.beam(cream, [knee, 0.398 + rise * 0.4, z], [paw, 0.114 + rise, z], 0.09)
      b.ball(cream, paw + 0.055, 0.11 + rise, z, 0.16, 0.11, 0.11)
    }
  }
  b.pop()
}

export function drawTraffic(b: Batch, shadow: Batch, race: Race, motion: boolean) {
  const { course, traffic, player, time } = race
  if (!traffic) return
  for (const vehicle of traffic.buses) {
    if (Math.abs(course.gap(vehicle.s, player.position)) > 94) continue
    const f = course.frame(vehicle.s, vehicle.side)
    b.push(f.x, f.y, f.z, 0, -f.yaw)
    bus(b, vehicle)
    b.pop()
    shadow.push(f.x, f.y + 0.038, f.z, 0, -f.yaw)
    shadow.box('#211e35', 0, 0, 0, 11.38, 0.02, 3.16)
    shadow.pop()
  }
  const drawDog = (i: number, x: number, y: number, z: number, yaw: number, speed: number) => {
    b.push(x, y, z, 0, -yaw)
    dog(b, i, time, speed)
    b.pop()
    shadow.push(x, Math.max(-0.056, y + 0.038), z, 0, -yaw)
    shadow.part('disc', '#302139', 0, 0, 0, 1.01, 0.013, 0.34)
    shadow.pop()
  }
  for (const [i, d] of traffic.dogs.entries()) {
    if (Math.abs(course.gap(d.s, player.position)) > 85) continue
    const f = course.frame(d.s, d.side)
    drawDog(i, f.x, f.y, f.z, f.yaw + d.angle, d.speed)
  }
  if (Math.abs(course.gap(course.park!.centre, player.position)) >= 105) return
  for (const [i, d] of traffic.chase.entries()) drawDog(traffic.dogs.length + i, d.x, 0, d.z, d.yaw, d.speed)
  if (motion) {
    for (let i = 0; i < 16; i++) {
      const angle = (i * TAU) / 16,
        t = (time * 1.41 + i * 0.38) % 1
      const radius = 0.26 + 1.8 * t
      b.ball(
        '#d9ffff',
        fountain.x + Math.cos(angle) * radius,
        4.69 + t * 1.3 - t * t * 2.97,
        fountain.z + Math.sin(angle) * radius,
        0.098,
      )
    }
  }
}
