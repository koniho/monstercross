import { photographer } from './photographer.ts'
import * as T from 'three'
import { sandMomentum } from '../game/physics.ts'
import { bikeSlope, bikeRoll, type Frame } from '../game/course.ts'
import { foothold, trackWidth } from '../game/stride.ts'
import { riderScale } from '../game/barriers.ts'
import { tumblePose } from './tumble.ts'
import { carrySlidePose } from './slide.ts'
import { stopWeight } from './stop.ts'
import { clamp, randomSource, TAU } from '../game/math.ts'
import type { Race } from '../game/race.ts'
import type { Rider, Cue, HandupKind } from '../game/rider.ts'
import { Batch } from './batch.ts'
import { handupFrame, helperScale, offering, volunteer } from './volunteer.ts'
import type { Spectator } from './venue.ts'
import { crowdAt, finishCrowd } from '../game/atmosphere.ts'

interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  radius: number
  age: number
  life: number
  color: string
  paper: boolean
  gravity: number
}

const sprayColors = {
  asphalt: ['#505566', '#344153', '#a7b6b9'],
  cobbles: ['#846b59', '#b19388', '#e2caba'],
  snow: ['#e4f5ff', '#fffafb', '#bad6f5'],
  ice: ['#a9eafa', '#fff9fe', '#a7c5ea'],
  dirt: ['#fbc682', '#f7ae58', '#b26731'],
  grass: ['#8eae2d', '#d4eb50', '#78792f'],
  mud: ['#4f2a26', '#713a2f', '#b65627'],
  water: ['#5cd7ff', '#d8ffff', '#f3ffff'],
  sand: ['#ffe78f', '#feca55', '#fff4b5'],
  wood: ['#fff5bd', '#f6b05a', '#f6c26d'],
}
const soda = ['#0fe2d4', '#fff3d6', '#ef3747']
const oilSpray = ['#201329', '#462050', '#190f20', '#08ada8', '#e12773']
const heat = ['#ffc61f', '#fc3918', '#ff8323', '#ffefac']
const impact = ['#fff46b', '#fff', '#ff882e']
const colors = ['#ffdf27', '#ff4d4d', '#32def8', '#ffc0d9', '#75f739', '#fffffd']
const itemColors: Record<HandupKind, string> = {
  cash: '#48ef77',
  drink: '#0bd5bf',
  waffle: '#ffb121',
  donut: '#ff72bb',
  bell: '#ffbc0d',
}

// A tyre mark stays where the wheel left it. Only replace the oldest
// instances, even when all eight riders are laying fresh tracks.
const trackCapacity = 1160
class TyreMarks extends T.InstancedMesh {
  private head = 0
  private readonly pose = new T.Object3D()

  constructor() {
    super(
      new T.BoxGeometry(),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.31, depthWrite: false }),
      trackCapacity,
    )
    this.count = 0
    this.frustumCulled = false
    this.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.instanceColor = new T.InstancedBufferAttribute(new Float32Array(trackCapacity * 3), 3)
    this.instanceColor.setUsage(T.DynamicDrawUsage)
  }

  reset() {
    this.head = this.count = 0
    this.instanceMatrix.clearUpdateRanges()
    this.instanceColor!.clearUpdateRanges()
  }

  addMark(x: number, y: number, z: number, yaw: number, slope: number, width: number, color: T.Color) {
    const { pose, head } = this
    pose.position.set(x, y, z)
    pose.rotation.set(0, -yaw, slope, 'YZX')
    pose.scale.set(1.18, 0.018, width)
    pose.updateMatrix()
    this.setMatrixAt(head, pose.matrix)
    this.setColorAt(head, color)
    this.instanceMatrix.addUpdateRange(head * 16, 16)
    this.instanceColor!.addUpdateRange(head * 3, 3)
    this.instanceMatrix.needsUpdate = this.instanceColor!.needsUpdate = true
    this.count = Math.min(this.count + 1, trackCapacity)
    this.head = (head + 1) % trackCapacity
  }
}
const skidMark = new T.Color('#261426'),
  oilMark = new T.Color('#351939'),
  grassMark = new T.Color('#476018'),
  dirtMark = new T.Color('#824332')

export class Effects extends T.Group {
  spectators: Spectator[] = []
  private readonly bounds = new T.Sphere(new T.Vector3(), 5)

  private inView(view: T.Frustum, origin: Pick<Frame, 'x' | 'y' | 'z'>) {
    // Allow for the rail offset, raised arms and a jumping spectator.
    this.bounds.center.set(origin.x, origin.y + 2, origin.z)
    return view.intersectsSphere(this.bounds)
  }
  flash?: ReturnType<typeof photographer>
  private readonly particles: Particle[] = []
  readonly press = new Batch(false)
  readonly marker = new Batch(false, new T.MeshBasicMaterial())
  private readonly bits = new Batch(false, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }))
  readonly people = new Batch(false)
  private readonly random = randomSource(83)
  private readonly carry: number[] = []
  private trailClock = 0
  private last?: Race
  private readonly tracks = new TyreMarks()
  private crowdFrame = -1
  constructor() {
    super()
    this.add(this.bits, this.people, this.tracks, this.marker, this.press)
  }

  private burst(
    race: Race,
    r: Rider,
    palette: string[],
    count: number,
    scale: number,
    kind: 'dust' | 'splash' | 'spark' | 'paper',
    plant?: Pick<Frame, 'x' | 'y' | 'z' | 'yaw'>,
    height?: number,
  ) {
    const random = this.random,
      paper = kind === 'paper',
      dust = kind === 'dust',
      debris = kind === 'splash'
    const f = race.course.frame(r.position, r.side)
    f.yaw += r.yaw
    if (plant) Object.assign(f, plant)
    else if (debris || dust) {
      const wheel = -1.31
      f.x += Math.cos(f.yaw) * wheel
      f.z += Math.sin(f.yaw) * wheel
      f.y += bikeSlope(f, r.yaw) * wheel
    }
    const speed = r.speed
    const kick = r.skid && (dust || debris) ? speed * Math.sin(r.travelYaw - f.yaw) * 0.5 : 0
    for (let i = 0; i < count && this.particles.length < 650; ++i) {
      const angle = random() * TAU
      const scatter = scale * (2 + random() * 6)
      const tail = (dust || debris ? -1 : 1) * speed * random() * 0.27
      this.particles.push({
        x: f.x + random() * 0.45 - 0.21,
        y: f.y + (height ?? (dust || debris ? 0.19 : 1.45) + r.jump),
        z: f.z + random() * 0.45 - 0.21,
        vx: scatter * Math.cos(angle) + tail * Math.cos(f.yaw) - kick * Math.sin(f.yaw),
        vy: (dust ? 0.85 : paper ? 9 : 2) + random() * (dust ? 2 : paper ? 6 : 6 * scale),
        vz: scatter * Math.sin(angle) + tail * Math.sin(f.yaw) + kick * Math.cos(f.yaw),
        radius: scale * (0.109 + random() * (dust ? 0.25 : 0.119)),
        age: 0,
        color: palette[Math.floor(random() * palette.length)],
        paper,
        life: (0.24 + random() * 0.17) * (paper ? 5 : dust ? 0.85 : debris ? 1.3 : 1.15),
        gravity: paper ? 13 : dust ? 3 : 19,
      })
    }
  }

  event(race: Race, event: Cue, motion: boolean) {
    if (!motion) return
    const r = race.riders[event.rider]
    switch (event.kind) {
      case 'step': {
        const wet = r.surface === 'mud' || r.surface === 'sand' || r.surface === 'water'
        if (r.stride)
          this.burst(
            race,
            r,
            sprayColors[r.surface],
            wet ? 8 : 4,
            r.id ? 0.62 : 0.82,
            wet ? 'splash' : 'dust',
            r.stride.plant,
          )
        break
      }
      case 'perfect':
      case 'sprint':
        this.burst(race, r, impact, 10, 0.87, 'spark')
        break
      case 'plank': {
        const lip = race.course.frame(r.passedBoard, r.side)
        this.burst(
          race,
          r,
          race.course.vegas ? heat : ['#f8c378', '#fcd496', '#813c28'],
          15,
          0.71,
          'spark',
          lip,
          0.72,
        )
        break
      }
      case 'crash': {
        const fall = tumblePose(r)
        if (fall) {
          const f = race.course.frame(r.position, r.side)
          // At low speed the shoulder rolls along the board. Follow the
          // turn so the dust comes from the contact point under the jacket.
          const x = fall.x - 0.4 - 0.8 * Math.cos(fall.yaw)
          const z = fall.z + 0.8 * Math.sin(fall.yaw)
          const ground = foothold(race.course, r, f, (z * riderScale) / trackWidth, x * riderScale)
          this.burst(race, r, sprayColors[r.surface], 16, 0.68, 'dust', ground)
          break
        }
        if (r.sandFallTime) {
          const ground = race.course.frame(r.position, r.side)
          const angle = r.travelYaw
          const side = Math.cos(angle) < 0 ? -1 : 1
          ground.x += 1.1 * Math.cos(angle) - side * 1.45 * Math.sin(angle)
          ground.z += 1.1 * Math.sin(angle) + side * 1.45 * Math.cos(angle)
          this.burst(race, r, sprayColors.sand, 20, 0.64, 'splash', ground)
          this.burst(race, r, sprayColors.sand, 16, 0.86, 'dust', ground)
          break
        }
        // A missed dismount scuffs along the ground, without a frontal impact.
        if (r.carrySlide) break
        this.burst(race, r, impact, 23, 1.12, 'spark')
        this.burst(race, r, sprayColors[r.surface], 24, 1.18, 'splash')
        break
      }
      case 'rail':
      case 'bump':
        this.burst(race, r, impact, 9, 0.84, 'spark')
        break
      case 'check':
        this.burst(race, r, impact, 16, 1.09, 'spark')
        break
      case 'clean':
        if (race.course.vegas) {
          const lip = race.course.frame(r.passedBoard, r.side)
          this.burst(race, r, heat, 20, 0.82, 'spark', lip, 0.84)
          if (event.value) this.burst(race, r, colors, 31, 1.03, 'paper')
          break
        }
        this.burst(race, r, colors, 24, 1.03, 'paper')
        break
      case 'holeshot':
        this.burst(race, r, colors, 24, 1.03, 'paper')
        break
      case 'boost':
        this.burst(race, r, soda, 29, 1.42, 'spark')
        break
      case 'carry':
        this.burst(race, r, sprayColors[r.surface], 10, 0.81, 'dust')
        break
      case 'mount':
        this.burst(race, r, impact, event.value ? 26 : 8, event.value ? 1.37 : 0.72, 'spark')
        break
      case 'bog':
        this.burst(race, r, sprayColors.mud, r.id ? 9 : 30, r.id ? 0.9 : 1.35, 'splash')
        break
      case 'splash':
        this.burst(race, r, sprayColors.water, 33, 1.35, 'splash')
        break
      case 'hurdle':
        this.burst(race, r, sprayColors[r.surface], r.id ? 4 : 8, 0.74, 'dust', r.hurdle?.push?.plant)
        break
      case 'hop':
        this.burst(race, r, sprayColors[r.surface], r.id ? 5 : 10, 0.74, 'dust')
        break
      case 'land':
        this.burst(race, r, sprayColors[r.surface], 15, 1, 'dust', r.stride?.plant)
        break
      case 'finish':
        this.burst(race, r, colors, 84, 1.08, 'paper')
        break
      case 'last':
        this.burst(race, r, colors, 31, 1.05, 'paper')
        break
      default:
        if (event.kind in itemColors)
          this.burst(race, r, [itemColors[event.kind as HandupKind], '#fffde1'], 22, 1.1, 'spark')
    }
  }

  update(race: Race, time: number, dt: number, motion: boolean, close: boolean, view?: T.Frustum, tunnel?: Batch) {
    if (this.last !== race) {
      this.particles.length = this.carry.length = this.trailClock = 0
      this.tracks.reset()
      this.crowdFrame = -1
      this.last = race
    }
    const b = this.people
    const clock = motion ? time : 0
    // Pose distant fans at 30 Hz on reduced detail. The camera, riders,
    // photographer and handup volunteers still move on every frame.
    const frame = b.compact && view && !close ? Math.floor(time * 30) : -1
    const reuse = frame >= 0 && frame === this.crowdFrame
    b.begin(reuse)
    if (!reuse) {
      const finish = finishCrowd(race)
      for (const fan of this.spectators) {
        if (view && fan.origin && !this.inView(view, fan.origin)) continue
        fan.draw(b, clock, motion ? crowdAt(race, fan.s, finish) : 0, race.time)
      }
      if (frame >= 0) b.retain()
      this.crowdFrame = frame
    }
    this.press.begin()
    this.flash = race.photographer ? photographer(this.press, race, race.photographer, motion) : undefined
    this.press.end()
    tunnel?.begin()
    for (const item of race.items) {
      const f = handupFrame(race.course, item)
      if (view && !this.inView(view, f)) continue
      // Keep Lower Wacker's volunteers visible when the street crowd fades out.
      const crew = tunnel && f.y < 0 ? tunnel : b
      crew.push(f.x, f.y, f.z, 0, -f.yaw + (f.sign > 0 ? Math.PI : 0), 0, helperScale)
      volunteer(crew, item, offering(race, item, clock, motion))
      crew.pop()
    }
    tunnel?.end()
    b.end()
    this.marker.visible = !close && !race.training && !race.player.finish && !race.player.crash
    this.bits.visible = !close
    if (!motion) this.particles.length = 0
    if (close) return
    const player = race.player
    const bits = this.bits
    bits.begin()
    // Rivulets wash loose soil from the crown into the ditch. Follow
    // gravity across the actual bank, including in the reverse race.
    const { course } = race
    if (motion && race.weather === 'Rain' && course.lowSide) {
      const { start, end } = course.traverse
      for (let s = start + 4; s < end - 4; s += 2.17) {
        const u = (clock * (0.61 + 0.13 * Math.sin(s)) + s * 3.7) % 1
        const side = course.width(s) * course.lowSide * (1.23 * u * u - 0.37)
        const p = course.frame(s, side)
        const streak = Math.sin(u * Math.PI)
        bits.push(p.x, p.y + 0.048, p.z, -Math.atan(p.camber), -p.yaw, Math.atan(p.slope))
        bits.box('#d9c693', 0, 0, 0, 0.078 * streak, 0.032, (0.25 + u * 0.66) * streak)
        bits.box('#b48351', -0.14, 0, -0.44 * course.lowSide, 0.09 * streak, 0.027, 0.38 * streak)
        bits.pop()
      }
    }
    // Brackets outside the tires match the rider's tag in a pack.
    const f = race.course.frame(player.position, player.side)
    this.marker.begin()
    this.marker.push(
      f.x,
      f.y + 0.125,
      f.z,
      bikeRoll(f, player.yaw),
      -f.yaw - player.yaw,
      Math.atan(bikeSlope(f, player.yaw)),
    )
    if (this.marker.visible) {
      // Leave the supporting boot visible when the rider puts a foot down.
      const width = 1.07 + 0.31 * stopWeight(player)
      const color = race.markerColor
      for (const d of [-1, 1]) {
        this.marker.box('#191424', 0, 0, width * d, 2.5, 0.055, 0.417)
        this.marker.box(color, 0, 0.041, width * d, 2.26, 0.079, 0.23)
        this.marker.box(color, 1.01, 0.048, (width - 0.191) * d, 0.75, 0.079, 0.23, 0, d * 0.58)
      }
    }
    this.marker.pop()
    this.marker.end()
    this.trailClock += dt
    const track = this.trailClock > 0.048
    if (track) this.trailClock = 0
    for (const r of race.riders) {
      if (r.carrySlide && r.crash) {
        const slide = motion && track && carrySlidePose(r)
        if (slide && slide.fall > 0.25) {
          const f = course.frame(r.position, r.side)
          const ground = foothold(course, r, f, (slide.hipZ * riderScale) / trackWidth, slide.hipX * riderScale)
          this.burst(race, r, sprayColors[r.surface], 2, 0.52, 'dust', ground)
        }
        continue
      }
      if (r.speed < 4 || r.jump || r.finish || r.carry) continue
      // Flick the last clumps off the wheel as traction comes back.
      const shedding = r.tyreMud > 0 && r.surface !== 'mud'
      const spray = r.surface === 'mud' || r.surface === 'water' || r.surface === 'sand'
      const charge = r.boost || r.remount
      const skid = r.scrub
      if (motion) {
        const drag =
          r.surface === 'sand'
            ? 1 - r.sandGrip * (course.field ? sandMomentum(r) : 1) + r.sandTime * 0.45
            : course.inBog(r.position)
              ? 1 - r.balance
              : 0
        const trail = shedding ? 15 + r.tyreMud * 41 : r.sprint ? 34 : 15
        const rate = (charge ? 64 : spray ? 56 : trail) + drag * 57 + skid * 96
        const amount = (this.carry[r.id] || 0) + dt * rate * clamp(r.speed / 17, 0.4, 1.29)
        this.carry[r.id] = amount % 1
        if (amount >= 1) {
          const colors = charge && !skid ? (r.boost ? soda : impact) : sprayColors[r.surface]
          this.burst(
            race,
            r,
            r.oil ? oilSpray : shedding ? sprayColors.mud : colors,
            Math.floor(amount),
            (r.id ? 0.78 : 1.02) + drag * 0.38 + skid * 0.54,
            charge || spray || shedding ? 'splash' : 'dust',
          )
        }
      }
      if (track && r.surface !== 'wood' && r.surface !== 'water' && r.surface !== 'mud' && r.surface !== 'sand') {
        const s = race.course.frame(r.position, r.side)
        const yaw = s.yaw + r.yaw,
          slope = bikeSlope(s, r.yaw)
        this.tracks.addMark(
          s.x - Math.cos(yaw) * 1.06,
          s.y + 0.045 - slope * 1.06,
          s.z - Math.sin(yaw) * 1.06,
          skid ? r.travelYaw : yaw,
          Math.atan(skid ? bikeSlope(s, r.travelYaw - s.yaw) : slope),
          0.142 + skid * 0.29,
          skid ? skidMark : r.oil ? oilMark : r.surface === 'grass' && !shedding ? grassMark : dirtMark,
        )
      }
    }
    for (let i = this.particles.length - 1; i >= 0; --i) {
      const p = this.particles[i]
      p.age += dt
      p.x += p.vx * dt
      p.z += p.vz * dt
      p.y += p.vy * dt
      p.vy -= dt * p.gravity
      if (p.age >= p.life || p.y < 0) {
        this.particles[i] = this.particles[this.particles.length - 1]
        this.particles.pop()
        continue
      }
      const scale = p.radius * Math.sqrt(1 - p.age / p.life) * (player.finish ? 0.32 : 1)
      if (p.paper) bits.box(p.color, p.x, p.y, p.z, scale * 1.42, scale * 2.6, scale * 0.18, p.age * 9, i, p.age * 11)
      else bits.part('rock', p.color, p.x, p.y, p.z, scale, scale, scale, p.age * 9, i, p.age * 14)
    }
    bits.end()
  }
}
