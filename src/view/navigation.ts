import type { EdgeGestureListener } from '@capacitor/app'
import type { TouchPad } from './touch.ts'
import type { Session } from '../game/session.ts'

// Distances are in CSS pixels (points on iPhone). A short pull or a
// mostly vertical drag is still the player's touch, even on the edge.
export function backSwipe(dx: number, dy: number, width: number) {
  return dx >= Math.max(48, Math.min(76, width * 0.07)) && dx > Math.abs(dy) * 1.5
}

const onTitle = (game: Session) => game.screen === 'title' && game.languageCursor === undefined

export function goBack(game: Session) {
  if (game.input.blocked || onTitle(game) || document.hidden || document.querySelector('dialog[open]')) return
  game.input.release()
  // Reuse Escape, including dismissing confirmations and the mandatory shop.
  game.input.command('Escape')
}

export function iosEdgeGesture(game: Session, pad: TouchPad, cancelEdgeSwipe: () => void): EdgeGestureListener {
  let start: { screen: Session['screen']; y: number } | undefined
  return ({ phase, swipeEdge, progress, touchX, touchY }) => {
    if (swipeEdge !== 'left') return
    const dx = (progress ?? 0) * window.innerWidth
    if (phase === 'start') {
      // Capacitor reports the current point once UIKit recognizes the pan.
      // Subtract its initial travel to test where the thumb actually landed.
      start = undefined
      cancelEdgeSwipe()
      if (touchX == null || touchY == null || pad.ownsStick(touchX - dx, touchY)) return
      start = { screen: game.screen, y: touchY }
    } else if (phase !== 'progress') {
      const origin = start
      start = undefined
      if (phase !== 'commit' || origin?.screen !== game.screen || touchY == null) return
      if (backSwipe(dx, touchY - origin.y, window.innerWidth)) {
        game.input.enableTouch()
        goBack(game)
      }
    }
  }
}

export function pauseOnBack(game: Session) {
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && game.input.racing) goBack(game)
  })

  if (!navigator.maxTouchPoints || window.top !== window) return

  // One same-URL entry lets a browser that owns the screen edge send Back
  // to the game. Leave normal browser navigation available from the title
  // and after Back has paused a race.
  let armed = Boolean(history.state?.monsterCrossRide)
  let returning = false
  function sync() {
    // A visit to the title can be brief (e.g. Dev panel → practice).
    // Finish removing the old entry before arming Back for the new ride.
    if (returning) return
    if (onTitle(game)) {
      if (armed && history.state?.monsterCrossRide) {
        returning = true
        history.back()
      }
      armed = false
    } else if (!armed && game.input.usingTouch && game.screen !== 'pause') {
      try {
        history.pushState({ ...history.state, monsterCrossRide: true }, '')
        armed = true
      } catch {
        // Sandboxed browsers may disallow history changes.
      }
    }
  }
  window.addEventListener('popstate', () => {
    const wasArmed = armed
    armed = Boolean(history.state?.monsterCrossRide)
    if (returning) {
      returning = false
      if (!onTitle(game)) sync()
      return
    }
    if (wasArmed && !armed) {
      goBack(game)
      sync() // A confirmation can close without changing screens.
    }
  })
  game.onScreenChange = sync
  // Also cover a keyboard or gamepad user switching to the touch pad.
  window.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch' && !armed && !onTitle(game)) sync()
  })
}
