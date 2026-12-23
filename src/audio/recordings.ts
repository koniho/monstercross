// Keep the original recordings inside the game in both editions. The
// browser can decode these data URLs without requesting any audio files.
import { locale } from '../i18n/index.ts'
import theme from './assets/Monstercross.mp3?inline'
import race from './assets/Tire_Treads_and_Teeth.mp3?inline'
import results from './assets/databend-liquid-dnb-jungle-gaming-549761.mp3?inline'
import reunion from './assets/mfcc-ambient-ambient-music-479762.mp3?inline'
import city from './assets/after-hours.mp3?inline'
import rail from './assets/rail.mp3?inline'
import field from './assets/field.mp3?inline'
import banter from './assets/banter.mp3?inline'
import chuckles from './assets/chuckles.mp3?inline'
import gestures from './assets/gestures.mp3?inline'
import chatter from './assets/chatter.mp3?inline'
import heckles from './assets/heckles.mp3?inline'
import clank from './assets/clank.mp3?inline'
import lapBell from './assets/bell-lap.mp3?inline'
import cheer from './assets/cheer.mp3?inline'
import jeer from './assets/jeer.mp3?inline'
import whistle from './assets/whistle.wav?inline'
import foley from './assets/foley.mp3?inline'
import gasp from './assets/gasp.mp3?inline'

const urls = {
  theme,
  race,
  results,
  reunion,
  city,
  rail,
  field,
  cheer,
  jeer,
  heckles,
  banter,
  chuckles,
  gestures,
  chatter,
  clank,
  lapBell,
  whistle,
  gasp,
  foley,
}
export type Recording = keyof typeof urls
export type Recordings = Partial<Record<Recording, AudioBuffer>>

// Trim the silent tails at playback, preserving the originals. The race
// starts just before the first attack and wraps after 40 bars at 150 bpm.
const loops = { theme: [0.054, 68.054], race: [0.054, 64.054], results: [0, 84.15], reunion: [0, 51.71] } as const
export type LoopName = keyof typeof loops | 'rail' | 'field' | 'cheer' | 'jeer' | 'city'
const musical = (name: Recording): name is keyof typeof loops => Object.hasOwn(loops, name)

// Web builds fetch only the selected dub. The portable edition embeds
// these same URLs as data, and Capacitor serves them from the app bundle.
const dubs = import.meta.glob<string>('./assets/*/*.mp3', { query: '?url', import: 'default', eager: true })
const spoken = ['banter', 'heckles', 'gestures', 'chatter'] as const
const pending = new WeakMap<Recordings, AbortController>()

export async function loadRecordings(sounds: Recordings, voicesOnly = false) {
  const language = locale()
  pending.get(sounds)?.abort()
  const request = new AbortController()
  pending.set(sounds, request)
  for (const name of spoken) delete sounds[name]

  if (!window.OfflineAudioContext || !window.AudioContext) return
  let decoder: OfflineAudioContext
  try {
    decoder = new OfflineAudioContext(2, 1, 44100)
  } catch (error) {
    console.warn('Could not load MonsterCross audio', error)
    return
  }
  // Keep the three mono reunion reels at their native sample rate. Expanding
  // 136 seconds of short takes to 44.1 kHz would cost another 10 MiB.
  let voices: OfflineAudioContext
  try {
    voices = new OfflineAudioContext(1, 1, 24000)
  } catch {
    voices = decoder
  }
  await Promise.all(
    (voicesOnly ? spoken : (Object.keys(urls) as Recording[])).map(async (name) => {
      const speech = spoken.some((track) => name === track)
      const url = !speech || language === 'en' ? urls[name] : dubs['./assets/' + language + '/' + name + '.mp3']
      const signal = speech ? request.signal : undefined
      try {
        if (!url) throw new Error('Missing voice reel for ' + language)
        const response = await fetch(url, { signal })
        if (!response.ok) throw new Error(response.statusText)
        const small = name === 'chatter' || name === 'gestures' || name === 'chuckles'
        const buffer = await (small ? voices : decoder).decodeAudioData(await response.arrayBuffer())
        // decodeAudioData doesn't accept an AbortSignal. A slow first
        // decode must never replace a later language selection.
        if (signal?.aborted) return
        if (musical(name)) {
          // Soften the last few milliseconds of the tail at the loop splice.
          const end = Math.round(loops[name][1] * buffer.sampleRate)
          const length = Math.round(0.015 * buffer.sampleRate)
          for (let i = 0; i < buffer.numberOfChannels; i++) {
            const pcm = buffer.getChannelData(i)
            for (let j = 1; j < length; j++) pcm[end - j] *= (j / length) ** 2
          }
        }
        sounds[name] = buffer
      } catch (error) {
        if (!signal?.aborted) console.warn('Could not load MonsterCross audio', name, error)
      }
    }),
  )
}

/** One continuously mixed voice per recording. Stop stores the playhead
 * so a pause and resume need no new downloads or wall-clock timers. */
export class Loop {
  private source?: AudioBufferSourceNode
  private volume?: GainNode
  private started = 0
  private offset = 0
  private target = 0
  private readonly output: AudioNode
  private readonly ac: AudioContext
  private readonly sounds: Recordings
  private readonly pan: number
  readonly name: LoopName

  constructor(ac: AudioContext, sounds: Recordings, name: LoopName, output: AudioNode, pan = 0) {
    this.ac = ac
    this.output = output
    this.name = name
    this.sounds = sounds
    this.pan = pan
  }

  get elapsed() {
    return this.offset + (this.source ? Math.max(0, this.ac.currentTime - this.started) : 0)
  }

  get position() {
    const node = this.source
    if (!node) return this.offset
    const at = this.elapsed
    if (at < node.loopEnd) return at
    return node.loopStart + ((at - node.loopStart) % (node.loopEnd - node.loopStart))
  }

  get playing() {
    return !!this.source
  }

  start(offset = this.offset) {
    if (this.source) return
    const sound = this.sounds[this.name]
    if (!sound) return
    const ac = this.ac
    const node = (this.source = ac.createBufferSource())
    node.buffer = sound
    node.loop = true
    node.loopStart = musical(this.name) ? loops[this.name][0] : 0
    node.loopEnd = musical(this.name) ? Math.min(loops[this.name][1], sound.duration) : sound.duration
    const volume = (this.volume = ac.createGain())
    volume.gain.value = this.target = 0
    node.connect(volume)
    if (this.pan && ac.createStereoPanner) {
      const pan = ac.createStereoPanner()
      pan.pan.value = this.pan
      volume.connect(pan).connect(this.output)
    } else volume.connect(this.output)
    this.offset = offset
    this.started = ac.currentTime
    node.start(this.started, offset)
  }

  level(value: number, smoothing = 0.06) {
    if (!this.volume || Math.abs(this.target - value) < 0.002) return
    this.target = value
    this.volume.gain.setTargetAtTime(value, this.ac.currentTime, smoothing)
  }

  stop(reset = false, fade = 0.06) {
    this.offset = reset ? 0 : this.position
    if (!this.source || !this.volume) return
    const time = this.ac.currentTime
    const gain = this.volume.gain
    gain.cancelScheduledValues(time)
    gain.setTargetAtTime(0, time, fade / 5)
    this.source.stop(time + fade)
    this.source = this.volume = undefined
  }
}
