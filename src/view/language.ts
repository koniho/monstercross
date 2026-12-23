import { keyName } from '../keyboard.ts'
import { choices, languagePreference, languages, locale, tr } from '../i18n/index.ts'
import type { Session } from '../game/session.ts'
import { aqua, dark, gold, paper, pink, teal, titleFont, type Ink } from './ink.ts'

function globe(g: Ink, x: number, y: number, radius: number, color: string) {
  const c = g.c
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.moveTo(x + radius * 0.45, y)
  c.ellipse(x, y, radius * 0.45, radius, 0, 0, Math.PI * 2)
  c.moveTo(x - radius, y)
  c.lineTo(x + radius, y)
  c.lineWidth = radius * 0.18
  c.strokeStyle = color
  c.stroke()
}

// The globe stays recognizable even if the player can't read the current locale.
export function languageButton(g: Ink, game: Session, x: number, y: number, scale = 1, settings = false) {
  const width = settings ? 158 : 98
  const touch = game.input.usingTouch
  const hover = g.hit('language', x, y - (touch ? 9 * scale : 0), width * scale, (touch ? 68 : 50) * scale)
  const focused = !touch && (hover || (settings && game.cursor === game.languageRow))
  const fg = focused ? dark : paper
  g.c.save()
  g.c.translate(x, y)
  g.c.scale(scale, scale)
  g.panel(0, 0, width - 5, 50, focused ? gold : dark, 8, paper, 3)
  globe(g, 24, 25, 12, fg)
  g.label(
    settings ? tr('Language') : locale().toUpperCase(),
    (width + 26) / 2,
    24,
    settings ? 21 : 26,
    fg,
    'center',
    width - 54,
  )
  if (hover && !touch) {
    g.panel(0, 60, 166, 32)
    g.label(
      tr('Language') + '  [' + (game.input.usingPad ? 'LB' : keyName('KeyI')) + ']',
      83,
      75,
      17,
      paper,
      'center',
      146,
    )
  }
  g.c.restore()
}

export function languageMenu(g: Ink, game: Session, w: number, h: number) {
  g.hits.length = 0
  g.rect(0, 0, w, h, dark + 'ce')
  const x = w / 2 - 424,
    y = h / 2 - 302
  g.plate(x - 40, y - 18, 928, 641, paper, pink, 27, 10, 6)
  g.headline(tr('Language').toUpperCase(), x + 8, y + 46, 64, 505)
  g.button('closeLanguage', tr('Back'), x + 585, y + 8, 260, 78, game.input.usingPad ? 'B' : 'Esc')
  g.label(tr('Text and voices'), x + 7, y + 111, 27, dark, 'left', 310)
  g.checkers(x + 334, y + 98, 56, 9, pink)
  choices.forEach((code, index) => {
    const left = x + (index && !(index % 2) ? 434 : 0)
    const top = y + 149 + Math.ceil(index / 2) * 114
    const width = index ? 414 : 848
    const hot = g.hit('chooseLanguage', left, top, width, 94, index)
    const chosen = code === languagePreference()
    const focus = !game.input.usingTouch && (hot || game.languageCursor === index)
    const face = focus ? gold : chosen ? aqua : dark
    const fg = face === dark ? paper : dark
    g.plate(left, top, width, 94, face, chosen ? pink : teal, 14, 6, 4)
    if (!index) globe(g, left + 49, top + 47, 21, fg)
    else g.label(code.toUpperCase(), left + 54, top + 47, 26, face === dark ? aqua : dark, 'center')
    const name = code === 'auto' ? tr('Automatic') + '  /  ' + languages[locale()] : languages[code]
    g.text(name, left + 96, top + 46, 48, fg, 'left', titleFont, width - 170)
    if (chosen) g.line([left + width - 62, top + 48, left + width - 50, top + 60, left + width - 30, top + 33], fg, 7)
  })
}
