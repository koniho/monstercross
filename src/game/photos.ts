import type { Course, Surface } from './course.ts'
import type { Race } from './race.ts'
import { fallPose } from './rider.ts'

// A photographer stands outside the tape, looking back at the feature.
// All distances are in race direction, including on the return circuit.
export interface PhotoSpot {
  name: string
  mark: number
  station: number
  side: number
  spread: number
}

export function photoSpots(course: Course) {
  if (course.practice) return []
  const spot = (name: string, mark: number, ahead: number, side: number, spread = 2.2): PhotoSpot => ({
    name,
    mark,
    station: mark + ahead,
    side,
    spread,
  })
  const section = (surface: Surface) => course.segments.find((s) => s.surface === surface)!.start
  const hill = course.hill
  const outer = (s: number) => (course.curvature(s, 5) > 0 ? -1 : 1)
  const direction = course.reverse ? -1 : 1
  const sites = (): PhotoSpot[] => {
    if (course.alley)
      return [
        spot('Park hurdles', course.boards[0] - 0.35, 4.8, direction, 1.25),
        spot('River crossing', course.river[0] - 1, 5, -direction),
      ]
    switch (course.stage) {
      case 8: {
        const tree = course.grove!.tree
        return [
          spot('Twelve Apostles', tree - 2.2, 4.9, outer(tree), 1.6),
          spot('Stairway to Heaven', hill!.crest - 6.5, 5.3, outer(hill!.crest), 1.7),
        ]
      }
      case 0:
        return [
          spot('Double planks', course.boards[course.reverse ? 1 : 0] - 0.35, 4.4, -direction, 1.48),
          spot('Creek crossing', section('water') + 5.2, 5.4, direction),
        ]
      case 1: {
        const descent = hill!.crest + (hill!.end - hill!.crest) * 0.45
        return [
          spot('The Wall', hill!.crest - 5.6, 4.8, -1, 1.8),
          spot('Switchbacks', descent, 6.4, outer(descent + 6)),
        ]
      }
      case 2:
        return [
          spot('Mount Krumpit', hill!.crest - 4.2, 4.7, -direction, 1.8),
          spot('Sand barn', course.sandBarn!.end - 3, 5.1, direction, 1.9),
        ]
      case 3:
        return [
          spot('Sand Ladder', hill!.crest - 5, 5.9, -1, 1.8),
          spot('Tide pools', section('water') + 6.8, 5.5, direction),
        ]
      case 4: {
        const peat = course.bogs.reduce((a, b) => (a.end - a.start > b.end - b.start ? a : b))
        const pool = course.segments.filter((s) => s.surface === 'water')[course.reverse ? 1 : 0]
        return [
          spot('Peat bog', peat.end - 6.4, 4.9, outer(peat.end), 2.8),
          spot('Flood channel', pool.start + 5.1, 5.7, -direction),
        ]
      }
      case 5: {
        const carve = hill!.crest + (hill!.end - hill!.crest) * 0.49
        return [
          spot('Ski Jump', course.flyovers[0].lip + 3.8, 3.7, direction, 1.6),
          spot('Blue Run', carve, 6.6, outer(carve + 6)),
        ]
      }
      case 7: {
        const chute = section('mud')
        return [
          spot('Ring of fire', course.boards[1] - 0.35, 4.1, -direction, 1.05),
          spot('Snake Eyes', chute + (course.reverse ? 22 : 11), 4.6, direction, 1.75),
        ]
      }
      default: {
        const sand = course.beach!
        return [
          spot('Lake Michigan', sand.start + (sand.end - sand.start) * 0.49, 5.5, -direction, 3.5),
          spot('Cricket Hill', hill!.crest - 1.3, 4.55, -direction, 2.2),
        ]
      }
    }
  }
  const ordered = sites().sort((a, b) => a.mark - b.mark)
  // A second angle across the circuit. Keep the jump on its outside bank.
  if (ordered[0].side === ordered[1].side) {
    const other = ordered[1].name === 'Ski Jump' ? ordered[0] : ordered[1]
    other.side *= -1
  }
  return ordered
}

// The handheld lens is on the inside of the nearest fence for its shot.
// Only omit fittings along that short stretch, keeping the far tape visible.
export function nearRail(sites: PhotoSpot[], s: number, side: number) {
  return sites.find((site) => site.side === side && Math.abs(s - site.mark) < 13)?.mark
}

export interface PrintInfo {
  course: string
  date: string
  location: string
  seed: number
  lap: number
  reverse: boolean
}

export interface RacePrint extends PrintInfo {
  image: HTMLCanvasElement
  score: number
}

export function printDate(date: Date) {
  const month = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][date.getMonth()]
  return String(date.getDate()).padStart(2, '0') + ' ' + month + ' ' + date.getFullYear()
}

// One roll belongs to a single start. A photo can finish developing after
// a restart without getting appended to the next race's pictures.
export class Film {
  readonly started = Date.now()
  readonly id = this.started.toString(36) + '-' + Math.random().toString(36).slice(2)
  readonly date = printDate(new Date(this.started))
  readonly prints: RacePrint[] = []
  // The GPU may still be reading back the last exposure at the finish.
  developing?: Promise<void>
  private taken = 0
  private readonly stock = Math.floor(Math.random() * 0x100000000)
  selected = 0
  saved?: RacePrint
  saving = false
  saveMessage = ''
  get current() {
    return this.prints[this.selected]
  }

  expose(race: Race) {
    const { player, course, photographer } = race
    if (race.phase !== 'running' || !player.launched || photographer?.phase !== 'aim') return
    const { site, sites } = photographer
    const s = course.local(player.position)
    const bit = 1 << (player.lap * sites.length + sites.indexOf(site))
    if (this.taken & bit) return
    // Catch the approach, the apex and the exit on different laps.
    const mark = site.mark + [0, -1, 1, -0.5][player.lap] * site.spread
    const down =
      player.sandFallTime || player.overBars ? fallPose(player) > 0.9 : player.crash > 0 && player.crash < 0.5
    const fall = down && Math.abs(s - site.mark) < 3.5
    if (!fall && (s + 1e-6 < mark || s > mark + 8)) return
    this.taken |= bit
    photographer.snap(race.time)
    const info: PrintInfo = {
      course: course.event.name,
      location: site.name,
      // A different piece of paper for every exposure. This travels
      // with the negative so an album reprint has the same stains.
      seed: (this.stock ^ Math.imul(bit, 0x9e3779b1)) >>> 0,
      date: this.date,
      lap: player.lap + 1,
      reverse: course.reverse,
    }
    const score = player.jump * 3 + (player.carry ? 1.5 : player.crash ? 0 : 1) + Math.min(player.speed, 32) / 40
    return { site, info, score }
  }
  develop(print: RacePrint) {
    if (!this.current || print.score > this.current.score) this.selected = this.prints.length
    this.prints.push(print)
  }
}
