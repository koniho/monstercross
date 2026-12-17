import { steeringModes } from '../game/profile.ts'
import { options, type Session } from '../game/session.ts'
import { mesh } from './flyer.ts'
import { dark, paper, teal, pink, gold, aqua, shade, titleFont, bodyFont, type Ink } from './ink.ts'

export function phoneHelp(g: Ink, game: Session, w: number, h: number) {
  const top = h / 2 - 359
  const x = w / 2 - 666
  g.rect(0, 0, w, h, paper)
  mesh(g, false)
  g.headline('HOW TO RACE', x, top + 54, 85, 490)
  g.button('back', 'Back', w - x - 254, top + 5, 254, 94)
  const pointing = game.profile.steering === 'screen'
  const left = x + 527
  g.plate(left, top + 5, 516, 94, dark, teal, 13, 7, 4)
  g.label('Steering', left + 94, top + 52, 34, paper, 'center', 149)
  for (const [i, mode] of steeringModes.entries()) {
    const sx = left + 172 + i * 166
    g.hit('steering', sx, top - 4, 166, 112, i)
    const selected = game.profile.steering === mode
    if (selected) g.panel(sx, top + 13, 166, 78, gold, 11)
    g.text(mode, sx + 83, top + 52, 43, selected ? dark : paper, 'center', titleFont, 137)
  }
  const tips = [
    ['Pedal', 'Hold the circle to ride. Lift to coast.'],
    ['Steer', pointing ? 'Point Pedal where you want to go.' : 'Drag left or right to turn.'],
    ['Brake', pointing ? 'Hold Brake beside Carry to slow.' : 'Pull down. Pull farther to stop.'],
    ['Hop', 'Tap to hop. Hold to sprint.'],
    ['Boost', 'Swipe up from Hop to use a can.'],
    ['Carry', 'Hold to run. Lift to remount.'],
    ['Steps', 'Hold Carry. Release on yellow.'],
  ]
  const gap = 67
  const start = top + 149
  for (const [i, [key, tip]] of tips.entries()) {
    const y = start + gap * i
    const keyW = 216
    g.panel(x, y - gap * 0.38, keyW, gap * 0.76, i % 2 ? teal : pink, 11)
    g.text(key, x + keyW / 2, y, 43, dark, 'center', titleFont, keyW - 28)
    g.text(tip, x + keyW + 25, y, 28, dark, 'left', bodyFont, 539)
  }
  g.button('resetEquipment', 'Reset equipment', x, top + 596, 640, 94)
  const items = ['toggleMute', ...options, ...(game.haptics.available ? ['haptics' as const] : [])] as const
  const names = ['Sound', 'Extra motion', 'Sound effects', 'Music', 'Camera', 'Haptics']
  const ox = w / 2 + 152,
    oy = top + 130
  const ow = 521,
    oh = 566 / items.length
  for (const [i, item] of items.entries()) {
    const on = item === 'toggleMute' ? !game.profile.muted : game.profile[item]
    const y = oy + i * oh
    const hit = g.hit(item, ox, y, ow, oh)
    g.panel(ox, y, ow, oh - 11, hit ? shade : dark)
    g.label(names[i], ox + 32, y + oh * 0.45, 35, paper)
    g.label(
      item === 'autoCamera' ? (on ? 'Auto' : 'Fixed') : on ? 'On' : 'Off',
      ox + ow - 34,
      y + oh * 0.45,
      35,
      on ? aqua : paper,
      'right',
    )
  }
  if (game.notice) g.label(game.notice, w / 2, h - 58, 29, dark, 'center')
}
