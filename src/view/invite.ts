import { keyText } from '../keyboard.ts'
import { tr } from '../i18n/index.ts'
import neekoURL from '../art/neeko-live.webp'
import { alleyHost, roster } from '../game/lineup.ts'
import { smooth } from '../game/math.ts'
import type { Session } from '../game/session.ts'
import { aqua, dark, gold, type Ink, paper, pink, teal, titleFont } from './ink.ts'

let gig: HTMLImageElement | undefined
export function inviteArt() {
  if (!gig) {
    gig = new Image()
    gig.decoding = 'async'
    gig.src = neekoURL
  }
  return gig
}

// A gig flyer from NEEKO after the group hangs out. Keep the button
// fixed while the print lands so a touch always hits the visible target.
export function invitation(g: Ink, game: Session, w: number, h: number) {
  const { c, safeLeft, safeRight, safeBottom } = g
  const scale = Math.min((w - safeLeft - safeRight) / 1482, (h - safeBottom) / 790)
  const cx = (w + safeLeft - safeRight) / 2
  const cy = (h - safeBottom) / 2
  const t = game.profile.motion ? game.elapsed : 1
  const drop = 1 - smooth(t / 0.31)
  const art = inviteArt()
  g.rect(0, 0, w, h, paper)
  g.poly([0, 0, w * 0.45, 0, 0, h * 0.68], dark)
  g.dots(0, 0, w * 0.26, h * 0.52, teal, 15, 5)
  g.poly([0, h * 0.97, w, h * 0.59, w, h, 0, h], teal)
  g.line([0, h * 0.946, w, h * 0.566], dark, 7)
  g.poly([w * 0.51, h, w, h * 0.79, w, h], dark)
  c.save()
  c.translate(cx, cy)
  c.scale(scale, scale)
  c.save()
  c.translate(-348 - 200 * drop, -9 - 75 * drop)
  c.rotate(-0.054 - 0.085 * drop)
  g.rect(-330, -327, 682, 682, dark)
  g.rect(-344, -344, 682, 682, paper)
  g.rect(-337, -337, 668, 668, dark)
  if (art.complete && art.naturalWidth) c.drawImage(art, -331, -331, 656, 656)
  else g.portrait(alleyHost, -331, -331, 656, 656, 0)
  c.restore()
  c.save()
  c.translate(-414, 286)
  c.rotate(-0.095)
  g.plate(-143, -38, 286, 76, dark, pink, 11, 7, 4)
  g.text(roster[alleyHost].name, 0, -2, 62, gold, 'center')
  c.restore()

  c.save()
  c.translate(350, -218)
  c.rotate(-0.05)
  g.panel(-225, -130, 450, 52, dark)
  g.label(tr('Chicago   /   Unsanctioned'), 0, -106, 33, aqua, 'center', 595)
  g.checkers(-304, -128, 4, 16, dark)
  g.checkers(241, -128, 4, 16, dark)
  g.headline('AlLeY CaT', 0, 18, 157, 662, 'center')
  c.restore()

  c.translate(339, 39)
  c.rotate(0.022)
  const balloon = [-324, -147, 348, -142, 326, 141, -350, 145, -338, -22, -456, -95, -332, -73]
  c.save()
  c.translate(9, 11)
  g.poly(balloon, pink, dark, 6)
  c.restore()
  g.poly(balloon, dark, paper, 6)
  for (const [i, line] of game.invitation.entries()) {
    g.text(tr(line), 0, [-76, -9, 76][i], i === 2 ? 66 : 52, i === 2 ? gold : paper, 'center', titleFont, 591)
  }
  c.restore()

  g.button(
    'next',
    tr('I’m in!'),
    cx + 108 * scale,
    cy + 237 * scale,
    460 * scale,
    110 * scale,
    game.input.usingPad ? 'A' : keyText('{J} / {K}'),
    true,
  )
}
