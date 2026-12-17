import type { Session } from '../game/session.ts'
import { clamp } from '../game/math.ts'
import { dark, gold, paper, pink, teal } from '../palette.ts'
import { raceLens } from './camera.ts'
import './touch.css'

type Control = 'stick' | 'hop' | 'carry' | 'brake'
type Finger = { id: number; x: number; y: number; travel: number; lastX: number; lastY: number }

// Capture each finger on first contact. A long drag can leave the artwork
// without releasing the pedal or brushing another control.
export class TouchPad {
  private root = document.createElement('div')
  private fingers = new Map<Control, Finger>()
  private game: Session
  private lens = raceLens({ height: 1 })
  private retry?: number
  private pointing = false
  private brake = this.button('brake', 'Brake. Hold to slow down, release to pedal again.')
  private stick = this.button('stick', 'Pedal. Drag sideways to steer. Pull down to brake.')
  private carry = this.button('carry', 'Carry. Hold to run, release to remount.')
  private hop = this.button('hop', 'Hop. Tap to hop, hold to sprint, swipe up to boost.')
  private rack = document.createElement('span')

  constructor(game: Session) {
    this.game = game
    const root = this.root
    root.className = 'touch-pad'
    for (const [key, color] of Object.entries({ ink: dark, paper, gold, pink, teal }))
      root.style.setProperty('--' + key, color)
    root.hidden = true
    const knob = document.createElement('span')
    knob.className = 'knob'
    knob.textContent = 'Pedal'
    const brake = document.createElement('span')
    brake.className = 'brake'
    brake.textContent = 'Brake'
    const gauge = document.createElement('span')
    gauge.className = 'steering'
    this.stick.append(brake, gauge, knob)
    this.brake.textContent = 'Brake'
    this.carry.textContent = 'Carry'
    this.rack.className = 'rack'
    this.hop.append('Hop', this.rack)
    root.append(this.stick, this.carry, this.hop)
    root.addEventListener('contextmenu', (e) => e.preventDefault())
    document.body.append(root)
    window.addEventListener('blur', () => this.clear())
    window.addEventListener('resize', () => this.clear())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clear()
    })
  }

  private button(key: Control, label: string) {
    const b = document.createElement('button')
    b.type = 'button'
    b.tabIndex = -1
    b.dataset.control = key
    b.setAttribute('aria-label', label)
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.fingers.has(key)) return
      e.preventDefault()
      const game = this.game
      game.input.unlock()
      game.input.enableTouch()
      b.setPointerCapture(e.pointerId)
      const box = b.getBoundingClientRect()
      const travel = key === 'stick' ? box.width * 0.31 : clamp(box.height * 0.49, 32, 43)
      this.fingers.set(key, {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        travel,
      })
      b.classList.add('held')
      const touch = game.input.touch
      if (key === 'stick') {
        b.style.removeProperty('--angle')
        b.style.removeProperty('--x')
        b.style.removeProperty('--y')
        touch.drag(0, 0)
      }
      if (key === 'brake') touch.brakeHeld = true
      if (key === 'carry') touch.carry = true
      if (key === 'hop') touch.pressHop(!game.race.player.launched)
    })
    const move = (e: PointerEvent) => {
      const f = this.fingers.get(key)
      if (f?.id !== e.pointerId) return
      const x = (e.clientX - f.x) / f.travel
      const y = (e.clientY - f.y) / f.travel
      const touch = this.game.input.touch
      if (key === 'stick') {
        f.lastX = e.clientX
        f.lastY = e.clientY
        const dx = this.pointing ? x : touch.drag(x, y)
        const dy = this.pointing ? y : clamp(y, -1, 1)
        if (this.pointing) touch.point(x, y, this.lens.sin, this.lens.bearing)
        const scale = f.travel / Math.max(1, Math.hypot(dx, dy))
        const angle = this.pointing
          ? Math.hypot(x, y) > 0.2
            ? (Math.atan2(x, -y) * 180) / Math.PI
            : 0
          : touch.steer * 62
        b.style.setProperty('--angle', angle + 'deg')
        b.style.setProperty('--x', dx * scale + 'px')
        b.style.setProperty('--y', dy * scale + 'px')
        b.classList.toggle('braking', !!touch.brake)
      }
      if (key === 'hop' && y <= -1 && -y > 0.9 * Math.abs(x)) {
        touch.swipeUp()
        b.classList.add('swiped')
      }
    }
    b.addEventListener('pointermove', move)
    const lift = (e: PointerEvent) => {
      if (this.fingers.get(key)?.id !== e.pointerId) return
      // A quick flick may deliver only the release coordinate.
      const canceled = e.type !== 'pointerup'
      if (key === 'hop' && !canceled) move(e)
      this.fingers.delete(key)
      b.classList.remove('held', 'swiped', 'braking')
      const touch = this.game.input.touch
      if (key === 'stick') touch.coast()
      if (key === 'brake') touch.brakeHeld = false
      if (key === 'carry') touch.carry = false
      if (key === 'hop') touch.releaseHop(canceled)
    }
    b.addEventListener('pointerup', lift)
    b.addEventListener('pointercancel', lift)
    b.addEventListener('lostpointercapture', lift)
    return b
  }

  private clear() {
    this.game.input.touch.clear()
    this.fingers.clear()
    for (const b of [this.stick, this.carry, this.hop, this.brake]) b.classList.remove('held', 'swiped', 'braking')
  }

  update(lens: ReturnType<typeof raceLens>) {
    const g = this.game
    if (this.lens.sin !== lens.sin || this.lens.bearing !== lens.bearing) {
      this.lens = lens
      const f = this.fingers.get('stick')
      if (f && this.pointing)
        g.input.touch.point((f.lastX - f.x) / f.travel, (f.lastY - f.y) / f.travel, lens.sin, lens.bearing)
    }
    const pointing = g.race.training?.steering === 'screen'
    if (pointing !== this.pointing) {
      this.pointing = pointing
      this.root.classList.toggle('pointing', pointing)
      if (pointing) this.root.append(this.brake)
      else {
        this.fingers.delete('brake')
        this.brake.classList.remove('held')
        this.brake.remove()
      }
      this.stick.setAttribute(
        'aria-label',
        pointing
          ? 'Pedal. Drag in the direction you want to ride.'
          : 'Pedal. Drag sideways to steer. Pull down to brake.',
      )
      // Changing mode while holding the stick starts from the current
      // contact, just as a fresh press would. Don't stop pedaling in sand.
      const finger = this.fingers.get('stick')
      if (finger) {
        finger.x = finger.lastX
        finger.y = finger.lastY
        this.stick.classList.remove('braking')
        for (const key of ['--angle', '--x', '--y']) this.stick.style.removeProperty(key)
      }
    }
    const retry = g.race.training?.retry
    if (retry !== this.retry) {
      if (this.fingers.size) this.clear()
      this.retry = retry
    }
    const show = g.input.usingTouch && g.screen === 'race' && !g.race.player.finish
    if (this.root.hidden === show) {
      this.root.hidden = !show
      if (!show) this.clear()
    }
    if (!show) return
    const p = g.race.player
    const label = 'Boost ×' + p.cans
    if (this.rack.textContent !== label) {
      this.rack.textContent = label
      this.hop.setAttribute(
        'aria-label',
        p.cans
          ? 'Hop. Tap to hop, hold to sprint, swipe up to boost. ' + p.cans + ' left.'
          : 'Hop. Tap to hop, hold to sprint. No boosts left.',
      )
    }
    this.rack.classList.toggle('empty', !p.cans)
    this.hop.classList.toggle('sprinting', p.sprint)
  }
}
