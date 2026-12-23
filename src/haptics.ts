import type { Surface } from './game/course.ts'
import type { Race } from './game/race.ts'
import type { Cue, Rider } from './game/rider.ts'

// Controller motors take tens of milliseconds to spin up, so their pulses
// run longer than a phone's. The heavy motor thuds and the light one buzzes.
export type Rumble = [ms: number, heavy: number, light: number]
export type Motors = Pick<GamepadHapticActuator, 'playEffect' | 'reset'>

// Milliseconds at the contact patch, metres between pulses, controller pulse.
// Smooth dirt and ice leave room for the next impact. Grass and snow only
// tick on entry.
const textures: Partial<Record<Surface, [number, number, Rumble]>> = {
  grass: [8, Infinity, [50, 0, 0.2]],
  snow: [10, Infinity, [60, 0, 0.22]],
  cobbles: [10, 4.2, [50, 0.08, 0.42]],
  wood: [9, 7, [45, 0.05, 0.3]],
  sand: [13, 3.3, [70, 0.16, 0.14]],
  mud: [17, 3.9, [80, 0.26, 0.18]],
  water: [11, 6.5, [70, 0.12, 0.28]],
}

type Pulse = { rank: number; pattern: VibratePattern; rumble: Rumble; hold: number }

export class Haptics {
  private motors?: Motors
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
  private offer(rank: number, pattern: VibratePattern, rumble: Rumble, hold = 0.075) {
    if (!this.pending || rank > this.pending.rank) this.pending = { rank, pattern, rumble, hold }
  }

  private cue({ kind, rider, value }: Cue, player: Rider) {
    if (rider) return
    switch (kind) {
      case 'early':
        return this.offer(5, 32, [180, 0.6, 0.5], 0.2)
      case 'crash':
        if (player.overBars || player.sandFallTime) return this.offer(5, 32, [280, 0.9, 0.5], 0.2)
        return this.offer(5, [62, 42, 29], [420, 1, 0.7], 0.32)
      case 'plank':
        return this.offer(4, 42, [140, 0.8, 0.45])
      case 'rail':
        return this.offer(4, Math.round(15 + 24 * value), [90, 0.2 + 0.5 * value, 0.4])
      case 'check':
        return this.offer(4, 32, [130, 0.6, 0.4])
      case 'bump':
        return this.offer(4, value > 6 ? 30 : 17, value > 6 ? [110, 0.55, 0.35] : [70, 0.3, 0.3])
      case 'land':
        return this.offer(3, value ? 38 : 23, value ? [150, 0.75, 0.4] : [90, 0.4, 0.3])
      case 'carry':
        return this.offer(3, [14, 54, 25], [100, 0.15, 0.45], 0.12)
      case 'mount':
        return this.offer(3, value ? [26, 40, 12] : 18, value ? [130, 0.4, 0.4] : [80, 0.2, 0.35], 0.12)
      case 'tread':
        return this.offer(2, 6, [40, 0, 0.28], 0.1)
      case 'step':
        return this.offer(2, 9, [45, 0.1, 0.3])
      case 'bog':
      case 'splash':
        if (!player.jump) this.offer(2, [17, 33, 9], [180, 0.45, 0.35], 0.16)
    }
  }

  private roll({ player: p, course }: Race) {
    if (p.jump || p.crash || p.onFoot || p.carry || p.speed < 2) {
      this.surface = undefined
      return
    }
    const changed = this.surface !== p.surface
    this.surface = p.surface
    const texture = textures[p.surface]
    if (!texture || this.pending) return
    const [pulse, spacing, [ms, heavy, light]] = texture
    // The same lines that give the wheels more grip also feel smoother.
    const firm =
      p.surface === 'cobbles' && course.vegas
        ? course.asphalt(p.position, p.side)
        : p.surface === 'mud'
          ? p.balance
          : p.surface === 'sand'
            ? p.sandGrip
            : 0
    if (!changed && p.position - this.last < spacing * (1 + firm)) return
    this.last = p.position
    const soft = 1 - 0.45 * firm
    this.offer(1, Math.round(pulse * soft), [ms, heavy * soft, light * soft], 0.24)
  }

  // Pass a controller's motors while the player is using it. Otherwise the
  // pulses go to the phone, which stays silent before the first touch.
  update(race: Race, enabled: boolean, motors?: Motors) {
    if (!motors !== !this.motors) this.stop()
    this.motors = motors
    if (!motors && !this.send) return
    const blocked = !motors && globalThis.navigator?.userActivation?.hasBeenActive === false
    // A false start stumbles before the whistle.
    const live = race.phase === 'running' || race.phase === 'ready'
    if (!enabled || !live || blocked) return this.stop()
    for (const cue of race.events) this.cue(cue, race.player)
    const now = race.time
    if (now >= this.until) this.rank = 0
    this.roll(race)
    const pulse = this.pending
    this.pending = undefined
    if (!pulse || pulse.rank <= this.rank) return
    this.rank = pulse.rank
    // A new effect replaces the last one, so let a thud finish before the
    // ground starts ticking again.
    this.until = now + (motors ? Math.max(pulse.hold, pulse.rumble[0] / 1000) : pulse.hold)
    if (motors) this.rumble(motors, pulse.rumble)
    else this.vibrate(pulse.pattern)
  }

  stop() {
    if (this.rank && this.motors) void this.motors.reset().catch(() => {})
    else if (this.rank) this.vibrate(0)
    this.pending = this.surface = undefined
    this.rank = this.until = 0
  }

  // Unplugging the controller mid-effect only costs the pulse.
  rumble(motors: Motors, [duration, strongMagnitude, weakMagnitude]: Rumble) {
    void motors.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude }).catch(() => {})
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
