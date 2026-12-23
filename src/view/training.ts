import { keyText } from '../keyboard.ts'
import { tr } from '../i18n/index.ts'
import { coachLine, welcomeLine, type TrainingKey } from '../game/coach.ts'
import { clamp, smooth } from '../game/math.ts'
import type { Session } from '../game/session.ts'
import { fieldMap } from './fieldMap.ts'
import { coachAvatar, drills } from '../game/training.ts'
import { dark, teal, aqua, gold, paper, pink, bodyFont, flyerFont, titleFont, type Ink } from './ink.ts'
import { effortMeter } from './meters.ts'
import { mesh, riderName, spotlight, tear } from './flyer.ts'

type Point = { x: number; y: number }

export function trainingWelcome(g: Ink, game: Session, w: number, h: number, unit: number) {
  const { c, safeLeft, safeRight, safeBottom } = g
  const { usingTouch: touch, usingPad: pad } = game.input
  const scale = Math.min((w - safeLeft - safeRight) / 1440, (h - safeBottom) / 810)
  const cx = (w + safeLeft - safeRight) / 2
  const cy = (h - safeBottom) / 2
  const [hello, race, train] = welcomeLine(game.riderIndex)
  const t = game.profile.motion ? game.elapsed : 0
  const slide = game.profile.motion ? 1 - smooth(t / 0.24) : 0
  spotlight(g, w, h, cx - 363 * scale, cy - 31 * scale, 747 * scale, t)
  mesh(g)
  tear(g, w, h, cy + 193 * scale)
  c.save()
  c.translate(cx, cy)
  c.scale(scale, scale)
  c.save()
  c.translate(-360 - slide * 100, -22)
  c.rotate(-0.067 - slide * 0.085)
  g.plate(-266, -266, 532, 532, paper, dark, 0, 14, 8)
  g.portrait(coachAvatar, -250, -250, 500, 500, 0)
  g.checkers(-244, -279, 8, 17, dark)
  g.panel(-247, 202, 494, 103, dark, 16, paper, 7)
  riderName(g, tr('Coach Mika'), 0, 251, 77, 441)
  c.restore()
  c.save()
  c.translate(307 + 80 * slide, -64)
  c.rotate(-0.031)
  const bubble = [-337, -179, 359, -179, 338, 192, -345, 204, -340, 54, -456, -39, -339, -13]
  c.save()
  c.translate(9, 13)
  g.poly(bubble, pink, dark, 8)
  c.restore()
  g.poly(bubble, dark, paper, 10)
  g.text(hello, 0, -106, 61, gold, 'center', titleFont, 586)
  g.text(race, -4, -6, 99, teal, 'center', flyerFont, 624)
  g.text(race, 0, -11, 99, paper, 'center', flyerFont, 624)
  g.text(train, 0, 103, 57, paper, 'center', titleFont, 600)
  c.restore()
  if (!touch) {
    g.label(pad ? tr('D-pad to choose') : keyText('{A} / {D} to choose'), 283, 338, 29, paper, 'right')
    g.label(pad ? tr('A to select') : keyText('{J} / {K} to select'), 337, 338, 29, paper)
    g.circle(310, 338, 5, pink)
  }
  c.restore()
  const top = cy + 183 * scale
  const minHeight = touch ? 44 / unit : 0
  const height = Math.max(107 * scale, minHeight)
  g.button('training', tr('Train'), cx - 42 * scale, top, 334 * scale, height, '', !game.cursor)
  g.button('startSeason', tr('Race!'), cx + 318 * scale, top, 334 * scale, height, '', !!game.cursor)
  g.button(
    'back',
    tr('Back'),
    cx + 456 * scale,
    cy - (touch ? 384 : 368) * scale,
    205 * scale,
    Math.max(64 * scale, minHeight),
    pad ? 'B' : 'Esc',
  )
}

function speak(
  g: Ink,
  { title, tip, beat }: ReturnType<typeof coachLine>,
  motion: boolean,
  w: number,
  h: number,
  scale: number,
  cap: Point,
  rider: Point,
  clearance: Point,
) {
  const { c } = g
  const tall = h > w
  const safeWidth = w - g.safeLeft - g.safeRight
  const width = Math.min(tall ? w - 116 : safeWidth * 0.46, 555 * scale)
  const height = 115 * scale
  // Anchor the callout to the HUD. Only draw a short speech tail when
  // the coach is in sight on the left, well clear of the rider.
  const x = tall ? 58 : Math.max(clearance.x, g.safeLeft + safeWidth * 0.43 - width / 2)
  const y = tall ? Math.max(clearance.y, 132 * scale) : 20 * scale
  const face = beat === 'now' ? gold : paper
  const accent = beat === 'win' ? gold : beat === 'now' ? pink : teal
  const top = y + height
  const base = clamp(cap.x, x + width * 0.21, x + width * 0.74)
  const distance = Math.hypot(cap.x - base, cap.y - top) / scale
  if (motion && cap.y > top && cap.x < rider.x - 95 * scale && distance < 236) {
    c.save()
    c.globalAlpha *= clamp((236 - distance) / 42, 0, 1) * clamp((cap.y - top) / (57 * scale), 0, 1)
    g.poly(
      [base - 21 * scale, top - 9 * scale, base + 18 * scale, top - 9 * scale, cap.x, cap.y],
      face,
      dark,
      5 * scale,
    )
    c.restore()
  }
  c.save()
  c.translate(x, y)
  const s = height / 115
  c.scale(s, s)
  const span = width / s
  g.poly([1, 11, span + 6, 0, span - 4, 113, 9, 121], dark)
  g.poly([0, 4, span, -5, span - 9, 106, 6, 112], face, dark, 5)
  g.portrait(coachAvatar, -12, -3, 99, 100, 6)
  g.panel(-19, 79, 118, 35, accent, 6, dark, 4)
  g.label(tr('Coach Mika'), 40, 96, 22, dark, 'center', 104)
  const mid = (span + 77) / 2
  g.text(title, mid, 33, 43, dark, 'center', titleFont, span - 132)
  g.text(tip, mid, 77, 24, dark, 'center', bodyFont, span - 128)
  c.restore()
}

function exitSign(g: Ink, at: Point & { angle: number }, scale: number, w: number, touch: boolean) {
  const { c } = g
  // Follow the bike, but keep the word upright as the arrow turns.
  c.save()
  // In the full-field view either thumb can cover a corner of the turf.
  const x = touch ? clamp(at.x, g.safeLeft + w * 0.26 + 84 * scale, w * 0.8 - g.safeRight - 84 * scale) : at.x
  c.translate(x, at.y + 78 * scale)
  c.scale(scale, scale)
  g.plate(-43, -23, 112, 46, gold, pink, 9, 5, 5)
  g.text(tr('Exit'), 22, 0, 38, dark, 'center', titleFont, 66)
  c.translate(-40, 0)
  g.circle(0, 0, 33, dark, paper, 4)
  c.rotate(at.angle)
  g.poly([-22, -6, 0, -7, -4, -21, 25, 0, -4, 21, 0, 7, -22, 6], gold)
  c.restore()
}

// Keep the bottom row clear when the drink rack gives way to the chug animation.
export const trainingKeyHeight = 112

function keyboard(g: Ink, game: Session, w: number, h: number, keys?: readonly TrainingKey[]) {
  const { c } = g
  const { input } = game
  const left = g.safeLeft + 66
  const right = w - g.safeRight - 66
  const bottom = h - g.safeBottom - trainingKeyHeight / 2
  const jump = keys?.includes('jump')
  const space = jump && input.label('jump') === 'Space'
  const release = keys?.includes('release')
  const key = (action: 'pedal' | 'left' | 'brake' | 'right' | 'sprint' | 'carry' | 'jump', x: number, y: number) => {
    const lit = keys?.includes(action) || (action === 'sprint' && jump && !space) || (action === 'carry' && release)
    const label = input.label(action)
    const width = action === 'jump' ? 138 : 76
    c.save()
    c.translate(x, y)
    if (!lit) c.globalAlpha *= keys ? 0.4 : 0.55
    c.beginPath()
    c.roundRect(-width / 2 - 4, -39, width + 8, 84, 10)
    c.lineWidth = lit ? 6 : 4
    c.strokeStyle = lit ? paper : dark
    c.stroke()
    c.fillStyle = lit ? pink : dark
    c.fill()
    g.key(label, 0, -2, width, 70, lit ? gold : dark, lit ? dark : paper)
    if (action === 'carry' && release) {
      g.circle(33, -33, 18, aqua, dark, 6)
      g.line([25, -33, 33, -41, 41, -33], dark, 5)
      g.line([33, -41, 33, -24], dark, 5)
    }
    c.restore()
  }
  key('pedal', left + 96, bottom - 96)
  key('left', left, bottom)
  key('brake', left + 96, bottom)
  key('right', left + 192, bottom)
  key('sprint', right - 96, bottom)
  key('carry', right, bottom)
  if (space) key('jump', right - 223, bottom)
}

export function trainingHud(
  g: Ink,
  game: Session,
  w: number,
  h: number,
  unit: number,
  coach: Point,
  rider: Point,
  exit?: Point & { angle: number },
) {
  const { race, input } = game
  const training = race.training!,
    r = race.player
  const touch = input.usingTouch,
    pad = input.usingPad,
    tall = h > w
  const scale = touch
    ? tall
      ? Math.min(2.29, w / 615, h / 1280)
      : Math.min(1.4, Math.max(1.16, 44 / (unit * 72)))
    : 1
  const margin = (touch && !tall && unit < 0.44 ? 11 : 18) * scale
  const keyH = Math.max(69 * scale, touch ? 44 / unit : 0)
  // Leave room for the starter shortcut without covering Mika or the stick.
  const compact = touch && game.introTraining && !tall
  const drillW = (compact ? 188 : 207) * scale
  const startW = compact ? drillW : 348 * scale
  const edge = margin + g.safeLeft
  const prompt = game.coachPrompt ?? coachLine(game)
  const guide = prompt.guide ?? prompt.keys?.[0]
  const opacity = g.c.globalAlpha
  if (guide) g.c.globalAlpha = opacity * 0.56
  g.plate(edge, margin, drillW, keyH, paper, teal, 10 * scale, 5 * scale, 3 * scale)
  const inset = (compact ? 11 : 17) * scale
  const midY = margin + keyH / 2
  g.text(tr('Drills'), edge + inset, midY, 38 * scale, dark, 'left', titleFont, drillW * 0.44)
  g.label(
    training.done.size + ' / ' + drills.length,
    edge + drillW - inset,
    midY,
    29 * scale,
    dark,
    'right',
    drillW * 0.35,
  )
  g.c.globalAlpha = opacity
  if (game.introTraining) {
    if (guide) g.c.globalAlpha = opacity * 0.7
    g.button(
      'startSeason',
      tr('Start season'),
      tall ? edge + drillW + 15 * scale : edge,
      tall ? margin : margin + keyH + 15 * scale,
      startW,
      keyH,
      pad ? 'RS' : 'Enter',
      pad || !!exit,
    )
    g.c.globalAlpha = opacity
  }
  const clearance = {
    x: edge + (game.introTraining ? startW : drillW) + 58 * scale,
    y: margin + keyH + margin,
  }
  const mapW = tall ? 150 * scale : Math.min((touch ? 217 : 198) * scale, w * 0.175)
  if (game.profile.motion) {
    const x = w - g.safeRight - margin - mapW * 0.53,
      y = tall ? h * 0.608 : margin + mapW * 0.32
    fieldMap(g, game, x, y, mapW)
  }
  speak(g, prompt, game.profile.motion, w, h, scale, coach, rider, clearance)
  if (exit) exitSign(g, exit, scale, w, touch)
  if (game.trainingKeyboard) keyboard(g, game, w, h, prompt.keys)
  effortMeter(
    g,
    r,
    touch || game.trainingKeyboard ? w / 2 : 158,
    tall ? h * 0.695 : h - margin - g.safeBottom,
    scale,
    game.profile.motion,
  )
}
