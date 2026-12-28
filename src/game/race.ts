import { aidStation, fence } from './field.ts'
import { tr } from '../i18n/index.ts'
import { Traffic } from './traffic.ts'
import { Training } from './training.ts'
import { Photographer } from './photographer.ts'
import { photoSpots } from './photos.ts'
import { Course, type Weather } from './course.ts'
import { MudTracks } from './mud.ts'
import { mix, randomSource, smooth } from './math.ts'
import { contact, crossBoard, getUp, ride, stumble } from './physics.ts'
import { racePressure, rideAI, rivals } from './ai.ts'
import { part, roster, weatherCycle, type Profile } from './profile.ts'
import { avatarFor } from './lineup.ts'
import {
  available,
  CHASE_GAP,
  handupApproach,
  handupKinds,
  HOLESHOT_PRIZE,
  neutral,
  newRider,
  REFILL,
  spinWheels,
  STEP,
  type Controls,
  type Cue,
  type Handup,
  type HandupKind,
  type Launch,
  type RaceEvent,
  type Rider,
} from './rider.ts'

const launchWindow = 0.55
const menuGrace = 0.25

// The finish camera takes over on the stripe. Durations are screen
// seconds, so the winner rides through before the celebration starts.
export const FINISH_RATE = 0.409
const rideThrough = 0.5
const reactionSeconds = 3.42

function supplies(course: Course, lap: number): Handup[] {
  if (course.practice) return []
  const station = (s: number, index: number, kind: HandupKind, chase = false) => ({
    s,
    side: ((index + lap) % 2 ? 1 : -1) * (chase ? -1 : 1) * (course.width(s) - 1.65),
    kind,
    lap,
    chase,
    perRider: course.alley,
    cooldown: 0,
    taken: 0,
  })
  if (course.alley) {
    const drops = course.handups.map((s, i) => ({ ...station(s, i, 'cash'), courier: true }))
    const drinks = course.cuts.map((alley) => {
      const at = alley.world(alley.drink.along, alley.drink.side)
      const { position, side } = course.project((alley.start + alley.end) / 2, at.x, at.z, true)
      return { ...station(position, 0, 'drink'), side, alley }
    })
    // Alternate curbs, halfway between the pillars and clear of bins and oil.
    const { entry, exit } = course.lower!
    const at = (m: number) => (course.reverse ? exit - m : entry + m)
    const donuts = [
      station(at(72), course.reverse ? 0 : 1, 'donut'),
      station(at(148.8), course.reverse ? 1 : 0, 'donut'),
    ]
    return [...drops, ...drinks, ...donuts]
  }
  const row = course.handups.map((s, i) => station(s, i, handupKinds[i]))
  // Leave room to change lines after the regular offer. These three run-ins
  // give a chaser a can for the sand, a kick out of the mud and a final sprint.
  // In the chain of bogs, serve the donut partway through the longest
  // run. Both directions leave room to move back across before remount.
  const donut =
    course.bogs.length > 1
      ? course.bogs.reduce((a, b) => (a.end - a.start > b.end - b.start ? a : b)).end - 21
      : course.hasBog
        ? course.bog.end - 5
        : row[3].s + 14
  const extra = (preferred: number, kind: HandupKind) => {
    const s = course.stationAt(
      preferred,
      row.map((item) => item.s),
    )
    const before = course.handups.findLastIndex((at) => at < s)
    row.push(station(s, Math.max(0, before), kind, true))
  }
  extra(row[0].s + 13, 'drink')
  extra(donut, 'donut')
  extra(course.length - 21, 'waffle')
  return row
}

export class Race {
  readonly course: Course
  readonly riders: Rider[]
  readonly traffic?: Traffic
  readonly photographer?: Photographer
  readonly training?: Training
  private readonly supplies: Handup[][]
  readonly levels: number[]
  readonly mud: MudTracks
  readonly wear: Float32Array
  readonly difficulty: number
  private readonly adaptive: boolean
  private readonly decisions: (() => number)[]
  readonly events: Cue[] = []
  readonly whistle: number
  readonly results: number[] = []
  weather: Weather
  time = 0
  waiting = 0
  phase: 'ready' | 'running' | 'coast' | 'done' = 'ready'
  holeshot = -1
  launch?: Launch
  place = 1
  private passCooldown = 0
  private muted = false
  private readonly animateFinish: boolean

  constructor(
    course: Course,
    profile: Profile,
    seed = Date.now(),
    view: 'race' | 'title' | { difficulty: number } = 'race',
  ) {
    this.course = course
    this.animateFinish = profile.motion
    if (course.city) this.traffic = new Traffic(course.city, seed)
    this.adaptive = !course.practice && view !== 'title'
    if (this.adaptive) this.photographer = new Photographer(course, photoSpots(course))
    const random = randomSource(seed)
    this.whistle = 1.35 + random() * 1.18
    // A rider taking an extra decision after a mistake should not change
    // the random choices of every other rider on the track.
    this.decisions = roster.map((_, i) => randomSource(seed ^ Math.imul(i + 1, 0x9e3779b9)))
    this.levels = [...profile.levels]
    this.weather = view === 'title' || course.practice ? weatherCycle[profile.round] : course.event.weather
    // Rivals also start on stock parts. A string of rough finishes or
    // spending all the prize money on cans won't out-level the player.
    // Monster Wheels counts once. Learning a technique doesn't buy the
    // whole field a faster bike.
    const fitted = this.levels[part.wheels] + this.levels[part.drivetrain] + this.levels[part.fitness]
    const experience = Math.min(profile.races * 0.28, 0.9 + fitted / 4)
    const winRate = profile.wins / Math.max(1, profile.races)
    const form = smooth((profile.wins - 1) / 2) * smooth((winRate - 0.25) / 0.6)
    this.difficulty = typeof view === 'object' ? view.difficulty : Math.min(5, experience + 0.65 * form)
    this.mud = new MudTracks(course)
    this.wear = new Float32Array(Math.ceil(course.length / 2) * (course.field ? fence.z : 9))
    // Start one lane in from the right. Both ramp and run-up are
    // reachable without crossing the entire front row before turn one.
    // Only the title shot puts the selected kit nearest the lens.
    const grid = view === 'title' ? [3, 1, 2, 0, 5, 7, 4, 6] : [2, 1, 3, 0, 5, 7, 4, 6]
    this.riders = roster.slice(0, course.practice ? 1 : roster.length).map((_, id) => {
      const slot = grid[id]
      const r = newRider(
        id,
        -2.8 - Math.floor(slot / 4) * 5.5 - (slot % 4) * 0.36,
        course.practice ? 0 : ((slot % 4) - 1.5) * 3.1,
        rivals[id].reaction + random() * 0.16 - 0.04,
      )
      // Switch complete looks, keeping the human's upgrades, points and
      // rivals' difficulty independent of their wardrobe.
      r.avatar = avatarFor(id, profile.avatar)
      return r
    })
    this.player.freeRide = course.alley
    this.player.skills = this.levels[part.skills]
    this.player.cans += profile.cans
    this.place = this.rank()
    if (course.field) {
      this.weather = 'Clear'
      this.supplies = [aidStation()]
      this.training = new Training(this.player)
      this.riders.push(this.training.coach)
    } else this.supplies = Array.from({ length: course.laps }, (_, lap) => supplies(course, lap))
    if (course.practice) this.phase = 'running'
  }

  get player() {
    return this.riders[0]
  }
  get markerColor() {
    const kit = this.kit(0)
    return kit.marker ?? kit.color
  }
  get finishShot() {
    return this.phase === 'coast' && this.animateFinish
  }
  // Negative while both hands stay on the bars in the crossing shot.
  reactionTime(r: Rider) {
    const delay = this.animateFinish && this.results[0] === r.id ? rideThrough : 0
    return (this.time - r.finish) / FINISH_RATE - delay
  }
  private rolling(r: Rider) {
    const extra = this.animateFinish && this.results[0] === r.id ? 1 : 0
    return this.reactionTime(r) < reactionSeconds + extra
  }
  get items() {
    return this.supplies[this.lap - 1]
  }
  get courierTotal() {
    return this.course.handups.length
  }
  courierDrops(id = 0) {
    return this.items.reduce((n, item) => n + (item.courier ? (item.taken >> id) & 1 : 0), 0)
  }
  get lap() {
    return Math.min(this.player.lap + 1, this.course.laps)
  }
  kit(id: number) {
    return roster[this.riders[id].avatar]
  }
  name(id: number) {
    return id ? this.kit(id).name : tr('You')
  }

  emit = (kind: RaceEvent, rider: number, value = 0) => {
    if (!this.muted) this.events.push({ kind, rider, value })
  }

  rank() {
    let rank = 1
    for (const r of this.riders) {
      if (!r.id) continue
      if (this.player.finish ? r.finish && r.finish < this.player.finish : r.position > this.player.position) rank++
    }
    return rank
  }

  private launchPlayer(keys: Controls) {
    const r = this.player
    if (this.launch === 'early' && (r.crash || this.time < 0.56)) return
    if (!keys.pedal && !keys.action) {
      // A direction held through the whistle must leave the opening
      // pedal stroke available. After that window, step off to pivot.
      if (this.time < launchWindow || Math.abs(keys.steer) <= 0.05) return
      r.launched = true
      return keys
    }
    if (!this.launch) {
      this.launch = this.time < 0.23 ? 'perfect' : this.time < launchWindow ? 'good' : 'late'
      r.launch = this.launch === 'perfect' ? 1.2 : this.launch === 'good' ? 0.58 : 0.12
      if (this.launch === 'perfect') r.wheelie = 0.33
      this.emit(this.launch, 0)
    }
    r.launched = true
    return { ...keys, pedal: true, action: false }
  }

  tick(keys: Controls) {
    if (this.phase === 'done') return
    if (this.phase === 'ready') {
      this.waiting += STEP
      if (this.waiting < this.whistle) {
        // A double tap on the last menu button isn't a pedal stroke.
        if (!this.launch && this.waiting > menuGrace && (keys.pedal || keys.action)) {
          this.launch = 'early'
          stumble(this, this.player)
          this.emit('early', 0)
        } else if (this.player.crash) getUp(this.player)
        return
      }
      this.phase = 'running'
      this.emit('go', 0)
    }
    this.time += STEP
    for (const row of this.supplies)
      for (const item of row) if (item.cooldown > 0) item.cooldown = Math.max(0, item.cooldown - STEP)
    if (this.training) {
      const r = this.player
      const { position, side, yaw, steer, speed } = r
      const start = this.events.length
      if (!r.jump && Math.abs(position - r.passedBoard) > 2.65) {
        r.passedBoard = 0
        r.boardHit = false
      }
      const sprintPace = ride(this, r, keys)
      crossBoard(this, r, position, side, yaw, steer, sprintPace)
      this.collect(r)
      this.training.tick(r, keys, speed, this.events, start)
      return
    }
    // Freeze the gap for this tick so AI and player see exactly the same field.
    let front = this.player.position
    for (const r of this.riders) front = Math.max(front, r.position)
    front = Math.min(front, this.course.laps * this.course.length)
    this.traffic?.update(this.time, front, this.riders)
    const remaining = this.course.laps * this.course.length - front
    const deficit = front - this.player.position
    for (const r of this.riders) {
      r.behind = Math.max(0, front - r.position)
      if (this.adaptive && r.id && this.player.launched && !r.finish)
        r.ai.pressure = racePressure(r.ai.pressure, this.player.position - r.position, deficit, remaining, this.time)
      // Don't pull an offer back repeatedly as the gap fluctuates on a bend.
      r.chasing = r.behind >= (r.chasing ? CHASE_GAP - 4 : CHASE_GAP)
    }
    let first: Rider | undefined
    let firstFraction = Infinity
    for (const r of this.riders) {
      if (r.finish) {
        if (!this.muted) this.rollOut(r)
        continue
      }
      if (!r.launched) {
        if (r.id) {
          if (this.time < r.reaction) continue
          r.launch = r.reaction < 0.23 ? 0.62 : 0.28
        } else if (!this.course.practice) {
          if (r.crash) getUp(r)
          const first = this.launchPlayer(keys)
          if (!first) continue
          keys = first
        }
        r.launched = true
      }
      const input = r.id
        ? rideAI(
            r,
            this.riders,
            this.course,
            this.mud,
            this.supplies[r.lap],
            this.time,
            this.decisions[r.id],
            this.difficulty,
            this.traffic,
          )
        : keys
      r.draft = Math.max(0, r.draft - STEP)
      const { position: before, side, yaw, steer } = r
      const sprintPace = ride(this, r, input)
      crossBoard(this, r, before, side, yaw, steer, sprintPace)
      // Resolve a photo finish at the first gate by time within the tick,
      // independently of the order the riders are updated in.
      if (
        this.holeshot < 0 &&
        !this.course.practice &&
        before < this.course.holeshot &&
        r.position >= this.course.holeshot
      ) {
        const fraction = (this.course.holeshot - before) / (r.position - before)
        if (fraction < firstFraction) {
          firstFraction = fraction
          first = r
        }
      }
      this.crossings(r, before)
      this.collect(r)
    }
    for (let i = 0; i < this.riders.length; i++) {
      // Riders still waiting to start must not get a free push or wheel
      // noise from a trailing bike leaving the grid.
      const a = this.riders[i]
      if (!a.launched) continue
      for (let j = i + 1; j < this.riders.length; j++) {
        const b = this.riders[j]
        if (b.launched) contact(this, a, b)
      }
    }
    if (this.phase === 'running') this.photographer?.update(this)
    if (first) {
      this.holeshot = first.id
      first.cash += HOLESHOT_PRIZE
      this.emit('holeshot', first.id, HOLESHOT_PRIZE)
    }
    const rank = this.rank()
    if (this.place > rank && this.time > 3 && this.passCooldown < this.time) {
      this.emit('pass', 0, rank)
      this.passCooldown = this.time + 1.85
    }
    this.place = rank
    if (this.player.finish && this.phase === 'running') {
      this.phase = 'coast'
      this.emit('finish', 0, rank)
    }
    if (this.phase === 'coast' && !this.rolling(this.player) && !this.muted) {
      // Complete the trailing riders with real inputs and split times while
      // the finish panel opens. Only the live race can fire audiovisual cues.
      this.muted = true
      const end = this.time + 120
      const idle = neutral()
      while (this.results.length < this.riders.length && this.time < end) this.tick(idle)
      this.muted = false
      this.phase = 'done'
      this.emit(this.place === 1 ? 'win' : 'podium', 0, rank)
    }
  }

  // Keep moving past the stripe. Finishers can celebrate and fan out without
  // blocking riders still racing, changing their official time or taking items.
  private rollOut(r: Rider) {
    const lane = this.results.indexOf(r.id) % 4
    // The player's wheels and the tracking shot keep the pace set at the stripe.
    if (r.id) r.speed = mix(r.speed, 7 + 0.6 * lane, STEP * 2.5)
    // Once their times are locked, let chasers brake into the winner's
    // slipstream. A sprinting finisher could otherwise ride straight
    // through the winner as the camera swings around to the front.
    if (r.id && this.finishShot && this.results[0] === 0) {
      const gap = this.player.position - r.position
      const pace = this.player.speed
      r.speed = Math.min(r.speed, Math.max(0.72 * pace, pace + (gap - 4.5) * 3))
    }
    r.groundSpeed = r.speed
    r.position += r.speed * STEP
    spinWheels(r, (r.speed * STEP) / 0.62, false, false)
    // Hold the finishing line through the photo instead of cutting across
    // other riders to reach a new lane as the road bends and narrows.
    if (this.rolling(r)) r.side *= Math.exp(-0.49 * STEP)
    else r.side = mix(r.side, (lane - 1.5) * 1.84, STEP * 2)
    r.lean *= 0.91
    r.yaw *= 0.91
    r.steer *= 0.91
    r.throwBike = Math.max(0, r.throwBike - STEP * 4)
    r.drops = Math.max(0, r.drops - STEP * 4)
    r.jump = Math.max(0, r.jump - STEP * 6)
    r.scrub = r.skid = r.jumpVelocity = r.boost = r.wobble = r.reach = r.wheelie = r.landing = r.onFoot = r.crash = 0
    r.oil = false
    r.stride = r.hurdle = undefined
    r.overBars = r.barImpact = r.barThrow = r.sandFallTime = 0
    r.carrySlide = false
    r.staminaAtFall = undefined
    r.staminaPickup = undefined
    r.stairCarry = r.carry = r.sprint = false
  }

  private crossings(r: Rider, before: number) {
    const { course } = this
    const start = r.lap * course.length
    const local = r.position - start
    if (r.nextGate < course.gates.length) {
      const gate = course.gates[r.nextGate]
      if (before < start + gate && local >= gate) ++r.nextGate
    }
    if (local < course.length || before >= start + course.length || r.nextGate !== course.gates.length) return
    const crossing = this.time - (STEP * (local - course.length)) / (r.position - before)
    r.splits.push(crossing - r.lastLapAt)
    r.lastLapAt = crossing
    r.lap++
    r.passedBoard = 0
    r.cleanThisLap = 0
    r.nextGate = 0
    if (r.lap === this.course.laps && !course.practice) {
      r.finish = crossing
      this.results.push(r.id)
      this.results.sort((a, b) => this.riders[a].finish - this.riders[b].finish)
    } else {
      this.emit(r.lap === this.course.laps - 1 ? 'last' : 'lap', r.id, r.splits[r.lap - 1])
    }
  }

  private collect(r: Rider) {
    r.reaching = 0
    if (r.crash || r.finish || (this.course.practice && !this.training)) return
    for (const item of this.supplies[r.lap]) {
      const approach = handupApproach(this.course, item, r)
      if (!approach) continue
      const { gap, lateral, side } = approach
      if (this.training && Math.hypot(gap, lateral) > 5.5) item.taken = 0
      if (gap < -1.15 || gap > 5.3 || !available(item, r)) continue
      if (lateral > (item.chase ? 1.93 : 1.66)) continue
      r.reachSide = side
      r.reaching = smooth((5.3 - gap) / 4.4)
      if (gap > 0.85) continue
      r.reach = 0.43
      r.heldItem = item
      if (item.kind === 'waffle' || (item.kind === 'drink' && item.chase)) {
        r.staminaPickup = { from: r.stamina, age: 0 }
        r.stamina = item.kind === 'waffle' ? 1 : Math.min(1, r.stamina + 0.34)
      }
      let value = 0
      switch (item.kind) {
        case 'cash':
          value = 75
          r.cash += value
          break
        case 'drink':
          r.cans = Math.min(5, r.cans + 1)
          break
        case 'donut':
          r.launch = item.chase ? 2.18 : 1.3
          r.speed += item.chase ? 5.5 : 4
          break
        case 'bell':
          r.bell = 3.5
          break
      }
      this.emit(item.kind, r.id, value)
      item.cooldown = this.course.alley ? 0 : REFILL
      item.taken |= 1 << r.id
    }
  }
}
