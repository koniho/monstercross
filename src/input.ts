import { tr } from './i18n/index.ts'
import { keyName, learnKey } from './keyboard.ts'
import { upcomingGap } from './game/barriers.ts'
import type { Race } from './game/race.ts'
import { bindingKeys, padBindingKeys, type Binding, type Bindings, type Profile } from './game/profile.ts'
import { clamp } from './game/math.ts'
import { hopCue, type Controls } from './game/rider.ts'
import { tapLimit, TouchControls } from './touch.ts'

type Control = Binding | 'action' | 'jump'
const holdMs = 180
// Give the key an ordinary down-up stroke of visual lead at the planks.
// This is only for the cue. There is no timer on the jump.
export const keyTapLead = 0.075
// Let the two fingers land a few frames apart without starting a dismount.
// J has no such delay. Releasing a tap commits the jump immediately.
const chordMs = 50
type KeyPress = { at: number; age: number }
type Press = KeyPress & { released: boolean; kind: 'tap' | 'hold' | 'chord' }
type CarryPress = KeyPress & { kind: 'pending' | 'carry' | 'chord' }

function elapsed(key: KeyPress, dt: number, frameMs?: number) {
  const age = frameMs === undefined ? key.age : frameMs - key.at
  key.age += dt * 1000
  return age
}

export const fixed: Record<string, Binding | 'jump'> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'pedal',
  ArrowDown: 'brake',
  Space: 'jump',
}
const shortcuts = [
  'Enter',
  'Escape',
  'KeyP',
  'KeyH',
  'KeyI',
  'KeyT',
  'KeyF',
  'KeyR',
  'KeyM',
  'KeyV',
  'KeyL',
  'KeyK',
  'KeyJ',
  'Backquote',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'F2',
  'F3',
  'F4',
  'F6',
  'F7',
]
export const padName = (code: string) => code.replace('Pad', '')
export const boostChord = (keys: Bindings) => keyName(keys.sprint) + '+' + keyName(keys.carry)

const touchNames = {
  pedal: 'Pedal',
  brake: 'Brake',
  left: 'Left',
  right: 'Right',
  sprint: 'Hop',
  jump: 'Hop',
  carry: 'Carry',
  boost: 'Swipe ↑',
}

export class Input {
  readonly touch = new TouchControls()
  // A controller's stick can point where to ride, like the thumb on a phone.
  private stick = new TouchControls()
  private stickWait = false
  lens = { vertical: 1, across: 0, bearing: 0 }
  private held = new Set<string>()
  private pad = new Set<string>()
  private padConsumed = false
  private waitForRelease = new Set<string>()
  private axis = 0
  private actuator?: GamepadHapticActuator
  private down = new Set<Control>()
  private up = new Set<Control>()
  private press?: Press
  private carryPress?: CarryPress
  private spaceHop = false
  private heldTime = 0
  private hopOnRelease = false
  private ignoreUntilRelease = false
  private lastDevice: 'pad' | 'keys' | 'touch' = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keys'
  private beforePad: 'touch' | 'keys' = this.lastDevice === 'touch' ? 'touch' : 'keys'
  blocked = false
  remapping = false
  tabSelects = false
  menuKeys?: Readonly<Record<string, Binding>>
  racing = false
  private readonly profile: Pick<Profile, 'bindings' | 'padBindings' | 'stickAim'>
  get bindings() {
    return this.profile.bindings
  }
  command: (key: string, binding?: Binding) => void = () => {}
  unlock: () => void = () => {}

  constructor(profile: Pick<Profile, 'bindings' | 'padBindings' | 'stickAim'>) {
    this.profile = profile
    window.addEventListener('keydown', (e) => {
      if (this.blocked || e.metaKey || e.ctrlKey || e.altKey) return
      learnKey(e)
      if (!this.remapping && (e.code === 'KeyC' || (e.code === 'Space' && !this.racing))) return
      if (this.racing && (e.code === 'KeyL' || e.code === 'KeyR')) return
      if (!e.repeat) this.unlock()
      const binding = this.getBinding(e.code)
      if (!this.remapping && !binding && !shortcuts.includes(e.code) && !(e.code === 'Tab' && this.tabSelects)) return
      e.preventDefault()
      if (e.repeat || this.held.has(e.code)) return
      this.lastDevice = 'keys'
      if (this.remapping) {
        this.command(e.code)
        return
      }
      this.held.add(e.code)
      if (binding) this.down.add(binding)
      // Space is a one-shot hop, independent of the sprint key's tap/hold and boost chord.
      if (binding === 'jump') {
        this.spaceHop = true
        return
      }
      if (binding === 'sprint') {
        // Don't drop a completed tap if another arrives between simulation ticks.
        if (this.press?.released && this.press.kind === 'tap') this.down.add('jump')
        this.press = { at: e.timeStamp, age: 0, released: false, kind: 'tap' }
      }
      if (e.code === this.bindings.carry) this.carryPress = { at: e.timeStamp, age: 0, kind: 'pending' }
      if (this.racing && (binding === 'sprint' || e.code === this.bindings.carry)) {
        const j = this.press,
          k = this.carryPress
        if (j && !j.released && k) {
          if (j.kind !== 'chord' && k.kind !== 'chord') this.down.add('boost')
          // Keep an established stance. Suppress new single-key actions while both keys are down.
          if (j.kind === 'tap') j.kind = e.timeStamp - j.at >= holdMs ? 'hold' : 'chord'
          if (k.kind === 'pending') k.kind = e.timeStamp - k.at >= chordMs ? 'carry' : 'chord'
          if (k.kind === 'chord') this.down.delete('carry')
        }
      }
      this.command(e.code, binding)
    })
    window.addEventListener('keyup', (e) => {
      if (!this.held.delete(e.code)) return
      const action = this.getBinding(e.code)
      if (action === 'sprint' && this.press) {
        this.press.released = true
        if (this.press.kind === 'tap' && e.timeStamp - this.press.at >= holdMs) this.press.kind = 'hold'
      }
      if (e.code === this.bindings.carry) {
        if (this.carryPress?.kind === 'pending') this.down.add('carry')
        this.carryPress = undefined
      }
      if (action) this.up.add(action)
    })
  }
  label(k: Binding | 'jump') {
    if (this.usingPad) return k === 'left' || k === 'right' ? 'LS' : padName(this.profile.padBindings[k])
    if (this.usingTouch) return tr(touchNames[k])
    if (k === 'boost') return boostChord(this.bindings)
    if (k === 'jump' && this.useSpace) return 'Space'
    return keyName(this.bindings[k === 'jump' ? 'sprint' : k])
  }
  // Follow the last hop key. A held sprint key can't also be tapped.
  private get useSpace() {
    return this.spaceHop || this.press?.kind === 'hold'
  }
  get hopLead() {
    return this.usingTouch || this.usingPad || this.useSpace ? 0 : keyTapLead
  }
  get usingPad() {
    return this.lastDevice === 'pad'
  }
  // The stick both steers and pedals, so prompts describe it like the phone's.
  get pointing() {
    return this.usingPad && this.profile.stickAim
  }
  // Firefox and iOS list controllers without any motors.
  get motors() {
    return this.usingPad ? this.actuator : undefined
  }
  get usingTouch() {
    return this.lastDevice === 'touch'
  }
  enableTouch() {
    this.lastDevice = 'touch'
  }
  get hopPending() {
    return this.press?.kind === 'tap'
  }
  get actionHeld() {
    return this.pad.has(this.profile.padBindings.sprint)
  }
  private getBinding(code: string) {
    return (
      fixed[code] ??
      this.menuKeys?.[code] ??
      bindingKeys.find((k) => this.bindings[k] === code) ??
      (code === 'ShiftRight' && this.bindings.boost === 'ShiftLeft' ? 'boost' : undefined)
    )
  }
  private pressed(binding: Binding) {
    // The sprint button also taps to hop. read() times it through actionHeld.
    const button = binding === 'sprint' ? undefined : this.padButton(binding)
    if (button && this.pad.has(button) && !this.waitForRelease.has(button)) return true
    if (binding === 'pedal' && this.pad.has('PadUp') && !this.waitForRelease.has('PadUp')) return true
    for (const key of this.held) if (this.getBinding(key) === binding) return true
    return false
  }

  private padButton(binding: Binding) {
    if (binding === 'left') return 'ArrowLeft'
    if (binding === 'right') return 'ArrowRight'
    return this.profile.padBindings[binding]
  }
  private padControl(button: string): Control | undefined {
    if (button === 'ArrowLeft') return 'left'
    if (button === 'ArrowRight') return 'right'
    const binding = padBindingKeys.find((k) => this.profile.padBindings[k] === button)
    return binding === 'sprint' ? 'action' : binding
  }

  private pointStick(aiming: boolean, x: number, y: number) {
    const reach = Math.hypot(x, y)
    if (reach < 0.2) this.stickWait = false
    if (aiming && !this.stickWait && reach > (this.stick.driving ? 0.2 : 0.28)) this.stick.point(x, y, this.lens)
    else this.stick.coast()
  }

  pollPad() {
    const pad = navigator.getGamepads?.().find((g) => g && g.connected)
    this.padConsumed = false
    const previous = this.pad
    this.pad = new Set()
    this.axis = 0
    // TypeScript's DOM types don't list effects yet. Older browsers omit it.
    const actuator = pad?.vibrationActuator as (GamepadHapticActuator & { effects?: string[] }) | null | undefined
    this.actuator = actuator?.playEffect && actuator.effects?.includes('dual-rumble') !== false ? actuator : undefined
    if (!pad) {
      this.stick.coast()
      this.waitForRelease.clear()
      if (previous.has(this.profile.padBindings.sprint)) this.up.add('action')
      if (this.usingPad) this.lastDevice = this.beforePad
      return
    }
    const active = (i: number) => pad.buttons[i]?.pressed || pad.buttons[i]?.value > 0.25
    const x = pad.axes[0] ?? 0,
      y = pad.axes[1] ?? 0
    const aiming = this.profile.stickAim && this.racing
    this.pointStick(aiming, x, y)
    if (!aiming) this.axis = Math.sign(x) * clamp((Math.abs(x) - 0.15) / 0.85, 0, 1)
    // Follow the physical button. The race control comes from the rider's
    // bindings, while menus always see the same command and direction.
    const button = (name: string, pressed: boolean, menu?: Binding, key = name) => {
      const control = this.padControl(name)
      if (!pressed) {
        this.waitForRelease.delete(name)
        if (control && previous.has(name)) this.up.add(control)
        return
      }
      this.pad.add(name)
      // A screen change consumes all commands from this sample. Record
      // held buttons so A + Y can't also start a race from the new shop.
      if (previous.has(name) || this.padConsumed) return
      if (this.lastDevice !== 'pad') this.beforePad = this.lastDevice
      this.lastDevice = 'pad'
      this.unlock()
      if (control) this.down.add(control)
      this.command(key, menu)
    }
    button('PadA', active(0))
    button('PadX', active(2))
    button('PadB', active(1))
    if (!this.racing || this.padControl('PadLB')) button('PadLB', active(4))
    button('PadRB', active(5))
    button('PadRT', active(7), 'pedal')
    button('PadLT', active(6), 'brake')
    button('Escape', active(9))
    button('KeyH', active(8))
    button('PadRS', active(11))
    button('ArrowLeft', active(14), 'left')
    button('ArrowRight', active(15), 'right')
    button('ArrowUp', active(12) || y < -0.69)
    // The D-pad also pedals, like the up arrow. A stick that only steers
    // doesn't, because a hard diagonal would pedal by accident.
    if (active(12)) this.pad.add('PadUp')
    else this.waitForRelease.delete('PadUp')
    button('ArrowDown', active(13) || y > 0.69)
    button('PadLeft', x < -0.68)
    button('PadRight', x > 0.68)
    button('PadY', active(3), undefined, this.remapping ? 'PadY' : 'Enter')
  }

  // Wait for a fresh press so menu confirmation cannot trigger a sprint or dismount.
  resetTrainingKeys() {
    this.held.clear()
    this.waitForRelease = new Set(this.pad)
  }
  release() {
    this.waitForRelease.clear()
    this.held.clear()
    this.pad.clear()
    this.consume()
  }
  consume() {
    this.padConsumed = true
    this.touch.clear()
    // A stick still held from a menu must center before it can ride.
    this.stick.coast()
    this.stickWait = true
    this.down.clear()
    this.up.clear()
    // Starting or confirming with a held key must not launch the bike.
    if (!this.racing) {
      this.held.delete('KeyJ')
      this.held.delete('KeyK')
      // The same goes for a menu button that also pedals or carries.
      for (const name of ['PadA', 'PadY']) if (this.pad.has(name)) this.waitForRelease.add(name)
    }
    // Never turn a held boost into a sprint or a dismount after a menu.
    if (this.press?.kind === 'chord') this.held.delete(this.bindings.sprint)
    if (this.carryPress?.kind === 'chord') this.held.delete(this.bindings.carry)
    this.press = undefined
    this.carryPress = undefined
    this.ignoreUntilRelease = this.actionHeld
    this.hopOnRelease = false
    this.heldTime = 0
  }

  read(race: Race, dt: number, frameMs?: number): Controls {
    if (!this.actionHeld || this.up.has('action')) this.ignoreUntilRelease = false
    const press = !this.ignoreUntilRelease && this.down.has('action')
    const held = !this.ignoreUntilRelease && this.actionHeld
    const r = race.player,
      route = race.course
    const boards = upcomingGap(route, r)
    const contextual = !r.launched || boards <= hopCue(r) || r.carry
    if (press) {
      this.heldTime = 0
      this.hopOnRelease = !contextual
    }
    if (held) this.heldTime += dt
    // The whistle and marked planks react on keydown. Elsewhere
    // give a deliberate thumb tap enough time before committing to a sprint.
    const actionSprint = held && this.heldTime >= (this.hopOnRelease ? tapLimit : 0.14)
    const hop = (press && contextual) || (!held && this.up.has('action') && this.hopOnRelease)
    if (!held || actionSprint) this.hopOnRelease = false
    const active = (key: Binding) => this.pressed(key) || this.down.has(key)
    const k = this.carryPress
    if (k?.kind === 'pending') {
      // Never wait through a plank, the foot of a staircase or a sand save.
      if (
        elapsed(k, dt, frameMs) >= chordMs ||
        r.carry ||
        boards <= 1.8 ||
        route.runUpAt(r.position, 3.2) ||
        (route.beach && !active('pedal') && route.surface(r.position, r.side) === 'sand')
      )
        k.kind = 'carry'
    }
    // With J still held against a step, K must lift the bike instead
    // of spending a can on a sprint that cannot move it.
    if (k?.kind === 'chord' && !r.carry && !r.jump && route.stairs(r.position, r.side)) {
      k.kind = 'carry'
      this.down.delete('boost')
    }
    const key = this.press
    // Resume the held half immediately. Sample both releases together so lifting
    // both between ticks can't start a dismount or turn a boost into a hop.
    if (k?.kind === 'chord' && key?.released) k.kind = 'carry'
    if (key?.kind === 'chord' && !key.released && !k) key.kind = 'hold'
    const carry = k ? k.kind === 'carry' : active('carry')
    if (key) {
      const age = elapsed(key, dt, frameMs)
      if (key.kind === 'tap' && (!r.launched || r.crash || r.carry || carry || (!key.released && age >= holdMs)))
        key.kind = 'hold'
      if (key.released) {
        if (key.kind === 'tap') {
          this.spaceHop = false
          this.down.add('jump')
        }
        this.press = undefined
      }
    }
    const sprint = (this.pressed('sprint') && (!this.press || this.press.kind === 'hold')) || actionSprint
    const steering = Number(active('right')) - Number(active('left'))
    const input: Controls = {
      steer: steering || this.axis,
      pedal: active('pedal') || active('sprint') || sprint,
      preload: this.press?.kind === 'tap',
      brake: active('brake'),
      sprint,
      action: hop,
      jump: this.down.has('jump'),
      boost: this.down.has('boost'),
      carry,
    }
    this.down.clear()
    this.up.clear()
    // Rider yaw is relative to the local track tangent. The thumb targets
    // a world heading, including on reversed courses and through bends.
    const heading = route.yaw(r.position) + r.yaw
    if (this.usingTouch) this.touch.apply(input, dt, heading)
    else if (this.stick.driving) this.stick.apply(input, dt, heading)
    return input
  }
}
