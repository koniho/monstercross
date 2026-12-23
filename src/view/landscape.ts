import { onLanguageChange, tr } from '../i18n/index.ts'
const apple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// Safari on iPhone can launch a standalone game from the Home Screen.
// A regular tab has no API to do this or add the icon on the user's behalf.
export function fullscreenGuide() {
  if (
    !apple ||
    (navigator as Navigator & { standalone?: boolean }).standalone ||
    matchMedia('(display-mode: standalone)').matches ||
    location.protocol === 'file:'
  )
    return
  const guide = document.querySelector<HTMLDialogElement>('#fullscreen-help')!
  // Translate complete sentences, keeping only the emphasized iOS button
  // names in bold. Never interpret a translation as HTML.
  const steps = Array.from(guide.querySelectorAll('li,p,button'), (node) => {
    const source = Array.from(node.childNodes, (child) =>
      child.nodeName === 'STRONG' ? '*' + child.textContent + '*' : child.textContent,
    ).join('')
    return { node, source }
  })
  function localize() {
    document.getElementById('fullscreen-title')!.textContent = tr(
      /iPhone/.test(navigator.userAgent) ? 'Full screen on iPhone' : 'Full screen',
    )
    for (const { node, source } of steps) {
      node.replaceChildren(
        ...tr(source)
          .split('*')
          .map((part, i) => {
            if (!(i % 2)) return part
            const button = document.createElement('strong')
            button.textContent = part
            return button
          }),
      )
    }
  }
  localize()
  onLanguageChange(localize)
  guide.addEventListener('keydown', (e) => e.stopPropagation())
  matchMedia('(orientation: portrait)').addEventListener('change', (event) => {
    if (event.matches && guide.open) guide.close()
  })
  return () => guide.showModal()
}

// Keep manual rotation available when fullscreen or the orientation lock
// is unsupported. Neither API should hold up loading the game.
export function landscapePrompt() {
  const button = document.querySelector<HTMLButtonElement>('#landscape')!
  const rotate = document.getElementById('rotate')!
  const help = document.getElementById('rotation-help')!
  const instruction = apple
    ? 'In Control Center, turn off Portrait Orientation Lock.'
    : /Android/.test(navigator.userAgent)
      ? 'If the screen stays upright, turn on Auto-rotate in Quick Settings.'
      : 'If the screen stays upright, turn off portrait lock.'
  function localize() {
    rotate.textContent = tr('Rotate to landscape')
    button.textContent = tr('Play in landscape')
    help.textContent = tr(instruction)
  }
  localize()
  onLanguageChange(localize)
  if (!navigator.maxTouchPoints || !document.fullscreenEnabled || typeof screen.orientation?.lock !== 'function')
    return

  rotate.hidden = true
  button.hidden = false
  button.onclick = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      await screen.orientation.lock('landscape')
    } catch (error) {
      // Android can leave the lock promise pending until Back exits
      // fullscreen. That cancellation still allows another landscape tap.
      if (error instanceof DOMException && error.name === 'AbortError') return
      button.hidden = true
      rotate.hidden = false
    }
  }
}
