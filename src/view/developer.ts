import { accessModes } from '../game/profile.ts'
import { devLabels, type Session } from '../game/session.ts'
import { mesh } from './flyer.ts'
import { aqua, dark, gold, paper, pink, teal, type Ink } from './ink.ts'

function lock(g: Ink, x: number, y: number, open: boolean, ink: string, face: string) {
  const dx = open ? 38 : 0
  g.line(
    [
      x - 19 + dx,
      y,
      x - 19 + dx,
      y - 26,
      x - 10 + dx,
      y - 37,
      x + 9 + dx,
      y - 37,
      x + 19 + dx,
      y - 26,
      x + 19 + dx,
      y - (open ? 16 : 0),
    ],
    ink,
    9,
  )
  g.panel(x - 32, y - 6, 64, 42, ink, 4)
  g.circle(x, y + 10, 6, face)
  g.rect(x - 3, y + 13, 6, 13, face)
}

// Use the same tap targets and action order for a thumb, keyboard or pad.
export function devPanel(g: Ink, game: Session, w: number, h: number) {
  const x = w / 2 - 608
  const y = h / 2 - 354
  const current = accessModes.indexOf(game.access)
  const infos = ['Earned access', '2 stages  /  Cat 4-5', '8 stages  /  All categories']
  g.rect(0, 0, w, h, paper)
  mesh(g)
  g.headline('DEV PANEL', x, y + 48, 92, 630)
  g.button('back', 'Back', x + 951, y + 3, 265, 90, game.input.usingPad ? 'B' : 'Esc')
  g.label('Access', x + 5, y + 148, 43, dark)
  g.label('Each mode has its own progress and photos.', x + 1210, y + 148, 32, dark, 'right', 923)
  accessModes.forEach((_, i) => {
    const a = x + 411 * i
    const over = g.hit('devChoose', a, y + 192, 389, 224, i)
    const focus = over || (!game.input.usingTouch && game.cursor === i)
    const bg = focus ? gold : i === current ? aqua : dark
    const fg = bg === dark ? paper : dark
    g.plate(a, y + 192, 389, 224, bg, focus ? pink : teal, 21, 9, 5)
    if (i === 0) {
      g.c.save()
      g.c.translate(a + 54, y + 213)
      g.c.rotate(0.13)
      g.rect(0, 0, 8, 78, fg)
      g.checkers(8, 0, 5, 15, fg)
      g.c.restore()
    } else lock(g, a + 77, y + 251, i === 2, fg, bg)
    if (i === current) {
      g.panel(a + 216, y + 212, 148, 46, pink, 9)
      g.label('Active', a + 290, y + 234, 30, dark, 'center')
    }
    g.text(devLabels[i], a + 195, y + 333, 63, fg, 'center', undefined, 322)
    g.label(infos[i], a + 195, y + 383, 30, fg, 'center', 339)
  })
  g.label('Alley Cat', x + 5, y + 489, 43, dark)
  g.label('Stock bike  /  Unranked', x + 1210, y + 489, 32, dark, 'right')
  for (const i of [0, 1]) {
    const a = x + 619 * i
    const over = g.hit('devChoose', a, y + 532, 597, 101, i + 3)
    const lit = over || (!game.input.usingTouch && game.cursor === i + 3)
    g.plate(a, y + 532, 597, 101, lit ? gold : dark, lit ? pink : teal, 17, 8, 5)
    g.text(i ? 'Ride reverse' : 'Ride forward', a + 298, y + 582, 55, lit ? dark : paper, 'center')
  }
  if (game.previous !== 'title')
    g.label(
      game.previous === 'pause'
        ? 'Switching saves or starting a ride ends this race.'
        : 'Choose a save to return to the title.',
      w / 2,
      y + 685,
      29,
      dark,
      'center',
    )
}
