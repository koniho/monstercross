import { tr } from '../i18n/index.ts'
import { fence, sideline } from '../game/field.ts'
import { crossing } from '../game/photographer.ts'
import { photoSpots, nearRail } from '../game/photos.ts'
import { plankDepth } from '../game/barriers.ts'
import { fountain } from '../game/riverfront.ts'
import { chaseRadius } from '../game/traffic.ts'
import * as T from 'three'
import type { Course, Frame } from '../game/course.ts'
import { randomSource, TAU } from '../game/math.ts'
import { Batch, canvasTexture, type XYZ } from './batch.ts'
import { liveries, scenery } from './scenery.ts'
import { duneEdge } from './hills.ts'
import type { CourseTape } from './tape.ts'
import { provision } from './handups.ts'

const ink = '#192139',
  chalk = '#fff9dd',
  yellow = '#ffcc14',
  red = '#ec392d'
const blue = '#0966cc',
  wood = '#a36037',
  timber = '#78442f'
const shirts = [red, blue, ink, '#34ae98', chalk, '#7647ae', '#f77e2a', '#eb306a', yellow]
const skin = ['#ffbb89', '#8b5041', '#d9855b', '#ffcf91', '#6b3f32']
const half = Math.PI * 0.5
function frameAt(course: Course, s: number, side: number, up: number): XYZ {
  const f = course.frame(s, side)
  return [f.x, f.y + up, f.z]
}

export class Signs extends T.Group {
  private readonly designs = new Map<string, T.MeshBasicMaterial>()
  put(msg: string, p: XYZ, yaw: number, w: number, h: number, base = ink, text = chalk, pitch = 0) {
    const key = [msg, base, text, w / h].join(',')
    let material = this.designs.get(key)
    if (!material) {
      const width = 512,
        height = Math.round((width * h) / w)
      const map = canvasTexture(width, height, (c) => {
        c.fillStyle = base
        c.fillRect(0, 0, width, height)
        const stripe = width * 0.115
        const size = height / 4
        c.fillStyle = text
        for (let i = 0; i < 4; ++i) {
          for (let j = 0; j < 2; ++j) {
            c.fillRect(((j * 2 + (i % 2)) * stripe) / 4, size * i, stripe / 4 + 0.5, size + 0.5)
            c.fillRect(
              width - stripe + ((j * 2 + (1 - (i % 2))) * stripe) / 4,
              size * i,
              stripe / 4 + 0.5,
              size + 0.5,
            )
          }
        }
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = height * 0.93 + 'px Bangers'
        c.fillText(msg, width / 2, height * 0.55, width * 0.728)
      })
      material = new T.MeshBasicMaterial({ map, side: T.DoubleSide })
      this.designs.set(key, material)
    }
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material)
    mesh.rotation.set(pitch, yaw, 0, 'YXZ')
    mesh.position.set(...p)
    this.add(mesh)
    return mesh
  }
  dispose() {
    this.children.forEach((child) => {
      if (child instanceof T.Mesh) child.geometry.dispose()
    })
    for (const m of this.designs.values()) {
      m.map?.dispose()
      m.dispose()
    }
    this.clear()
  }
}

// The shoulder close-up shows just the span passing under the boots.
export function plankRail(b: Batch, width: number, bars: number) {
  b.box(ink, 0, 0.34, 0, 0.36, 0.68, width)
  b.box('#f84b21', 0, 0.5, 0, 0.37, 0.41, width)
  b.box(ink, 0, 0.7, 0, plankDepth, 0.078, width)
  const stripe = width / bars
  for (let i = 0; i < bars; i++)
    b.box(i % 2 ? '#ff4022' : chalk, 0, 0.747, stripe * (i - (bars - 1) / 2), 0.43, 0.032, stripe * 0.96)
}

export function plank(b: Batch, f: Frame) {
  b.push(f.x, f.y, f.z, 0, -f.yaw)
  plankRail(b, 2 * f.width, 11)
  for (const side of [-1, 1]) {
    b.box(wood, 0, 0.421, (f.width - 0.16) * side, 0.35, 0.842, 0.38)
    b.box(ink, 0, 0.83, (f.width - 0.16) * side, 0.43, 0.126, 0.43)
    b.box(red, 0, 0.69, (f.width + 0.45) * side, 0.21, 1.46, 0.21)
  }
  b.pop()
}

export function tapeAndObstacles(b: Batch, course: Course, signs: Signs, tape: CourseTape) {
  const livery = liveries[course.stage]
  const count = Math.ceil(course.length / (course.alley ? 4 : 3.35))
  const step = course.length / count
  const press = photoSpots(course)
  const gate = crossing(course, press)
  const height = course.beach ? 0.29 : livery ? 0.22 : 0.169
  const opening = (s: number, sign: number) => {
    if (course.lower && s >= course.lower.start && s <= course.lower.end) return true
    if (course.city?.crossings.some((site) => Math.abs(site.s - s) < 2.68)) return true
    // Leave two gaps in the inside rail where the dogs complete their
    // circle across the grass and the riders follow the park paths.
    if (course.park && s > course.park.loop && s < course.park.out && sign === (course.reverse ? -1 : 1)) {
      const p = course.frame(s, sign * (course.width(s) + 0.06))
      if (Math.abs(Math.hypot(p.x - fountain.x, p.z - fountain.z) - chaseRadius) < 1.25) return true
    }
    const cut = course.shortcut(s)
    if (!cut || cut.sign !== sign) return false
    const { near, far } = cut.band(s)
    return far > course.width(s) - 0.25 && near < course.width(s) + 0.3
  }
  for (const sign of [-1, 1]) {
    const knots = Array.from({ length: count * 4 }, (_, i) => {
      const s = (i * step) / 4
      const up = 0.91 - 0.127 * Math.sin(((i % 4) * Math.PI) / 4)
      return tape.knot(frameAt(course, s, sign * (course.width(s) + 0.06), up))
    })
    for (let i = 0; i < count; i++) {
      const s = i * step
      if (course.deckAt(s + step / 2)) continue
      b.occluder = nearRail(press, s + step / 2, sign)
      if (!course.alley || !opening(s, sign)) tape.stake(knots[i * 4], ink, yellow)
      const access = gate !== undefined && Math.abs(s + step / 2 - gate) < 0.01
      for (let j = 0; j < 4; ++j) {
        const k = i * 4 + j
        if (course.alley && opening(((k + 0.5) * step) / 4, sign)) continue
        const a = knots[k],
          d = knots[(k + 1) % knots.length]
        const stripe = j === 1 && (course.beach || i % 2 === 0)
        const paint = stripe ? chalk : (livery?.tape ?? blue)
        if (!access) {
          tape.ribbon(a, d, paint, height)
          continue
        }
        // Keep the photographer's crossing pinned flat to the ground.
        const t = (k * step) / 4,
          u = t + step / 4
        const y0 = course.height(t, sign * course.width(t)) + 0.1
        const y1 = course.height(u, sign * course.width(u)) + 0.1
        const len = Math.hypot(d.x - a.x, d.z - a.z)
        b.box(
          paint,
          (a.x + d.x) / 2,
          (y0 + y1) / 2,
          (a.z + d.z) / 2,
          len + 0.025,
          height,
          0.059,
          0,
          -Math.atan2(d.z - a.z, d.x - a.x),
          Math.atan2(y1 - y0, len),
        )
      }
    }
  }
  b.occluder = undefined
  // Follow only exposed edges. The two mouths share the main street so
  // there's no invisible ribbon or post across either way into the cut.
  for (const cut of course.cuts) {
    if (cut.board) {
      // The same lip and tyre clearance as a plank, on striped roadwork
      // trestles inside the service lane. No obstacle on the avenue.
      const f = course.frame(cut.board, course.boardSide(cut.board))
      b.push(f.x, f.y, f.z, 0, -cut.yaw)
      plankRail(b, cut.halfLane * 2, 9)
      for (const side of [-1, 1]) {
        const z = side * (cut.halfLane - 0.26)
        b.box(ink, 0, 0.086, z, 0.95, 0.17, 0.49)
        b.box('#ee512b', 0, 0.492, z, 0.29, 0.84, 0.31)
        b.box(chalk, 0, 0.65, z, 0.32, 0.18, 0.34)
        b.box(ink, 0, 0.98, z, 0.32, 0.24, 0.24)
        b.ball(yellow, 0, 1.22, z, 0.2, 0.2, 0.16)
      }
      b.pop()
    }
    for (const edge of ['near', 'far'] as const) {
      let prev
      let distance = 0
      for (let s = cut.start; s <= cut.end; s += 0.5) {
        const offset = cut.band(s)[edge]
        if (offset < course.width(s)) continue
        const at = frameAt(course, s, cut.sign * offset, 0.68)
        const knot = tape.knot(at)
        if (prev) {
          tape.ribbon(prev, knot, distance > 1.9 ? chalk : '#09c2be', 0.17)
          distance += Math.hypot(at[0] - prev.x, at[2] - prev.z)
        }
        if (!prev || distance > 2.6) {
          tape.stake(knot, ink, yellow)
          distance = 0
        }
        prev = knot
      }
    }
  }
  if (course.practice) return
  for (const [index, s] of course.boards.entries()) {
    const f = course.frame(s)
    plank(b, f)
    const bank = Math.cos(f.yaw) > 0 ? -1 : 1
    signs.put(
      String(index + 1),
      frameAt(course, s, bank * (f.width + 0.45), 1.52),
      0,
      2.56,
      1.92,
      '#c52516',
      chalk,
      -0.9,
    )
  }
  // Traffic cones mark the exit of fast corners.
  for (let s = 8; s < course.length - 12; s += 4) {
    const bend = course.curvature(s, 6)
    if (Math.abs(bend) < 0.085 || course.deckAt(s, 3)) continue
    const sign = -Math.sign(bend)
    for (let j = 0; j < 3; ++j) {
      const t = s + j * 1.2
      const f = course.frame(t, sign * (course.width(t) - 0.46))
      b.box('#e9541d', f.x, f.y + 0.039, f.z, 0.52, 0.07, 0.52)
      b.part('cone', '#ff571a', f.x, f.y + 0.4, f.z, 0.242, 0.75, 0.242)
      b.part('tube', chalk, f.x, f.y + 0.42, f.z, 0.133, 0.125, 0.133)
    }
    s += 12
  }
  const start = course.frame(0)
  b.push(start.x, 0, start.z, 0, -start.yaw)
  // At the unsanctioned race a painted stripe and curbside flags
  // leave the whole grid visible in the diagonal street view.
  if (course.alley) {
    for (const side of [-1, 1]) {
      b.box(ink, 0, 1.69, side * 7.15, 0.21, 3.4, 0.21)
      b.box(yellow, 0, 0.52, side * 7.15, 0.72, 1.04, 0.68)
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          b.box(
            (i + j) % 2 ? ink : chalk,
            i * 0.31 + 0.14,
            3.36 - j * 0.31,
            side * 7.15 + 0.09 * Math.sin(i),
            0.32,
            0.32,
            0.13,
          )
    }
    b.pop()
    return
  }
  for (const side of [-1, 1]) {
    const z = side * 7
    b.box(ink, 0, 2.4, z, 0.86, 4.8, 0.98)
    b.box(livery?.accent ?? yellow, 0, 2.89, z, 0.887, 2.52, 1.015)
    b.box(ink, 0, 0.41, z, 1.52, 0.88, 1.35)
    for (let i = 0; i < 3; i++) b.box(ink, 0, 1.83 + i * 0.36, z, 0.9, 0.173, 1.036, 0, 0, 0.27)
    b.part('tube', metal, 0, 6.5, z, 0.06, 2.92, 0.06)
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        b.box(
          (i + j) % 2 ? ink : chalk,
          i * 0.38 + 0.19,
          7.84 - j * 0.357,
          z + Math.sin(i * 0.87) * 0.134,
          0.39,
          0.361,
          0.24,
        )
      }
  }
  b.box(ink, 0, 5.09, 0, 1.06, 1.68, 15.1)
  b.box(livery?.accent ?? yellow, 0, 6.01, 0, 1.2, 0.24, 15.3)
  b.box(livery?.tape ?? red, 0, 4.2, 0, 1.2, 0.134, 15.16)
  b.pop()
  // Keep the Iowa sign on the wreath side of the arch in both directions.
  const heading = course.sandBarn && course.reverse ? start.yaw + Math.PI : start.yaw
  signs.put(
    course.sandBarn ? 'JINGLE CROSS' : 'MONSTERCROSS',
    [start.x + 0.545 * Math.cos(heading), 5.13, start.z + 0.545 * Math.sin(heading)],
    half - heading,
    14.85,
    1.47,
    ink,
    yellow,
  )
  signs.put(tr('FINISH'), [start.x, 6.15, start.z], half - heading, 14.95, 1.24, ink, chalk, -half)
}

const metal = '#a5b2bc'
const rng = (random: () => number, colors: string[]) => colors[Math.floor(random() * colors.length)]

function fan(
  b: Batch,
  top: string,
  complexion: string,
  pose: number,
  raise: number,
  cap: boolean,
  bell: boolean,
  wave: number,
  festive: boolean,
) {
  const hip = 1.05 + 0.07 * Math.cos(pose * 71),
    shoulder = hip + 0.71
  const shirt = pose < 0.22 ? '#493537' : top
  b.part('coat', shirt, 0, hip, 0, 0.193, 0.704, 0.205, 0, -half)
  if (!b.compact) b.beam(complexion, [0, shoulder - 0.076, 0], [0, shoulder + 0.124, 0.039], 0.091)
  const skull = shoulder + 0.251
  b.part('face', complexion, 0, skull, 0.068, 0.546, 0.557, 0.55, 0, -half)
  b.ball(cap ? top : '#312426', 0, skull + 0.107, 0.04, 0.164, 0.135, 0.189)
  if (cap && festive) {
    b.part('cone', red, 0.03, skull + 0.274, 0.043, 0.218, 0.43, 0.21, 0, 0, -0.32)
    b.part('tube', chalk, 0, skull + 0.104, 0.048, 0.221, 0.098, 0.215)
    b.part('round', chalk, 0.104, skull + 0.47, 0.054, 0.085, 0.085, 0.085)
  } else if (cap) b.ball(top, 0, skull + 0.076, 0.228, 0.161, 0.024, 0.154, -0.146)
  for (const sign of [-1, 1]) {
    const foot: XYZ = [0.21 * sign, 0.04, Math.sin(pose * 24) * sign * 0.14]
    b.beam(ink, [sign * 0.111, hip, 0], foot, 0.117, 'taper')
    if (!b.compact) b.box(ink, foot[0], 0.052, foot[2] + 0.062, 0.154, 0.144, 0.287)
    const swing = wave * (sign === 1 || pose < 0.42 ? 1 : -0.67)
    const y = Math.sin(pose * 23 + sign * 71) * 0.35 + raise + swing * 0.58
    const elbow: XYZ = [(0.47 + 0.08 * wave) * sign, shoulder - 0.244 + y * 0.42, 0.143]
    const hand: XYZ = [sign * (0.54 + 0.22 * swing), shoulder + 0.073 + y * 0.71, 0.341 + 0.16 * wave]
    b.beam(shirt, [sign * 0.206, shoulder - 0.066, 0], elbow, 0.109, 'taper')
    b.beam(complexion, elbow, hand, 0.074, 'taper')
    if (!b.compact) b.ball(complexion, ...hand, 0.076)
    if (bell && sign === 1) {
      b.push(hand[0], hand[1] + 0.157, hand[2], 0.31 + wave * 1.15, 0, Math.PI - y * 0.47, 0.95)
      provision(b, 'bell')
      b.pop()
    }
    if (!b.compact) b.box(ink, sign * 0.054, skull + 0.013, 0.211, 0.067, 0.018, 0.026, 0, sign * 0.34)
  }
}

function tree(
  b: Batch,
  random: () => number,
  groundAt: (x: number, z: number) => number,
  x: number,
  z: number,
  size: number,
) {
  b.push(x, groundAt(x, z) - 0.18, z, 0, random() * TAU, 0, size)
  b.part('taper', '#713c2b', 0, 1.94, 0, 0.37, 4.2, 0.37)
  if (random() < 0.47) {
    for (let n = 0; n < 5; n++) {
      const edge = 2.07 - 0.325 * n
      const green = ['#1f433c', '#244e44', '#22593e', '#396943', '#4f8242'][n]
      b.part('cone', green, 0, 3 + n * 1.045, 0, edge, 3.94 - n * 0.266, edge)
      for (let j = 0; j < 5; j++) {
        const a = (TAU * j) / 5 + n * 1.423
        b.part(
          'cone',
          green,
          Math.cos(a) * edge * 0.63,
          2.23 + n * 1.083,
          Math.sin(a) * edge * 0.63,
          edge * 0.46,
          2.136 - n * 0.065,
          edge * 0.5,
          0,
          -a,
          0.56,
        )
      }
    }
  } else {
    const warm = random() < 0.18
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * TAU,
        x = i === 5 ? 0 : Math.cos(a) * 1.46,
        z = i === 5 ? 0 : Math.sin(a) * 1.46
      const h = i === 5 ? 6.21 : 3.82 + random() * 1.68
      const c = warm ? ['#f6aa26', '#ffcf43', '#f18424'] : ['#437234', '#758f37', '#99ab36', '#37654b']
      if (i % 2 === 0) b.beam('#85492f', [0, 1.41, 0], [x, h, z], 0.22, 'taper')
      b.part(
        'crown',
        i === 5 ? (warm ? '#ffc14e' : '#839736') : rng(random, c),
        x,
        h,
        z,
        1.91,
        1.98,
        1.84,
        0,
        random() * 5,
        random(),
      )
    }
  }
  b.pop()
}

function barn(b: Batch, x: number, z: number, rotation: number) {
  b.push(x, 0, z, 0, rotation)
  b.box('#b7342d', 0, 2.61, 0, 9.96, 5.3, 12)
  for (let i = -9; i <= 9; i++) {
    const h = 3.2 - Math.abs(i) * 0.338
    b.box(i % 2 ? '#d8432a' : '#cb2f32', i * 0.53, (5.3 + h) * 0.5, 6.01, 0.566, 5.3 + h, 0.23)
  }
  for (const s of [-1, 1]) {
    b.box('#264459', s * 2.74, 6.64, 0, 6.77, 0.43, 13.2, 0, 0, -s * 0.565)
    b.box(chalk, s * 2.74, 6.64, 6.61, 6.77, 0.39, 0.25, 0, 0, -s * 0.565)
    b.box(chalk, 4.84 * s, 2.64, 6.15, 0.32, 5.28, 0.27)
    b.box(chalk, 2.2 * s, 2.34, 6.15, 0.23, 4.67, 0.31)
    b.box('#902732', s * 1.06, 2.29, 6.19, 2.1, 4.58, 0.25)
    b.beam(chalk, [-2.1 * s, 0, 6.39], [2.1 * s, 4.49, 6.39], 0.21, 'box')
  }
  b.box(chalk, 0, 4.71, 6.17, 9.8, 0.3, 0.3)
  b.box(chalk, 0, 6.16, 6.22, 1.87, 1.9, 0.24)
  b.box(ink, 0, 6.16, 6.4, 1.54, 1.52, 0.16)
  b.part('tube', '#aec3c6', 8, 4.39, -2, 2.14, 8.81, 2.14)
  b.ball('#405768', 8, 8.82, -2, 2.27, 1.84, 2.27)
  for (let j = 0; j < 5; j++) b.part('tube', chalk, 8, 1.25 + 1.66 * j, -2, 2.166, 0.162, 2.166)
  b.pop()
}

export function tent(b: Batch, x: number, z: number, color: string, angle: number) {
  b.push(x, 0, z, 0, angle)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) b.part('tube', chalk, i * 2.05, 1.57, j * 2.05, 0.084, 3.24, 0.084)
  b.box(color, 0, 2.97, 0, 4.83, 0.54, 4.83)
  b.box(chalk, 0, 2.79, 0, 4.85, 0.15, 4.85)
  for (let i = 0; i < 8; i++) {
    b.box(color, 0, 3.32 + i * 0.19, 0, 4.85 - i * 0.57, 0.22, 4.85 - i * 0.57)
  }
  b.box('#422f36', 0, 0.83, 0, 3.6, 0.25, 1.39)
  b.box(chalk, 0, 0.51, 0, 3.54, 0.97, 1.2)
  for (let i = -2; i <= 2; i++) b.part('tube', i % 2 ? ink : color, i * 0.53, 1.216, 0, 0.15, 0.522, 0.15)
  b.pop()
}

export interface Spectator {
  s: number
  origin?: Frame
  draw: (batch: Batch, time: number, volume: number, raceTime: number) => void
}

// The two outer blocks watch the flyovers. Fans in the middle cheer the
// lower straight as the riders emerge and head for the stairs.
function vegasStand(b: Batch, signs: Signs, course: Course, trackside: Spectator[]) {
  const bank = course.flyovers.find((deck) => deck.bank)!
  const stairs = course.flyovers.find((deck) => deck.fullStairs)!
  const straight = bank.tunnel! + (course.reverse ? -14 : 14)
  const random = randomSource(702)
  const light = '#42f6ff'
  for (let row = 0; row < 3; row++) {
    const y = 0.76 + row * 0.83
    const z = -15.82 - row * 1.59
    b.box(ink, -29, y / 2, z, 13.7, y, 1.59)
    b.box(row === 1 ? '#ff267c' : light, -29, y - 0.08, z, 13.77, 0.12, 1.63)
    for (let seat = -4; seat <= 4; seat++) {
      const x = -29 + seat * 1.46 + (row === 1 ? -0.29 : 0.18)
      const s = seat < -1 ? bank.top : seat > 1 ? stairs.top : straight
      const pose = random()
      const turn = seat * 0.24 + 0.31 * (pose - 0.5)
      const shirt = rng(random, shirts)
      const complexion = rng(random, skin)
      trackside.push({
        s,
        origin: { ...course.frame(s), x, y, z },
        draw(batch, time, volume) {
          const wave = Math.sin(time * (6 + pose * 4) + pose * 41)
          const jump = Math.max(0, wave) * volume * 0.48
          batch.push(x, y + jump, z, 0, turn, wave * volume * 0.12, 0.86 + 0.16 * pose)
          const raise = 0.49 * pose + volume * 0.62
          fan(batch, shirt, complexion, pose, raise, pose > 0.4, seat % 2 === 0, wave * volume, false)
          batch.pop()
        },
      })
    }
  }
  for (const x of [-35.7, -22.3]) {
    b.box(metal, x, 2.14, -17.41, 0.1, 0.11, 5.38, 0.48)
    for (let i = 0; i < 3; i++) b.box(metal, x, 1.32 + i * 0.83, -15.82 - i * 1.59, 0.11, 1.16, 0.11)
  }
  signs.put('CROSSVEGAS', [-29, 0.88, -14.51], 0, 13.52, 1.56, ink, light, -0.59)
}

export function festival(b: Batch, signs: Signs, course: Course, groundAt: (x: number, z: number) => number) {
  const trackside: Spectator[] = []
  const press = photoSpots(course)
  const gate = crossing(course, press)
  const random = randomSource(36832)
  const livery = liveries[course.stage]
  const flags = livery ? [livery.tape, livery.accent] : [blue, red, yellow, ink]
  if (!course.stage) {
    // Leave the full north touchline clear for the three handup tents.
    const barnX = course.field ? 5 : -11
    for (let i = 0; i < 115; i++) {
      const x = random() * 208 - 104
      const behindBarn = course.field && Math.abs(x - barnX) < 14
      tree(b, random, groundAt, x, (behindBarn ? -52 : -43) - random() * 21, 0.63 + random() * 1.22)
    }
    for (const s of [-1, 1]) {
      const edge = course.field ? fence.x + 4 + (s < 0 ? sideline : 0) : 61
      for (let i = 0; i < 55; i++)
        tree(b, random, groundAt, s * (edge + random() * 20), random() * 93 - 48, 0.56 + random() * 1.06)
    }
    const far = randomSource(93245)
    for (let i = 0; i < 66; i++) tree(b, far, groundAt, far() * 150 - 75, 48 + far() * 12, 0.71 + far() * 0.84)
    barn(b, barnX, -40, -0.23)
    if (course.practice) return trackside
    for (const [x, z, size] of [
      [-58, -25, 1.38],
      [-39, 1, 0.48],
      [-17, -1, 0.63],
      [19, -6, 0.9],
      [27, 10, 0.64],
      [25, 8, 0.47],
      [3, 24, 0.88],
      [8, 29, 0.62],
      [-4, -23, 0.95],
      [58, 19, 0.67],
      [-56, 1, 0.9],
      [17, 33, 0.71],
      [49, -34, 1.16],
      [-50, -30, 0.9],
      [-39, 37.5, 0.92],
    ]) {
      tree(b, random, groundAt, x, z, size)
    }
    tent(b, -24, 12, red, 0.2)
    tent(b, -18.7, 11, blue, 0.2)
    tent(b, 33, -12, red, -0.18)
    tent(b, 38, -11, yellow, -0.18)
    tent(b, 2, -33, blue, 0.02)
    tent(b, 8, -33, red, 0.02)
  } else if (course.sandBarn) {
    tent(b, 11.2, 17.6, flags[0], 0)
    tent(b, 16.7, 17.6, flags[1], 0)
  } else if (!course.alley && !course.grove) {
    if (course.beach) {
      for (const [i, x] of [-20, -7, -1, 5, 20].entries())
        tent(b, x, 40.5, i % 2 ? flags[0] : i === 2 ? ink : chalk, 0.045 * (i - 2))
      signs.put(tr('PIT CREW'), [-1, 2.1, 43.1], 0, 5.11, 1.08, ink, yellow, -0.67)
    }
    for (const side of [-1, 1]) {
      const f = course.frame(side * 13)
      tent(b, f.x, 39, flags[side === 1 ? 1 : 0], 0.14 * side)
    }
  }
  // Don't place fans on the return leg of a hairpin or on the inside
  // flank of a tight bank where there isn't a flat shoulder to stand on.
  const samples = Array.from({ length: Math.ceil(course.length) }, (_, i) => course.frame(i))
  const offRoad = (x: number, z: number, radius: number) =>
    !samples.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.width + radius) ** 2)
  const props = course.stage ? scenery(b, course, offRoad, trackside, signs, groundAt) : []
  if (course.vegas) vegasStand(b, signs, course, trackside)
  const clear = (x: number, z: number, radius: number) =>
    offRoad(x, z, radius) && !props.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.radius + radius) ** 2)
  // Keep the terraces on the same physical banks in reverse. Both
  // sides of the stairway, then the far rail of each downhill hairpin.
  const bowl = course.bowl
  const dir = course.reverse ? -1 : 1
  const terraces = bowl
    ? [
        [-27, 1, 35],
        [-26, -1, 32],
        [10, 1, 34],
        [45, -1, 18],
        [64, -1, 24],
        [89, 1, 17],
      ].map(([at, side, count]) => [
        bowl.crest + dir * at - (course.reverse ? (count - 1) * 1.01 : 0),
        dir * side,
        count,
      ])
    : []
  const groups = course.stage
    ? [
        [-15, -1, 14],
        [-13, 1, 12],
        [1, 1, 15],
        [2, -1, 10],
        ...(course.vegas ? [[course.boards[0] - 4, course.reverse ? -1 : 1, 28]] : []),
        ...(course.grove
          ? [
              [course.hill!.crest - 26, -1, 26],
              [course.hill!.crest - 28, 1, 25],
              // Fans on the outside of the hairpin beyond the mud.
              [course.reverse ? course.length - 476 : 456, course.reverse ? 1 : -1, 20],
            ]
          : []),
        ...terraces,
        ...Array.from({ length: 12 }, (_, i) => [
          (course.length * (i + 1)) / 13,
          i % 3 === 1 ? -1 : 1,
          i % 4 === 1 ? 16 : 12,
        ]).filter(([at]) => !bowl || at < bowl.start - 20 || at > bowl.end + 6),
      ]
    : [
        [-18, -1, 17],
        [-14, 1, 12],
        [1, 1, 9],
        [64, -1, 17],
        [96, -1, 14],
        [120, -1, 12],
        [143, -1, 16],
        [167, 1, 10],
        [208, -1, 11],
        [227, 1, 24],
        [278, -1, 10],
        [294, 1, 8],
        [326, 1, 10],
      ]
  for (const [start, flank, count] of groups) {
    const s = course.reverse && !course.stage ? course.length - start - count : start
    const side = course.reverse && !course.stage ? -flank : flank
    for (let i = 0; i < count; i++) {
      const t = s + i * 1.01
      if (course.alley && (course.shortcut(t)?.sign === side || Math.abs(course.height(t)) > 0.05)) continue
      if (gate !== undefined && Math.abs(t - gate) < 3) continue
      const steps = bowl && (t - bowl.crest) * dir >= -26 && (t - bowl.crest) * dir <= 5
      if (press.some((p) => p.side === side && Math.abs(p.station - t) < (steps ? 2.1 : 5.6))) continue
      if (course.deckAt(t, 1.1) || course.underBridge(t, 8.7) || duneEdge(course, t, side) > 0.18) continue
      const f = course.frame(t, side * (course.width(t) + 1.53))
      if (course.stage) {
        const fan = course.frame(t, side * (course.width(t) + 2.65))
        // A tall barrier inside a steep switchback can cover the rider
        // below it as the lens pitches down. Leave that inside rail bare.
        const inside = f.bend * side > (course.mountain ? 0.078 : 0.105)
        if (!clear(fan.x, fan.z, 1.35) || !clear(f.x, f.z, 0.45) || inside) continue
      }
      const rot = -f.yaw + (side === 1 ? Math.PI : 0)
      b.push(f.x, f.y, f.z, 0, rot)
      if (steps) {
        // Stepped footings keep the fans level on the steep climb.
        b.box(timber, 0, -0.47, -0.68, 1.08, 0.96, 2.02)
        b.box(i % 2 ? '#967348' : '#c79b59', 0, 0.02, -0.68, 1.07, 0.08, 2.03)
        if (side === dir) {
          // Flemish yellow and black, broken by red pennants.
          b.box(i % 5 === 0 ? red : i % 5 === 1 ? ink : yellow, 0, 0.69, 0.07, 1.06, 0.93, 0.1)
          if (i % 6 === 1) {
            b.box(ink, 0, 1.98, -1.54, 0.073, 4.32, 0.073)
            for (let k = 0; k < 3; k++)
              b.box([ink, yellow, red][k], 0.32 + k * 0.58, 3.55 - 0.09 * k, -1.54, 0.61, 1.1, 0.077, 0, 0, -0.13)
          }
        }
      } else if (bowl && (course.inBog(t, 4) || course.surface(t) === 'water')) {
        // Fans lean out from timber pontoons over the floodwater.
        b.box(timber, 0, -0.11, -0.9, 1.37, 0.19, 2.61)
        for (let j = 0; j < 3; j++)
          b.box((i + j) % 2 ? '#b97c4b' : '#996347', (j - 1) * 0.374, 0.008, -0.9, 0.356, 0.05, 2.54)
        if (i % 3 === 0) b.part('tube', wood, 0, 0.17, -1.99, 0.15, 0.82, 0.15)
      }
      b.box(ink, 0, 0.68, 0, 0.092, 1.56, 0.08)
      for (let j = 0; j < 3; j++) b.box(j === 2 ? chalk : metal, 0, 0.4 + j * 0.46, 0, 1.44, 0.08, 0.08)
      if (i % 4 !== 2 || count > 14) {
        const x = random() * (steps ? 0.17 : 0.43),
          z = bowl ? -0.53 - random() * 0.36 : -0.74 - random() * 0.57,
          turn = random() * 0.49 - 0.25,
          scale = 0.82 + random() * 0.29
        const shirt = course.grove && i % 3 ? '#ff6912' : rng(random, shirts),
          complexion = rng(random, skin),
          pose = random(),
          lift = random() * 0.68,
          cap = random() < 0.6
        trackside.push({
          s: t,
          origin: f,
          draw(batch, time, volume) {
            const wave = Math.sin(time * (6.4 + pose * 4) + pose * 41)
            const jump = Math.sin(time * (9 + pose * 4.6) + pose * 67)
            const hop = Math.max(0, jump) * volume * (0.39 + lift * 0.49)
            const lean = Math.cos(time * (3.4 + pose * 2) + i) * volume
            batch.push(f.x, f.y, f.z, 0, rot)
            batch.push(x, hop, z, 0.12 * volume, turn + 0.16 * lean, lean * 0.174, scale)
            fan(
              batch,
              shirt,
              complexion,
              pose,
              lift * 0.63 + volume * 0.59,
              cap,
              i % 3 === 1,
              wave * volume,
              !!course.sandBarn,
            )
            batch.pop()
            batch.pop()
          },
        })
      }
      b.pop()
      if ((i === 2 || i === count - 2) && !(side === 1 && s < 2)) {
        const p = course.frame(t, side * (course.width(t) + 3.61))
        if (course.stage && (!clear(p.x, p.z, 1.2) || !clear(p.x, p.z - 3.5, 1))) continue
        // Flags on the front shoulder can project onto the next switchback.
        if (
          course.hill &&
          samples.some(
            (lane) =>
              lane.y < p.y - 2 &&
              lane.z < p.z &&
              Math.abs(lane.x - p.x) < lane.width + 1.2 &&
              p.z - lane.z < (p.y + 5.5 - lane.y) * 1.55 + lane.width,
          )
        )
          continue
        const color = rng(random, flags)
        b.push(p.x, p.y, p.z, 0, rot)
        b.part('tube', ink, 0, 2.21, 0, 0.054, 5.98, 0.054)
        for (let j = 0; j < 8; j++) {
          b.box(
            j === 2 || j === 5 ? chalk : color,
            0.483 + Math.sin(j) * 0.1,
            5.03 - j * 0.42,
            0,
            1.03,
            0.443,
            0.12,
            0,
            0,
            0.048,
          )
        }
        b.pop()
      }
    }
  }
  for (const [s, side, msg] of [
    [-11, -1, tr('FULL GAS!')],
    [-4, -1, course.stage ? course.event.region.toUpperCase() : tr('COWBELL')],
    [76, -1, 'CROSSED HEART'],
    [244, 1, tr('BUNNY UP!')],
    [234, 1, 'CX CLUB'],
    [178, 1, 'BONK’S WAFFLES'],
  ] as const) {
    if (course.vegas || (course.stage && s > 0)) continue
    const dist = course.reverse && !course.stage ? -s : s
    const f = course.frame(dist, side * (course.reverse && !course.stage ? -1 : 1) * (course.width(dist) + 1.36))
    let angle = -f.yaw
    if (Math.cos(angle) < 0) angle += Math.PI
    signs.put(msg, [f.x, f.y + 0.79, f.z], angle, 6.26, 1.18, s % 3 ? ink : red, s % 2 ? yellow : chalk)
  }
  if (course.stage) return trackside
  // Straw bales and tiedown straps.
  for (const [x, z] of [
    [12, -1],
    [29, -6],
    [-19, -3],
    [-44, 3],
    [2, 18],
    [-55, -4],
    [26, -18],
  ]) {
    for (let j = 0; j < 3; ++j) {
      b.push(x + (j === 2 ? 0 : j ? 1.14 : -1.14), j === 2 ? 1.573 : 0.51, z, 0, 0.19)
      b.box('#e5a840', 0, 0, 0, 2.17, 1.08, 1.25)
      for (const side of [-1, 1]) b.box('#976033', side * 0.65, 0, 0, 0.123, 1.101, 1.274)
      b.pop()
    }
  }
  return trackside
}
