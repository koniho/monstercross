import { tr } from '../i18n/index.ts'
import { preview, previewArrow, type Preview } from '../game/preview.ts'
import type { Session } from '../game/session.ts'
import { clearsNeeded, trainingStage } from '../game/profile.ts'
import { stageCards, stageColumns } from '../game/selection.ts'
import { alleyStage, raceStages } from '../game/stages.ts'
import { alleyBadge, stageBadge, trainingBadge } from './badges.ts'
import { dark, gold, paper, pink, teal, rose, shade, duration, titleFont, type Ink } from './ink.ts'
import { mesh, tear } from './flyer.ts'

function markings(g: Ink, track: Preview, small: boolean) {
  const color = small ? rose : paper
  for (const part of track.highlights) g.line(part, color, small ? 2 : 2.6)
  for (const stripe of track.gates) {
    g.line(stripe, dark, 4)
    g.line(stripe, gold, 2.6)
  }
}

function elevation(
  g: Ink,
  index: number,
  reversed: boolean,
  x: number,
  y: number,
  width: number,
  height: number,
  locked: boolean,
) {
  const { c } = g
  const { profile, peak, lapMetres } = preview(index)
  const color = locked ? '#776f69' : raceStages[index].color
  const ink = locked ? '#48413f' : paper
  // Project to points before drawing so the stroke stays the same weight
  // on steep faces and flat stretches. All cards use the same 32 m scale.
  const line = profile.map((v, i) => (i % 2 ? y - (height * v) / 32 : x + width * (reversed ? 1 - v / 50 : v / 50)))
  g.poly(line, color + '66')
  g.line([x, y, x + width, y], color + '88', 2)
  g.line(line, color, 4)
  c.save()
  c.translate(x, y + 0.12 * width)
  c.scale(width / 176, width / 176)
  g.label(lapMetres + ' m / ' + tr('LAP').toLowerCase(), 0, 0, 23, ink, 'left', 92)
  g.poly([97, 7, 107, -8, 111, -1, 117, -11, 127, 7], color)
  g.label(peak + ' m', 177, 0, 23, ink, 'right', 45)
  c.restore()
}

function padlock(g: Ink, x: number, y: number, color: string) {
  g.line([x - 9, y - 3, x - 9, y - 11, x - 4, y - 16, x + 4, y - 16, x + 9, y - 11, x + 9, y - 3], color, 5)
  g.rect(x - 14, y - 5, 28, 20, color)
  g.circle(x, y + 3, 4, dark)
  g.rect(x - 2, y + 4, 4, 7, dark)
}

function lockedRoute(g: Ink, index: number, x: number, y: number, width: number, size: number) {
  const { c } = g
  c.save()
  c.translate(x, y)
  c.scale(width / 110, width / 110)
  g.line(preview(index).path, '#a49b90', 4, true)
  c.restore()
  c.save()
  c.translate(x, y)
  c.rotate(-0.075)
  c.scale(size, size)
  g.panel(-77, -24, 154, 48, dark, 6, '#e3d8c7', 5)
  padlock(g, -45, 0, paper)
  g.text(tr('Locked'), 19, 0, 36, paper, 'center', titleFont, 88)
  c.restore()
}

export function radioMap(g: Ink, game: Session, x: number, y: number, scale: number) {
  const { course, riders } = game.race
  const c = g.c
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  const track = preview(course.alley ? 'alley' : course.stage)
  g.panel(-59, -31, 122, 66, pink, 5, dark, 1.6)
  g.panel(-61, -33, 122, 66, dark, 5, paper, 1)
  g.line(track.path, teal, course.alley ? 2.1 : 3.4, true)
  for (const cut of track.cuts) g.line(cut, paper, 1.35)
  c.globalAlpha = 0.58
  markings(g, track, true)
  c.globalAlpha = 1
  for (const rider of [...riders].reverse()) {
    const f = course.frame(rider.position, rider.side)
    const px = (f.x - track.centerX) * track.scale
    const pz = (f.z - track.centerZ) * track.scale
    if (rider.id) {
      g.rect(px - 2.3, pz - 2.3, 4.6, 4.6, dark)
      g.rect(px - 1.65, pz - 1.65, 3.3, 3.3, paper)
    } else g.circle(px, pz, 4.2, gold, dark, 2)
  }
  c.restore()
}

function map(g: Ink, index: number, x: number, y: number, size: number, reversed: boolean, beat: number) {
  const { c } = g
  const track = preview(index)
  const { path } = track
  c.save()
  c.translate(x, y)
  c.scale(size / 110, size / 110)
  g.line(path, dark, 7.5, true)
  g.line(path, raceStages[index].color, index === alleyStage ? 2.4 : 4.4, true)
  for (const cut of track.cuts) g.line(cut, paper, 1.45)
  markings(g, track, false)
  for (let i = 0; i < 3; i++) {
    const arrow = previewArrow(track, i / 3 + beat, reversed)
    c.save()
    c.translate(arrow.x, arrow.y)
    c.rotate(arrow.angle)
    g.poly([6, 0, -4.8, 5, -2, 0, -4.8, -5], paper, dark, 2.5)
    c.restore()
  }
  g.rect(path[0] - 3.5, path[1] - 3.5, 7, 7, pink)
  g.checkers(path[0] - 3, path[1] - 3, 3, 2, paper)
  c.restore()
}

export function circuit(g: Ink, game: Session, w: number, h: number) {
  const index = game.pickedStage
  const practice = index === trainingStage
  const pad = game.input.usingPad
  const touch = game.input.usingTouch
  const span = Math.min(w - 116, 1620)
  const rows = 2
  const rowH = Math.min(262, (h - 289) / rows)
  const step = span / stageColumns
  const height = rows * rowH
  const x = (w - span) / 2
  const y = (h - height) / 2 - 9
  const record = game.profile.records[index * 2 + Number(game.reversed)]
  const timer =
    practice || game.locked
      ? ''
      : record.lap
        ? tr('Best lap  {lap}    /    Race  {time}', { lap: duration(record.lap), time: duration(record.race) })
        : tr(raceStages[index].tip)
  g.rect(0, 0, w, h, paper)
  mesh(g, false)
  g.checkers(x + 6, y - 35, Math.floor(span / 11), 11, pink)
  g.headline(tr('CHOOSE A STAGE'), x + 7, y - 89, 76, 544)
  if (!touch)
    g.label(
      pad ? tr('D-pad  /  Select') : tr('Arrow keys  /  Select'),
      x + span - 260,
      y - 86,
      25,
      dark,
      'right',
      260,
    )
  // Leave a thumb-sized target above the checks even on short screens.
  const backH = touch ? 90 : 57
  g.button('back', tr('Back'), x + span - 214, y - (87.5 + backH / 2), 201, backH, pad ? 'B' : 'Esc')
  for (const { id: i, col, row, round } of stageCards) {
    const field = i === trainingStage
    const alley = i === alleyStage
    const stage = raceStages[i]
    const a = x + col * step + 10
    const b = y + row * rowH + 10
    const width = step - 20,
      ht = (alley ? height : rowH) - 20
    const chosen = i === index
    const over = g.hit('selectStage', a, b, width, ht, i)
    const locked = clearsNeeded(game.profile, i) > 0
    const pickedColor = chosen ? gold : over ? teal : locked ? '#958d85' : dark
    const flip = chosen ? game.reversed : game.stageDirection(i)
    if (chosen) g.panel(a + 5, b + 8, width + 3, ht + 1, pink, 14, dark, 4)
    g.panel(a, b, width, ht, locked ? '#d4cbbd' : chosen || over ? shade : dark, 14, pickedColor, chosen ? 12 : 5)
    const beat = chosen && game.profile.motion ? Math.sin(game.clock * 5.4) : 0
    const center = a + width / 2
    if (field) {
      trainingBadge(g, center, b + ht * 0.34, Math.min(width * 0.65, ht * 0.56), beat)
      g.c.save()
      g.c.translate(center, b + ht * 0.78)
      g.c.rotate(-0.055)
      const [top, ...bottom] = tr('GET TRAINED').split(' ')
      g.text(top, 0, -20, 39, teal, 'center', titleFont, width * 0.82)
      g.text(bottom.join(' '), 0, 20, 52, chosen ? gold : paper, 'center', titleFont, width * 0.82)
      g.c.restore()
      continue
    }
    const text = locked ? '#494240' : paper
    const region = stage.region + (!locked && flip ? ' / ' + tr('Reverse') : '')
    // Alley Cat's taller card displays roughly twice as much road in pixels.
    const motion = chosen && game.profile.motion ? (game.clock * (alley ? 0.09 : 0.18)) % 1 : 0
    if (alley) {
      const accent = locked ? '#766d65' : teal
      const artSize = Math.min(width * 0.76, ht * 0.33)
      g.panel(center - width * 0.31, b + 17, width * 0.62, 37, locked ? '#a69d94' : pink, 7)
      g.label(tr('BONUS'), center, b + 35, 29, locked ? dark : paper, 'center', width * 0.5)
      alleyBadge(g, center, b + ht * 0.3, artSize, beat, locked)
      g.text(stage.name, center, b + ht * 0.525, 58, chosen ? gold : text, 'center', titleFont, width * 0.84)
      g.label(region, center, b + ht * 0.607, 25, text, 'center', width - 35)
      const cy = b + ht * 0.76
      if (locked) lockedRoute(g, i, center, cy, width * 0.87, 0.89)
      else map(g, i, center, cy, Math.min(width, ht * 0.41), flip, motion)
      g.label(
        tr('1 LAP  /  {distance} M', { distance: preview(i).lapMetres }),
        center,
        b + ht - 31,
        29,
        accent,
        'center',
        width * 0.8,
      )
      continue
    }
    if (round) {
      g.text('0' + round, a + 29, b + 30, 32, locked ? '#736b67' : stage.color, 'center', titleFont, 28)
      g.text(stage.name, a + 51, b + 30, 36, chosen ? gold : text, 'left', titleFont, width - 64)
    } else g.text(stage.name, center, b + 30, 36, chosen ? gold : text, 'center', titleFont, width - 31)
    g.label((round ? '' : tr('Extra') + ' / ') + region, center, b + 63, 25, text, 'center', width - 35)
    const cy = b + ht * 0.51
    if (locked) {
      lockedRoute(g, i, center, cy, width * 0.59, 0.89)
    } else {
      map(g, i, a + width * 0.36, cy, width * 0.555, flip, motion)
      const cx = a + width * 0.8
      if (game.profile.cleared[i]) {
        g.circle(cx, cy, 24, teal)
        g.line([cx - 11, cy, cx - 3, cy + 8, cx + 11, cy - 9], dark, 6)
      } else stageBadge(g, i, cx, cy, 61, beat)
    }
    const statsWidth = width * 0.8
    elevation(g, i, flip, center - statsWidth / 2, b + ht - 48, statsWidth, 39, locked)
  }
  const footer = y + height
  tear(g, w, h, footer + 4, false)
  const status = practice ? tr('Train') : game.profile.shopDue ? tr('Bike shop') : tr('Start race')
  if (timer) g.label(timer, x + 19, footer + 61, 30, paper, 'left', 548)
  const buttonY = footer + 23
  const buttonH = 74
  const toggleX = x + span - 734,
    toggleW = 316
  if (game.locked) {
    const remaining = clearsNeeded(game.profile, index)
    g.label(
      tr(remaining === 1 ? '{count} more clear' : '{count} more clears', { count: remaining }),
      x + span - 274,
      buttonY + buttonH / 2,
      40,
      gold,
      'center',
    )
    return
  }
  if (!practice && !game.reverseUnlocked) {
    const center = toggleX + toggleW / 2
    padlock(g, center - 76, buttonY + 17, gold)
    g.text(tr('Reverse'), center + 19, buttonY + 18, 40, gold, 'center', titleFont)
    g.label(tr('Finish a season'), center, buttonY + 58, 30, paper, 'center', toggleW)
  } else if (!practice)
    g.button(
      'direction',
      game.reversed ? tr('Forward') : tr('Reverse'),
      toggleX,
      buttonY,
      toggleW,
      buttonH,
      pad ? 'X' : 'Tab',
      false,
    )
  g.button('confirmStage', status, x + span - 401, buttonY, 391, buttonH, '', true)
}
