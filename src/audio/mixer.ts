import { clamp, randomSource } from '../game/math.ts'
import type { Exchange, Line } from '../game/banter.ts'
import { chuckleTime, voiceTime } from '../game/celebration.ts'
import { tabSnap } from '../game/feedback.ts'
import type { Session, Sound } from '../game/session.ts'
import type { Cue } from '../game/rider.ts'
import type { Race } from '../game/race.ts'
import { Loop, type Recordings } from './recordings.ts'
import { Stands } from './stands.ts'
import { TrackSound } from './track.ts'

// Start and duration in seconds on one short effects reel. Keep the
// mechanical transients intact, including the gap between the two tyres.
const foley = {
  lift: [0.01, 0.27],
  land: [0.32, 0.43],
  deck: [0.79, 0.32],
  step: [1.15, 0.21],
  plank: [1.4, 0.48],
  slide: [1.92, 0.68],
  shift: [2.64, 0.19],
  grab: [2.87, 0.37],
  tab: [3.28, 0.73],
  water: [4.05, 0.53],
  gust: [4.62, 0.84],
  shutter: [5.5, 0.31],
  paper: [5.85, 0.35],
} as const

// A short, damped body impact with a little sand settling behind it.
// Band-limit the grit so the attack has no plank click or tyre scrape.
function sandThud(ac: BaseAudioContext, noise: Float32Array) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * 0.34), ac.sampleRate)
  const out = buffer.getChannelData(0)
  const cutoff = 1 - Math.exp((-2 * Math.PI * 830) / ac.sampleRate)
  let low = 0,
    grit = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / ac.sampleRate
    low += (noise[i] - low) * cutoff
    grit += (low - grit) * cutoff
    const body = Math.sin(2 * Math.PI * 86 * t) * 0.65 + Math.sin(2 * Math.PI * 153 * t) * 0.33
    const attack = 1 - Math.exp(-490 * t)
    out[i] = attack * (body * Math.exp(-27 * t) + grit * 1.5 * Math.exp(-16 * t))
  }
  return buffer
}

type Voice = { line: Line | number; voice: AudioBufferSourceNode; level: GainNode }
type Take = { age: number; take: number; pan: number; cheer?: boolean }

/** Recorded music, spectators and course sounds share the master compressor.
 * Music and effects have separate buses. */
export class Mixer {
  private ctx?: AudioContext
  private effects!: GainNode
  private track!: TrackSound
  private music!: GainNode
  private noise!: AudioBuffer
  private thud!: AudioBuffer
  private readonly sounds: Recordings
  private theme!: Loop
  private score!: Loop
  private results!: Loop
  private reunion!: Loop
  private city!: Loop
  private fans!: Loop
  private stands!: Stands
  private activeRace?: Race
  private lastUpdate = 0
  private caller?: Voice
  private reply?: Voice
  private chatter?: Voice
  private ringing?: { at: number; level: GainNode; source: AudioBufferSourceNode; bus: GainNode }
  private nextChurn = 0
  private lastBump = 0
  private nextDraft = 0
  private readonly game: Session
  private readonly random = randomSource(986)

  constructor(game: Session, sounds: Recordings) {
    this.sounds = sounds
    this.game = game
  }

  suspend() {
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
  }

  unlock() {
    if (this.game.input.blocked || !window.AudioContext) return
    if (!this.ctx) {
      const ac = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      const compressor = ac.createDynamicsCompressor()
      compressor.threshold.value = -12
      compressor.ratio.value = 5
      compressor.knee.value = 10
      compressor.connect(ac.destination)
      this.effects = ac.createGain()
      this.music = ac.createGain()
      this.effects.gain.value = !this.game.profile.muted && this.game.profile.sfx ? 0.67 : 0
      this.music.gain.value = !this.game.profile.muted && this.game.profile.music ? 1 : 0
      this.effects.connect(compressor)
      this.music.connect(compressor)
      this.theme = new Loop(ac, this.sounds, 'theme', this.music)
      this.score = new Loop(ac, this.sounds, 'race', this.music)
      this.results = new Loop(ac, this.sounds, 'results', this.music)
      this.reunion = new Loop(ac, this.sounds, 'reunion', this.music)
      this.city = new Loop(ac, this.sounds, 'city', this.effects)
      this.fans = new Loop(ac, this.sounds, 'cheer', this.effects)
      // Roll off the close-mic edge of the field, bikes and course cues.
      const outdoors = ac.createBiquadFilter()
      outdoors.type = 'lowpass'
      outdoors.frequency.value = 4950
      outdoors.Q.value = -2.4
      outdoors.connect(this.effects)
      this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let j = 0; j < samples.length; j++) samples[j] = this.random() * 2 - 1
      this.thud = sandThud(ac, samples)
      this.track = new TrackSound(ac, this.noise, outdoors)
      this.stands = new Stands(ac, this.sounds, outdoors, this.track.bells)
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
  }

  private sound(name: 'whistle' | 'gasp' | 'clank' | 'thud' | keyof typeof foley, gain: number, rate = 1, delay = 0) {
    const ac = this.ctx
    const whole = name === 'thud' || name === 'whistle' || name === 'gasp' || name === 'clank'
    const buffer = name === 'thud' ? this.thud : whole ? this.sounds[name] : this.sounds.foley
    if (!ac || !buffer) return
    const source = ac.createBufferSource()
    const volume = ac.createGain()
    volume.gain.value = gain
    source.buffer = buffer
    source.playbackRate.value = whole ? rate : rate * (0.954 + this.random() * 0.092)
    const bus =
      name === 'clank' ? this.track.bells : this.activeRace && !this.game.frozen ? this.track.cues : this.effects
    source.connect(volume).connect(bus)
    const [offset, seconds] = whole ? [0, buffer.duration] : foley[name]
    source.start(ac.currentTime + delay, offset, seconds)
  }

  // One marshal shakes the bell for the whole field. Start each rider's
  // downstroke distinctly, even if several cross on the same render frame.
  private lastLap(ac: AudioContext, rider: number) {
    const buffer = this.sounds.lapBell ?? this.sounds.clank
    if (!buffer) return
    this.stands.clearLine()
    const previous = this.ringing
    const bus = previous?.bus ?? ac.createGain()
    if (!previous) bus.connect(this.track.bells)
    const at = previous ? Math.max(ac.currentTime, previous.at + 0.065) : ac.currentTime
    if (previous) {
      previous.level.gain.setTargetAtTime(0, at, 0.024)
      previous.source.stop(at + 0.14)
    }
    const source = ac.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rider ? 0.914 + this.random() * 0.077 : 0.895
    const level = ac.createGain()
    level.gain.value = rider ? 1.11 : 1.38
    source.connect(level).connect(bus)
    source.onended = () => {
      if (this.ringing?.source === source) this.ringing = undefined
    }
    this.ringing = { at, level, source, bus }
    source.start(at)
  }

  private silenceBell() {
    if (!this.ringing) return
    // Also fade any strokes already scheduled for a bunch crossing.
    const { bus } = this.ringing
    bus.gain.setTargetAtTime(0, bus.context.currentTime, 0.01)
    this.ringing = undefined
  }

  get titlePosition() {
    if (this.ctx?.state !== 'running' || !this.theme.playing) return undefined
    return Math.max(0, this.theme.elapsed - (this.ctx.outputLatency || 0))
  }

  menu(name: Sound) {
    if (!this.ctx) return
    if (name === 'start') {
      this.silenceBell()
      this.theme.stop(true, 0.48)
      this.score.stop(true)
      this.activeRace = this.game.race
      this.stands.start()
      return
    }
    if (this.game.profile.muted || !this.game.profile.sfx) return
    switch (name) {
      case 'navigate':
        this.sound('shift', 0.17, 1.08)
        break
      case 'confirm':
      case 'spend':
        this.sound('shift', 0.28)
        this.sound('shift', 0.2, 0.81, 0.064)
        break
      case 'pause':
        this.sound('shift', 0.19, 1.07)
        break
      case 'deny':
        this.sound('grab', 0.23, 0.87)
        break
      case 'shortfall': {
        // A short, raspy counter buzzer. Keep the attack and cut-off click-free.
        const ac = this.ctx
        const at = ac.currentTime
        const buzz = ac.createOscillator()
        const filter = ac.createBiquadFilter()
        const level = ac.createGain()
        buzz.type = 'sawtooth'
        buzz.frequency.value = 119
        filter.type = 'bandpass'
        filter.frequency.value = 720
        filter.Q.value = 1.1
        level.gain.setValueAtTime(0, at)
        level.gain.linearRampToValueAtTime(0.55, at + 0.005)
        level.gain.setValueAtTime(0.5, at + 0.12)
        level.gain.linearRampToValueAtTime(0, at + 0.16)
        buzz.connect(filter).connect(level).connect(this.effects)
        buzz.start(at)
        buzz.stop(at + 0.16)
        break
      }
      case 'highFive':
      case 'pat': {
        // Fingertips land just before the cupped palms. A jacket muffles
        // the same contact and takes the top end off the second tap.
        const ac = this.ctx
        const clap = name === 'highFive'
        const hands = ac.createBufferSource()
        hands.buffer = this.noise
        const tone = ac.createBiquadFilter()
        tone.type = 'bandpass'
        tone.frequency.value = clap ? 1320 : 420
        tone.Q.value = clap ? 0.72 : 0.9
        const level = ac.createGain()
        const at = ac.currentTime
        level.gain.setValueAtTime(0, at)
        level.gain.linearRampToValueAtTime(clap ? 0.39 : 0.18, at + 0.002)
        level.gain.exponentialRampToValueAtTime(0.03, at + 0.009)
        level.gain.linearRampToValueAtTime(clap ? 0.62 : 0.38, at + 0.013)
        level.gain.exponentialRampToValueAtTime(0.0001, at + 0.14)
        hands.connect(tone).connect(level).connect(this.effects)
        hands.start(at, this.random(), 0.15)
        break
      }
      case 'bite':
        // Teeth on metal, then the fans get the joke.
        this.ting(3150, 0.1, 0.12)
        break
      case 'toast':
        this.ting(1870, 0.3, 1.1)
        this.ting(2480, 0.22, 0.9, 0.012)
        break
      case 'spray':
        this.sound('tab', 0.4)
        this.sound('tab', 0.34, 0.93, 0.12)
        break
      case 'paper':
        // A print passed between hands should be quieter than turning
        // an album page, especially against the gaps in the music.
        if (this.game.screen === 'celebration') this.sound('paper', 0.058, 0.84)
        else this.sound('paper', 0.23)
        break
      case 'shutter':
        this.sound('shutter', 0.31)
        break
    }
  }

  // A small struck medal. The upper partials ring off first.
  private ting(pitch: number, gain: number, seconds: number, delay = 0) {
    const ac = this.ctx!
    const at = ac.currentTime + delay
    for (const [ratio, share] of [
      [1, 1],
      [2.76, 0.52],
      [5.4, 0.24],
    ]) {
      const tone = ac.createOscillator()
      const level = ac.createGain()
      tone.frequency.value = pitch * ratio
      level.gain.setValueAtTime(0, at)
      level.gain.linearRampToValueAtTime(gain * share, at + 0.002)
      level.gain.exponentialRampToValueAtTime(0.0001, at + seconds / ratio ** 0.6)
      tone.connect(level).connect(this.effects)
      tone.start(at)
      tone.stop(at + seconds)
    }
  }

  cue(event: Cue) {
    const { kind, rider, value } = event
    const p = this.game.profile
    if (p.muted) return
    // Only the physical bell is shared. Spectator calls follow the player.
    if (kind === 'last' && p.sfx && this.ctx) this.lastLap(this.ctx, rider)
    if (rider && kind !== 'holeshot') return
    if (!p.sfx || !this.ctx) return
    const { player, course } = this.game.race
    if (kind === 'crash' && (player.sandFallTime || player.overBars)) {
      this.sound('thud', 0.94)
      if (player.overBars && course.stairs(player.position, player.side)) this.sound('deck', 0.37, 0.84)
      return
    }
    this.stands.cue(kind)
    const ground = course.surface(player.position, player.side)
    const wet = ground === 'mud' || ground === 'water'
    switch (kind) {
      case 'tread':
        this.sound('deck', 0.055 + value * 0.068, 1.17 + this.random() * 0.16)
        break
      case 'step':
        this.sound(ground === 'wood' ? 'deck' : 'step', 0.22, player.stride?.side === 1 ? 1.16 : 1.07)
        if (wet) this.sound('water', 0.14, 1.32)
        break
      case 'go':
        this.sound('whistle', 1.04)
        this.stands.react(0.96)
        break
      case 'early':
        this.sound('slide', 0.5, 0.92, 0.057)
        this.sound('gasp', 0.89, 1, 0.12)
        this.stands.react(0.91, true)
        break
      case 'perfect':
      case 'good':
      case 'late':
        this.sound('shift', kind === 'perfect' ? 0.34 : 0.23)
        break
      case 'holeshot':
        this.stands.react(rider ? 0.62 : 1.13)
        break
      case 'sprint':
        this.sound('shift', 0.21)
        break
      case 'draft':
        if (this.game.race.time > 3 && this.ctx.currentTime > this.nextDraft) {
          this.sound('gust', 0.13)
          this.nextDraft = this.ctx.currentTime + 5
        }
        break
      case 'air':
        this.sound('gust', 0.19)
        break
      case 'hurdle':
      case 'hop':
        this.sound('lift', 0.203, wet ? 0.89 : 1)
        break
      case 'clean':
        // The landing already played on this tick.
        this.stands.react(value ? 1 : 0.43)
        break
      case 'carry':
        this.sound('grab', 0.34)
        this.sound('shift', 0.16, 0.85, 0.12)
        break
      case 'mount':
        if (!player.landing) this.sound('step', 0.29, 0.79)
        this.sound('shift', value ? 0.38 : 0.23, 1, 0.048)
        break
      case 'land':
        this.sound(ground === 'wood' ? 'deck' : 'land', value ? 0.67 : 0.49, ground === 'sand' ? 0.82 : 1)
        if (wet) this.sound('water', 0.32, 0.95)
        break
      case 'plank':
        this.sound('plank', clamp(value / 19, 0.34, 0.93))
        break
      case 'crash':
        this.sound('slide', 0.7, 0.92, 0.057)
        this.sound('gasp', 0.89, 1, 0.12)
        this.stands.react(1.06, true)
        break
      case 'bog':
      case 'splash':
        this.sound('water', 0.56, kind === 'bog' ? 0.78 : 0.96)
        break
      case 'rail':
        this.sound('paper', 0.34, 0.72)
        break
      case 'check':
        this.sound('grab', 0.47, 0.84)
        this.sound('step', 0.29, 0.78, 0.03)
        break
      case 'bump':
        if (this.lastBump < this.ctx.currentTime) {
          this.sound('step', 0.27, 0.85)
          this.lastBump = this.ctx.currentTime + 0.23
        }
        break
      case 'boost':
        // The snap is 65 ms into the clip. Match the tab lifting in the inset.
        if (!value) this.sound('tab', 0.395, 1, p.motion ? tabSnap - 0.065 : 0)
        this.sound('gust', value ? 0.2 : 0.087, 0.96, value ? 0 : 0.174)
        break
      case 'drink':
        this.sound('grab', 0.25)
        this.sound('shift', 0.21, 0.91, 0.075)
        break
      case 'cash':
      case 'waffle':
      case 'donut':
        this.sound('paper', 0.24, 1.09)
        break
      case 'bell':
        this.sound('grab', 0.33)
        this.sound('clank', 0.48)
        break
      case 'pass':
        this.stands.react(value === 1 ? 0.93 : this.game.race.lap === this.game.race.course.laps ? 0.73 : 0.32)
        break
      case 'lap':
        this.sound('clank', 0.46, 0.92)
        this.stands.react(0.76)
        break
      case 'last':
        this.stands.react(0.91)
        break
      case 'finish':
      case 'win':
      case 'podium':
        this.stands.react(1.31)
        break
    }
  }

  private syncVoice(
    current: Voice | undefined,
    cue: Exchange | Take | undefined,
    reel: 'banter' | 'chuckles' | 'gestures' | 'chatter',
  ) {
    const ac = this.ctx!
    const line = cue && ('take' in cue ? cue.take : cue.line)
    if (current) {
      if (line === current.line) return current
      current.level.gain.setTargetAtTime(0, ac.currentTime, 0.012)
      current.voice.stop(ac.currentTime + 0.065)
    }
    const buffer = this.sounds[reel]
    if (!buffer || !cue || line === undefined || cue.age > 0.24) return
    const voice = ac.createBufferSource()
    voice.buffer = buffer
    const level = ac.createGain()
    const pan = ac.createStereoPanner()
    voice.connect(level).connect(pan).connect(this.effects)
    if ('take' in cue) {
      const seconds = reel === 'chuckles' ? chuckleTime : voiceTime
      if (reel === 'gestures') level.gain.value = cue.cheer ? 0.69 : 0.45
      else level.gain.value = reel === 'chatter' ? 0.19 : 0.37
      pan.pan.value = cue.pan
      voice.start(ac.currentTime, cue.take * seconds, seconds)
    } else {
      const [id, , start, length] = cue.line
      level.gain.value = 0.735
      const rider = this.game.race.riders.find((r) => r.avatar === id)
      pan.pan.value = clamp(-(rider?.side ?? 0) * 0.118, -0.56, 0.56)
      voice.start(ac.currentTime, start, length)
    }
    return { line, voice, level }
  }

  stopSpeech() {
    if (!this.ctx) return
    for (const current of [this.caller, this.reply, this.chatter]) current?.voice.stop()
    this.caller = this.reply = this.chatter = undefined
    this.stands.stop()
  }

  private riderVoices(live: boolean) {
    const audible = live && this.ctx!.state === 'running'
    const party =
      audible && this.game.screen === 'celebration' && this.game.profile.motion ? this.game.celebration : undefined
    // All three voices follow the shot clock so skipping a print fades
    // the previous conversation without waiting for a line to end.
    const cue = party?.chuckle ?? (audible ? this.game.banter : undefined)
    this.caller = this.syncVoice(this.caller, cue, party ? 'chuckles' : 'banter')
    this.reply = this.syncVoice(this.reply, party?.voice, 'gestures')
    this.chatter = this.syncVoice(this.chatter, party?.conversation?.line, 'chatter')
  }

  update() {
    if (!this.ctx) return
    const { profile: p, screen, race, frozen } = this.game
    this.game.soundBlocked = this.ctx.state === 'suspended'
    const time = this.ctx.currentTime
    const dt = Math.max(0, time - this.lastUpdate)
    this.lastUpdate = time
    const live = !this.game.input.blocked && !p.muted && !document.hidden && document.hasFocus()
    const effects = p.sfx && live ? 0.67 : 0,
      music = p.music && live ? 1 : 0
    if (Math.abs(this.effects.gain.value - effects) > 0.001) this.effects.gain.setTargetAtTime(effects, time, 0.01)
    if (Math.abs(this.music.gain.value - music) > 0.001) this.music.gain.setTargetAtTime(music, time, 0.016)

    // Fade out in-flight tyre and impact tails on pause as well as the bell.
    const cues = this.track.cues.gain
    if (Math.abs(cues.value - Number(!frozen)) > 0.001) cues.setTargetAtTime(Number(!frozen), time, 0.012)
    if (!effects || screen !== 'race') this.silenceBell()
    this.riderVoices(live && p.sfx)
    const riding = screen === 'race' || screen === 'grid'
    if (this.activeRace && (this.activeRace !== race || (!riding && !frozen))) {
      this.activeRace = undefined
      this.score.stop(true, screen === 'podium' ? 1.15 : 0.3)
      this.stands.stop(screen === 'podium' ? 1.4 : 0.1)
    }
    if (!this.activeRace && riding) this.menu('start')
    // Keep the shop's place in the song. Only the quiet hangout at the
    // podium gets its own music and a separate street ambience.
    const postRide = this.game.postRide
    const party = this.game.celebration
    // A World Cup title gets the anthem and a crowd that stayed late.
    const anthem = postRide && !!party?.champion
    if (postRide && !anthem && this.theme.playing) this.theme.stop(true, 0.42)
    if (anthem) {
      if (this.results.playing) this.results.stop(false, 0.55)
      const partying = party.partyAge !== undefined
      this.theme.start()
      this.theme.level(partying ? 0.36 : 0.15, 0.4)
      this.fans.start()
      this.fans.level(partying ? 0.3 : 0.045, 0.5)
    } else if (this.fans.playing) this.fans.stop(true, 0.6)
    if (anthem) {
      if (this.city.playing) this.city.stop(true, 0.55)
    } else if (postRide && party) {
      if (this.results.playing) this.results.stop(false, 0.55)
      this.reunion.start()
      // The drums come in much louder than the keys. Keep the second
      // half of a quiet exchange audible, even after skipping a print.
      const at = this.reunion.position
      const drums = at >= 15.1 && at < 44
      const musicLevel = drums ? 0.094 : 0.129
      this.reunion.level(drums && this.chatter ? 0.077 : musicLevel, 0.22)
      this.city.start()
      this.city.level(0.12, 0.38)
    } else {
      if (this.reunion.playing) this.reunion.stop(true, 0.48)
      if (this.city.playing) this.city.stop(true, 0.55)
      if (postRide) {
        this.results.start()
        this.results.level(0.235, 0.22)
      } else if (this.results.playing) this.results.stop(true, 0.42)
    }
    if (
      !postRide &&
      (screen === 'title' ||
        screen === 'opening' ||
        screen === 'welcome' ||
        screen === 'riders' ||
        screen === 'stages' ||
        screen === 'records' ||
        screen === 'replace')
    ) {
      this.theme.start()
      this.theme.level(screen === 'riders' ? 0.315 : this.caller ? 0.267 : 0.406, this.caller ? 0.048 : 0.11)
    }
    const canCall = live && p.sfx
    // The riders have the venue to themselves after the final race.
    this.stands.update(this.activeRace, frozen || !!this.game.celebration, canCall, time, dt)
    this.track.update(live && p.sfx && riding ? this.activeRace : undefined)
    if (!this.activeRace) return

    if (riding && race.phase !== 'ready') {
      if (!this.score.playing) this.score.start()
      const underWhistle = !race.course.practice && race.time < 0.42
      this.score.level(underWhistle ? 0.066 : race.phase === 'coast' ? 0.17 : 0.263, underWhistle ? 0.035 : 0.16)
    } else if (this.score.playing) this.score.stop()
    if (!live || !p.sfx || screen !== 'race') return
    const r = race.player
    // Wheel churn fades as the tyres settle in a groove. On foot the
    // actual touchdowns above trigger each splash instead.
    if (!r.carry && race.course.inBog(r.position) && !r.jump && !r.crash && r.speed > 2 && time >= this.nextChurn) {
      this.sound('water', 0.07 + 0.153 * (1 - r.balance), 1.14)
      this.nextChurn = time + (1.6 + this.random() * 0.85) / r.speed
    }
  }
}
