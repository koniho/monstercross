import { lineBellGain } from '../game/atmosphere.ts'
import { sandMomentum } from '../game/physics.ts'
import { clamp } from '../game/math.ts'
import type { Race } from '../game/race.ts'
import type { Surface } from '../game/course.ts'
import { fireLine } from './fire.ts'
import { marshCalls } from './wetland.ts'

// The low rumble on the boards opens out into a hiss in the water.
const treadHz: Record<Surface, number> = {
  asphalt: 660,
  cobbles: 830,
  snow: 470,
  ice: 1210,
  wood: 275,
  grass: 390,
  dirt: 580,
  sand: 735,
  mud: 1060,
  water: 1740,
}

function filteredNoise(ac: AudioContext, noise: AudioBuffer, bus: AudioNode, index: number) {
  const source = ac.createBufferSource()
  source.buffer = noise
  source.loop = true
  // Keep the eight tyres out of phase even when the pack rides together.
  source.playbackRate.value = 0.93 + index * 0.019
  const tone = ac.createBiquadFilter()
  tone.type = 'bandpass'
  tone.Q.value = 0.78
  const level = ac.createGain()
  level.gain.value = 0
  const side = ac.createStereoPanner()
  source.connect(tone).connect(level).connect(side).connect(bus)
  source.start(0, index * 0.219)
  return { hz: tone.frequency, gain: level.gain, pan: side.pan }
}

/** Track each bike independently, including when the player is stopped or on foot. */
export class TrackSound {
  readonly cues: GainNode
  readonly bells: GainNode
  private readonly bellTone: BiquadFilterNode
  private readonly wheels: ReturnType<typeof filteredNoise>[] = []
  private burners?: ReturnType<typeof fireLine>
  private marsh?: AudioParam
  private bankLevel = 0
  private wind?: ReturnType<typeof filteredNoise>
  private readonly ac: AudioContext
  private readonly noise: AudioBuffer
  private readonly bus: AudioNode
  private next = 0
  private rolling = false

  constructor(ac: AudioContext, noise: AudioBuffer, bus: AudioNode) {
    this.ac = ac
    this.noise = noise
    this.bus = bus
    this.cues = ac.createGain()
    this.cues.connect(bus)
    this.bells = ac.createGain()
    this.bellTone = ac.createBiquadFilter()
    this.bellTone.type = 'lowpass'
    this.bellTone.Q.value = -3
    this.bellTone.frequency.value = 7250
    this.bells.connect(this.bellTone).connect(this.cues)
  }

  update(race?: Race) {
    const time = this.ac.currentTime
    // Both the marshal and the handbells at the line recede during a shake.
    // Only the player moves the listener, even if a rival triggered the sound.
    const gain = race ? lineBellGain(race) : 0
    if (Math.abs(this.bells.gain.value - gain) > 0.001) {
      this.bells.gain.setTargetAtTime(gain, time, race ? 0.032 : 0.01)
      this.bellTone.frequency.setTargetAtTime(2300 + 4950 * gain, time, 0.05)
    }
    if (race?.course.stage === 4) {
      const level = (this.marsh ??= marshCalls(this.ac, this.cues))
      const target = race.course.inBog(race.player.position, 8) ? 0.85 : 0.36
      if (this.bankLevel !== target) level.setTargetAtTime(target, time, 0.28)
      this.bankLevel = target
    } else if (this.bankLevel) {
      this.marsh?.setTargetAtTime(0, time, 0.065)
      this.bankLevel = 0
    }
    if (!race || race.phase === 'ready') {
      if (this.rolling) {
        for (const w of this.wheels) w.gain.setTargetAtTime(0, time, 0.014)
        this.wind?.gain.setTargetAtTime(0, time, 0.034)
        this.burners?.gain.setTargetAtTime(0, time, 0.025)
      }
      this.rolling = false
      return
    }
    if (this.rolling && time < this.next) return
    this.rolling = true
    this.next = time + 0.032
    if (race.course.vegas) {
      const fire = (this.burners ??= fireLine(this.ac, this.bus))
      const at = race.course.local(race.player.position)
      let level = 0,
        balance = 0
      for (const plank of race.course.boards) {
        const d = plank - at
        const weight = 1 / (1 + (d / 4.9) ** 2)
        level += weight
        balance += weight * clamp(d / 9, -1, 1)
      }
      fire.gain.setTargetAtTime(0.45 * level, time, 0.067)
      fire.pan.setTargetAtTime(((race.course.reverse ? 1 : -1) * 0.61 * balance) / level, time, 0.095)
    } else if (this.burners && this.burners.gain.value > 0.0001) this.burners.gain.setTargetAtTime(0, time, 0.055)
    if (race.weather === 'Wind') {
      // Let the windsock, crosswind and audible gust follow one moving front.
      // The rider can hear when packed sand steadies the bike.
      const wind = (this.wind ??= filteredNoise(this.ac, this.noise, this.bus, 8))
      const { player: r, course } = race
      const shelter = r.surface === 'sand' ? r.sandGrip : 0
      const gust = course.gust(r.position, race.time) * (1 - 0.72 * shelter)
      wind.hz.setTargetAtTime(240 + 480 * gust, time, 0.13)
      wind.gain.setTargetAtTime(0.075 + 0.28 * gust, time, 0.14)
    } else if (race.course.beach) {
      // The shore gets louder as the riders come off the hill. Use the
      // same noise source as the dunes so switching courses leaves no loop.
      const surf = (this.wind ??= filteredNoise(this.ac, this.noise, this.bus, 8))
      const { start, end } = race.course.beach
      const at = race.course.local(race.player.position)
      const shore = clamp(1 - Math.max(start - at, at - end) / 50, 0, 1)
      const swell = 0.5 + 0.5 * Math.sin(time * 1.44)
      surf.hz.setTargetAtTime(515 + 315 * swell, time, 0.18)
      surf.gain.setTargetAtTime(shore * (0.105 + 0.071 * swell), time, 0.14)
    } else if (this.wind && this.wind.gain.value > 0.0001) this.wind.gain.setTargetAtTime(0, time, 0.09)
    while (this.wheels.length < race.riders.length) {
      this.wheels.push(filteredNoise(this.ac, this.noise, this.bus, this.wheels.length))
    }
    // The fixed grandstand mix only fits the small circuits. In Chicago
    // listen from the bike, including across alley cuts and below street level.
    const listener = race.course.alley ? race.course.frame(race.player.position, race.player.side) : undefined
    // Soften the steady street rumble without burying the skid cue.
    const roll = listener ? 0.5 : 1
    for (const [i, w] of this.wheels.entries()) {
      const r = race.riders[i]
      if (!r || r.finish || r.carry || r.jump || r.crash || r.speed < 0.5) {
        if (w.gain.value > 0.0001) w.gain.setTargetAtTime(0, time, 0.033)
        continue
      }
      const { x, y, z } = listener && r === race.player ? listener : race.course.frame(r.position, r.side)
      const speed = clamp(r.speed / 16, 0, 1.35)
      let near = 0.82 + z * 0.006
      let pan = x / 81
      if (listener) {
        const dx = x - listener.x
        const distance = Math.hypot(dx, y - listener.y, z - listener.z)
        near = Math.max(0, 1 - distance / 26) ** 2
        pan = clamp(dx / 14, -0.8, 0.8)
      }
      const skid = r.scrub
      // Snow muffles the rasp as the tyre finds the white line.
      const base =
        r.surface === 'ice'
          ? treadHz.ice - (treadHz.ice - treadHz.snow) * race.course.snowGrip(r.position, r.side)
          : treadHz[r.surface]
      const asphalt = race.course.asphalt(r.position, r.side)
      const hz = base * roll * (1 - 0.33 * asphalt) * (0.53 + speed * 0.47) + 1080 * skid
      w.hz.setTargetAtTime(listener ? hz : hz * near, time, skid ? 0.022 : 0.092)
      const beach = race.course.beach && r.surface === 'sand'
      const churn = beach
        ? 1.86 - r.sandGrip * sandMomentum(r)
        : race.course.inBog(r.position)
          ? 1 + 0.72 * (1 - r.balance)
          : 1
      w.gain.setTargetAtTime(
        (churn * roll * (1 - 0.46 * asphalt) + 1.8 * skid) * (i ? 0.078 : 0.121) * speed * near,
        time,
        skid ? 0.018 : 0.065,
      )
      w.pan.setTargetAtTime(pan, time, 0.078)
    }
  }
}
