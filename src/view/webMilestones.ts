import type { Session } from '../game/session.ts'
import { tr } from '../i18n/index.ts'
import { duration, ordinal } from './ink.ts'
import qr from './mobile.svg?inline'

const home = 'https://koniho.github.io/monstercross/'

// A blocked storage API should not cause a prompt after every race.
function once(key: string, show: () => void) {
  let shown = false
  return () => {
    if (shown || document.hidden || document.querySelector('dialog[open]')) return
    try {
      if (localStorage.getItem(key)) return
    } catch {
      /* session-only */
    }
    show()
    shown = true
    try {
      localStorage.setItem(key, '1')
    } catch {
      /* session-only */
    }
    return true
  }
}

function panel(game: Session, heading: string, closeText = tr('Continue')) {
  const dialog = document.createElement('dialog')
  dialog.className = 'mc-ticket'
  dialog.setAttribute('aria-labelledby', 'mc-headline')
  const style = document.createElement('style')
  style.textContent = `
    .mc-ticket::backdrop {background:#171316a8}
    .mc-ticket {box-sizing:border-box; color:#171316; background:#fff2d8; width:min(92vw,470px);
      max-height:91dvh; padding:clamp(12px,4vh,24px); text-align:center; border:4px solid;
      box-shadow:6px 6px #ff2364; font:800 18px "Barlow Condensed",sans-serif}
    .mc-ticket h2 {font:400 clamp(26px,7vh,44px)/1 "MonsterCross Cut",sans-serif; margin:8px 0 12px; text-transform:uppercase}
    .mc-ticket strong {display:block; color:#171316; background:#53e6df; padding:4px; letter-spacing:.1em}
    .mc-ticket p {margin:8px 0}
    .mc-ticket output {display:block; font:400 clamp(30px,9vh,52px)/1 Bangers,sans-serif;letter-spacing:.04em;color:#171316}
    .mc-ticket .score {border-block:2px dashed #17131655;padding:8px 0;margin:8px 0}
    @media (max-height:400px){.mc-ticket h2{margin:6px 0}.mc-ticket .score{padding:4px 0;margin:4px 0}}
    .mc-ticket img {width:min(174px,31vh);display:block;margin:8px auto 0;image-rendering:pixelated}
    .mc-ticket button,.mc-ticket a {font:inherit; text-decoration:none; display:inline-flex;align-items:center;
      justify-content:center; min-height:44px; box-sizing:border-box; margin:4px; padding:6px 15px;
      background:#171316; color:#fff2d8; border:2px solid #171316; cursor:pointer; text-transform:uppercase}
    .mc-ticket .primary {color:#171316;background:#ffdb22}
    .mc-ticket button:focus-visible,.mc-ticket a:focus-visible {outline:3px solid #ed1461; outline-offset:1px}
    .mc-ticket textarea {width:95%;font:15px system-ui}
  `
  const brand = document.createElement('strong')
  brand.textContent = 'MONSTERCROSS'
  const title = document.createElement('h2')
  title.id = 'mc-headline'
  title.textContent = heading
  const content = document.createElement('div')
  const close = document.createElement('button')
  close.textContent = closeText
  close.autofocus = true
  close.onclick = () => dialog.close()
  dialog.append(style, brand, title, content, close)
  dialog.onkeydown = (e) => {
    e.stopPropagation()
    if (e.code === 'KeyJ' || e.code === 'KeyK') dialog.close()
  }
  const previous = game.input.command
  game.input.release()
  game.input.command = (key) => {
    if (key === 'PadB' || key === 'PadA') dialog.close()
  }
  dialog.onclose = () => {
    game.input.command = previous
    game.input.release()
    dialog.remove()
  }
  document.body.append(dialog)
  dialog.showModal()
  return { dialog, content }
}

function podium(game: Session) {
  const { course, player } = game.race
  const track = course.event.name + (course.reverse ? ' · ' + tr('Reverse') : '')
  const score = ordinal(game.result!.rank + 1) + ' · ' + duration(player.finish)
  const { dialog, content } = panel(game, track)
  const result = document.createElement('output')
  result.className = 'score'
  result.textContent = score
  const details = document.createElement('p')
  details.textContent = tr('Can you beat my time?')
  const text = ['MonsterCross · ' + track, score, tr('Can you beat my time?')].join('\n')
  const share = document.createElement('button')
  share.className = 'primary'
  const copy = async () => {
    const value = text + '\n' + home
    try {
      await navigator.clipboard.writeText(value)
      share.textContent = tr('Copied!')
    } catch {
      if (!dialog.open) return
      const manual = document.createElement('textarea')
      manual.rows = 4
      manual.readOnly = true
      manual.setAttribute('aria-label', tr('Copy result'))
      manual.value = value
      share.replaceWith(manual)
      manual.select()
    }
  }
  share.textContent = typeof navigator.share === 'function' ? tr('Share result') : tr('Copy result')
  share.onclick = async () => {
    if (!navigator.share) return copy()
    try {
      await navigator.share({ title: 'MonsterCross', text, url: home })
      dialog.close()
    } catch (error) {
      if ((error as Error).name === 'AbortError') return
      share.textContent = tr('Copy result')
      share.onclick = copy
    }
  }
  content.append(result, details, share)
}

function mobile(game: Session, scanned: boolean) {
  const { content } = panel(game, tr('Play on your phone'), scanned ? tr('Play in browser') : tr('Continue'))
  if (!scanned && matchMedia('(pointer: fine)').matches) {
    const image = new Image()
    image.alt = tr('Scan with your phone')
    image.src = qr
    const instruction = document.createElement('p')
    instruction.textContent = image.alt
    content.append(image, instruction)
  }
  for (const [name, url] of [
    ['App Store', 'https://apps.apple.com/app/id6849331971'],
    [tr('Google Play (testers)'), 'https://play.google.com/store/apps/details?id=com.koniho.monstercross'],
  ]) {
    const link = document.createElement('a')
    link.textContent = name
    link.className = 'primary'
    link.href = url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    content.append(link)
  }
}

export function webMilestones(game: Session, scanned: boolean) {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return
  const share = once('monstercross.web.podium', () => podium(game))
  game.review = async (stillHere, holdResults) => {
    if (stillHere() && share()) holdResults()
  }
  game.onSeasonComplete = once('monstercross.web.season', () => mobile(game, false))
  if (scanned) mobile(game, true)
}
