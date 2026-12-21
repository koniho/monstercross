import { turnsStart, TurnPractice } from './turns.ts'
import { betweenExitPosts, fence, fieldExit, planks, practiceHill, sandPit } from './field.ts'
import { wheelReach } from './barriers.ts'
import { isRunning, newRider, STEP, type Controls, type Cue, type Handup, type Rider } from './rider.ts'

export const drills = [
  { id: 'pedal', label: 'Pedal & start', x: -22, z: 8 },
  { id: 'steer', label: 'Steer', x: -42, z: 18 },
  { id: 'brake', label: 'Brake', x: -34, z: 0 },
  { id: 'sprint', label: 'Sprint', x: -35, z: 8 },
  { id: 'hop', label: 'Bunny hop', x: -29, z: -8 },
  { id: 'skid', label: 'Skid', x: -29, z: -8 },
  { id: 'carry', label: 'Carry & remount', x: -4, z: 0 },
  { id: 'plank', label: 'Single plank', x: -14, z: 0 },
  { id: 'double', label: 'Double planks', x: -26, z: -16 },
  { id: 'sand', label: 'Sand pit', x: -13, z: 18 },
  { id: 'handup', label: 'Handups', x: -45, z: -30 },
  { id: 'boost', label: 'Crossed Heart', x: -36, z: 8 },
  { id: 'turns', label: 'Taped turns', x: turnsStart.x - 7, z: turnsStart.z },
  { id: 'hill', label: 'Hill & descent', x: practiceHill.x, z: fence.z - 3 },
] as const

export type Drill = (typeof drills)[number]['id']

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
  readonly coach = newRider(1, 0, 0, 0)
  station?: Drill
  focus?: Drill
  last?: Drill
  celebrate = 0
  private sandEntry?: number
  private dirty = false
  private first?: number
  private run = 0
  private hillEntry = 0
  private overCrest = false
  // A rider can still pick and practise any drill after finishing the set.
  get guideExit() {
    return this.done.size === drills.length && !this.focus
  }
  get readyToMount() {
    return this.run > 1.6
  }
  private turning = 0
  private slowing = 0
  private refill = 0
  retry = 0

  reset(r: Rider, items: Handup[], focus?: Drill) {
    const spot = drills.find((d) => d.id === focus) ?? drills[0]
    this.station = this.focus = focus
    this.turns.reset()
    this.hillEntry = 0
    this.overCrest = false
    // Mika parks once per setup. She can watch the approach without
    // following the rider through it, even when they double back.
    const north = Math.max(-fence.z + 2, spot.z - 9)
    Object.assign(this.coach, newRider(1, spot.x - (focus === 'handup' ? 11 : 9), north, 0), {
      yaw: 0.18,
      travelYaw: 0.18,
      footDab: 1,
      avatar: 2,
      launched: true,
      freeRide: true,
      surface: 'grass',
    })
    this.sandEntry = this.first = this.last = undefined
    this.celebrate = this.run = this.turning = this.slowing = this.refill = 0
    this.retry++
    const yaw = focus === 'hill' ? -Math.PI / 2 : 0
    Object.assign(r, newRider(0, spot.x, spot.z, 0), {
      yaw,
      travelYaw: yaw,
      avatar: r.avatar,
      skills: r.skills,
      freeRide: true,
      launched: true,
      cans: 2,
      surface: 'grass',
    })
    for (const item of items) item.taken = item.cooldown = 0
  }

  private mark(id: Drill) {
    if (this.done.has(id) && this.focus !== id) return
    this.done.add(id)
    // A boost can complete the sprint or remount drill a moment later.
    // Award both, but let Mika finish calling the selected drill.
    if (this.celebrate && this.station && this.last === this.station) return
    this.last = id
    this.celebrate = 1.25
    if (this.focus === id) this.focus = undefined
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
