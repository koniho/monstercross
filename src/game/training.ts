import { TurnPractice } from './turns.ts'
import { betweenExitPosts, fieldExit, fieldStart, planks, practiceHill, sandPit } from './field.ts'
import { wheelReach } from './barriers.ts'
import { isRunning, newRider, STEP, type Controls, type Cue, type Rider } from './rider.ts'

export const drills = [
  { id: 'pedal', label: 'Pedal & start' },
  { id: 'steer', label: 'Steer' },
  { id: 'brake', label: 'Brake' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'hop', label: 'Bunny hop' },
  { id: 'skid', label: 'Skid' },
  { id: 'carry', label: 'Carry & remount' },
  { id: 'plank', label: 'Single plank' },
  { id: 'double', label: 'Double planks' },
  { id: 'sand', label: 'Sand pit' },
  { id: 'handup', label: 'Handups' },
  { id: 'boost', label: 'Crossed Heart' },
  { id: 'turns', label: 'Taped turns' },
  { id: 'hill', label: 'Hill & descent' },
] as const

export type Drill = (typeof drills)[number]['id']
export const coachAvatar = 2

// Count the leading wheel crossing outwards, never a ride along the handup fence.
export function throughExit(r: Rider) {
  if (r.side > fieldExit.z + wheelReach || r.crash || r.pivoting || r.groundSpeed <= 0) return false
  const outward = -Math.sin(r.travelYaw)
  return (
    outward > 0.001 &&
    r.side - wheelReach * outward <= fieldExit.z &&
    betweenExitPosts(r.position + wheelReach * Math.cos(r.travelYaw))
  )
}

export class Training {
  readonly turns = new TurnPractice()
  readonly done = new Set<Drill>()
  readonly coach: Rider = {
    ...newRider(1, fieldStart.x - 9, fieldStart.z - 9, 0),
    yaw: 0.18,
    travelYaw: 0.18,
    footDab: 1,
    avatar: coachAvatar,
    launched: true,
    freeRide: true,
    surface: 'grass',
  }
  last?: Drill
  celebrate = 0
  private sandEntry?: number
  private dirty = false
  private first?: number
  private run = 0
  private hillEntry = 0
  private overCrest = false
  get nextDrill() {
    return drills.find((d) => !this.done.has(d.id))?.id
  }
  get guideExit() {
    return this.done.size === drills.length
  }
  get readyToMount() {
    return this.run > 1.6
  }
  private turning = 0
  private slowing = 0
  private refill = 0

  constructor(r: Rider) {
    r.position = fieldStart.x
    r.side = fieldStart.z
    r.freeRide = r.launched = true
    r.cans = 2
    r.surface = 'grass'
  }

  private mark(id: Drill) {
    if (this.done.has(id)) return
    this.done.add(id)
    // A boost can complete the sprint or remount drill a moment later.
    // Award both and let Mika finish calling the boost.
    if (this.celebrate && this.last === 'boost' && (id === 'sprint' || id === 'carry')) return
    this.last = id
    this.celebrate = 1.25
  }

  tick(r: Rider, input: Controls, previousSpeed: number, events: Cue[], start: number) {
    this.celebrate = Math.max(0, this.celebrate - STEP)
    // Extra cans are practice stock. Refill an empty rack even if the
    // rider is learning to swipe on the other side of the field.
    if (r.cans || r.boost) this.refill = 0
    else if ((this.refill += STEP) > 1.25) r.cans = 1
    if (r.carry || r.crash) this.turns.reset()
    else if (this.turns.ride(r.position, r.side, r.yaw)) this.mark('turns')
    // Start at either foot, cross the crown and ride down the far side.
    // Cutting across the top or turning back doesn't finish the drill.
    if (r.carry || r.onFoot || r.crash || Math.abs(r.position - practiceHill.x) > 5) {
      this.hillEntry = 0
      this.overCrest = false
    } else {
      if (this.hillEntry && Math.abs(r.side) < 1) this.overCrest = true
      if (this.overCrest && r.side * this.hillEntry <= -practiceHill.run + 2 && !r.jump) {
        this.mark('hill')
        this.overCrest = false
      }
      if (Math.abs(r.side) >= practiceHill.run - 1 && !r.jump) {
        this.hillEntry = Math.sign(r.side)
        this.overCrest = false
      }
    }
    if (!r.crash) {
      if (r.speed > 4 && input.pedal && !r.carry && !r.sprint) this.mark('pedal')
      if (r.speed > 3 && Math.abs(input.steer) > 0.12 && !r.jump) {
        this.turning += Math.abs(r.steer) * STEP
        if (this.turning >= 0.12) this.mark('steer')
      }
      if (input.brake && !r.jump) {
        this.slowing += Math.max(0, previousSpeed - r.speed)
        if (this.slowing >= 2) this.mark('brake')
      } else this.slowing = 0
      if (r.sprint && r.drops > 0.96) this.mark('sprint')
      if (isRunning(r)) this.run += r.groundSpeed * STEP
    }
    if (r.surface === 'sand' && !r.jump) {
      if (this.sandEntry === undefined) {
        this.sandEntry = r.position
        this.dirty = false
      }
      if (r.crash) this.dirty = true
    } else if (r.surface !== 'sand' && this.sandEntry !== undefined) {
      if (!this.dirty && Math.abs(r.position - this.sandEntry) >= sandPit.end - sandPit.start - 1) this.mark('sand')
      this.sandEntry = undefined
    }
    if (Math.abs(r.side - planks[1].z) > planks[1].half + 1 || r.carry) this.first = undefined
    for (let i = start; i < events.length; i++) {
      switch (events[i].kind) {
        case 'hop':
          this.mark('hop')
          break
        case 'skid':
          this.mark('skid')
          break
        case 'mount':
          if (this.readyToMount) this.mark('carry')
          this.run = 0
          break
        case 'boost':
          this.mark('boost')
          break
        case 'drink':
        case 'waffle':
        case 'bell':
          this.mark('handup')
          break
        case 'plank':
        case 'crash':
          this.first = undefined
          this.run = 0
          break
        case 'clean':
          if (r.passedBoard === planks[0].x) this.mark('plank')
          else if (this.first !== undefined && this.first !== r.passedBoard) {
            this.first = undefined
            this.mark('double')
          } else this.first = r.passedBoard
          break
      }
    }
  }
}
