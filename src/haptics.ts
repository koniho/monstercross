import type { Surface } from './game/course.ts'
import type { Race } from './game/race.ts'
import type { Cue, Rider } from './game/rider.ts'

// Milliseconds at the contact patch, metres between pulses. Smooth dirt
// and ice leave room for the next impact. Grass and snow only tick on entry.
const textures: Partial<Record<Surface, [number, number]>> = {
  grass: [8, Infinity],
  snow: [10, Infinity],
  cobbles: [10, 4.2],
  wood: [9, 7],
  sand: [13, 3.3],
  mud: [17, 3.9],
  water: [11, 6.5],
}

type Pulse = { rank: number; pattern: VibratePattern; hold: number }

export class TouchHaptics {
  private send?: (pattern: VibratePattern) => boolean
  private pending?: Pulse
  private rank = 0
  private until = 0
  private surface?: Surface
  private last = 0

  constructor(send = globalThis.navigator?.vibrate?.bind(navigator)) {
    this.send = send
  }

  get available() {
    return !!this.send
  }

  // Physics can emit several cues in one frame. A plank and the resulting
  // crash should feel like one hit. Release short impacts promptly so a
  // bump on the way down doesn't swallow the landing.
  private offer(rank: number, pattern: VibratePattern, hold = 0.075) {
    if (!this.pending || rank > this.pending.rank) this.pending = { rank, pattern, hold }
  }

  private cue({ kind, rider, value }: Cue, player: Rider) {
    if (rider) return
    switch (kind) {
      case 'crash':
        if (player.stairFallTime || player.sandFallTime) return this.offer(5, 32, 0.2)
        return this.offer(5, [62, 42, 29], 0.32)
      case 'plank':
        return this.offer(4, 42)
      case 'rail':
        return this.offer(4, Math.round(15 + 24 * value))
      case 'check':
        return this.offer(4, 32)
      case 'bump':
        return this.offer(4, value > 6 ? 30 : 17)
      case 'land':
        return this.offer(3, value ? 38 : 23)
      case 'carry':
        return this.offer(3, [14, 54, 25], 0.12)
      case 'mount':
        return this.offer(3, value ? [26, 40, 12] : 18, 0.12)
      case 'tread':
        return this.offer(2, 6, 0.1)
      case 'step':
        return this.offer(2, 9)
      case 'bog':
      case 'splash':
        if (!player.jump) this.offer(2, [17, 33, 9], 0.16)
    }
  }

  private roll({ player: p, course, weather }: Race) {
    if (p.jump || p.crash || p.onFoot || p.carry || p.speed < 2) {
      this.surface = undefined
      return
    }
    const changed = this.surface !== p.surface
    this.surface = p.surface
    const texture = textures[p.surface]
    if (!texture || this.pending) return
    const [pulse, spacing] = texture
    // The same lines that give the wheels more grip also feel smoother.
    const firm =
      p.surface === 'cobbles' && course.vegas
        ? course.asphalt(p.position, p.side)
        : p.surface === 'mud'
          ? p.balance
          : p.surface === 'sand' && (course.beach || weather === 'Wind')
            ? course.sandShelter(p.position, p.side)
            : 0
    if (!changed && p.position - this.last < spacing * (1 + firm)) return
    this.last = p.position
    this.offer(1, Math.round(pulse * (1 - 0.45 * firm)), 0.24)
  }

  update(race: Race, enabled: boolean) {
    if (!this.send) return
    if (!enabled || race.phase !== 'running' || globalThis.navigator?.userActivation?.hasBeenActive === false)
      return this.stop()
    for (const cue of race.events) this.cue(cue, race.player)
    const now = race.time
    if (now >= this.until) this.rank = 0
    this.roll(race)
    const pulse = this.pending
    this.pending = undefined
    if (!pulse || pulse.rank <= this.rank) return
    this.rank = pulse.rank
    this.until = now + pulse.hold
    this.vibrate(pulse.pattern)
  }

  stop() {
    if (this.rank) this.vibrate(0)
    this.pending = this.surface = undefined
    this.rank = this.until = 0
  }

  private vibrate(pattern: VibratePattern) {
    try {
      this.send?.(pattern)
    } catch {
      // A browser policy may deny vibration despite exposing the method.
      this.send = undefined
    }
  }
}
