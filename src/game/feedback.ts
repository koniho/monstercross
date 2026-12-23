import { tr } from '../i18n/index.ts'
import { paper, gold, pink, aqua } from '../palette.ts'
import type { Cue, HandupKind } from './rider.ts'
import type { Race } from './race.ts'

export const itemText: Record<HandupKind, string> = {
  cash: '+$75',
  drink: '+1 CROSSED HEART',
  waffle: 'STAMINA!',
  donut: 'SUGAR RUSH!',
  bell: 'COWBELL!',
}
export type Flash = {
  kind?: Cue['kind']
  text: string
  sub: string
  color: string
  age: number
  duration: number
  priority: number
}
// One shot per can spent. Gate boosts share the speed effect only.
export const tabSnap = 0.16
export const drinkSeconds = 1.15

export class Feedback {
  drinkAge?: number
  header?: Flash
  pop?: Flash
  rumble = 0
  impact = 0
  confetti = 0
  private sprintDelay = 0
  private draftDelay = 0

  age(dt: number) {
    if (this.drinkAge !== undefined && (this.drinkAge += dt) >= drinkSeconds) this.drinkAge = undefined
    if (this.header && (this.header.age += dt) > this.header.duration) this.header = undefined
    if (this.pop && (this.pop.age += dt) > this.pop.duration) this.pop = undefined
    this.sprintDelay = Math.max(0, this.sprintDelay - dt)
    this.draftDelay = Math.max(0, this.draftDelay - dt)
    this.rumble = Math.max(0, this.rumble - dt)
    this.impact = Math.max(0, this.impact - dt)
    this.confetti = Math.max(0, this.confetti - dt)
  }

  fire({ kind, rider, value }: Cue, race: Race) {
    if (rider && kind !== 'holeshot') return
    const head = (text: string, sub = '', color = gold, priority = 2, duration = 1.16) => {
      if (!this.header || this.header.priority <= priority)
        this.header = { kind, text, sub, color, age: 0, duration, priority }
    }
    const pop = (text: string, color = paper, duration = 0.76, priority = 2) => {
      if (!this.pop || this.pop.priority <= priority) this.pop = { text, sub: '', color, age: 0, duration, priority }
    }
    switch (kind) {
      case 'cash': {
        if (!race.course.alley) return pop(itemText.cash, aqua, 0.89, 3)
        const count = race.courierDrops()
        pop(tr('DROP {count} / {total}  +${cash}', { count, total: race.items.length, cash: value }), aqua, 1, 4)
        if (count === race.items.length) this.confetti = 0.85
        break
      }
      case 'go':
        head(tr('GO!'), '', gold, 5, 0.64)
        this.impact = 0.11
        break
      case 'early':
        pop(tr('OOF!'), pink, 0.92, 4)
        this.rumble = 0.08
        break
      case 'perfect':
        pop(tr('PERFECT!'), gold, 0.92, 4)
        break
      case 'good':
        pop(tr('GOOD START!'))
        break
      case 'late':
        pop(tr('MISSED PEDAL!'), paper, 0.81, 2)
        break
      case 'holeshot':
        head(
          rider ? tr('{rider} gets it!', { rider: race.name(rider) }) : tr('HOLESHOT!'),
          tr(rider ? 'HOLESHOT  +${cash}' : 'FIRST CORNER  +${cash}', { cash: value }),
          rider ? aqua : gold,
          4,
        )
        if (!rider) this.confetti = 0.45
        break
      case 'sprint':
        if (!this.sprintDelay) pop(tr('FULL GAS!'), gold, 0.69, 1)
        this.sprintDelay = 6
        break
      case 'boost':
        if (value) pop(tr('GATE BOOST!'), gold, 0.87, 3)
        else this.drinkAge = 0
        this.impact = 0.13
        this.rumble = 0.105
        break
      case 'draft':
        if (!this.draftDelay && race.time > 3) pop(tr('DRAFT!'), aqua, 0.6, 1)
        this.draftDelay = 5
        break
      case 'pass':
        if (value === 1) head(tr('IN THE LEAD!'), '', gold, 1, 0.87)
        else if (race.lap === race.course.laps) pop(tr('PASS!'), paper, 0.63, 1)
        break
      case 'skid':
        pop(tr('SKID!'), aqua, 0.54, 2)
        this.rumble = Math.max(this.rumble, 0.04 + value * 0.06)
        break
      case 'clean':
        if (value) {
          pop(tr('JACKPOT!  +${cash}', { cash: value }), gold, 1.35, 4)
          this.confetti = 0.7
        } else if (race.course.vegas) {
          pop(race.player.cleanThisLap + ' / 3', gold, 0.46, 3)
        } else pop(tr('CLEAN HOP!'), gold, 0.45, 3)
        break
      case 'crash':
        this.drinkAge = undefined
        if (race.player.carrySlide) head(tr('TOO FAST TO CARRY!'), tr('BRAKE FIRST'), gold, 6, 1.8)
        else pop(race.player.sandFallTime ? tr('ATE SAND!') : tr('OOF!'), pink, 0.92, 4)
        this.rumble = race.player.sandFallTime || race.player.carrySlide ? 0.08 : 0.24
        this.impact = race.player.sandFallTime || race.player.carrySlide ? 0 : 0.13
        break
      case 'bump':
        if (value > 6) {
          pop(tr('BAM!'), gold, 0.44, 1)
          this.rumble = 0.085
        }
        break
      case 'check':
        pop(tr('SHOULDER CHECK!'), gold, 0.62, 2)
        this.rumble = 0.076
        this.impact = 0.064
        break
      case 'bog':
        pop(tr('SPLOSH!'), paper, 0.41, 1)
        this.rumble = 0.068
        break
      case 'rail':
        pop(tr('SKRRRT!'), paper, 0.55, 1)
        this.rumble = 0.06
        break
      case 'carry':
        if (!race.player.pivoting) pop(tr('RUN!'), gold, 0.36, 1)
        break
      case 'mount':
        if (value) {
          pop(tr('FLYING REMOUNT!'), gold, 0.82, 3)
          this.impact = 0.093
          this.rumble = 0.057
        }
        break
      case 'air':
        pop(tr('MONSTER AIR!'), gold)
        break
      case 'lap':
        head(tr('LAP {lap}!', { lap: race.lap }), tr('{time} SEC', { time: value.toFixed(2) }), paper)
        break
      case 'last':
        head(tr('BELL LAP!'), '', gold, 5, 1.68)
        break
      case 'finish':
        this.drinkAge = undefined
        head(value === 1 ? tr('WINNER!') : tr('FINISH!'), '', gold, 9, 1.85)
        this.confetti = 1.5
        break
      case 'win':
        this.confetti = 3.2
        break
      case 'podium':
        this.confetti = 1.4
        break
      default:
        if (kind in itemText) pop(tr(itemText[kind as HandupKind]), gold, 0.89, 3)
    }
  }
}
