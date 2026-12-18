import { Album, coverLift, type Photograph } from './album.ts'
import { Film } from './photos.ts'
import { banterAt } from './banter.ts'
import { coachLine } from './coach.ts'
import { TrainingField } from './field.ts'
import { drills } from './training.ts'
import { Course, surfaces, type Surface } from './course.ts'
import { preview } from './preview.ts'
import { Feedback } from './feedback.ts'
import { FINISH_RATE, Race } from './race.ts'
import { STEP, type Cue } from './rider.ts'
import {
  bindingKeys,
  buy,
  cupSize,
  defaults,
  equipment,
  freshProgress,
  loadProfile,
  nextCourse,
  part,
  playable,
  price,
  roster,
  saveProfile,
  settle,
  steeringModes,
  trainingStage,
  validBinding,
  weatherCycle as weatherOrder,
  type Binding,
  type Result,
} from './profile.ts'
import { stages } from './stages.ts'
import { clamp, smooth, wrap } from './math.ts'
import { Input } from '../input.ts'
import { TouchHaptics } from '../haptics.ts'

export type Screen =
  | 'title'
  | 'opening'
  | 'riders'
  | 'stages'
  | 'grid'
  | 'race'
  | 'pause'
  | 'podium'
  | 'album'
  | 'shop'
  | 'controls'
  | 'drills'
export type Action =
  | 'play'
  | 'help'
  | 'back'
  | 'resume'
  | 'restart'
  | 'title'
  | 'pause'
  | 'shop'
  | 'holdPrint'
  | 'album'
  | 'closePhotos'
  | 'flip'
  | 'keep'
  | 'download'
  | 'buy'
  | 'next'
  | 'practice'
  | 'training'
  | 'drills'
  | 'drill'
  | 'toggleMute'
  | 'fullscreen'
  | 'remap'
  | 'defaults'
  | 'resetAll'
  | 'cancelReset'
  | 'confirmReset'
  | 'sfx'
  | 'haptics'
  | 'steering'
  | 'motion'
  | 'autoCamera'
  | 'music'
  | 'riders'
  | 'stages'
  | 'selectStage'
  | 'direction'
  | 'confirmStage'
  | 'pick'
export interface UICommand {
  action: Action
  index?: number
}
export type Sound = 'navigate' | 'confirm' | 'deny' | 'spend' | 'start' | 'pause' | 'paper' | 'shutter'
export const pauseRows: Action[] = ['resume', 'autoCamera', 'restart', 'help', 'title']
export const options = ['motion', 'sfx', 'music', 'autoCamera'] as const
const settings = [...options, 'defaults', 'resetAll'] as const
export const resetWarning = [
  'This permanently erases upgrades, cash, cans,',
  'stage progress, records and every Palmarès photo.',
  'Rival difficulty resets to zero. Your settings stay.',
]

const resultsSeconds = 8

export class Session {
  readonly profile = loadProfile()
  readonly input = new Input(this.profile)
  readonly haptics = new TouchHaptics()
  county = new Course()
  readonly arena = new Course(true)
  private field?: TrainingField
  race = new Race(this.county, this.profile, undefined, 'title')
  screen: Screen = 'title'
  previous: Screen = 'title'
  feedback = new Feedback()
  result?: Result
  film = new Film()
  readonly album = new Album()
  albumProgress = 0
  albumClosing = false
  albumPageAt = 0
  albumDirection = 0
  photoAt = 0
  flipDirection = 0
  onDownload: (photo: Photograph) => void = () => {}
  fullscreenHelp?: () => void
  clock = 0
  elapsed = 0
  titleTime = 0
  chosenTime = 0
  titlePosition: () => number | undefined = () => undefined
  soundBlocked = false
  private openingBeat = 0
  cursor = 0
  selection = 0
  linkedStage?: number
  single?: number
  private singleReverse?: boolean
  private autoShop = false
  pickedStage = 0
  reversed = false
  private stageReturn: 'riders' | 'shop' = 'riders'
  riderIndex = this.profile.avatar
  notice = ''
  noticeTime = 0
  storage = true
  debug = false
  lines = false
  collisions = false
  editor = false
  segment = 0
  revision = 0
  rebind?: Binding
  resetChoice?: 'cancelReset' | 'confirmReset' | 'resetting'
  swapWith?: Binding
  onCue: (event: Cue) => void = () => {}
  onMenu: (name: Sound) => void = () => {}
  onScreenChange: () => void = () => {}
  private coachSaid = ''
  private buffer = 0
  private edited = false
  private testOnly = false
  private pausedFrom: Screen = 'race'
  waitingForPedal = false

  constructor() {
    this.input.tabSelects = true
    this.input.command = (key, binding) => this.command(key, binding)
    window.addEventListener('blur', () => this.blur())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.blur()
    })
  }

  get scheduled() {
    return this.profile.next?.stage ?? this.profile.round
  }
  get stageIndex() {
    const p = this.profile
    const next = this.single ?? this.scheduled
    if (next < p.unlocked) return next
    // The Cup waits at its locked stop. Offer the most recent uncleared
    // venue in the shop so a replay can't add the same Cup points twice.
    for (let i = p.unlocked - 1; i >= 0; --i) if (!p.cleared[i]) return i
    return 0
  }
  get locked() {
    return this.pickedStage >= this.profile.unlocked
  }
  get reverse() {
    if ((this.single ?? this.scheduled) >= this.profile.unlocked) return this.profile.reverse[this.stageIndex]
    const direction = this.single === undefined ? this.profile.next?.reverse : this.singleReverse
    return direction ?? this.profile.reverse[this.stageIndex]
  }
  get scoring() {
    return this.single === undefined && this.stageIndex === this.profile.round
  }
  get pickedMode() {
    if (this.pickedStage === trainingStage) return 'Training'
    if (this.locked) return 'Locked'
    if (this.pickedStage === this.linkedStage) return 'Single race'
    if (this.pickedStage === this.profile.round) return 'Cup stage'
    return this.pickedStage === this.profile.next?.stage ? 'Bonus race' : 'Single race'
  }
  get raceType() {
    return this.single !== undefined || this.scheduled >= this.profile.unlocked
      ? 'Single race'
      : this.scoring
        ? 'Monster Cup  /  Stage ' + (this.profile.round + 1) + ' of ' + cupSize
        : 'Bonus race'
  }
  get nextLabel() {
    return this.event.name + (this.reverse ? '  /  Reverse' : '')
  }
  get countdown() {
    return this.autoShop && this.screen === 'podium'
      ? Math.max(0, Math.ceil(resultsSeconds - this.elapsed))
      : undefined
  }
  get event() {
    return stages[this.stageIndex]
  }
  readonly stageColumns = 3
  get deskOpacity() {
    return smooth(this.albumProgress / 0.34)
  }
  // Keep the previous screen visible while the desk fades in or out.
  // Its controls stay inactive beneath the album.
  get underlay(): Screen {
    return this.screen === 'album' && this.deskOpacity < 1 ? 'title' : this.screen
  }
  get banter() {
    return this.screen === 'title' ? banterAt(this.titleTime, this.elapsed) : undefined
  }
  get postRide() {
    const base = this.screen === 'controls' ? this.previous : this.screen
    return base === 'podium' || base === 'shop' || (base === 'stages' && this.stageReturn === 'shop')
  }
  get frozen() {
    return this.screen === 'pause' || this.screen === 'controls' || this.screen === 'drills'
  }
  get intro() {
    if (
      this.screen === 'title' ||
      this.screen === 'opening' ||
      (this.screen === 'controls' && this.previous === 'title')
    )
      return 1
    return this.screen === 'grid' && this.profile.motion ? Math.max(0, 1 - this.elapsed / 0.68) : 0
  }

  save() {
    this.storage = saveProfile(this.profile)
  }

  private blur() {
    this.input.release()
    if (this.screen === 'podium' || this.race.phase === 'coast') this.autoShop = false
    if (this.screen === 'grid' || this.screen === 'race') this.act('pause')
  }

  private announce(text: string) {
    document.getElementById('status')!.textContent = text
  }

  private remap(binding?: Binding) {
    this.rebind = binding
    this.swapWith = undefined
    this.input.remapping = binding !== undefined
    this.notice = ''
  }

  private show(screen: Screen) {
    this.input.consume()
    if (this.screen === 'race') this.haptics.stop()
    // Title banter needs the time
    // since we returned so it skips exchanges that began inside the book.
    if (screen !== 'album') this.elapsed = 0
    this.screen = screen
    this.input.racing = screen === 'race' || screen === 'grid'
    this.input.tabSelects =
      (screen === 'race' && !!this.race.training) ||
      screen === 'title' ||
      screen === 'opening' ||
      screen === 'riders' ||
      screen === 'stages'
    this.cursor = 0
    this.resetChoice = undefined
    this.remap()
    if (screen === 'race' && this.race.training) {
      this.input.resetTrainingKeys()
      this.coachSaid = ''
      this.announce('Training field with Coach Mika. T for drills. R to retry.')
    } else if (screen === 'race')
      this.announce(this.race.phase === 'ready' ? 'Wait for the whistle' : 'Racing, lap ' + this.race.lap)
    else if (screen === 'opening') this.announce('MonsterCross. Press J to skip the intro.')
    else if (screen === 'riders') {
      this.announce('Choose a rider with the arrows. ' + roster[this.riderIndex].name)
    } else if (screen === 'podium') {
      this.photoAt = this.clock
      this.flipDirection = 0
      this.announce(
        'Place ' +
          this.race.place +
          ' of 8. ' +
          (!this.testOnly && this.result?.unlockedStage !== undefined
            ? stages[this.result.unlockedStage].name + ' unlocked. '
            : '') +
          (this.autoShop ? 'Bike shop opens in ' + resultsSeconds + ' seconds. ' : '') +
          'K for the bike shop.' +
          (this.film.current ? ' Left and right to flip photos. J to save one.' : ''),
      )
    } else if (screen === 'shop') {
      this.announce('Bike shop. Next race at ' + this.nextLabel + '. Enter to race. J or K to buy.')
    } else if (screen === 'drills') this.announce('Choose a drill. Use arrows and J, or tap one. Escape to ride.')
    else this.announce(screen)
    this.onScreenChange()
  }
  private begin(practice: boolean | 'training' = false) {
    // A reload, a direct stage link or a stale Next action must still
    // honour the shop stop saved with the previous race's payout.
    if (this.screen === 'podium' || (!practice && this.profile.shopDue)) return this.act('shop')
    this.feedback = new Feedback()
    this.result = undefined
    const selected = this.race.course
    const course =
      practice === 'training'
        ? (this.field ??= new TrainingField())
        : practice
          ? this.arena
          : !selected.practice && selected.stage === this.stageIndex && selected.reverse === this.reverse
            ? selected
            : this.stageIndex === 0 && !this.reverse
              ? this.county
              : new Course(false, this.stageIndex, this.reverse)
    this.race = new Race(course, this.profile)
    this.film = new Film()
    this.buffer = 0
    this.waitingForPedal = false
    this.testOnly = this.edited || !!practice
    this.autoShop = !this.testOnly
    this.segment = 0
    this.editor = false
    this.debug = practice === true
    this.show(practice ? 'race' : 'grid')
    this.onMenu('start')
  }

  private note(text: string) {
    this.notice = text
    this.noticeTime = 1.4
  }

  private async resetAll() {
    this.resetChoice = 'resetting'
    this.announce('Resetting progress and Palmarès.')
    const photosCleared = await this.album.clear()
    Object.assign(this.profile, freshProgress())
    this.save()

    // Discard any paused race, pending shop visit and single-race route.
    // Returning to the old screen could settle that race against the fresh save.
    this.previous = 'title'
    this.pausedFrom = 'race'
    this.stageReturn = 'riders'
    this.single = this.singleReverse = undefined
    this.selection = this.pickedStage = 0
    this.riderIndex = this.profile.avatar
    this.reversed = this.autoShop = this.waitingForPedal = false
    this.resetChoice = undefined
    this.act('title')
    this.note(!this.storage ? 'Reset for this session' : photosCleared ? 'Progress reset' : 'Photos may remain')
    this.noticeTime = this.storage && photosCleared ? 2 : 5
    this.announce(this.notice)
  }

  private command(key: string, binding?: Binding) {
    if (this.rebind) {
      if (key !== 'Escape') {
        if (!validBinding(key)) {
          this.swapWith = undefined
          this.note(key === 'KeyL' ? 'That key is for menus only' : 'Choose another letter, number or Shift')
          this.onMenu('deny')
          return
        }
        const keys = this.profile.bindings
        const other = bindingKeys.find((k) => keys[k] === key)
        if (other && other !== this.rebind && other !== this.swapWith) {
          this.swapWith = other
          this.notice = ''
          this.onMenu('navigate')
          return
        }
        if (other) keys[other] = keys[this.rebind]
        keys[this.rebind] = key
        this.save()
        this.onMenu('confirm')
      }
      this.remap()
      return
    }
    const accept = key === 'KeyJ' || key === 'KeyK'
    const select = key === 'PadA' || key === 'Enter'
    const back = key === 'Escape' || key === 'KeyP' || key === 'PadB'
    const up = key === 'ArrowUp' || key === 'PadLeft' || binding === 'pedal' || binding === 'left'
    const down = key === 'ArrowDown' || key === 'PadRight' || binding === 'brake' || binding === 'right'
    const step = Number(down) - Number(up)
    if (this.resetChoice) {
      if (this.resetChoice === 'resetting') return
      if (back || key === 'KeyH') return this.act('cancelReset')
      if (select || accept) return this.act(this.resetChoice)
      if (step) {
        this.resetChoice = this.resetChoice === 'cancelReset' ? 'confirmReset' : 'cancelReset'
        this.announce(this.resetChoice === 'cancelReset' ? 'Cancel' : 'Reset all. This cannot be undone.')
        this.onMenu('navigate')
      }
      return
    }
    // V is a shortcut only when the player hasn't mapped it to riding.
    if (
      key === 'KeyV' &&
      !binding &&
      ['grid', 'race', 'pause', 'controls'].includes(this.screen) &&
      this.race.phase !== 'coast'
    )
      return this.act('autoCamera')
    if (key === 'KeyM') return this.act('toggleMute')
    if (key === 'KeyF') return this.act('fullscreen')
    if (key === 'KeyH' && this.screen !== 'album' && this.screen !== 'drills')
      return this.act(this.screen === 'controls' ? 'back' : 'help')
    if (key === 'Backquote' && !this.race.training) {
      this.debug = !this.debug
      return
    }
    if (key === 'F2') return this.act('practice')
    if (this.debug && this.screen === 'race' && this.tune(key)) return
    if (key === 'KeyR' && (this.screen === 'pause' || this.screen === 'grid' || this.screen === 'race'))
      return this.act('restart')
    if (this.screen === 'drills') {
      if (back || key === 'KeyT' || key === 'PadRB') return this.act('resume')
      if (accept || select) return this.act('drill', this.cursor)
      const vertical = key === 'ArrowUp' || key === 'ArrowDown' || binding === 'pedal' || binding === 'brake'
      if (step) {
        this.cursor = wrap(this.cursor + (vertical ? 2 : 1) * step, drills.length)
        this.announce(drills[this.cursor].label)
        this.onMenu('navigate')
      }
      return
    }
    if (this.screen === 'race' || this.screen === 'grid') {
      if (this.race.training && key === 'PadLB') return this.act('restart')
      if (this.race.training && ((key === 'KeyT' && !binding) || key === 'PadRB' || key === 'Tab'))
        return this.act('drills')
      if (key === 'Escape' || key === 'KeyP') this.act('pause')
      return
    }
    if (this.screen === 'title' && (key === 'KeyL' || key === 'PadLT')) return this.act('album')
    if (this.screen === 'album') {
      if (back || key === 'KeyV' || key === 'PadX' || key === 'KeyL') return this.act('closePhotos')
      if (select || key === 'KeyK') return this.act('download')
      if (step) this.act('flip', step)
      return
    }
    // Menu actions stay on J/K even if the rider remapped a cycling key.
    if (this.screen === 'podium') {
      if (key === 'KeyJ' || key === 'PadRT') return this.act('keep')
      if (key === 'KeyK' || key === 'PadA' || (key === 'Enter' && this.input.usingPad) || back) {
        if (this.elapsed > 0.25) this.act('shop')
        return
      }
      if (step && this.film.current) this.act('flip', step)
      return
    }
    const start = accept || key === 'PadA' || (key === 'Enter' && this.input.usingPad)
    if ((this.screen === 'riders' || this.screen === 'shop') && ((key === 'KeyT' && !binding) || key === 'PadX'))
      return this.act('stages')
    if (step && !accept && this.screen !== 'title') this.onMenu('navigate')
    switch (this.screen) {
      case 'title':
        if (start) this.act('play')
        else if (key === 'Tab' || key === 'PadX') this.act('riders')
        break
      case 'opening':
        if (back) return this.act('title')
        if (start || key === 'Tab' || key === 'PadX') return this.act('riders')
        if (!step) return
        this.act('riders')
        this.cycleRider(step)
        break
      case 'stages': {
        if (back) return this.act('back')
        if (select || accept) return this.act('confirmStage')
        if (key === 'Tab' || key === 'PadX') return this.act('direction')
        const vertical = key === 'ArrowUp' || key === 'ArrowDown' || binding === 'pedal' || binding === 'brake'
        if (step) {
          const cols = this.stageColumns
          const i = this.pickedStage
          const next = wrap(i + 1 + step * (vertical ? cols : 1), stages.length + 1) - 1
          this.act('selectStage', next)
        }
        break
      }
      case 'riders':
        if (back || key === 'Tab') this.act('title')
        else if (select || accept) this.act('stages')
        else if (step) this.cycleRider(step)
        break
      case 'pause':
        if (back) this.act('resume')
        else if (select || accept) this.act(pauseRows[this.cursor])
        else this.cursor = wrap(this.cursor + step, pauseRows.length)
        break
      case 'controls':
        if (back) this.act('back')
        else if (select || accept) {
          if (this.cursor < bindingKeys.length) this.act('remap', this.cursor)
          else this.act(settings[this.cursor - bindingKeys.length])
        } else this.cursor = wrap(this.cursor + step, bindingKeys.length + settings.length)
        break
      case 'shop':
        if (back) this.act('title')
        else if (key === 'Enter' || key === 'KeyR') this.act('next')
        else if (select || accept) this.act(this.selection === equipment.length ? 'next' : 'buy')
        else if (step) this.selection = wrap(this.selection + step, equipment.length + 1)
        break
    }
  }

  private cycleRider(step: number) {
    this.act('pick', playable[wrap(playable.indexOf(this.riderIndex) + step, playable.length)])
  }

  act(action: Action, index?: number): void {
    const p = this.profile
    if (this.resetChoice === 'resetting') return
    if (this.resetChoice && action !== 'cancelReset' && action !== 'confirmReset') return
    // A queued pointer press from the previous screen can't act through
    // the moving cover. Back can reverse it before it has landed.
    if (this.screen === 'album' && action !== 'toggleMute' && action !== 'fullscreen') {
      if (this.albumClosing) return
      if (action !== 'closePhotos' && action !== 'flip' && action !== 'download') return
    }
    switch (action) {
      case 'fullscreen':
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (!document.fullscreenEnabled && this.fullscreenHelp) this.fullscreenHelp()
        else
          void document.documentElement.requestFullscreen?.().catch(() => {
            if (this.fullscreenHelp) this.fullscreenHelp()
            else this.note('Fullscreen unavailable')
          })
        return
      case 'play': {
        // Start the reveal on the nearest beat of the running 150 BPM song.
        // The playback clock keeps advancing through the 68-second loop.
        const at = this.titlePosition() ?? 0
        this.openingBeat = Math.round(at / 0.4) * 0.4
        this.titleTime = at - this.openingBeat
        this.show('opening')
        if (!p.motion) this.act('riders')
        return
      }
      case 'holdPrint':
        if (this.screen === 'podium') this.autoShop = false
        return
      case 'album':
        if (this.screen !== 'title') return
        this.albumProgress = p.motion ? 0 : 1
        this.albumClosing = false
        this.albumDirection = 0
        this.show('album')
        if (!p.motion) this.onMenu('paper')
        this.openAlbum()
        return
      case 'closePhotos':
        if (this.screen === 'album') {
          this.albumClosing = true
          if (!p.motion || !this.albumProgress) this.leaveAlbum()
        }
        this.onMenu('paper')
        return
      case 'flip':
        if (this.screen === 'album' || this.screen === 'podium') this.turnPrint(index ?? 1)
        return
      case 'keep': {
        const film = this.film,
          print = film.current
        if (!print || film.saving || this.screen !== 'podium') return
        this.autoShop = false
        if (film.saved === print) return
        this.onMenu('paper')
        this.flipDirection = 0
        this.photoAt = this.clock
        void this.album
          .keep(film, print, this.result!.rank + 1)
          .then((message) => {
            if (!message) return
            film.saveMessage = message
            if (this.film === film && this.screen === 'podium') this.announce(message)
            if (this.film === film && this.screen === 'album') this.openAlbum()
          })
          .catch(() => {
            film.saveMessage = 'Could not save. Try again.'
          })
        return
      }
      case 'download':
        if (this.screen === 'album' && this.album.current && !this.album.loading) this.onDownload(this.album.current)
        return
      case 'next':
        this.begin()
        return
      case 'stages':
        if (this.screen !== 'riders' && this.screen !== 'shop') return
        this.stageReturn = this.screen
        this.show('stages')
        this.act('selectStage', this.linkedStage ?? this.stageIndex)
        break
      case 'selectStage':
        if (this.screen !== 'stages' || index === undefined || (index !== trainingStage && !stages[index])) return
        this.pickedStage = index
        if (index === trainingStage) {
          this.reversed = false
          this.announce('Training. Practice with Coach Mika.')
          return
        }
        if (this.locked) {
          this.reversed = false
          this.announce(
            stages[index].name + ' locked. Finish in the top three on a new course to unlock the next one.',
          )
          return
        }
        this.reversed = index === this.stageIndex ? this.reverse : p.reverse[index]
        this.announce(
          stages[index].name +
            (this.reversed ? ' reverse' : ' forward') +
            ', ' +
            (this.pickedMode === 'Cup stage' ? this.pickedMode : this.pickedMode.toLowerCase()) +
            '. Peak ' +
            preview(index).peak +
            ' metres above the start.',
        )
        return
      case 'direction':
        if (this.locked || this.pickedStage === trainingStage) return
        this.reversed = !this.reversed
        this.announce(this.reversed ? 'Reverse' : 'Forward')
        break
      case 'confirmStage':
        if (this.screen !== 'stages') return
        if (this.locked) {
          this.onMenu('deny')
          return
        }
        if (this.stageReturn === 'riders') p.avatar = this.riderIndex
        if (this.pickedStage === trainingStage) {
          this.save()
          this.begin('training')
          return
        }
        this.single = this.pickedMode === 'Single race' ? this.pickedStage : undefined
        this.singleReverse = this.pickedStage === this.linkedStage ? this.reversed : undefined
        if (this.pickedStage !== this.linkedStage) p.reverse[this.pickedStage] = this.reversed
        this.linkedStage = undefined
        if (this.single === undefined) p.next = { stage: this.pickedStage, reverse: this.reversed }
        this.save()
        this.begin()
        return
      case 'riders':
        this.titleTime = this.titlePosition() ?? this.titleTime
        this.riderIndex = p.avatar
        this.chosenTime = 0
        this.show('riders')
        return
      case 'pick':
        if (index !== undefined && playable.includes(index)) {
          if (index !== this.riderIndex) this.chosenTime = 0
          this.riderIndex = index
          this.announce(roster[index].name)
        }
        return
      case 'practice':
        this.begin(true)
        return
      case 'training':
        if (this.screen === 'title') this.begin('training')
        return
      case 'drills':
        if (!this.race.training || (this.screen !== 'race' && this.screen !== 'pause')) return
        this.pausedFrom = 'race'
        this.show('drills')
        this.cursor = Math.max(
          0,
          drills.findIndex((d) => d.id === this.race.training!.station),
        )
        this.onMenu('paper')
        return
      case 'drill':
      case 'restart':
        if (this.race.training) {
          const { training } = this.race
          const focus = action === 'restart' ? training.station : drills[index ?? -1]?.id
          this.race.lineUp(focus)
          this.feedback = new Feedback()
          this.waitingForPedal = false
          this.buffer = 0
          this.show('race')
          this.onMenu('confirm')
          return
        }
        if (action !== 'restart') return
        this.begin(this.race.course.practice)
        return
      case 'title':
        this.linkedStage = undefined
        if (this.edited) {
          this.county = new Course()
          this.edited = false
        }
        this.race = new Race(this.county, p, undefined, 'title')
        this.film = new Film()
        this.feedback = new Feedback()
        this.result = undefined
        this.debug = this.editor = this.testOnly = false
        this.show('title')
        break
      case 'pause':
        if (this.race.phase === 'coast') return
        this.pausedFrom = this.screen
        this.show('pause')
        this.onMenu('pause')
        return
      case 'resume': {
        this.show(this.pausedFrom)
        // A pause or lost focus releases the thumb stick. Hold the whole
        // field until the rider can put a thumb back on it without falling.
        const { course, player } = this.race
        this.waitingForPedal =
          !!course.beach &&
          !player.crash &&
          player.speed > 0 &&
          course.surface(player.position, player.side) === 'sand'
        if (this.waitingForPedal) this.announce('Pedal or carry to resume.')
        break
      }
      case 'help':
        if (this.screen === 'controls' || (this.screen === 'race' && this.race.phase === 'coast')) return
        if (this.screen === 'opening') this.act('riders')
        if (this.screen === 'race' || this.screen === 'grid') {
          this.pausedFrom = this.screen
          this.show('pause')
        }
        if (this.screen === 'podium') this.autoShop = false
        this.previous = this.screen
        this.show('controls')
        if (this.input.usingPad) this.cursor = bindingKeys.length
        break
      case 'back':
        this.show(this.screen === 'stages' ? this.stageReturn : this.previous)
        break
      case 'shop':
        this.autoShop = false
        if (p.shopDue) {
          p.shopDue = false
          this.save()
        }
        this.selection = 0
        this.show('shop')
        break
      case 'buy':
        if (index !== undefined) this.selection = index
        if (buy(p, this.selection)) {
          this.save()
          this.onMenu('spend')
          this.note(
            this.selection === part.drink ? 'Crossed Heart packed!' : equipment[this.selection].name + ' upgraded!',
          )
        } else {
          this.onMenu('deny')
          this.note(price(p, this.selection) === Infinity ? 'Maxed out' : 'Need more cash')
        }
        return
      case 'remap':
        if (this.input.usingPad) {
          this.note('Select a key with the keyboard')
          return
        }
        this.cursor = index!
        this.remap(bindingKeys[index!])
        return
      case 'resetAll':
        if (this.screen !== 'controls') return
        this.remap()
        this.resetChoice = 'cancelReset'
        this.announce('Reset all? ' + resetWarning.join(' ') + ' Cancel selected.')
        break
      case 'confirmReset':
        if (this.resetChoice && this.screen === 'controls') void this.resetAll()
        return
      case 'cancelReset':
        if (!this.resetChoice || this.screen !== 'controls') return
        this.resetChoice = undefined
        this.note('Reset cancelled')
        this.announce(this.notice)
        break
      case 'defaults':
        this.remap()
        Object.assign(p.bindings, defaults)
        this.save()
        break
      case 'toggleMute':
        p.muted = !p.muted
        this.save()
        this.note(p.muted ? 'Sound off' : 'Sound on')
        break
      case 'autoCamera':
        p.autoCamera = !p.autoCamera
        this.save()
        this.announce(p.autoCamera ? 'Automatic race camera' : 'Fixed course view')
        if (this.screen === 'race') this.note(p.autoCamera ? 'Camera  /  Auto' : 'Camera  /  Fixed')
        break
      case 'haptics':
        if (!this.haptics.available) return
        p.haptics = !p.haptics
        this.save()
        this.announce(p.haptics ? 'Haptics on' : 'Haptics off')
        break
      case 'steering': {
        if (this.screen !== 'controls' || !this.input.usingTouch || index === undefined) return
        const mode = steeringModes[index]
        if (!mode || mode === p.steering) return
        p.steering = mode
        this.save()
        this.announce(
          mode === 'screen' ? 'Screen steering. Hold Brake to slow down.' : 'Rider steering. Push up to pedal.',
        )
        break
      }
      case 'motion':
      case 'sfx':
      case 'music':
        p[action] = !p[action]
        this.save()
        break
    }
    this.onMenu('confirm')
  }

  private leaveAlbum() {
    this.album.close()
    this.albumProgress = 0
    this.albumClosing = false
    this.show('title')
  }

  private openAlbum() {
    void this.album.open().then((active) => {
      if (active && this.screen === 'album' && !this.albumClosing) this.describePrint(0)
    })
  }

  private turnPrint(step: number) {
    this.autoShop = false
    if (this.screen === 'album' && this.album.count < 2) return
    this.onMenu('paper')
    if (this.screen === 'album') {
      void this.album.flip(step).then((active) => {
        if (active && this.screen === 'album' && !this.albumClosing) this.describePrint(step)
      })
    } else if (this.film.current) {
      this.film.selected = wrap(this.film.selected + step, this.film.prints.length)
      this.describePrint(step)
    }
  }

  private describePrint(step: number) {
    const gallery = this.screen === 'album'
    if (gallery) {
      this.albumPageAt = this.clock
      this.albumDirection = step
    } else {
      this.photoAt = this.clock
      this.flipDirection = step
    }
    const photo = gallery ? this.album.current : this.film.current
    const i = gallery ? this.album.index : this.film.selected
    const n = gallery ? this.album.count : this.film.prints.length
    this.announce(
      photo
        ? 'Photo ' +
            (i + 1) +
            ' of ' +
            n +
            '. ' +
            photo.course +
            ', lap ' +
            photo.lap +
            '. ' +
            photo.date +
            (gallery
              ? '. ' + this.album.note + ' Enter to download. Escape to return.'
              : '. J to save this photo. K for the bike shop.')
        : this.album.error || 'Album empty. Finish a race to keep one photo.',
    )
  }

  private tune(key: string) {
    const c = this.race.course
    switch (key) {
      case 'F3':
        this.lines = !this.lines
        break
      case 'F4':
        this.collisions = !this.collisions
        break
      case 'F6':
        this.race.weather = weatherOrder[(weatherOrder.indexOf(this.race.weather) + 1) % weatherOrder.length]
        this.testOnly = true
        break
      case 'F7':
        this.editor = !this.editor
        this.segment = c.segment(this.race.player.position)
        break
      case 'BracketLeft':
      case 'BracketRight':
        if (!this.editor) return false
        this.segment = wrap(this.segment + (key === 'BracketLeft' ? -1 : 1), c.segments.length)
        break
      case 'Backslash':
        if (!this.editor) return false
        if (c.segments[this.segment].surface === 'wood') return true
        const names: Surface[] = (Object.keys(surfaces) as Surface[]).filter((k) => k !== 'wood')
        c.segments[this.segment].surface = names[(names.indexOf(c.segments[this.segment].surface) + 1) % names.length]
        this.testOnly = true
        if (!c.practice) this.edited = true
        this.revision++
        break
      default:
        return false
    }
    return true
  }

  update(dt: number, frameMs?: number) {
    this.elapsed += dt
    this.noticeTime = Math.max(0, this.noticeTime - dt)
    if (!this.noticeTime) this.notice = ''
    if (this.frozen) return
    this.clock += dt
    this.feedback.age(dt)
    if (this.screen === 'album') {
      const last = this.albumProgress
      // One reversible timeline. Let the closed book travel first,
      // then start the paper sound as the cover lifts.
      this.albumProgress = clamp(last + dt / (this.albumClosing ? -0.68 : 0.94), 0, 1)
      if (last < coverLift && this.albumProgress >= coverLift) this.onMenu('paper')
      if (this.albumClosing && !this.albumProgress) this.leaveAlbum()
      return
    }
    if (
      this.screen === 'opening' ||
      this.screen === 'riders' ||
      this.screen === 'stages' ||
      this.screen === 'title'
    ) {
      // A decoded song is the master clock. Silent and gamepad-only starts
      // still get the same timing if the browser hasn't granted audio yet.
      const song = this.titlePosition()
      this.titleTime =
        song === undefined ? this.titleTime + dt : this.screen === 'opening' ? song - this.openingBeat : song
      if (this.screen === 'opening') {
        // A disconnected output can leave Web Audio "running" with a
        // frozen clock. Allow half a beat of alignment plus one frame,
        // then keep the reveal moving on the game clock.
        this.titleTime = Math.max(this.titleTime, this.elapsed - 0.24)
        if (this.titleTime >= 2.26) this.act('riders')
      }
      if (this.screen === 'riders') this.chosenTime += dt
    }
    if (this.screen === 'grid' && (!this.profile.motion || this.elapsed >= 0.68)) this.show('race')
    if (this.countdown === 0) {
      this.act('shop')
      return
    }
    if (this.screen !== 'race') return
    const race = this.race
    // The score is locked at the stripe. Only the rollout is in slow motion.
    this.buffer += Math.min(0.15, dt) * (race.phase === 'coast' && this.profile.motion ? FINISH_RATE : 1)
    while (this.buffer >= STEP) {
      this.buffer -= STEP
      const controls = this.input.read(race, STEP, frameMs)
      if (this.waitingForPedal && !controls.pedal && !controls.carry) continue
      this.waitingForPedal = false
      race.tick(controls)
      if (race.phase === 'done') break
    }
    for (const event of race.events) {
      if (!event.rider) {
        if (event.kind === 'go') this.announce('Go! Pedal now.')
        if (event.kind === 'lap') this.announce('Lap ' + race.lap + ' of 3')
        if (event.kind === 'last') this.announce('Bell lap! Last lap, 3 of 3.')
        if (event.kind === 'finish') this.announce('Finished in place ' + race.place)
      }
      this.onCue(event)
      this.feedback.fire(event, race)
    }
    if (race.training) {
      const { title, tip } = coachLine(this)
      const words = title + ' ' + tip
      if (words !== this.coachSaid) {
        this.coachSaid = words
        this.announce('Coach Mika. ' + words)
      }
    }
    this.haptics.update(race, this.input.usingTouch && this.profile.haptics && !document.hidden)
    race.events.length = 0
    if (race.phase === 'done') {
      if (this.testOnly) this.autoShop = false
      const waitingForUnlock = this.scheduled >= this.profile.unlocked
      this.result = settle(
        this.testOnly ? structuredClone(this.profile) : this.profile,
        race.results,
        race.player.cash,
        race.player.finish,
        Math.min(...race.player.splits),
        race.course.stage,
        race.course.reverse,
        !this.scoring,
      )
      if (!this.testOnly) {
        this.profile.shopDue = true
        const next = nextCourse(race.course.stage, race.course.reverse)
        // Direct links and off-schedule races keep their own running
        // order without displacing a saved Cup.
        if (waitingForUnlock) {
          this.single = this.singleReverse = undefined
        } else if (this.single !== undefined) {
          this.single = next.stage < this.profile.unlocked ? next.stage : race.course.stage
          this.singleReverse = next.reverse
        } else this.profile.next = next
        this.save()
      }
      this.show('podium')
    }
  }

  get unranked() {
    return this.testOnly
  }
}
