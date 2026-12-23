import { tr } from '../i18n/index.ts'
import { languageButton } from './language.ts'
import { options, type Session } from '../game/session.ts'
import { mesh } from './flyer.ts'
import { dark, gold, paper, teal, pink, aqua, shade, titleFont, bodyFont, type Ink } from './ink.ts'
import { boostIcon } from './art.ts'

export function phoneHelp(g: Ink, game: Session, w: number, h: number) {
  const top = h / 2 - 359
  const x = w / 2 - 666
  g.rect(0, 0, w, h, paper)
  mesh(g, false)
  g.headline(tr('HOW TO RACE'), x, top + 54, 85, game.devBuild ? 430 : 680)
  languageButton(g, game, w - x - (game.devBuild ? 891 : 565), top + 13, 1.56, true)
  if (game.devBuild) g.button('devPanel', tr('Dev panel'), w - x - 614, top + 5, 334, 94)
  g.button('back', tr('Back'), w - x - 254, top + 5, 254, 94)
  const tips = [
    [tr('Pedal'), tr('Hold the circle to ride. Lift to coast.')],
    [tr('Steer'), tr('Point Pedal where you want to go.')],
    [tr('Carry'), tr('Hold to run. Release to remount.'), dark],
    [tr('Hop'), tr('Tap Hop to jump.'), gold],
    [tr('Sprint'), tr('Hold Hop to sprint.'), pink],
    [tr('Boost'), tr('Swipe up on Hop to use a can.'), gold, boostIcon],
    [tr('Brake'), tr('Hold to slow down.'), pink],
    [tr('Steps'), tr('Carry the bike up. Release on yellow.')],
    [tr('Pause'), tr('Tap the timer or swipe from the left edge.')],
  ] as const
  const gap = 52
  const start = top + 142
  for (const [i, [key, tip, face, icon]] of tips.entries()) {
    const y = start + gap * i
    const keyW = 216
    g.panel(x, y - gap * 0.4, keyW, gap * 0.8, face ?? (i % 2 ? teal : pink), 11)
    if (icon) {
      const width = (37 * icon.width) / icon.height
      g.c.drawImage(icon, x + 46 - width / 2, y - 18, width, 37)
    }
    g.text(
      key,
      x + keyW / 2 + (icon ? 30 : 0),
      y,
      38,
      face === dark ? paper : dark,
      'center',
      titleFont,
      icon ? 111 : keyW - 28,
    )
    g.text(tip, x + keyW + 25, y, 28, dark, 'left', bodyFont, 539)
  }
  g.button('resetAll', tr('Reset All'), x, top + 596, game.privacyPolicy ? 318 : 640, 94)
  if (game.privacyPolicy) g.button('privacy', tr('Privacy Policy'), x + 350, top + 596, 410, 94)
  const items = ['toggleMute', ...options, ...(game.haptics.available ? ['haptics' as const] : [])] as const
  const names = { toggleMute: tr('Sound'), sfx: tr('Sound effects'), music: tr('Music'), haptics: tr('Haptics') }
  const ox = w / 2 + 152,
    oy = top + 130
  const ow = 521,
    oh = 566 / items.length
  for (const [i, item] of items.entries()) {
    const on = item === 'toggleMute' ? !game.profile.muted : game.profile[item]
    const y = oy + i * oh
    const hit = g.hit(item, ox, y, ow, oh)
    g.panel(ox, y, ow, oh - 11, hit ? shade : dark)
    g.label(names[item], ox + 32, y + oh * 0.45, 35, paper, 'left', ow * 0.59)
    g.label(on ? tr('On') : tr('Off'), ox + ow - 34, y + oh * 0.45, 35, on ? aqua : paper, 'right', ow * 0.25)
  }
  if (game.notice) g.label(game.notice, w / 2, h - 58, 29, dark, 'center')
}
