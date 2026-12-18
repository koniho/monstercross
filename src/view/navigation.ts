import type { Session } from '../game/session.ts'

// A phone's Back gesture can leave fullscreen before it reaches history.
// Both paths must release the controls, even if rotation already paused us.
export function pauseOnBack(game: Session) {
  function pause() {
    if (!game.input.racing) return
    game.input.release()
    game.act('pause')
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) pause()
  })

  if (!navigator.maxTouchPoints || window.top !== window) return

  // Reserve just one same-URL entry for a ride. Back consumes it. Resume
  // creates a new one, so ordinary Back navigation still works from Pause.
  let armed = Boolean(history.state?.monsterCrossRide)
  function sync() {
    if (game.input.racing && game.input.usingTouch && !armed) {
      try {
        history.pushState({ ...history.state, monsterCrossRide: true }, '')
        armed = true
      } catch {
        // Sandboxed browsers may disallow history changes.
      }
    } else if (armed && !game.input.racing && !game.frozen) {
      armed = false
      if (history.state?.monsterCrossRide) history.back()
    }
  }
  window.addEventListener('popstate', () => {
    const wasArmed = armed
    armed = Boolean(history.state?.monsterCrossRide)
    if (wasArmed && !armed) pause()
  })
  game.onScreenChange = sync
  // Also cover a keyboard or gamepad user switching to the touch pad.
  window.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch' && game.input.racing && !armed) sync()
  })
}
