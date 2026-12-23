import { clamp, mix, signed, smooth, TAU, wrap } from './math.ts'

import { alleyLandmarks, alleyLayout, alleyStage, layouts, raceStages, type Span } from './stages.ts'
import { Riverfront } from './traffic.ts'
import { park, riverfrontLeg } from './riverfront.ts'
import { type Shortcut, streetPlan } from './shortcut.ts'
export type { Weather } from './stages.ts'
export const LAPS = 3
export const surfaces = {
  dirt: { grip: 1.0, roll: 1.0, rough: 0.05, wetLoss: 0.13, color: '#ce8a51' },
  grass: { grip: 0.96, roll: 0.98, rough: 0.11, wetLoss: 0.26, color: '#98af48' },
  mud: { grip: 0.6, roll: 0.76, rough: 0.25, wetLoss: 0.16, color: '#794533' },
  sand: { grip: 0.71, roll: 0.79, rough: 0.3, wetLoss: 0.06, color: '#ffcb72' },
  wood: { grip: 1.08, roll: 1.05, rough: 0.04, wetLoss: 0.22, color: '#cf8855' },
  asphalt: { grip: 1.08, roll: 1.16, rough: 0.025, wetLoss: 0.22, color: '#535b66' },
  cobbles: { grip: 1.04, roll: 1.16, rough: 0.13, wetLoss: 0.29, color: '#b29285' },
  snow: { grip: 0.77, roll: 0.94, rough: 0.13, wetLoss: 0.17, color: '#e4edf5' },
  ice: { grip: 0.4, roll: 1.06, rough: 0.015, wetLoss: 0.04, color: '#87cde0' },
  water: { grip: 0.74, roll: 0.84, rough: 0.19, wetLoss: 0.12, color: '#57b3bc' },
}
export type Surface = keyof typeof surfaces
// Left-hand traverse. A negative cross slope raises the inside (left)
// tape and sheds water towards the outside (right) tape.
export const traverse = { start: 113, end: 150, grade: 0.32, gutter: 0.48 }
type Point = [number, number]

// In world space +x is screen right and +z points towards the grandstand.
// Kilometre markers in the race are distances along this closed spline. A
// rider's positive offset is to THEIR right, even on the return straight.
const county: Point[] = [
  [-19, 26],
  [-12, 24],
  [-7, 16],
  [0, 0],
  [7, -16],
  [16, -24],
  [30, -26],
  [44, -23],
  [51, -15],
  [50, -5],
  [42, 3],
  [39, 11],
  [42, 19],
  [37, 26],
  [26, 25],
  [16, 16],
  [0, 0],
  [-16, -16],
  [-26, -24],
  [-40, -25],
  [-50, -19],
  [-50, -10],
  [-42, -5],
  [-33, -5],
  [-27, 2],
  [-33, 9],
  [-45, 10],
  [-51, 16],
  [-48, 23],
  [-38, 26],
  [-28, 26],
]
const arena: Point[] = [
  [-19, 26],
  [0, 26],
  [25, 26],
  [44, 21],
  [51, 0],
  [44, -21],
  [25, -26],
  [0, -26],
  [-25, -26],
  [-44, -21],
  [-51, 0],
  [-44, 21],
  [-35, 25],
]

// Distance along the lap, elevation and half width (metres). The bridge
// deck has its own profile, and both ends of the lap meet at grid width.
const countyProfile = [
  [0, 0, 6.7],
  [5, 0, 6.7],
  [17, 0, 4.25],
  [53, 0, 4.25],
  [69, 2.8, 6.35],
  [81, 2.1, 4.25],
  [99, 0, 5.95],
  [108, 0.85, 5.65],
  [114, 2.05, 4.6],
  [119, 3.15, 3.85],
  [126, 4.65, 4.8],
  [138, 8, 4.45],
  [145, 7.35, 4.55],
  [159, 3.45, 5.8],
  [174, 0, 5.4],
  [192, 0, 3.8],
  [201, 0, 3.8],
  [212, 0, 5.4],
  [224, 0, 4.65],
  [237, 0, 5.8],
  [250, 2.95, 5.9],
  [258, 2, 5.3],
  [270, 0, 5.1],
  [281, 0, 4],
  [291, 0, 4.7],
  [299, 0.7, 4.4],
  [310, 2.85, 5.05],
  [318, 2.1, 4.3],
  [331, 0, 5.6],
  [342, 0, 5.3],
  [353, 0, 6.7],
]

function spline(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (-a + 3 * b - 3 * c + d)))
}

interface Center {
  x: number
  z: number
  s: number
  yaw: number
}
interface Sample extends Center {
  height: number
  width: number
}
export interface Frame {
  x: number
  y: number
  z: number
  yaw: number
  camber: number
  slope: number
  bend: number
  width: number
}

// Resolve the two grades under a bike facing across the track.
export function bikeSlope(f: Frame, yaw: number) {
  return f.slope * Math.cos(yaw) + f.camber * Math.sin(yaw)
}
export function bikeRoll(f: Frame, yaw: number) {
  return Math.atan(f.slope * Math.sin(yaw) - f.camber * Math.cos(yaw))
}

// Foot is the low end in both directions. The signed spacing always
// walks up the physical steps, including the flight we ride down.
export interface Flight {
  name: string
  foot: number
  crest: number
  stepCount?: number
  fullStairs?: boolean
}

// A split flight runs to the rider's left uphill, hence right downhill.
// Full-width flights cover the centre line and both edges in either direction.
export function onTreads(flight: Flight, side: number) {
  return !!flight.fullStairs || (flight.crest > flight.foot ? side < 0 : side > 0)
}

export function treads(run: Flight) {
  const span = run.crest - run.foot
  const count = run.stepCount ?? Math.round(Math.abs(span) * 1.14)
  return { count, step: span / count, cap: 0.079 }
}

export interface Flyover extends Flight {
  descent: Flight
  bank?: number
  lip: number
  top: number
  drop: number
  end: number
  height: number
  tunnel?: number
}

const countyBridges: Span[] = [
  { name: 'Cowbell CX', node: 3, under: 16, height: 5.25, climb: 11, table: 12, descent: 12 },
  { name: 'Barnstorm', node: 27, offset: -15.2, height: 5.9, climb: 13, table: 7, descent: 13 },
]

// A short breathing space halfway up the longer flights. Both the planks
// and the wheels use this profile, including the reverse approach.
function ramp(t: number, distance: number) {
  const u = clamp(t, 0, 1)
  if (distance < 13) return smooth(u)
  const end = 0.16
  const rounded = (x: number) => (x < end ? (x * x) / (2 * end) : x - end / 2)
  const linear = u < 0.5 ? rounded(u) / (1 - end) : 1 - rounded(1 - u) / (1 - end)
  return (linear - 0.081 * smooth((linear - 0.425) / 0.15)) / 0.919
}

export class Course {
  readonly stage: number
  readonly alley: boolean
  readonly cuts: Shortcut[] = []
  readonly river: number[] = []
  readonly city?: Riverfront
  readonly park?: { start: number; end: number; loop: number; centre: number; out: number }
  readonly lower?: { start: number; entry: number; middle: number; exit: number; end: number }
  readonly laps: number
  readonly reverse: boolean
  readonly traverses: (typeof traverse)[]
  readonly traverse: typeof traverse
  readonly highBank: boolean
  readonly hill?: { name: string; start: number; crest: number; end: number }
  readonly beach?: { start: number; end: number }
  readonly grove?: { start: number; tree: number; end: number }
  readonly sandBarn?: { start: number; end: number }
  readonly bends: number[]
  readonly flyovers: Flyover[]
  private readonly banked: Flyover[]
  readonly runUps: Flight[]
  readonly descents: Flight[]
  readonly hillSteps: Flight[] = []
  readonly stairFoot: number
  readonly stairCrest: number
  readonly length: number
  readonly bridge: number
  readonly tunnel: number
  readonly bog: { start: number; end: number }
  readonly bogs: { start: number; end: number }[]
  readonly launches: number[]
  private readonly launchSides: number[]
  readonly boards: number[]
  readonly holeshot: number
  readonly gates: number[]
  readonly handups: number[]
  readonly practice: boolean
  readonly field: boolean = false
  readonly segments: { start: number; surface: Surface }[]
  private readonly line: Sample[] = []
  private readonly stride: number

  constructor(practice = false, stage: number | 'alley' = 0, reverse = false, laps = LAPS) {
    this.practice = practice
    const id = stage === 'alley' ? alleyStage : stage
    this.stage = !practice && raceStages[id] ? id : 0
    this.alley = this.stage === alleyStage
    this.laps = this.alley ? 1 : laps
    this.reverse = reverse && !practice
    const layout = this.alley ? alleyLayout : layouts[this.stage]
    const nodes = practice ? arena : (layout?.nodes ?? county)
    const markers: number[] = []
    const raw: Center[] = []
    let length = 0
    const samples = this.alley ? 1 : 80
    for (let i = 0; i <= nodes.length * samples; ++i) {
      const n = Math.floor(i / samples)
      const t = (i % samples) / samples
      const at = (offset: number) => nodes[wrap(n + offset, nodes.length)]
      const coord = (k: number) => spline(at(-1)[k], at(0)[k], at(1)[k], at(2)[k], t)
      const x = coord(0),
        z = coord(1)
      const last = raw.at(-1)
      if (last)
        length =
          (this.alley ? riverfrontLeg(i - 1, raw, x, z) : undefined) ?? length + Math.hypot(x - last.x, z - last.z)
      raw.push({ x, z, s: length, yaw: 0 })
      if (i % samples === 0) markers.push(length)
    }
    this.length = length
    // Re-sample by arc length once. Physics, scenery, checkpoints and AI
    // can all query the same path in O(1), including the two crossing decks.
    const count = Math.ceil(length * 5)
    this.stride = length / count
    const profile = layout?.nodes.map(([, , h, w], i) => [markers[i], h, w]) ?? countyProfile
    // Carry the grade through intermediate survey points on long hills.
    // Harmonic slopes keep each leg monotone and flatten only at a crest or dip.
    const grades = profile.map(([from, h], n) => {
      const [to, peak] = profile[n + 1] ?? [length, profile[0][1]]
      return (peak - h) / (to - from)
    })
    const slopes = grades.map((out, n) => {
      const into = grades.at(n - 1)!
      return into * out <= 0 ? 0 : (2 * into * out) / (into + out)
    })
    for (let i = 0, j = 0; i < count; ++i) {
      const s = i * this.stride
      while (raw[j + 1].s < s) j++
      const a = raw[j],
        b = raw[j + 1],
        t = (s - a.s) / (b.s - a.s)
      const next = profile.findIndex(([at]) => at > s)
      const [from, h, w] = profile[next - 1] ?? profile[profile.length - 1]
      const [to, peak, span] = profile[next] ?? [length, profile[0][1], profile[0][2]]
      const frac = (s - from) / (to - from)
      const u = smooth(frac)
      const end = Math.max(0, next)
      const pitch =
        layout || (s >= 99 && s <= 174)
          ? (to - from) * frac * (1 - frac) * ((1 - frac) * slopes.at(end - 1)! - frac * slopes[end])
          : 0
      this.line.push({
        x: mix(a.x, b.x, t),
        z: mix(a.z, b.z, t),
        s,
        yaw: 0,
        height: practice ? 0 : mix(h, peak, u) + pitch,
        width: practice ? 8 : mix(w, span, u),
      })
    }
    // Keep the same start stripe, centreline, elevation and width when
    // riding it backwards. Positive offsets always mean rider's right.
    if (this.reverse) {
      this.line.push(...this.line.splice(1).reverse())
      this.line.forEach((p, i) => (p.s = i * this.stride))
    }
    // Average over four metres on each side to keep the inside of a hairpin open.
    const span = this.alley ? 1 : Math.round(4 / this.stride)
    for (let i = 0; i < count; ++i) {
      const a = this.line[wrap(i - span, count)],
        b = this.line[(i + span) % count]
      this.line[i].yaw = Math.atan2(b.z - a.z, b.x - a.x)
    }
    const distance = (s: number) => (this.reverse ? length - s : s)
    const section = (start: number, end: number) =>
      this.reverse ? { start: length - end, end: length - start } : { start, end }
    const inactive = { start: Infinity, end: Infinity }
    if (this.alley) {
      const { bridges, descent } = alleyLandmarks
      const loop = section(markers[park.ring], markers[park.ring + 1])
      this.park = {
        ...section(markers[park.entry], markers[park.exit]),
        loop: loop.start,
        centre: (loop.start + loop.end) / 2,
        out: loop.end,
      }
      this.river.push(...bridges.map((i) => distance(markers[i])))
      const bore = section(markers[descent + 1], markers[descent + 3])
      this.lower = {
        ...section(markers[descent], markers[descent + 4]),
        entry: bore.start,
        middle: distance(markers[descent + 2]),
        exit: bore.end,
      }
      const { corners, cuts } = streetPlan(markers, this.reverse)
      this.cuts = cuts
      this.bends = corners.map((c) => c.s)
      this.city = new Riverfront(this, markers)
      // Only rotate the coordinate axes. Both the road and the kerbs
      // stay on their surveyed block all the way to the intersection.
      for (const { s, reach, sign, yaw } of corners) {
        const begin = Math.round((s - reach) / this.stride)
        const end = Math.round((s + reach) / this.stride)
        for (let i = begin; i <= end; i++) {
          const d = this.line[i].s - s
          this.line[i].yaw = yaw + sign * Math.atan2(reach + Math.min(0, d), reach - Math.max(0, d))
        }
      }
    } else {
      this.bends = (layout?.bends ?? []).map((node) => distance(markers[node])).sort((a, b) => a - b)
    }
    const original = !practice && !layout
    const spans = original ? countyBridges : (layout?.flyovers ?? [])
    this.flyovers = spans.map((span) => {
      const { name, node, offset = 0, under, height, climb, table, descent, fullStairs, bank } = span
      const top = distance(markers[node] + offset)
      const crest = top - table / 2,
        drop = top + table / 2
      const end = drop + (this.reverse ? climb : descent)
      return {
        name,
        top,
        height,
        crest,
        drop,
        lip: crest + 1.55,
        bank: bank && -Math.sign(this.curvature(top)) * bank,
        fullStairs,
        foot: crest - (this.reverse ? descent : climb),
        end,
        descent: { name, crest: drop, foot: end, fullStairs },
        tunnel: under === undefined ? undefined : distance(markers[under]),
      }
    })
    this.banked = this.flyovers.filter((deck) => deck.bank)
    this.bridge = this.flyovers[0]?.top ?? Infinity
    this.tunnel = this.lower?.middle ?? this.flyovers[0]?.tunnel ?? Infinity
    // Store the profile on the arc samples so tyre loads, the camera,
    // the road and its supports all agree on the height of each tread.
    for (const deck of this.flyovers) {
      const low = this.height(deck.foot),
        far = this.height(deck.end)
      const up = deck.crest - deck.foot,
        down = deck.end - deck.drop
      // Only stair flights need a landing halfway up. Keep both rails
      // of the velodrome rising continuously into the bend.
      const profile = deck.bank ? smooth : ramp
      for (const point of this.line) {
        if (point.s < deck.foot || point.s > deck.end) continue
        point.height =
          point.s < deck.crest
            ? mix(low, deck.height, profile((point.s - deck.foot) / up, up))
            : mix(far, deck.height, profile((deck.end - point.s) / down, down))
      }
    }
    const bog = { start: markers[14] + 1, end: markers[16] - 5 }
    this.bogs = original
      ? [section(bog.start, bog.end)]
      : (layout?.bogs ?? []).map(([a, b]) => section(markers[a], markers[b])).sort((a, b) => a.start - b.start)
    this.bog = this.bogs[0] ?? inactive
    const pads = (layout?.launches ?? [])
      .map(([node, delta, side]) => ({ at: distance(markers[node] + delta), side: this.reverse ? -side : side }))
      .sort((a, b) => a.at - b.at)
    this.launches = pads.map((p) => p.at)
    this.launchSides = pads.map((p) => p.side)
    this.highBank = !!layout?.traverses?.length
    const crossfalls =
      layout?.traverses?.map(([a, b, grade]) => ({ start: markers[a], end: markers[b], grade })) ??
      (original ? [traverse] : [])
    this.traverses = crossfalls.map(({ start, end, grade }) => ({
      ...section(start, end),
      grade: grade * (this.reverse ? -1 : 1),
      gutter: traverse.gutter,
    }))
    this.traverse = this.traverses[0] ?? { ...inactive, grade: 0, gutter: traverse.gutter }
    if (layout?.hill) {
      const { name, start, crest, end, stairs, stepCount, fullStairs } = layout.hill
      this.hill = { name, ...section(markers[start], markers[end]), crest: distance(markers[crest]) }
      if (stairs) {
        // Build each physical flight in survey order. On a one-sided
        // hill the same treads are ridden down on the return circuit.
        const summit = markers[crest]
        const feet = stairs === 'front' ? [markers[start]] : [summit - stairs, summit + stairs]
        for (const foot of feet)
          this.hillSteps.push({ name, foot: distance(foot), crest: distance(summit), stepCount, fullStairs })
      }
    } else if (original) {
      this.hill = { name: 'Cowbell Hill', ...section(99, 174), crest: distance(138) }
    }
    if (layout?.beach) {
      const [start, end] = layout.beach
      this.beach = section(markers[start], markers[end])
    }
    if (layout?.sandBarn) {
      const [start, end] = layout.sandBarn
      this.sandBarn = section(markers[start], markers[end])
    }
    if (layout?.grove) {
      const [start, tree, end] = layout.grove
      this.grove = { ...section(markers[start], markers[end]), tree: distance(markers[tree]) }
    }
    const stepped = this.flyovers.filter((deck) => !deck.bank)
    this.runUps = [...this.hillSteps.filter((f) => f.foot < f.crest), ...stepped]
    this.descents = [...this.hillSteps.filter((f) => f.foot > f.crest), ...stepped.map((deck) => deck.descent)]
    // The summit profile and venue decorations refer to the main climb.
    this.stairCrest = this.runUps[0]?.crest ?? Infinity
    this.stairFoot = this.runUps[0]?.foot ?? Infinity
    this.runUps.sort((a, b) => a.foot - b.foot)
    this.descents.sort((a, b) => a.crest - b.crest)
    this.flyovers.sort((a, b) => a.foot - b.foot)
    this.holeshot = practice ? 28 : original && !this.reverse ? markers[2] : 20
    const first = layout ? markers[layout.boards] + (layout.boardOffset ?? 1) : markers[18] - 23
    const boards = [first]
    for (const gap of layout?.boardGaps ?? [9.5]) boards.push(boards.at(-1)! + gap)
    this.boards = practice ? [] : boards.map(distance).sort((a, b) => a - b)
    const gates = original
      ? [2, 3, 5, 8, 10, 13, 16, 18, 21, 24, 27, 29].map((i) => markers[i])
      : Array.from({ length: practice ? 4 : 12 }, (_, i) => (length * (i + 1)) / (practice ? 5 : 13))
    this.gates = gates.map(distance).sort((a, b) => a - b)
    const offers = this.alley
      ? alleyLandmarks.drops.map(([node, offset]) => markers[node] + offset)
      : original
        ? [markers[5] + 6, markers[9], markers[13] + 4, markers[15], markers[20] + 2, markers[23], markers[27] + 4]
        : [0.118, 0.226, 0.352, 0.504, 0.643, 0.772, 0.882].map((u) => u * length)
    this.handups = []
    if (!practice) {
      for (const at of offers) this.handups.push(this.stationAt(distance(at), this.handups))
      this.handups.sort((a, b) => a - b)
    }
    this.segments = layout
      ? layout.sectors.map(([index, surface]) => ({ start: markers[index], surface }))
      : practice
        ? (['dirt', 'grass', 'sand', 'mud', 'water'] as Surface[]).map((surface, i) => ({
            start: (i * length) / 5,
            surface,
          }))
        : [
            { start: 0, surface: 'dirt' },
            { start: markers[6] - 2, surface: 'sand' },
            { start: markers[8] + 5, surface: 'dirt' },
            { start: traverse.start, surface: 'grass' },
            { start: traverse.end, surface: 'dirt' },
            { start: bog.start, surface: 'mud' },
            { start: markers[16] + 7, surface: 'grass' },
            { start: markers[18] - 10, surface: 'dirt' },
            { start: markers[21] + 2, surface: 'water' },
            { start: markers[22] + 4, surface: 'dirt' },
            { start: markers[24] + 4, surface: 'grass' },
            { start: markers[26] + 1, surface: 'dirt' },
          ]
    if (this.reverse) {
      this.segments = this.segments
        .map((item, i, all) => ({
          start: length - (all[i + 1]?.start ?? length),
          surface: item.surface,
        }))
        .reverse()
    }
    for (const { foot, end } of this.flyovers) {
      const after = this.segments[this.segment(end)].surface
      this.segments = this.segments.filter(({ start }) => start < foot || start > end)
      this.segments.push({ start: foot, surface: 'wood' }, { start: end, surface: after })
      this.segments.sort((a, b) => a.start - b.start)
    }
  }
  // Keep volunteers on solid ground with room to see the offer and
  // switch sides. Break equal-distance ties in the same world direction.
  stationAt(preferred: number, others: number[]) {
    const direction = this.reverse ? -1 : 1
    for (let gap = 0; gap < this.length; gap++) {
      for (const at of [preferred + direction * gap, preferred - direction * gap]) {
        if (at < 10 || at > this.length - 10 || this.deckAt(at, 2.25)) continue
        // Leave the straight clear to set up for the packed sand and
        // to remount at the other end, in either direction.
        if (this.beach && at > this.beach.start - 18 && at < this.beach.end + 18) continue
        if (this.sandBarn && at > this.sandBarn.start - 10 && at < this.sandBarn.end + 10) continue
        if (this.bowl && at > this.bowl.start - 12 && at < this.bowl.end + 12) continue
        if (this.grove && Math.abs(at - this.grove.tree) < 14) continue
        if (
          this.hillSteps.some(({ foot, crest }) => at > Math.min(foot, crest) - 4 && at < Math.max(foot, crest) + 4)
        )
          continue
        if (
          this.bends.some((bend) => Math.abs(at - bend) < 6) ||
          this.underBridge(at, 9) ||
          (at > this.boards[0] - 5 && at < this.boards[this.boards.length - 1] + 5)
        )
          continue
        if (others.every((s) => Math.abs(s - at) >= 12)) return at
      }
    }
    throw Error('No space for a hand-up')
  }

  get event() {
    return raceStages[this.stage]
  }
  // Only the Dendermonde mound has one stepped face and a loose back.
  get bowl() {
    return this.stage === 4 ? this.hill : undefined
  }
  get vegas() {
    return this.event.weather === 'Night'
  }
  get hasBridge() {
    return Number.isFinite(this.bridge)
  }
  get hasSteps() {
    return Number.isFinite(this.stairCrest)
  }
  // Both approaches need room to settle into a climbing gear and ease
  // the camera down before the summit, even on the reverse route.
  get mountain() {
    const h = this.hill
    return h && Math.min(h.crest - h.start, h.end - h.crest) >= 90 ? h : undefined
  }
  get lowSide() {
    return Math.sign(this.traverse.grade)
  }
  deckAt(s: number, padding = 0) {
    const here = this.local(s)
    for (const deck of this.flyovers) if (here >= deck.foot - padding && here <= deck.end + padding) return deck
  }

  underBridge(s: number, distance: number) {
    if (this.lower) return Math.abs(this.gap(s, this.lower.middle)) < distance
    return this.flyovers.some((d) => d.tunnel !== undefined && Math.abs(this.gap(s, d.tunnel)) < distance)
  }

  runUpAt(s: number, approach = 0, after = 0) {
    const here = this.local(s)
    for (const run of this.runUps) if (here >= run.foot - approach && here <= run.crest + after) return run
  }

  local(s: number) {
    return wrap(s, this.length)
  }
  nextBoard(s: number, passed = 0, side = 0, yaw = 0) {
    const local = this.local(s)
    if (this.alley) {
      // A city rider can return to a plank from either side. Suppress
      // only the one still under the bike as it rolls over the lip.
      const direction = Math.cos(yaw) < 0 ? -1 : 1
      const ahead = (v: number) => v !== passed && (v - local) * direction > 0
      const cut = this.shortcut(local)
      if (cut?.board && ahead(cut.board) && cut.sign * side > this.width(local)) return cut.board
      return (direction > 0 ? this.boards.find(ahead) : this.boards.findLast(ahead)) ?? Infinity
    }
    const here = Math.max(local, passed)
    return this.boards.find((board) => board > here) ?? Infinity
  }
  boardSide(board: number) {
    const cut = this.alley ? this.shortcut(board) : undefined
    return cut?.board === board ? cut.sign * cut.offset : 0
  }
  gap(a: number, b: number) {
    return signed(a - b, this.length)
  }

  private pair(s: number) {
    const n = this.local(s) / this.stride
    const i = Math.min(this.line.length - 1, Math.floor(n))
    return { a: this.line[i], b: this.line[(i + 1) % this.line.length], t: n - i }
  }

  yaw(s: number) {
    const { a, b, t } = this.pair(s)
    return a.yaw + signed(b.yaw - a.yaw, TAU) * t
  }

  curvature(s: number, span = 1.6) {
    return signed(this.yaw(s + span) - this.yaw(s - span), TAU) / (2 * span)
  }

  camber(s: number) {
    if (this.practice) return 0
    const at = this.local(s)
    // The outside rail climbs faster through the entry spiral. Use the
    // deck's own height profile to meet the flat track at both ends.
    for (const deck of this.banked) {
      if (at < deck.foot || at > deck.end) continue
      const entry = deck.crest - deck.foot
      const exit = deck.end - deck.drop
      return deck.bank! * smooth(Math.min((at - deck.foot) / entry, (deck.end - at) / exit))
    }
    for (const slope of this.traverses) {
      if (at <= slope.start || at >= slope.end) continue
      return (
        -slope.grade *
        smooth((at - slope.start) / (this.reverse ? 6.5 : 7)) *
        smooth((slope.end - at) / (this.reverse ? 7 : 6.5))
      )
    }
    return 0
  }
  height(s: number, side = 0) {
    if (this.practice) return 0
    const { a, b, t } = this.pair(s)
    const across = side ? clamp(side, -mix(a.width, b.width, t), mix(a.width, b.width, t)) : 0
    return mix(a.height, b.height, t) + (across ? this.camber(s) * across : 0)
  }
  width(s: number) {
    const { a, b, t } = this.pair(s)
    return mix(a.width, b.width, t)
  }

  // Street corners use square kerbs. The walkway and Lower Wacker
  // instead measure both sides normal to the curve.
  onPath(s: number) {
    if (!this.alley) return false
    const at = this.local(s)
    return (
      (at >= this.park!.start + 15 && at <= this.park!.end - 15) || (at >= this.lower!.start && at <= this.lower!.end)
    )
  }

  shortcut(s: number) {
    if (s < 0) s = this.local(s)
    return this.cuts.find((cut) => s >= cut.start && s <= cut.end)
  }

  // Invert frame() locally after rolling straight along the rider's heading.
  // The last distance anchors the solve to the correct deck at the crossover.
  project(previous: number, x: number, z: number, allowReverse = false) {
    let s = previous
    for (let i = 0; ; i++) {
      const { a, b, t } = this.pair(s)
      const bend = signed(b.yaw - a.yaw, TAU),
        yaw = a.yaw + bend * t
      const cos = Math.cos(yaw),
        sin = Math.sin(yaw)
      const dx = x - mix(a.x, b.x, t),
        dz = z - mix(a.z, b.z, t)
      const along = dx * cos + dz * sin
      const side = dz * cos - dx * sin
      if (i === 5 || Math.abs(along) < 1e-8) {
        return {
          position: s,
          side: this.alley && !this.onPath(s) ? side * Math.max(Math.abs(sin), Math.abs(cos)) : side,
          yaw,
        }
      }
      const stride = (b.x - a.x) * cos + (b.z - a.z) * sin - side * bend
      const projected = s + (along * this.stride) / Math.max(stride, this.stride * 0.15)
      s = this.alley && allowReverse ? projected : Math.max(previous, projected)
    }
  }
  frame(s: number, side = 0): Frame {
    const { a, b, t } = this.pair(s)
    const yaw = a.yaw + signed(b.yaw - a.yaw, TAU) * t
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    // On city streets measure width perpendicular to the kerb, including
    // when the spoke is diagonal at a 90-degree corner.
    const offset = this.alley && !this.onPath(s) ? side / Math.max(Math.abs(sin), Math.abs(cos)) : side
    return {
      x: mix(a.x, b.x, t) - sin * offset,
      z: mix(a.z, b.z, t) + cos * offset,
      y: this.height(s, side),
      camber: this.camber(s),
      yaw,
      slope: (this.height(s + 0.4, side) - this.height(s - 0.4, side)) / 0.8,
      bend: this.curvature(s),
      width: mix(a.width, b.width, t),
    }
  }

  segment(s: number) {
    const p = this.local(s)
    let i = this.segments.length - 1
    while (i > 0 && p < this.segments[i].start) --i
    return i
  }

  surface(s: number, side = 0) {
    const base = this.segments[this.segment(s)].surface
    if (base === 'grass' && side) {
      const camber = this.camber(s)
      if (Math.abs(camber) > 0.085 && -side * Math.sign(camber) > this.width(s) * this.traverse.gutter) return 'mud'
    }
    return base
  }
  // Only ascending treads stop a mounted rider.
  stairs(s: number, side: number) {
    return this.shoulderZone(s, side, 0)
  }
  flightAt(s: number, side: number): Flight | undefined {
    const climb = this.runUpAt(s)
    if (climb && onTreads(climb, side)) return climb
    const down = this.descentAt(s)
    if (down && onTreads(down, side)) return down
  }
  descentAt(s: number, padding = 0) {
    const here = this.local(s)
    for (const descent of this.descents)
      if (here >= descent.crest - padding && here <= descent.foot + padding) return descent
  }
  // The run-in gives the rider time to lift the bike before the first step.
  shoulderZone(s: number, side: number, approach = 4.5) {
    const climb = this.runUpAt(s, approach)
    return !!climb && onTreads(climb, side)
  }
  get hasBog() {
    return this.bogs.some((bog) => this.surface((bog.start + bog.end) / 2) === 'mud')
  }
  bogAt(s: number, approach = 0) {
    const here = this.local(s)
    for (const bog of this.bogs)
      if (here >= bog.start - approach && here < bog.end && this.surface((bog.start + bog.end) / 2) === 'mud')
        return bog
  }
  inBog(s: number, approach = 0) {
    return !!this.bogAt(s, approach)
  }
  // The smooth strip of asphalt beside the rough pavers changes banks
  // between the fire straight and the casino road. It stays put in reverse.
  stripLine(s: number) {
    const u = this.reverse ? this.length - this.local(s) : this.local(s)
    const back = u > this.length * 0.25 && u < this.length * 0.6
    return (this.reverse ? -1 : 1) * (back ? -1 : 1) * (2.23 + 0.37 * Math.cos(u * ((TAU * 7) / this.length)))
  }
  asphalt(s: number, side: number) {
    if (!this.vegas || this.surface(s) !== 'cobbles') return 0
    return 1 - smooth((Math.abs(side - this.stripLine(s)) - 0.91) / 0.52)
  }
  snowLine(s: number) {
    const u = this.reverse ? this.length - this.local(s) : this.local(s)
    // About 27 metres from one slalom apex to the next. Anchor the final
    // ice to the finish so extending the pass doesn't shift the safe line
    // out of the lodge hairpins. Change reference on the snowy straight.
    const left = this.length - u
    const phase = this.stage === 5 && left < 107 ? -0.115 * left - 0.56 : 0.115 * u - 2.62
    return (this.reverse ? -1 : 1) * 2.1 * Math.sin(phase)
  }
  // The whole snow strip rolls fast, but only its central ruts bite in turns.
  snowPack(s: number, side: number, widthScale = 1) {
    const offset = Math.abs(side - this.snowLine(s)) / widthScale
    return 1 - smooth((offset - 0.95) / 0.91)
  }
  snowGrip(s: number, side: number) {
    return this.snowPack(s, side, 0.5)
  }
  launchLine(s: number) {
    const here = this.local(s)
    let index = 0
    for (let i = 1; i < this.launches.length; i++)
      if (Math.abs(here - this.launches[i]) < Math.abs(here - this.launches[index])) index = i
    return this.launchSides[index] ?? 0
  }
  // Wind fronts travel inland in world +Z. Both directions see the same gusts.
  gust(s: number, time: number) {
    const { a, b, t } = this.pair(s)
    const phase = time * 2.06 - mix(a.z, b.z, t) * 0.135
    return smooth(0.45 + 0.47 * Math.sin(phase) + 0.24 * Math.sin(phase * 0.39 + 1.37))
  }
  // The coarser wear model covers grass and snow.
  wearIndex(s: number, side: number) {
    return Math.floor(this.local(s) / 2) * 9 + clamp(4 + Math.round(side), 0, 8)
  }
}
