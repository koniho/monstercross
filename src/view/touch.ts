import { tr, onLanguageChange } from '../i18n/index.ts'
import type { Session } from '../game/session.ts'
import type { TouchGuide } from '../game/coach.ts'
import { clamp } from '../game/math.ts'
import { aqua, dark, gold, paper, pink, teal } from '../palette.ts'
import { steeringProjection } from './camera.ts'
import { boostIcon } from './art.ts'
import './touch.css'

type Control = 'stick' | 'hop' | 'carry' | 'brake'
type Finger = { id: number; x: number; y: number; travel: number; lastX: number; lastY: number }

const descriptions = {
  hop: 'Tap to hop. Hold to sprint.',
  brake: 'Brake. Hold to slow down.',
  stick: 'Pedal. Drag in the direction you want to ride.',
  carry: 'Carry. Hold to run, release to remount.',
}

function actionLabel(word: string | Text, hint?: string) {
  const label = document.createElement('span')
  label.className = 'action-label'
  label.append(word)
  if (hint) {
    const gesture = document.createElement('small')
    gesture.textContent = hint
    label.append(gesture)
  }
  return label
}

// Capture each finger on first contact. A long drag can leave the artwork
// without releasing the pedal or brushing another control.
export class TouchPad {
  private root = document.createElement('div')
  private fingers = new Map<Control, Finger>()
  private game: Session
  private lens = steeringProjection({ height: 1 })
  private guide?: TouchGuide
  private brake = this.button('brake')
  private stick = this.button('stick')
  private carry = this.button('carry')
  private hop = this.button('hop')
  private hopWord = document.createTextNode('')
  private knob = document.createElement('span')
  private rack = document.createElement('span')
  private cans = document.createElement('span')

  constructor(game: Session) {
    this.game = game
    const root = this.root
    root.className = 'touch-pad'
    for (const [key, color] of Object.entries({ ink: dark, paper, gold, pink, teal, aqua }))
      document.body.style.setProperty('--' + key, color)
    root.hidden = true
    this.knob.className = 'knob'
    const gauge = document.createElement('span')
    gauge.className = 'steering'
    this.stick.append(gauge, this.knob)
    this.rack.className = 'rack'
    this.rack.append(boostIcon, this.cans)
    this.labels()
    onLanguageChange(() => this.labels())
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

  ownsStick(x: number, y: number) {
    if (this.root.hidden) return false
    const box = this.stick.getBoundingClientRect()
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
  }

  private labels() {
    for (const key of ['stick', 'brake', 'carry', 'hop'] as const)
      this[key].setAttribute('aria-label', tr(descriptions[key]))
    this.knob.textContent = tr('Pedal')
    this.brake.replaceChildren(actionLabel(tr('Brake')))
    this.carry.replaceChildren(actionLabel(tr('Carry'), tr('Hold')))
    this.hopWord.data = tr(this.hop.classList.contains('sprinting') ? 'Sprint' : 'Hop')
    this.hop.replaceChildren(actionLabel(this.hopWord, tr('Hold to sprint')), this.rack)
    this.cans.textContent = '' // rebuild the count announcement on the next ride

    // Cap each word against the space it actually has, including the can
    // rack. Measure the loaded fonts only at startup or on a language change.
    const c = document.createElement('canvas').getContext('2d')!
    const fit = (name: string, text: string, available: number, hint = false) => {
      c.font = hint ? '800 100px "Barlow Condensed"' : '400 100px Bangers'
      const width = c.measureText(tr(text).toUpperCase()).width / 100
      this.root.style.setProperty('--fit-' + name, String(available / width))
    }
    fit('pedal', 'Pedal', 0.417)
    fit('brake', 'Brake', 0.86)
    fit('carry', 'Carry', 0.86)
    fit('hop', 'Hop', 0.59)
    fit('sprint', 'Sprint', 0.59)
    fit('hint', 'Hold to sprint', 0.61, true)
    fit('hold', 'Hold', 0.67, true)
  }

  private button(key: Control) {
    const b = document.createElement('button')
    b.type = 'button'
    b.tabIndex = -1
    b.dataset.control = key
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
        touch.point(0, 0, this.lens)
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
        touch.point(x, y, this.lens)
        const distance = Math.hypot(x, y)
        const scale = f.travel / Math.max(1, distance)
        const angle = distance > 0.2 ? (Math.atan2(x, -y) * 180) / Math.PI : 0
        b.style.setProperty('--angle', angle + 'deg')
        b.style.setProperty('--x', x * scale + 'px')
        b.style.setProperty('--y', y * scale + 'px')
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
      if (f) g.input.touch.point((f.lastX - f.x) / f.travel, (f.lastY - f.y) / f.travel, lens)
    }
    const show = g.input.usingTouch && g.screen === 'race' && !g.race.player.finish
    if (this.root.hidden === show) {
      this.root.hidden = !show
      if (!show) this.clear()
    }
    const guide = show && g.race.training ? g.coachPrompt?.guide : undefined
    if (this.guide !== guide) {
      this.guide = guide
      this.root.classList.toggle('coaching', !!guide)
      this.stick.classList.toggle('guided', guide === 'stick' || guide === 'turn')
      this.brake.classList.toggle('guided', guide === 'brake' || guide === 'turn')
      this.hop.classList.toggle('guided', guide === 'hop' || guide === 'boost' || guide === 'sand')
      this.hop.classList.toggle('swipe-guide', guide === 'boost')
      this.carry.classList.toggle('guided', guide === 'carry' || guide === 'release' || guide === 'sand')
      this.carry.classList.toggle('release-guide', guide === 'release')
    }
    if (!show) return
    const p = g.race.player
    const count = '×' + p.cans
    if (this.cans.textContent !== count) {
      this.cans.textContent = count
      const boost = p.cans ? tr('Swipe up to boost. {count} left.', { count: p.cans }) : tr('No boosts left.')
      this.hop.setAttribute('aria-label', tr(descriptions.hop) + ' ' + boost)
    }
    this.rack.classList.toggle('empty', !p.cans)
    if (p.sprint !== this.hop.classList.contains('sprinting')) {
      this.hop.classList.toggle('sprinting', p.sprint)
      this.hopWord.data = tr(p.sprint ? 'Sprint' : 'Hop')
    }
  }
}
