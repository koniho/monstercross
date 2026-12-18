import type { Session } from '../game/session.ts'
import { clamp } from '../game/math.ts'
import { dark, gold, paper, pink, teal } from '../palette.ts'
import { steeringProjection } from './camera.ts'
import './touch.css'

type Control = 'stick' | 'hop' | 'carry' | 'brake'
type Finger = { id: number; x: number; y: number; travel: number; lastX: number; lastY: number }

// Capture each finger on first contact. A long drag can leave the artwork
// without releasing the pedal or brushing another control.
export class TouchPad {
  private root = document.createElement('div')
  private fingers = new Map<Control, Finger>()
  private game: Session
  private lens = steeringProjection({ height: 1 })
  private retry?: number
  private pointing = false
  private brake = this.button('brake', 'Brake. Hold to slow down.')
  private stick = this.button('stick', 'Push up to pedal. Drag sideways to turn. Center to coast.')
  private carry = this.button('carry', 'Carry. Hold to run, release to remount.')
  private hop = this.button('hop', 'Hop + Run. Tap to hop, hold to sprint, swipe up to boost.')
  private knob = document.createElement('span')
  private rack = document.createElement('span')

  constructor(game: Session) {
    this.game = game
    const root = this.root
    root.className = 'touch-pad'
    for (const [key, color] of Object.entries({ ink: dark, paper, gold, pink, teal }))
      document.body.style.setProperty('--' + key, color)
    root.hidden = true
    this.knob.className = 'knob'
    this.knob.textContent = 'Pedal'
    const gauge = document.createElement('span')
    gauge.className = 'steering'
    this.stick.append(gauge, this.knob)
    this.brake.textContent = 'Brake'
    this.carry.textContent = 'Carry'
    this.rack.className = 'rack'
    this.hop.append('Hop + Run', this.rack)
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(this.carry, this.hop, this.brake)
    root.append(this.stick, actions)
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
        if (this.pointing) touch.point(0, 0, this.lens)
        else touch.drag(0, 0)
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
        const dy = this.pointing ? y : touch.pedaling ? Math.max(-1, y) : 0
        if (this.pointing) touch.point(x, y, this.lens)
        const scale = f.travel / Math.max(1, Math.hypot(dx, dy))
        const angle = this.pointing
          ? Math.hypot(x, y) > 0.2
            ? (Math.atan2(x, -y) * 180) / Math.PI
            : 0
          : touch.steer * 62
        b.style.setProperty('--angle', angle + 'deg')
        b.style.setProperty('--x', dx * scale + 'px')
        b.style.setProperty('--y', dy * scale + 'px')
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
      b.classList.remove('held', 'swiped')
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
    for (const b of [this.stick, this.carry, this.hop, this.brake]) b.classList.remove('held', 'swiped')
  }

  update(lens: ReturnType<typeof steeringProjection>) {
    const g = this.game
    if (
      this.lens.vertical !== lens.vertical ||
      this.lens.across !== lens.across ||
      this.lens.bearing !== lens.bearing
    ) {
      this.lens = lens
      const f = this.fingers.get('stick')
      if (f && this.pointing) g.input.touch.point((f.lastX - f.x) / f.travel, (f.lastY - f.y) / f.travel, lens)
    }
    const pointing = g.profile.steering === 'screen'
    if (pointing !== this.pointing) {
      this.clear()
      this.pointing = pointing
      this.root.classList.toggle('pointing', pointing)
      this.stick.setAttribute(
        'aria-label',
        pointing
          ? 'Pedal. Drag in the direction you want to ride.'
          : 'Push up to pedal. Drag sideways to turn. Center to coast.',
      )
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
    const touch = g.input.touch
    const action = !pointing && touch.driving && !touch.pedaling ? 'Coast' : 'Pedal'
    if (this.knob.textContent !== action) {
      this.knob.textContent = action
      this.stick.classList.toggle('coasting', action === 'Coast')
    }
    const p = g.race.player
    const label = 'Boost ×' + p.cans
    if (this.rack.textContent !== label) {
      this.rack.textContent = label
      this.hop.setAttribute(
        'aria-label',
        p.cans
          ? 'Hop + Run. Tap to hop, hold to sprint, swipe up to boost. ' + p.cans + ' left.'
          : 'Hop + Run. Tap to hop, hold to sprint. No boosts left.',
      )
    }
    this.rack.classList.toggle('empty', !p.cans)
    this.hop.classList.toggle('sprinting', p.sprint)
  }
}
