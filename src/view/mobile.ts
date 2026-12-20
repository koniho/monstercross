import { options, type Session } from '../game/session.ts'
import { mesh } from './flyer.ts'
import { dark, gold, paper, teal, pink, aqua, shade, titleFont, bodyFont, type Ink } from './ink.ts'
import { controls } from './art.ts'

export function phoneHelp(g: Ink, game: Session, w: number, h: number) {
  const top = h / 2 - 359
  const x = w / 2 - 666
  g.rect(0, 0, w, h, paper)
  mesh(g, false)
  g.headline('HOW TO RACE', x, top + 54, 85, 670)
  if (game.devBuild) g.button('devPanel', 'Dev panel', w - x - 614, top + 5, 334, 94)
  g.button('back', 'Back', w - x - 254, top + 5, 254, 94)
  const tips = [
    ['Pedal', 'Hold the circle to ride. Lift to coast.'],
    ['Steer', 'Point Pedal where you want to go.'],
    ['Carry', 'Hold to run. Pink slash? Brake first.', controls.carry, dark],
    ['Hop', 'Tap the middle button to jump.', controls.hop, gold],
    ['Sprint', 'Hold the middle button to sprint.', controls.sprint, pink],
    ['Boost', 'Swipe up on the middle button to use a can.', controls.boost, gold],
    ['Brake', 'Hold the bottom button to slow down.', controls.brake, pink],
    ['Steps', 'Carry the bike up. Release on yellow.'],
    ['Pause', 'Tap the timer or swipe from the left edge.'],
  ] as const
  const gap = 52
  const start = top + 142
  for (const [i, [key, tip, icon, face]] of tips.entries()) {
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
  g.button('resetAll', 'Reset All', x, top + 596, game.privacyPolicy ? 318 : 640, 94)
  if (game.privacyPolicy) g.button('privacy', 'Privacy Policy', x + 350, top + 596, 410, 94)
  const items = ['toggleMute', ...options, ...(game.haptics.available ? ['haptics' as const] : [])] as const
  const names = { toggleMute: 'Sound', sfx: 'Sound effects', music: 'Music', haptics: 'Haptics' }
  const ox = w / 2 + 152,
    oy = top + 130
  const ow = 521,
    oh = 566 / items.length
  for (const [i, item] of items.entries()) {
    const on = item === 'toggleMute' ? !game.profile.muted : game.profile[item]
    const y = oy + i * oh
    const hit = g.hit(item, ox, y, ow, oh)
    g.panel(ox, y, ow, oh - 11, hit ? shade : dark)
    g.label(names[item], ox + 32, y + oh * 0.45, 35, paper)
    g.label(on ? 'On' : 'Off', ox + ow - 34, y + oh * 0.45, 35, on ? aqua : paper, 'right')
  }
  if (game.notice) g.label(game.notice, w / 2, h - 58, 29, dark, 'center')
}
