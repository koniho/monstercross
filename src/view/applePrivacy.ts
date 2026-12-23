import { tr } from '../i18n/index.ts'
import policy from '../../public/apple-privacy.html?raw'
import type { Session } from '../game/session.ts'

// Use the same document as the store link. Keeping it in the game also
// works in the Mac file sandbox and with the phone in airplane mode.
export function installApplePrivacy(game: Session) {
  game.privacyPolicy = () => {
    if (document.querySelector('dialog[open]')) return
    game.input.release()
    const dialog = document.createElement('dialog')
    dialog.setAttribute('aria-label', tr('Privacy Policy'))
    dialog.style.cssText =
      'padding:0;border:3px solid #171316;background:#fff2d8;width:min(88vw,760px);max-height:94dvh'
    const page = document.createElement('div')
    page.style.cssText =
      'height:min(calc(90dvh - 48px),680px);overflow:auto;overflow-wrap:anywhere;overscroll-behavior:contain;touch-action:pan-y'
    page.tabIndex = 0
    const doc = new DOMParser().parseFromString(policy, 'text/html')
    // Native WebViews are restricted to the game. Keep addresses readable
    // without letting a support link navigate away from an in-progress race.
    for (const a of doc.querySelectorAll('a')) {
      a.replaceWith(a.protocol === 'https:' ? a.textContent + ' (' + a.href + ')' : a.textContent || '')
    }
    page.attachShadow({ mode: 'open' }).append(doc.querySelector('style')!, doc.querySelector('main')!)
    const close = document.createElement('button')
    close.textContent = tr('Back to controls')
    close.style.cssText =
      'width:100%;min-height:44px;background:#ffdb22;color:#171316;border:0;font:700 17px system-ui'
    close.onclick = () => dialog.close()
    dialog.onkeydown = (event) => event.stopPropagation()
    const command = game.input.command
    game.input.command = (key) => {
      if (key === 'PadB' || key === 'Escape') dialog.close()
      if (key === 'ArrowUp' || key === 'ArrowDown') page.scrollBy(0, key === 'ArrowUp' ? -112 : 112)
    }
    dialog.onclose = () => {
      game.input.command = command
      game.input.release()
      dialog.remove()
    }
    // Help opens on pointerdown. Keep the button away from the opening tap.
    dialog.append(close, page)
    document.body.append(dialog)
    dialog.showModal()
  }
}
