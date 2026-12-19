import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { Mixer } from './audio/mixer.ts'
import type { Session } from './game/session.ts'
import { goBack, iosEdgeGesture } from './view/navigation.ts'
import type { TouchPad } from './view/touch.ts'

export async function connectPhone(game: Session, pad: TouchPad, cancelEdgeSwipe: () => void, audio: Mixer) {
  await App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      audio.unlock()
      return
    }
    cancelEdgeSwipe()
    game.input.release()
    if (game.input.racing) game.act('pause')
    audio.suspend()
  })
  if (Capacitor.getPlatform() === 'android') {
    await App.addListener('backButton', () => {
      cancelEdgeSwipe()
      if (game.screen === 'title') void App.minimizeApp()
      else goBack(game)
    })
  } else {
    // Attach after the iPhone WebView has a window. The canvas handles
    // any drags that UIKit passes through without recognizing an edge pan.
    await App.addListener('edgeGesture', iosEdgeGesture(game, pad, cancelEdgeSwipe))
    await App.toggleEdgeGestureHandler({ enabled: true })
  }
}
