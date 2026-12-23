import { Loop, type Recordings } from './recordings.ts'
import { CallBook, sectionFor } from './calls.ts'
import { bowlCrowd, finishCrowd } from '../game/atmosphere.ts'
import { clamp, randomSource, smooth } from '../game/math.ts'
import type { Race } from '../game/race.ts'
import type { RaceEvent } from '../game/rider.ts'

const racingCallGain = 10 ** (1 / 20) // +1 dB over the grid once the race music starts.

// The camera stays above the course. Wind, chatter and the two banks of
// spectators run continuously, even across a new grid or a trip to the shop.
export class Stands {
  private readonly field: Loop
  private readonly rail: Loop
  private readonly cheer: Loop
  private readonly jeer: Loop
  private readonly ac: AudioContext
  private readonly sounds: Recordings
  private readonly local: GainNode
  private readonly handbells: GainNode
  private readonly book = new CallBook()
  private readonly random = randomSource(Date.now())
  private excitement = 0
  private booing = 0
  private pressure = 0
  private inBowl = false
  private nextRing = 0
  private nextCall = Infinity
  private voiceEnd = 0
  private pending?: RaceEvent
  private side = 1
  private voice?: AudioBufferSourceNode

  constructor(ac: AudioContext, sounds: Recordings, bus: AudioNode, bells: AudioNode) {
    this.ac = ac
    this.sounds = sounds
    this.local = ac.createGain()
    this.local.connect(bus)
    this.handbells = ac.createGain()
    this.handbells.connect(bells)
    this.field = new Loop(ac, sounds, 'field', bus)
    this.rail = new Loop(ac, sounds, 'rail', bus)
    this.cheer = new Loop(ac, sounds, 'cheer', bus, -0.38)
    this.jeer = new Loop(ac, sounds, 'jeer', bus, 0.41)
  }

  start() {
    this.stop()
    this.nextCall = this.ac.currentTime
    this.inBowl = false
    this.pressure = this.excitement = this.booing = this.nextRing = 0
  }

  stop(fade = 0.05) {
    this.voice?.stop(this.ac.currentTime + fade)
    this.voice = undefined
    this.voiceEnd = 0
    this.pending = undefined
    this.nextCall = Infinity
    this.local.gain.setTargetAtTime(0, this.ac.currentTime, fade / 4)
    this.handbells.gain.setTargetAtTime(0, this.ac.currentTime, fade / 4)
  }

  react(volume: number, boo = false) {
    if (boo) this.booing = Math.max(volume, this.booing)
    else this.excitement = Math.max(volume, this.excitement)
  }

  cue(kind: RaceEvent) {
    const time = this.ac.currentTime
    if (kind === 'lap' || kind === 'last') {
      // Leave the bell clear before calling a rider's name or the lap.
      this.pending = kind
      this.nextCall = Math.max(this.voiceEnd + 0.25, time + (kind === 'last' ? 1.14 : 0.49))
      return
    }
    if (this.pending || time < this.voiceEnd + 0.23) return
    const strong = kind === 'crash' || kind === 'carry' || kind === 'splash'
    const passing = ['bump', 'rail', 'check', 'pass', 'clean', 'boost'].includes(kind)
    if (!strong && (!passing || time + 1.2 < this.nextCall)) return
    this.pending = kind
    this.nextCall = time + (kind === 'crash' ? 0.45 : 0.17)
  }

  // Give the marshal room above the other bells when the pack comes by.
  clearLine() {
    this.nextRing = this.ac.currentTime + 2.1
  }

  private sound(name: 'clank' | 'heckles', gain: number, pan: number, rate: number, from: number, duration: number) {
    const buffer = this.sounds[name]
    if (!buffer) return
    const source = this.ac.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const volume = this.ac.createGain()
    volume.gain.value = gain
    source.connect(volume)
    const panner = this.ac.createStereoPanner()
    panner.pan.value = pan
    volume.connect(panner).connect(name === 'clank' ? this.handbells : this.local)
    source.start(this.ac.currentTime, from, duration)
    return source
  }

  private shout(race: Race, time: number, sprint: boolean) {
    const section = sectionFor(race, this.pending, sprint, this.random())
    const [from, duration] = this.book.pick(section, this.random)
    const rate = 0.945 + this.random() * 0.105
    // Anchor each caller to the side of the course where they started
    // yelling. Let farther spectators recede behind the nearer ones.
    const { x, z } = race.course.frame(sprint ? 0 : race.player.position)
    this.side *= -1
    const pan = x / 121 + this.side * (0.1 + this.random() * 0.15)
    const level = 0.44 + 0.069 * (z / 26) + this.random() * 0.061
    const gain = race.phase === 'running' ? level * racingCallGain : level
    this.voice = this.sound('heckles', gain, pan, rate, from, duration)
    this.voiceEnd = time + duration / rate
    this.nextCall = this.voiceEnd + (sprint ? 0.56 : 2.36 + this.random() * 2.03)
    this.pending = undefined
    const boo = ['banter', 'chase', 'contact', 'crash', 'mud', 'splash'].includes(section)
    this.react(0.37, boo)
  }

  update(race: Race | undefined, paused: boolean, canCall: boolean, time: number, dt: number) {
    // The crowd tracks can finish decoding after the title is already live.
    if (!this.field.playing) this.field.start(this.random() * 6)
    if (!this.rail.playing) this.rail.start(this.random() * 6)
    if (!this.cheer.playing) this.cheer.start(this.random() * 6)
    if (!this.jeer.playing) this.jeer.start(this.random() * 6)
    if (!race || paused || race.course.practice) {
      const idle = paused ? 0 : 1
      const fade = paused ? 0.012 : this.pressure > 0 ? 1.6 : 0.42
      this.field.level(idle * 0.49, fade)
      this.rail.level(idle * 0.215, fade)
      this.cheer.level(idle * 0.032, fade)
      this.jeer.level(idle * 0.022, fade)
      if (paused && this.nextCall !== Infinity) this.stop()
      return
    }
    const grid = race.phase === 'ready'
    const pressure = finishCrowd(race)
    const bowl = bowlCrowd(race)
    // Don't let a long gap between distant bells silence the entire stair run.
    if (bowl > 0.7 && !this.inBowl) this.nextRing = time
    this.inBowl = bowl > 0.7
    const sprint = pressure > 0
    if (this.nextCall === Infinity) this.nextCall = time + 1.25
    if (sprint && !this.pressure) {
      this.nextCall = Math.max(this.voiceEnd + 0.19, time + 0.12)
      this.nextRing = time
    }
    this.pressure = pressure
    const dip = grid ? 1 : 0.29 + 0.71 * smooth((race.time - 0.25) / 0.58)
    const live = canCall && dip > 0.75
    const volume = canCall ? dip : 0
    for (const bus of [this.local, this.handbells]) {
      if (Math.abs(volume - bus.gain.value) > 0.001) bus.gain.setTargetAtTime(volume, time, 0.045)
    }
    if (live && time >= this.nextCall && race.phase !== 'coast') this.shout(race, time, sprint)
    if (live && time >= this.nextRing) {
      const pan = (this.random() - 0.5) * 1.18
      this.sound(
        'clank',
        grid ? 0.21 : 0.17 + 0.13 * pressure + 0.14 * bowl,
        pan,
        0.83 + this.random() * 0.18,
        0,
        this.sounds.clank?.duration ?? 0,
      )
      this.nextRing =
        time +
        (grid
          ? 1.68 + this.random()
          : sprint
            ? 1.38 + this.random() * 0.76
            : (2.4 + this.random() * 2.4) * (1 - 0.74 * bowl))
    }

    this.excitement *= Math.exp(-dt * 1.1)
    this.booing *= Math.exp(-dt * 0.94)
    const stripe = 1 - smooth(Math.abs(race.course.gap(race.player.position, 0)) / 34)
    const cheers = grid ? 0.48 : 0.148 + 0.13 * stripe + 0.55 * pressure + 0.66 * bowl + this.excitement * 0.38
    const jeers = grid ? 0.53 : 0.113 + 0.1 * stripe + 0.39 * pressure + this.booing * 0.49
    const fade = dip < 0.5 ? 0.025 : grid ? 0.14 : 0.18
    this.field.level(0.39 + (race.weather === 'Rain' ? 0.12 : 0), 0.48)
    this.rail.level(grid ? 0.35 : 0.29 + stripe * 0.1 + pressure * 0.056 + 0.18 * bowl, 0.33)
    this.cheer.level(clamp(cheers, 0, 0.87) * dip, fade)
    this.jeer.level(clamp(jeers, 0, 0.76) * dip, fade)
  }
}
