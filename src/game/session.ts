import { Album, coverLift, type Photograph } from './album.ts'
import { Film } from './photos.ts'
import { Celebration } from './celebration.ts'
import { alleyHost } from './lineup.ts'
import { banterAt } from './banter.ts'
import { coachLine } from './coach.ts'
import { TrainingField } from './field.ts'
import { drills, throughExit } from './training.ts'
import { Course, surfaces, type Surface } from './course.ts'
import { preview } from './preview.ts'
import { Feedback } from './feedback.ts'
import { FINISH_RATE, Race } from './race.ts'
import { STEP, type Cue } from './rider.ts'
import {
  bindingKeys,
  accessModes,
  applyAccess,
  type Access,
  type Profile,
  buy,
  canReverse,
  clearsNeeded,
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
  stageOrder,
  startingCourses,
  trainingStage,
  validBinding,
  weatherCycle as weatherOrder,
  type Binding,
  type Result,
} from './profile.ts'
import { navigateStages } from './selection.ts'
import { alleyStage, raceStages, stages } from './stages.ts'
import {
  categories,
  catUp,
  enterSeason,
  eventAt,
  finishRound,
  highestCategory,
  previousBest,
  raceFinish,
  report,
  roundAt,
  schedule,
  scoreSeason,
  seasonDifficulty,
  seasonLaps,
  stockBike,
  type Checkpoint,
  type Season,
} from './season.ts'
import { clamp, smooth, wrap } from './math.ts'
import { Input } from '../input.ts'
import { TouchHaptics } from '../haptics.ts'

export type Screen =
  | 'title'
  | 'opening'
  | 'records'
  | 'replace'
  | 'riders'
  | 'stages'
  | 'grid'
  | 'race'
  | 'pause'
  | 'podium'
  | 'celebration'
  | 'invite'
  | 'album'
  | 'shop'
  | 'controls'
  | 'drills'
export type Action =
  | 'play'
  | 'continueSeason'
  | 'startSeason'
  | 'replaceSeason'
  | 'cancelReplace'
  | 'category'
  | 'records'
  | 'browse'
  | 'rivals'
  | 'leaveRecords'
  | 'rematch'
  | 'catUp'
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
  | 'privacy'
  | 'remap'
  | 'defaults'
  | 'resetAll'
  | 'devPanel'
  | 'devChoose'
  | 'cancelReset'
  | 'confirmReset'
  | 'sfx'
  | 'haptics'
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
export type Sound =
  | 'navigate'
  | 'confirm'
  | 'deny'
  | 'shortfall'
  | 'spend'
  | 'start'
  | 'pause'
  | 'paper'
  | 'shutter'
  | 'highFive'
  | 'pat'
const racePause = ['resume', 'restart', 'help', 'title'] as const
const trainingPause = ['resume', 'help', 'title'] as const
const pickerKeys: Record<string, Binding> = { KeyW: 'pedal', KeyS: 'brake', KeyA: 'left', KeyD: 'right' }
export const options = ['sfx', 'music'] as const
const settings = [...options, 'defaults', 'resetAll'] as const
const devKey = 'monstercross.dev.access'
export const devLabels = [
  'My save',
  'Lock extras',
  'Unlock all',
  'Ride Alley Cat forward',
  'Ride Alley Cat reverse',
] as const
const albumFor = (access: Access) => new Album(access === 'saved' ? undefined : 'monstercross-photos-dev-' + access)

function savedAccess(): Access {
  try {
    const mode = localStorage.getItem(devKey)
    return accessModes.find((key) => key === mode) ?? 'saved'
  } catch {
    return 'saved'
  }
}
export const resetWarning = [
  'This permanently erases upgrades, cash, cans,',
  'seasons, stage progress and every Palmarès photo.',
  'All records and categories reset. Settings stay.',
]

const resultsSeconds = 8

export class Session {
  readonly profile: Profile
  readonly input: Input
  readonly devBuild: boolean
  access: Access
  devPanel = false
  private readonly profiles = new Map<Access, { profile: Profile; album: Album }>()
  readonly haptics = new TouchHaptics()
  county = new Course()
  readonly arena = new Course(true)
  private field?: TrainingField
  race: Race
  screen: Screen = 'title'
  previous: Screen = 'title'
  feedback = new Feedback()
  result?: Result
  film = new Film()
  album: Album
  albumProgress = 0
  albumClosing = false
  albumPageAt = 0
  albumDirection = 0
  photoAt = 0
  photoSlide?: { from: number; step: number; at: number; age: number }
  onDownload: (photo: Photograph) => void = () => {}
  fullscreenHelp?: () => void
  privacyPolicy?: () => void
  clock = 0
  elapsed = 0
  titleTime = 0
  chosenTime = 0
  titlePosition: () => number | undefined = () => undefined
  soundBlocked = false
  private openingBeat = 0
  cursor = 0
  selection = 0
  shortfall?: { slot: number; remaining: number }
  linkedStage?: number
  // A saved season can be parked while the player trains or plays the Cup.
  season?: Checkpoint
  celebration?: Celebration
  invitation: string[] = []
  seasonPicker = false
  riderRow: 'rider' | 'category' = 'rider'
  private prepared?: Course
  category = 0
  private readonly stock = stockBike()
  sheetMode: 'archive' | 'final' | 'live' = 'archive'
  recordIndex = 0
  showRivals = false
  sheet?: { run: Season; stats: ReturnType<typeof report>; best: ReturnType<typeof previousBest> }
  single?: number
  private singleReverse?: boolean
  private autoAdvance = false
  pickedStage = 0
  reversed = false
  riderIndex: number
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
  coachPrompt?: ReturnType<typeof coachLine>
  private buffer = 0
  private edited = false
  private testOnly = false
  practiceLap = false
  private pausedFrom: Screen = 'race'
  waitingForPedal = false

  constructor(devBuild = false) {
    this.devBuild = devBuild
    this.access = devBuild ? savedAccess() : 'saved'
    this.profile = loadProfile(this.access)
    this.album = albumFor(this.access)
    this.riderIndex = this.profile.avatar
    this.race = new Race(this.county, this.profile, undefined, 'title')
    this.input = new Input(this.profile)
    this.input.tabSelects = true
    this.input.command = (key, binding) => this.command(key, binding)
    window.addEventListener('blur', () => this.blur())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.blur()
    })
  }

  get firstPlay() {
    const p = this.profile
    return (
      !p.trainingSeen &&
      !p.races &&
      !p.shopDue &&
      p.unlocked === startingCourses &&
      !p.seasons.active &&
      !p.seasons.records.length
    )
  }

  get introTraining() {
    return this.seasonPicker && !!this.race.training
  }
  get pauseRows() {
    return this.race.training ? trainingPause : racePause
  }

  get bike() {
    if (this.practiceLap) return this.stock
    return this.season?.bike ?? (this.seasonPicker && this.screen === 'riders' ? this.stock : this.profile)
  }
  get maxCategory() {
    return highestCategory(this.profile.seasons, this.riderIndex)
  }
  get seasonOver() {
    return this.season?.results.length === schedule.length
  }
  get celebrationDue() {
    return !!this.season?.shop && !this.seasonOver && !this.season.celebrated && schedule[this.seasonSlot] === 'alley'
  }
  get seasonSlot() {
    return this.season ? Math.min(this.season.results.length, schedule.length - 1) : 0
  }
  get seasonRound() {
    return roundAt(this.seasonSlot)
  }
  get scheduled() {
    return this.profile.next?.stage ?? this.profile.round
  }
  get stageIndex() {
    if (this.practiceLap) return this.race.course.stage
    if (this.season) {
      const stop = schedule[this.seasonSlot]
      return stop === 'alley' ? alleyStage : stop
    }
    const p = this.profile
    const next = this.single ?? this.scheduled
    if (!clearsNeeded(p, next)) return next
    // The Cup waits at its locked stop. Offer the most recent uncleared
    // venue in the shop so a replay can't add the same Cup points twice.
    for (let i = p.unlocked - 1; i >= 0; --i) if (!p.cleared[stageOrder[i]]) return stageOrder[i]
    return 0
  }
  get locked() {
    return clearsNeeded(this.profile, this.pickedStage) > 0
  }
  get reverseUnlocked() {
    return canReverse(this.profile, this.access)
  }
  stageDirection(index: number) {
    if (!this.reverseUnlocked || index === trainingStage) return false
    // A direct link can be ridden backwards without changing a saved
    // direction. Keep that ride's map and record together on return.
    if (this.race.phase === 'done' && this.race.course.stage === index) return this.race.course.reverse
    return index === this.stageIndex ? this.reverse : this.profile.reverse[index]
  }
  get reverse() {
    if (this.practiceLap) return this.race.course.reverse
    if (this.season) return this.season.reverse
    if (!this.reverseUnlocked) return false
    if (clearsNeeded(this.profile, this.single ?? this.scheduled)) return this.profile.reverse[this.stageIndex]
    const direction = this.single === undefined ? this.profile.next?.reverse : this.singleReverse
    return direction ?? this.profile.reverse[this.stageIndex]
  }
  get scoring() {
    if (this.practiceLap) return false
    if (this.season) return schedule[this.seasonSlot] !== 'alley'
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
    if (this.practiceLap) return 'Practice lap'
    if (this.season)
      return categories[this.season.category] + '  /  ' + (this.scoring ? this.seasonRound : 'Unsanctioned')
    return this.single !== undefined || clearsNeeded(this.profile, this.scheduled)
      ? 'Single race'
      : this.scoring
        ? 'Monster Cup  /  Stage ' + (this.profile.round + 1) + ' of ' + cupSize
        : 'Bonus race'
  }
  get nextLabel() {
    return this.event.name + (this.reverse ? '  /  Reverse' : '')
  }
  get podiumAction() {
    if (this.practiceLap) return 'title'
    return this.season || this.unranked ? 'shop' : 'stages'
  }
  get podiumLabel() {
    if (this.podiumAction === 'stages') return 'Stages'
    if (this.podiumAction === 'title') return 'Title'
    return this.seasonOver ? 'Season results' : 'Bike shop'
  }
  get countdown() {
    return this.autoAdvance && this.screen === 'podium'
      ? Math.max(0, Math.ceil(resultsSeconds - this.elapsed))
      : undefined
  }
  get event() {
    if (this.practiceLap) return this.race.course.event
    return this.season ? eventAt(this.seasonSlot) : raceStages[this.stageIndex]
  }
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
    return (
      base === 'podium' ||
      (base === 'stages' && this.race.phase === 'done' && this.profile.shopDue) ||
      base === 'celebration' ||
      base === 'shop' ||
      base === 'invite' ||
      (base === 'records' && this.sheetMode !== 'archive')
    )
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
    this.storage = saveProfile(this.profile, this.access)
  }

  // Keep the current profile object for the keyboard and audio listeners.
  // Even with storage disabled, switching back restores the entire old run.
  private changeAccess(access: Access) {
    if (!this.devBuild || access === this.access) return
    const p = this.profile
    this.profiles.set(this.access, { profile: { ...p }, album: this.album })
    const cached = this.profiles.get(access)
    const next = cached?.profile ?? loadProfile(access, p)
    this.album = cached?.album ?? albumFor(access)
    if (!cached) void this.album.loadCover()
    this.access = access
    Object.assign(p, next)
    this.single = this.singleReverse = this.linkedStage = undefined
    this.riderIndex = p.avatar
    this.selection = this.pickedStage = this.category = 0
    this.waitingForPedal = this.reversed = this.autoAdvance = false
    try {
      localStorage.setItem(devKey, access)
      this.storage = access === 'saved' || saveProfile(p, access)
    } catch {
      this.storage = false
    }
  }

  private blur() {
    this.input.release()
    if (this.screen === 'podium' || this.race.phase === 'coast') this.autoAdvance = false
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
    this.devPanel = false
    this.shortfall = undefined
    this.input.racing = screen === 'race' || screen === 'grid'
    this.input.menuKeys = screen === 'opening' || screen === 'riders' ? pickerKeys : undefined
    this.input.tabSelects =
      (screen === 'race' && !!this.race.training) ||
      screen === 'title' ||
      screen === 'opening' ||
      screen === 'records' ||
      (screen === 'shop' && !!this.season) ||
      screen === 'riders' ||
      screen === 'stages'
    this.cursor = 0
    this.resetChoice = undefined
    this.remap()
    if (screen === 'title' && this.profile.seasons.active)
      this.announce('Resume season. Left or right to change. J or K to select.')
    else if (screen === 'race' && this.race.training) {
      this.input.resetTrainingKeys()
      this.coachPrompt = undefined
      this.announce(
        this.input.usingTouch
          ? 'Training field with Coach Mika. Tap Drills or Retry.' +
              (this.introTraining ? ' Tap Start Season to pick a rider.' : '')
          : 'Training field with Coach Mika. T for drills. R to retry.' +
              (this.introTraining ? ' Enter to start a season.' : ''),
      )
    } else if (screen === 'race')
      this.announce(this.race.phase === 'ready' ? 'Wait for the whistle' : 'Racing, lap ' + this.race.lap)
    else if (screen === 'records') {
      const row = this.sheet
      this.announce(
        row
          ? roster[row.run.avatar].name +
              ', ' +
              categories[row.run.category] +
              '. Place ' +
              row.stats.place +
              ' with ' +
              row.stats.scores[0] +
              ' points. Tab for rivals.'
          : 'No completed seasons yet.',
      )
    } else if (screen === 'replace') this.announce('Replace your unfinished season? Cancel selected.')
    else if (screen === 'opening') this.announce('MonsterCross. Press J to skip the intro.')
    else if (screen === 'riders') {
      this.announce(
        'Choose a rider. ' +
          roster[this.riderIndex].name +
          (this.seasonPicker
            ? '. ' +
              categories[this.category] +
              '. ' +
              (this.riderRow === 'rider' ? 'Rider' : 'Category') +
              ' row. Up or down moves between rows. Left or right changes selection. T for Stages. J or K to start.'
            : '. Left or right changes rider.'),
      )
    } else if (screen === 'podium') {
      this.photoAt = this.clock
      this.photoSlide = undefined
      this.announce(
        'Place ' +
          this.race.place +
          ' of 8. ' +
          (!this.testOnly && this.result?.unlockedStage !== undefined
            ? raceStages[this.result.unlockedStage].name + ' unlocked. '
            : '') +
          (this.autoAdvance ? this.podiumLabel + ' in ' + resultsSeconds + ' seconds. ' : '') +
          'K for ' +
          this.podiumLabel +
          '.' +
          (this.film.current ? ' Left and right to flip photos. J to save one.' : ''),
      )
    } else if (screen === 'celebration') {
      const party = this.celebration!
      this.announce(
        'Season celebration at ' +
          stages[party.stage].name +
          '. All eight riders sharing race photos. Left and right to flip. J or K to continue.',
      )
    } else if (screen === 'invite') {
      this.announce(
        `Alley Cat. ${roster[alleyHost].name} says, ${this.invitation.join(' ')} J or K to race. Escape for the shop.`,
      )
    } else if (screen === 'shop') {
      this.announce(
        this.celebrationDue
          ? 'Bike shop. Enter for the season celebration. J or K to buy.'
          : 'Bike shop. Next race at ' + this.nextLabel + '. Enter to race. J or K to buy.',
      )
    } else if (screen === 'drills') this.announce('Choose a drill. Use arrows and J, or tap one. Escape to ride.')
    else this.announce(screen)
    this.onScreenChange()
  }
  // A local playtest has its own stock bike and never settles a season round.
  practiceRoute(stage: number | 'alley', reverse: boolean) {
    if (this.screen !== 'title' || (stage !== 'alley' && (!this.devBuild || !stages[stage]))) return
    this.begin(new Course(false, stage, reverse, 1))
  }
  // The route is known at the podium. Hold off making a Race until the
  // rider has spent this round's prize money and leaves the shop.
  seasonCourse() {
    if (!this.season || this.seasonOver) return
    return (this.prepared ??= new Course(
      false,
      schedule[this.seasonSlot],
      this.season.reverse,
      seasonLaps(this.season.category),
    ))
  }
  private begin(practice: boolean | 'training' | Course = false) {
    // A reload, a direct stage link or a stale Next action must still
    // honour the shop stop saved with the previous race's payout.
    const run = this.season
    if (this.screen === 'podium') return this.act(this.podiumAction)
    if (!practice && (run ? run.shop : this.profile.shopDue)) return this.act('shop')
    this.feedback = new Feedback()
    this.result = undefined
    const selected = this.race.course
    this.practiceLap = practice instanceof Course
    const course =
      this.seasonCourse() ??
      (practice instanceof Course
        ? practice
        : practice === 'training'
          ? (this.field ??= new TrainingField())
          : practice
            ? this.arena
            : !selected.practice &&
                selected.laps === this.county.laps &&
                selected.stage === this.stageIndex &&
                selected.reverse === this.reverse
              ? selected
              : this.stageIndex === 0 && !this.reverse
                ? this.county
                : new Course(false, this.stageIndex, this.reverse))
    this.prepared = undefined
    this.race = run
      ? new Race(course, { ...this.profile, ...run.bike, avatar: run.avatar }, undefined, {
          difficulty: seasonDifficulty(run),
        })
      : new Race(course, this.practiceLap ? { ...this.profile, ...stockBike() } : this.profile)
    this.film = new Film()
    this.buffer = 0
    this.waitingForPedal = false
    this.testOnly = this.edited || !!practice
    this.autoAdvance = !this.testOnly
    this.segment = 0
    this.editor = false
    this.debug = practice === true
    this.show(course.practice ? 'race' : 'grid')
    if (run) this.announce(this.raceType + '. ' + course.event.name + '. ' + course.event.tip)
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
    applyAccess(this.profile, this.access)
    this.save()

    // Discard any paused race, pending shop visit and single-race route.
    // Returning to the old screen could settle that race against the fresh save.
    this.previous = 'title'
    this.pausedFrom = 'race'
    this.single = this.singleReverse = undefined
    this.selection = this.pickedStage = 0
    this.riderIndex = this.profile.avatar
    this.reversed = this.autoAdvance = this.waitingForPedal = false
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
    const up =
      key === 'ArrowUp' || key === 'ArrowLeft' || key === 'PadLeft' || binding === 'pedal' || binding === 'left'
    const down =
      key === 'ArrowDown' || key === 'ArrowRight' || key === 'PadRight' || binding === 'brake' || binding === 'right'
    const step = Number(down) - Number(up)
    const vertical = key === 'ArrowUp' || key === 'ArrowDown' || binding === 'pedal' || binding === 'brake'
    if (this.devPanel) {
      if (back || key === 'KeyH') return this.act('back')
      if (select || accept) return this.act('devChoose', this.cursor)
      if (step) {
        this.cursor = wrap(this.cursor + step, devLabels.length)
        this.announce(devLabels[this.cursor])
        this.onMenu('navigate')
      }
      return
    }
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
    if (
      key === 'KeyR' &&
      ((this.screen === 'pause' && !this.race.training) || this.screen === 'grid' || this.screen === 'race')
    )
      return this.act('restart')
    if (this.screen === 'drills') {
      if (back || key === 'KeyT' || key === 'PadRB') return this.act('resume')
      if (accept || select) return this.act('drill', this.cursor)
      if (step) {
        this.cursor = wrap(this.cursor + (vertical ? 2 : 1) * step, drills.length)
        this.announce(drills[this.cursor].label)
        this.onMenu('navigate')
      }
      return
    }
    if (this.screen === 'race' || this.screen === 'grid') {
      if (this.introTraining && (key === 'PadRS' || (key === 'Enter' && !this.input.usingPad)))
        return this.act('riders')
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
        if (this.elapsed > 0.25) this.act(this.podiumAction)
        return
      }
      if (step && this.film.current) this.act('flip', step)
      return
    }
    if (this.screen === 'records') {
      if (back) return this.act('leaveRecords')
      if (key === 'Tab' || key === 'PadX' || key === 'ArrowUp' || key === 'ArrowDown') return this.act('rivals')
      if (step) return this.act('browse', step)
      if (this.sheetMode === 'live') {
        if (accept || select) this.act('leaveRecords')
      } else if (!this.sheet || this.profile.seasons.active) {
        if (accept || select) this.act(this.profile.seasons.active ? 'continueSeason' : 'play')
      } else if (
        (key === 'KeyK' || key === 'PadRB') &&
        this.sheet.run.category < highestCategory(this.profile.seasons, this.sheet.run.avatar)
      )
        this.act('catUp')
      else if (accept || select) this.act('rematch')
      return
    }
    if (this.screen === 'replace') {
      if (back) return this.act('cancelReplace')
      if (accept || select) return this.act(this.cursor ? 'replaceSeason' : 'cancelReplace')
      if (step) {
        this.cursor = 1 - this.cursor
        this.onMenu('navigate')
      }
      return
    }
    const start = accept || key === 'PadA' || (key === 'Enter' && this.input.usingPad)
    if (this.screen === 'riders' && (key === 'KeyT' || key === 'PadX')) return this.act('stages')
    if (step && !accept && this.screen !== 'title' && this.screen !== 'celebration') this.onMenu('navigate')
    switch (this.screen) {
      case 'title':
        if (start) this.act(this.profile.seasons.active && this.cursor === 0 ? 'continueSeason' : 'play')
        else if (key === 'KeyR' || key === 'PadRB') this.act('records')
        else if (
          this.profile.seasons.active &&
          (key === 'ArrowLeft' ||
            key === 'ArrowRight' ||
            binding === 'left' ||
            binding === 'right' ||
            key === 'PadLeft' ||
            key === 'PadRight')
        ) {
          this.cursor = 1 - this.cursor
          this.onMenu('navigate')
          this.announce(this.cursor ? 'Start season' : 'Resume season')
        } else if (key === 'Tab' || key === 'PadX') this.act('riders')
        break
      case 'opening':
        if (back) return this.act('title')
        if (start || key === 'Tab' || key === 'PadX') return this.act('riders')
        if (!step) return
        this.act('riders')
        if (!this.introTraining) this.movePicker(step, vertical)
        break
      case 'stages': {
        if (back) return this.act('back')
        if (select || accept) return this.act('confirmStage')
        if (key === 'Tab' || key === 'PadX') return this.act('direction')
        if (step) this.act('selectStage', navigateStages(this.pickedStage, step, vertical))
        break
      }
      case 'riders':
        if (back || (!this.seasonPicker && key === 'Tab')) this.act('title')
        else if (select || accept) this.act(this.seasonPicker ? 'startSeason' : 'stages')
        else if (step) this.movePicker(step, vertical)
        break
      case 'pause':
        if (back) this.act('resume')
        else if (select || accept) this.act(this.pauseRows[this.cursor])
        else this.cursor = wrap(this.cursor + step, this.pauseRows.length)
        break
      case 'controls':
        if (back) this.act('back')
        else if (select || accept) {
          if (this.cursor < bindingKeys.length) this.act('remap', this.cursor)
          else if (this.privacyPolicy && this.cursor === bindingKeys.length + settings.length) this.act('privacy')
          else this.act(settings[this.cursor - bindingKeys.length] ?? 'devPanel')
        } else {
          const count = bindingKeys.length + settings.length + Number(!!this.privacyPolicy) + Number(this.devBuild)
          this.cursor = wrap(this.cursor + step, count)
        }
        break
      case 'celebration':
        if (back || select || accept) this.act('next')
        else if (step) this.act('flip', step)
        break
      case 'invite':
        if (back) this.act('shop')
        else if (select || accept) this.act('next')
        break
      case 'shop':
        if (this.season && (key === 'Tab' || key === 'PadRB')) return this.act('records')
        if (back) this.act('title')
        else if (key === 'Enter' || key === 'KeyR') this.act('next')
        else if (select || accept) this.act(this.selection === equipment.length ? 'next' : 'buy')
        else if (step) this.selection = wrap(this.selection + step, equipment.length + 1)
        break
    }
  }

  private launchSeason(avatar: number, category: number) {
    this.season = enterSeason(this.profile.seasons, { avatar, category, reverse: false })
    void this.album.clearSeason()
    this.continueSeason(this.season)
  }

  private continueSeason(run: Checkpoint) {
    this.seasonPicker = false
    this.sheet = undefined
    this.season = run
    this.profile.avatar = this.riderIndex = run.avatar
    this.single = this.singleReverse = this.linkedStage = undefined
    this.save()
    if (run.shop) this.act('shop')
    else this.begin()
  }

  private celebrate(run: Checkpoint) {
    const party = new Celebration(run)
    this.celebration = party
    void this.album.seasonPrints(run.films ?? []).then((prints) => {
      if (this.celebration === party) party.prints = prints
    })
    this.show('celebration')
  }

  private openSheet(mode: Session['sheetMode'], index = this.profile.seasons.records.length - 1) {
    this.sheetMode = mode
    this.recordIndex = index
    const run = mode === 'live' ? this.season : this.profile.seasons.records[index]
    this.sheet = run && {
      run,
      stats: report(run),
      best: previousBest(this.profile.seasons, run, mode === 'live' ? undefined : index),
    }
    this.showRivals = false
    this.show('records')
    this.onMenu('paper')
  }

  private movePicker(step: number, vertical: boolean) {
    if (this.seasonPicker && vertical) {
      this.notice = ''
      this.riderRow = step < 0 ? 'rider' : 'category'
      this.announce(
        this.riderRow === 'rider'
          ? 'Rider. ' + roster[this.riderIndex].name
          : 'Category. ' + categories[this.category],
      )
      return
    }
    if (this.seasonPicker && this.riderRow === 'category') {
      const max = this.maxCategory
      // The first locked class explains how to open it on a fresh save.
      return this.act('category', max ? wrap(this.category + step, max + 1) : 1)
    }
    this.act('pick', playable[wrap(playable.indexOf(this.riderIndex) + step, playable.length)])
  }

  act(action: Action, index?: number): void {
    const p = this.profile
    if (this.resetChoice === 'resetting') return
    if (this.resetChoice && action !== 'cancelReset' && action !== 'confirmReset') return
    if (this.devPanel && action !== 'devChoose' && action !== 'back') return
    // A queued pointer press from the previous screen can't act through
    // the moving cover. Back can reverse it before it has landed.
    if (this.screen === 'album' && action !== 'toggleMute' && action !== 'fullscreen') {
      if (this.albumClosing) return
      if (action !== 'closePhotos' && action !== 'flip' && action !== 'download') return
    }
    switch (action) {
      case 'privacy':
        if (this.screen === 'controls') this.privacyPolicy?.()
        return
      case 'fullscreen':
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (!document.fullscreenEnabled && this.fullscreenHelp) this.fullscreenHelp()
        else
          void document.documentElement.requestFullscreen?.().catch(() => {
            if (this.fullscreenHelp) this.fullscreenHelp()
            else this.note('Fullscreen unavailable')
          })
        return
      case 'records':
        if (this.screen === 'title') this.openSheet('archive')
        else if (this.screen === 'shop' && this.season) this.openSheet('live')
        return
      case 'browse': {
        const count = p.seasons.records.length
        if (this.screen !== 'records' || this.sheetMode !== 'archive' || count < 2 || !index) return
        this.openSheet('archive', wrap(this.recordIndex + index, count))
        return
      }
      case 'rivals':
        if (this.screen !== 'records' || !this.sheet) return
        this.showRivals = !this.showRivals
        this.onMenu('paper')
        this.announce(this.showRivals ? 'Season standings and head to head' : 'Race history')
        return
      case 'leaveRecords':
        if (this.screen !== 'records') return
        if (this.sheetMode === 'live') {
          this.sheet = undefined
          this.show('shop')
          break
        }
        return this.act('title')
      case 'rematch':
      case 'catUp': {
        if (this.screen !== 'records' || !this.sheet || p.seasons.active) return
        const { run } = this.sheet
        const category = run.category + Number(action === 'catUp')
        if (category > highestCategory(p.seasons, run.avatar)) return
        this.launchSeason(run.avatar, category)
        return
      }
      case 'category':
        if (!this.seasonPicker || this.screen !== 'riders' || index === undefined || !categories[index]) return
        this.riderRow = 'category'
        if (index > this.maxCategory) {
          this.onMenu('deny')
          this.note(catUp + ' points in ' + categories[index - 1] + ' to unlock')
          this.announce(this.notice)
          return
        }
        this.notice = ''
        this.category = index
        this.announce(categories[index])
        return
      case 'continueSeason':
        if (!p.seasons.active || (this.screen !== 'title' && this.screen !== 'records')) return
        this.continueSeason(p.seasons.active)
        return
      case 'startSeason':
        if (this.screen !== 'riders' || !this.seasonPicker) return
        if (p.seasons.active) {
          this.show('replace')
          break
        }
        this.launchSeason(this.riderIndex, this.category)
        return
      case 'replaceSeason':
        if (this.screen !== 'replace' || !this.seasonPicker) return
        this.launchSeason(this.riderIndex, this.category)
        return
      case 'cancelReplace':
        if (this.screen !== 'replace') return
        this.show('riders')
        break
      case 'play': {
        if (this.screen !== 'title' && this.screen !== 'records') return
        this.seasonPicker = true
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
        if (this.screen === 'podium') this.autoAdvance = false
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
        if (this.screen === 'celebration') {
          this.celebration!.flip(index ?? 1)
          this.onMenu('paper')
        }
        if (this.screen === 'album' || this.screen === 'podium') this.turnPrint(index ?? 1)
        return
      case 'keep': {
        const film = this.film,
          print = film.current
        if (!print || film.saving || this.screen !== 'podium') return
        this.autoAdvance = false
        if (film.saved === print) return
        this.onMenu('paper')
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
        if (this.season) {
          if (this.screen !== 'shop' && this.screen !== 'invite' && this.screen !== 'celebration') return
          if (this.screen === 'shop' && this.celebrationDue) return this.celebrate(this.season)
          if (this.screen === 'celebration') {
            this.celebration = undefined
            this.season.celebrated = true
            delete this.season.films
            this.save()
            void this.album.clearSeason()
            if (this.seasonOver) return this.openSheet('final')
          }
          if (this.screen !== 'invite' && schedule[this.seasonSlot] === 'alley') {
            const place = scoreSeason(this.season).place
            this.invitation = [
              ...(place === 1
                ? ['Nice trophy.', 'Does it double as a bike lock?']
                : place <= 3
                  ? ['Miss the podium already?', 'I’ve got three milk crates.']
                  : ['Eight races on closed roads.', 'Adorable.']),
              'Race me in Chicago.',
            ]
            this.show('invite')
            this.onMenu('paper')
            return
          }
          this.season.shop = false
          this.save()
        }
        this.begin()
        return
      case 'stages': {
        const returning = this.screen === 'podium' && this.podiumAction === 'stages'
        if (this.screen !== 'riders' && !returning) return
        this.autoAdvance = false
        // Keep the result in view for a rematch. The scheduled Cup stop
        // stays separate until the player picks the next course.
        const stage = returning ? this.race.course.stage : (this.linkedStage ?? this.stageIndex)
        this.show('stages')
        this.act('selectStage', stage)
        break
      }
      case 'selectStage':
        if (this.screen !== 'stages' || index === undefined || (index !== trainingStage && !raceStages[index])) return
        this.pickedStage = index
        if (index === trainingStage) {
          this.reversed = false
          this.announce('Get trained. Practice in the open field.')
          return
        }
        if (this.locked) {
          this.reversed = false
          this.announce(raceStages[index].name + ' locked.')
          return
        }
        this.reversed = this.stageDirection(index)
        this.announce(
          raceStages[index].name +
            (this.reversed ? ' reverse' : ' forward') +
            ', ' +
            (this.pickedMode === 'Cup stage' ? this.pickedMode : this.pickedMode.toLowerCase()) +
            '. ' +
            preview(index).lapMetres +
            ' metres per lap. Peak ' +
            preview(index).peak +
            ' metres above the start.' +
            (p.shopDue ? ' Confirm for the bike shop.' : ''),
        )
        return
      case 'direction':
        if (this.screen !== 'stages' || this.locked || this.pickedStage === trainingStage) return
        if (!this.reverseUnlocked) {
          this.onMenu('deny')
          this.announce('Finish a season to unlock Reverse.')
          return
        }
        this.reversed = !this.reversed
        this.announce(this.reversed ? 'Reverse' : 'Forward')
        break
      case 'confirmStage':
        if (this.screen !== 'stages') return
        if (this.locked) {
          this.onMenu('deny')
          return
        }
        this.seasonPicker = false
        p.avatar = this.riderIndex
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
      case 'riders': {
        if (this.season) return
        const fromField = this.screen === 'race' && this.introTraining
        if (fromField) this.act('title')
        this.seasonPicker = fromField || (this.screen === 'opening' && this.linkedStage === undefined)
        if (this.seasonPicker && this.firstPlay) {
          // Visiting the field is enough. It never creates a season checkpoint.
          p.trainingSeen = true
          this.save()
          this.begin('training')
          return
        }
        this.titleTime = this.titlePosition() ?? this.titleTime
        this.riderIndex = p.avatar
        this.riderRow = 'rider'
        if (this.seasonPicker) {
          this.category = this.maxCategory
          this.reversed = false
        }
        this.chosenTime = 0
        this.show('riders')
        return
      }
      case 'pick':
        if (index !== undefined && playable.includes(index)) {
          this.riderRow = 'rider'
          this.notice = ''
          if (index !== this.riderIndex) this.chosenTime = 0
          this.riderIndex = index
          if (this.seasonPicker) this.category = Math.min(this.category, this.maxCategory)
          this.announce(roster[index].name + (this.seasonPicker ? ', ' + categories[this.category] : ''))
        }
        return
      case 'practice':
        if (this.season || this.screen === 'replace') return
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
        if (this.practiceLap) this.begin(this.race.course)
        else this.begin(this.race.course.practice)
        return
      case 'title':
        this.season = undefined
        this.celebration = undefined
        this.prepared = undefined
        this.seasonPicker = false
        this.sheet = undefined
        this.linkedStage = undefined
        if (this.edited) {
          this.county = new Course()
          this.edited = false
        }
        this.race = new Race(this.county, p, undefined, 'title')
        this.film = new Film()
        this.feedback = new Feedback()
        this.result = undefined
        this.debug = this.editor = this.testOnly = this.practiceLap = false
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
        if (this.screen === 'podium') this.autoAdvance = false
        this.previous = this.screen
        this.show('controls')
        if (this.input.usingPad) this.cursor = bindingKeys.length
        break
      case 'devPanel':
        if (!this.devBuild || this.screen !== 'controls' || this.rebind) return
        this.devPanel = true
        this.cursor = accessModes.indexOf(this.access)
        this.announce(
          'Dev panel. ' + devLabels[this.cursor] + ' active. Choose a save or ride an Alley Cat practice lap.',
        )
        break
      case 'devChoose': {
        if (
          !this.devBuild ||
          this.screen !== 'controls' ||
          !this.devPanel ||
          index === undefined ||
          !devLabels[index]
        )
          return
        const access = accessModes[index]
        this.devPanel = false
        if (access) this.changeAccess(access)
        this.act('title')
        if (!access) this.practiceRoute('alley', index === 4)
        else {
          this.note(access === 'saved' ? 'My save' : 'Dev  /  ' + access)
          this.announce(this.notice)
        }
        return
      }
      case 'back':
        if (this.devPanel) {
          this.devPanel = false
          this.cursor = bindingKeys.length + settings.length
          this.announce('Settings. Dev panel.')
          break
        }
        if (this.screen === 'stages') this.reversed = false
        this.show(this.screen === 'stages' ? 'riders' : this.previous)
        break
      case 'shop':
        if (this.screen === 'podium' && this.podiumAction !== 'shop') return this.act(this.podiumAction)
        this.autoAdvance = false
        if (this.practiceLap) return this.act('title')
        // An old mid-season save can have ridden Chicago before Vegas.
        // Celebrate the points once without offering the bonus twice.
        if (this.seasonOver) {
          if (this.season && !this.result?.single && !this.season.celebrated) return this.celebrate(this.season)
          return this.openSheet('final')
        }
        if (!this.season && p.shopDue) {
          p.shopDue = false
          this.save()
        }
        this.selection = 0
        this.show('shop')
        break
      case 'buy':
        if (index !== undefined) this.selection = index
        this.shortfall = undefined
        if (buy(this.bike, this.selection)) {
          this.save()
          this.onMenu('spend')
          this.note(
            this.selection === part.drink ? 'Crossed Heart packed!' : equipment[this.selection].name + ' upgraded!',
          )
        } else if (price(this.bike, this.selection) === Infinity) {
          this.onMenu('deny')
          this.note('Maxed out')
        } else {
          this.notice = ''
          this.shortfall = { slot: this.selection, remaining: 0.2 }
          this.onMenu('shortfall')
          this.announce('Insufficient funds for ' + equipment[this.selection].name)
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
        if (this.screen === 'title') this.announce(p.muted ? 'Sound off' : 'Sound on')
        else this.note(p.muted ? 'Sound off' : 'Sound on')
        break
      case 'haptics':
        if (!this.haptics.available) return
        p.haptics = !p.haptics
        this.save()
        this.announce(p.haptics ? 'Haptics on' : 'Haptics off')
        break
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
    this.autoAdvance = false
    if ((this.screen === 'album' ? this.album.count : this.film.prints.length) < 2) return
    this.onMenu('paper')
    if (this.screen === 'album') {
      void this.album.flip(step).then((active) => {
        if (active && this.screen === 'album' && !this.albumClosing) this.describePrint(step)
      })
    } else if (this.film.current) {
      // Select immediately, so even a quick save picks the incoming print.
      const from = this.film.selected
      this.photoSlide = this.profile.motion
        ? { from, step, at: this.clock, age: this.clock - this.photoAt }
        : undefined
      this.film.selected = wrap(from + step, this.film.prints.length)
      this.describePrint(step)
    }
  }

  private describePrint(step: number) {
    const gallery = this.screen === 'album'
    if (gallery) {
      this.albumPageAt = this.clock
      this.albumDirection = step
    } else this.photoAt = this.clock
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
              : this.seasonOver
                ? '. J to save this photo. K for season results.'
                : '. J to save this photo. K for the bike shop.')
        : this.album.error || 'Album empty. Finish a race to keep one photo.',
    )
  }

  private tune(key: string) {
    if (this.season && !['F3', 'F4'].includes(key)) return false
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
    if (this.shortfall) {
      this.shortfall.remaining -= dt
      if (this.shortfall.remaining <= 0) this.shortfall = undefined
    }
    this.noticeTime = Math.max(0, this.noticeTime - dt)
    if (!this.noticeTime) this.notice = ''
    if (this.frozen) return
    this.clock += dt
    this.feedback.age(dt)
    if (this.screen === 'celebration') {
      this.celebration!.advance(dt, this.profile.motion, this.onMenu)
      return
    }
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
      this.act(this.podiumAction)
      return
    }
    if (this.screen !== 'race') return
    const race = this.race
    const finishing = race.finishShot
    this.buffer += Math.min(0.15, dt) * (finishing ? FINISH_RATE : 1)
    while (this.buffer >= STEP) {
      this.buffer -= STEP
      const controls = this.input.read(race, STEP, frameMs)
      if (this.waitingForPedal && !controls.pedal && !controls.carry) continue
      this.waitingForPedal = false
      race.tick(controls)
      // Show the actual winning tick before advancing the slow-motion
      // shot. A late frame can otherwise spend the crossing off camera.
      if (!finishing && race.finishShot && race.place === 1) this.buffer = 0
      if (race.training && throughExit(race.player)) return this.act(this.introTraining ? 'riders' : 'title')
      if (race.phase === 'done') break
    }
    for (const event of race.events) {
      if (!event.rider) {
        if (event.kind === 'go') this.announce('Go! Pedal now.')
        if (event.kind === 'lap') this.announce('Lap ' + race.lap + ' of ' + race.course.laps)
        if (event.kind === 'last') this.announce('Bell lap! Last lap, ' + race.lap + ' of ' + race.course.laps)
        if (event.kind === 'finish') this.announce('Finished in place ' + race.place)
        if (event.kind === 'crash' && race.player.carrySlide && !race.training)
          this.announce('Too fast to carry! Brake first.')
      }
      this.onCue(event)
      this.feedback.fire(event, race)
    }
    if (race.training) {
      const previous = this.coachPrompt
      this.coachPrompt = coachLine(this)
      const { title, tip } = this.coachPrompt
      if (title !== previous?.title || tip !== previous.tip) this.announce('Coach Mika. ' + title + ' ' + tip)
    }
    this.haptics.update(race, this.input.usingTouch && this.profile.haptics && !document.hidden)
    race.events.length = 0
    if (race.phase === 'done') {
      if (this.testOnly) this.autoAdvance = false
      if (this.practiceLap) {
        const { order } = raceFinish(race)
        this.result = {
          purse: 0,
          cash: 0,
          bonus: 0,
          personalBest: false,
          unlockedStage: undefined,
          single: true,
          standings: order,
          cupOver: false,
          rank: order.indexOf(0),
          order,
          displayOrder: order,
        }
        this.show('podium')
        return
      }
      if (this.season) {
        const slot = this.season.results.length
        this.result = finishRound(this.profile.seasons, raceFinish(race))
        if (schedule[slot] !== 'alley') {
          const films = (this.season.films ??= [])
          films[slot] = this.film.id
          this.album.retain(slot, this.film)
        }
        this.save()
        this.show('podium')
        return
      }
      const waitingForUnlock = clearsNeeded(this.profile, this.scheduled) > 0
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
        const next = nextCourse(race.course.stage, race.course.reverse, this.reverseUnlocked)
        // Direct links and off-schedule races keep their own running
        // order without displacing a saved Cup.
        if (waitingForUnlock) {
          this.single = this.singleReverse = undefined
        } else if (this.single !== undefined) {
          this.single = clearsNeeded(this.profile, next.stage) ? race.course.stage : next.stage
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
