import { tr } from './i18n/index.ts'
import { App } from '@capacitor/app'
import { firstPodiumReview } from './game/review.ts'
import { Capacitor, registerPlugin } from '@capacitor/core'
import type { Mixer } from './audio/mixer.ts'
import type { Session } from './game/session.ts'
import { goBack, iosEdgeGesture } from './view/navigation.ts'
import type { TouchPad } from './view/touch.ts'

export async function connectPhone(game: Session, pad: TouchPad, cancelEdgeSwipe: () => void, audio: Mixer) {
  const review = registerPlugin<{ prepare(): Promise<void>; present(): Promise<void> }>('GameReview')
  if (Capacitor.isNativePlatform())
    game.review = firstPodiumReview({
      prepare: Capacitor.getPlatform() === 'android' ? () => review.prepare() : undefined,
      present: () => review.present(),
    })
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
    let policy: HTMLDialogElement | undefined
    game.privacyPolicy = () => {
      if (policy) return
      game.input.release()
      policy = document.createElement('dialog')
      policy.setAttribute('aria-label', tr('Privacy Policy'))
      policy.style.cssText = 'padding:0;border:3px solid #171316;background:#fff2d8;width:min(94vw,760px)'
      const page = document.createElement('iframe')
      page.title = tr('MonsterCross privacy policy')
      page.src = './privacy.html'
      page.style.cssText = 'display:block;width:100%;height:calc(90dvh - 48px);border:0'
      const close = document.createElement('button')
      close.textContent = tr('Back to How to Race')
      close.style.cssText = 'width:100%;height:48px;background:#ffdb22;color:#171316;border:0;font:700 17px system-ui'
      close.autofocus = true
      close.onclick = () => policy?.close()
      policy.onkeydown = (event) => event.stopPropagation()
      // Gamepad input is polled even while a modal has keyboard focus.
      const command = game.input.command
      game.input.command = (key) => {
        if (key === 'PadB' || key === 'Escape') policy?.close()
        if (key === 'ArrowUp' || key === 'ArrowDown') page.contentWindow?.scrollBy(0, key === 'ArrowUp' ? -112 : 112)
      }
      policy.onclose = () => {
        game.input.command = command
        game.input.release()
        policy?.remove()
        policy = undefined
      }
      // The canvas opens on pointerdown. Keep Back away from the opening
      // tap so Android's subsequent click cannot dismiss the dialog.
      policy.append(close, page)
      document.body.append(policy)
      policy.showModal()
    }
    await App.addListener('backButton', () => {
      cancelEdgeSwipe()
      if (policy?.open) policy.close()
      else if (game.languageCursor !== undefined) game.act('closeLanguage')
      else if (game.screen === 'title') void App.minimizeApp()
      else goBack(game)
    })
  } else {
    // Attach after the iPhone WebView has a window. The canvas handles
    // any drags that UIKit passes through without recognizing an edge pan.
    await App.addListener('edgeGesture', iosEdgeGesture(game, pad, cancelEdgeSwipe))
    await App.toggleEdgeGestureHandler({ enabled: true })
  }
}
