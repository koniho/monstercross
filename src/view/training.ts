import { coachLine } from '../game/coach.ts'
import { clamp } from '../game/math.ts'
import type { Session } from '../game/session.ts'
import { fence, sandPit, planks, cones, practiceHill } from '../game/field.ts'
import { turnTape, turnLine } from '../game/turns.ts'
import { drills } from '../game/training.ts'
import { dark, teal, aqua, empty, gold, paper, pink, shade, bodyFont, titleFont, type Ink } from './ink.ts'
import { effortMeter } from './meters.ts'
import { mesh } from './flyer.ts'

type Point = { x: number; y: number }

function fieldMap(g: Ink, game: Session, x: number, y: number, width: number) {
  const { c } = g
  const k = width / (2 * fence.x)
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  g.rect(-fence.x - 1, -fence.z - 1, 2 * fence.x + 2, 2 * fence.z + 2, dark)
  g.rect(1 - fence.x, 1 - fence.z, 2 * fence.x - 2, 2 * fence.z - 2, '#39624b')
  for (const [i, color] of ['#679551', '#afc65c', '#fee18c'].entries()) {
    c.beginPath()
    c.ellipse(practiceHill.x, 0, practiceHill.half - i * 3, practiceHill.run - i * 6, 0, 0, 2 * Math.PI)
    c.fillStyle = color
    c.fill()
  }
  g.rect(sandPit.start, sandPit.z - sandPit.half, sandPit.end - sandPit.start, sandPit.half * 2, '#ffbb62')
  g.line(
    turnLine.flatMap((p) => [p.x, p.z]),
    '#af985e',
    6.6,
  )
  for (const edge of turnTape)
    g.line(
      edge.flatMap((p) => [p.x, p.z]),
      paper,
      1.25,
    )
  for (const p of planks) g.rect(p.x - 1, p.z - p.half, 2, 2 * p.half, paper)
  for (const [x, z] of cones) g.circle(x, z, 1.14, gold)
  for (const item of game.race.items) g.rect(item.s - 3, -30, 6, 4, item.taken ? empty : pink)
  const r = game.race.player
  c.translate(r.position, r.side)
  c.rotate(r.yaw)
  g.poly([5, 0, -3.5, 3.6, -2.3, 0, -3.5, -3.6], gold, dark, 1.6)
  c.restore()
}

function speak(
  g: Ink,
  game: Session,
  w: number,
  h: number,
  scale: number,
  cap: Point,
  rider: Point,
  clearance: number,
) {
  const { c } = g
  const { title, tip, beat } = coachLine(game)
  const tall = h > w
  const safeWidth = w - g.safeLeft - g.safeRight
  const width = Math.min(tall ? w - 116 : safeWidth * 0.46, 555 * scale)
  const height = 115 * scale
  // Anchor the callout to the HUD. Only draw a short speech tail when
  // the coach is in sight on the left, well clear of the rider.
  const x = tall ? 58 : g.safeLeft + Math.max(287 * scale, safeWidth * 0.43 - width / 2)
  const y = tall ? Math.max(clearance, 132 * scale) : 20 * scale
  const face = beat === 'now' ? gold : paper
  const accent = beat === 'win' ? gold : beat === 'now' ? pink : teal
  const top = y + height
  const base = clamp(cap.x, x + width * 0.21, x + width * 0.74)
  const distance = Math.hypot(cap.x - base, cap.y - top) / scale
  if (game.profile.motion && cap.y > top && cap.x < rider.x - 95 * scale && distance < 236) {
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
  g.portrait(game.race.training!.coach.avatar, -12, -3, 99, 100, 6)
  g.panel(-19, 79, 118, 35, accent, 6, dark, 4)
  g.label('Coach Mika', 40, 96, 22, dark, 'center', 104)
  const mid = (span + 77) / 2
  g.text(title, mid, 33, 43, dark, 'center', titleFont, span - 132)
  g.text(tip, mid, 77, 24, dark, 'center', bodyFont, span - 128)
  c.restore()
}

export function trainingHud(g: Ink, game: Session, w: number, h: number, unit: number, coach: Point, rider: Point) {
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
  const drillW = (touch ? 224 : 252) * scale
  const edge = margin + g.safeLeft
  const hot = g.hit('drills', edge, margin, drillW, keyH)
  g.plate(edge, margin, drillW, keyH, hot && !touch ? gold : paper, teal, 10 * scale, 5 * scale, 3 * scale)
  let left = edge + 17 * scale
  if (!touch) {
    g.key(
      pad ? 'RB' : Object.values(input.bindings).includes('KeyT') ? 'Tab' : 'T',
      left + 19 * scale,
      margin + keyH / 2,
      40 * scale,
      34 * scale,
      dark,
      paper,
    )
    left += 49 * scale
  }
  const midY = margin + keyH / 2
  g.text('Drills', left, midY, 38 * scale, dark, 'left', titleFont, drillW * 0.34)
  g.label(
    training.done.size + ' / ' + drills.length,
    edge + drillW - 17 * scale,
    midY,
    29 * scale,
    dark,
    'right',
    drillW * 0.29,
  )
  const retryX = tall ? edge + drillW + 21 * scale : edge
  const retryY = tall ? margin : margin + keyH + 15 * scale
  const retryW = touch ? 143 * scale : 157 * scale
  const replay = g.hit('restart', retryX, retryY, retryW, keyH)
  g.plate(retryX, retryY, retryW, keyH, replay && !touch ? shade : dark, pink, 10 * scale, 5 * scale, 3 * scale)
  if (!touch) g.key(pad ? 'LB' : 'R', retryX + 34 * scale, retryY + keyH / 2, 42 * scale, 34 * scale)
  g.text(
    'Retry',
    retryX + retryW / 2 + (touch ? 0 : 22 * scale),
    retryY + keyH / 2,
    33 * scale,
    paper,
    'center',
    titleFont,
    85 * scale,
  )
  if (game.introTraining)
    g.button(
      'riders',
      'Start season',
      edge,
      retryY + keyH + 15 * scale,
      348 * scale,
      keyH,
      pad ? 'RS' : 'Enter',
      true,
    )
  const clearance = margin + keyH + margin
  const mapW = tall ? 150 * scale : Math.min(175 * scale, w * 0.14)
  if (game.profile.motion) {
    const x = w - g.safeRight - margin - mapW * 0.53,
      y = tall ? h * 0.608 : margin + mapW * 0.34
    fieldMap(g, game, x, y, mapW)
    g.hit('drills', x - mapW * 0.5, y - mapW * 0.32, mapW, mapW * 0.64)
  }
  speak(g, game, w, h, scale, coach, rider, clearance)
  effortMeter(g, r, touch ? w / 2 : 158, tall ? h * 0.695 : h - margin - g.safeBottom, scale, game.profile.motion)
}

// A pit-board of optional drills. Picking one just sets up another run-in.
export function drillMenu(g: Ink, game: Session, w: number, h: number) {
  const t = game.race.training!
  const unit = Math.min(w / 1290, h / 780)
  const c = g.c
  g.rect(0, 0, w, h, dark + 'bd')
  c.save()
  const left = (w - unit * 1210) / 2,
    top = (h - unit * 728) / 2
  c.translate(left, top)
  c.scale(unit, unit)
  const width = 1210,
    height = 728
  g.rect(0, 0, width, height, paper)
  mesh(g, false)
  g.headline('Training', 36, 65, 84, width - 312)
  const touch = game.input.usingTouch,
    pad = game.input.usingPad
  const hit = (key: 'resume' | 'drill' | 'title', x: number, y: number, dx: number, dy: number, i?: number) =>
    g.hit(key, left + x * unit, top + (y - (touch ? 8 : 0)) * unit, dx * unit, (dy + (touch ? 16 : 0)) * unit, i)
  const bx = width - 218
  const back = hit('resume', bx, 23, 191, 88)
  g.plate(bx, 23, 191, 88, back ? gold : dark, pink, 10)
  g.text('Ride', bx + 94, 67, 47, back ? dark : paper, 'center')
  const px = 438
  const py = 135
  const row = 93,
    col = (width - px - 16) / 2
  fieldMap(g, game, 222, 211, 322)
  g.label(t.done.size + ' of ' + drills.length + ' done', 222, 322, 32, dark, 'center')
  const x = 48,
    y = 577
  const bw = 336
  const leave = hit('title', x, y, bw, 84)
  g.plate(x, y, bw, 84, leave ? gold : dark, teal, 11)
  g.text('Exit to title', x + bw / 2, y + 42, 37, leave ? dark : paper, 'center', titleFont, bw - 30)
  g.label(
    touch ? 'Tap a drill to line up' : pad ? 'D-pad to pick    A to ride' : 'Arrows to pick    J to ride',
    417,
    67,
    27,
    dark,
    'left',
    450,
  )
  drills.forEach(({ id, label }, i) => {
    const x = id === 'turns' || id === 'hill' ? 47 : px + col * (i % 2)
    const y = id === 'turns' ? 363 : id === 'hill' ? 363 + row : py + Math.floor(i / 2) * row
    const wide = col - 21,
      dy = row - 18
    const selected = (hit('drill', x, y, wide, dy, i) && !touch) || (!touch && game.cursor === i)
    const bg = selected ? gold : dark,
      ink = selected ? dark : paper
    g.plate(x, y, wide, dy, bg, selected ? pink : teal, 11, 6, 3)
    g.circle(x + 37, y + dy / 2, 16, t.done.has(id) ? aqua : shade, ink, 3)
    if (t.done.has(id)) g.line([x + 30, y + dy / 2, x + 36, y + dy / 2 + 7, x + 46, y + dy / 2 - 8], dark, 5)
    g.text(label, x + 70, y + dy / 2, 41, ink, 'left', titleFont, wide - 92)
  })
  c.restore()
}
