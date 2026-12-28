import { tr } from '../i18n/index.ts'
import { preview, previewArrow, type Preview } from '../game/preview.ts'
import type { Session } from '../game/session.ts'
import { keyName } from '../keyboard.ts'
import { clearsNeeded, roster, trainingStage } from '../game/profile.ts'
import { stageCards, stageColumns } from '../game/selection.ts'
import { alleyStage, raceStages } from '../game/stages.ts'
import { stageBadge, trainingBadge } from './badges.ts'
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
    } else g.circle(px, pz, 4.2, game.race.markerColor, dark, 2)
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

function routePicker(g: Ink, game: Session, x: number, y: number, width: number) {
  const unlocked = game.reverseUnlocked
  const touch = game.input.usingTouch
  const hint = unlocked && !touch
  const labelW = Math.min(width * 0.26, 188)
  const center = x + labelW / 2
  g.label(tr('All stages'), center, y - (hint ? 17 : 0), 31, dark, 'center', labelW - 16)
  if (hint) g.key(game.input.usingPad ? 'X' : 'Tab', center, y + 17, 56, 29, dark, paper)

  const left = x + labelW
  const half = (width - labelW) / 2
  const h = touch || !unlocked ? 80 : 64
  g.plate(left, y - h / 2, half * 2, h, dark, teal, 14, 5, 3)
  for (const i of [0, 1]) {
    const a = left + half * i
    const selected = i === Number(game.reversed)
    const locked = i === 1 && !unlocked
    const over = unlocked && g.hit('direction', a, y - 45, half, 90, i)
    if (selected || over) g.panel(a + (i ? -6 : 3), y - h / 2 + 3, half + 3, h - 6, selected ? gold : teal, 13)
    const color = selected || over ? dark : paper
    const inset = selected || locked ? 31 : 0
    if (selected) g.line([a + 18, y - 1, a + 27, y + 8, a + 42, y - 10], dark, 6)
    if (locked) {
      padlock(g, a + 27, y - 13, gold)
      g.label(tr('Finish a season'), a + half / 2, y + 19, 24, gold, 'center', half - 27)
    }
    g.text(
      tr(i ? 'Reverse route' : 'Standard route'),
      a + (half + inset) / 2,
      y - (locked ? 14 : 0),
      locked ? 33 : 39,
      color,
      'center',
      titleFont,
      half - inset - 36,
    )
  }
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
  const reverse = game.reversed
  g.rect(0, 0, w, h, paper)
  mesh(g, false)
  g.checkers(x + 6, y - 35, Math.floor(span / 11), 11, pink)
  const titleW = Math.min(335, span * 0.224)
  g.headline(tr('JUST RACE!'), x + 7, y - 89, 68, titleW)
  const left = x + titleW + 26
  const riderW = Math.min(323, span * 0.222)
  const over = g.hit('riders', left, y - 132, riderW, 90)
  g.plate(left, y - 129, riderW, 80, over ? teal : dark, teal, 10, 4, 3)
  g.portrait(game.riderIndex, left + 8, y - 126, 73, 73, 5, true)
  g.text(roster[game.riderIndex].name, left + 93, y - 104, 34, over ? dark : paper, 'left', titleFont, riderW - 110)
  g.label(tr('Change rider'), left + 93, y - 69, 23, over ? dark : gold, 'left', riderW - (touch ? 108 : 164))
  if (!touch) g.key(pad ? 'RB' : keyName('KeyR'), left + riderW - 36, y - 70, 43, 28, paper, dark)
  const pickerW = Math.min(748, span - titleW - riderW - 286)
  routePicker(g, game, x + span - 245 - pickerW, y - 87.5, pickerW)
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
      ht = rowH - 20
    const chosen = i === index
    const over = g.hit('selectStage', a, b, width, ht, i)
    const locked = clearsNeeded(game.profile, i) > 0
    const pickedColor = chosen ? gold : over ? teal : locked ? '#958d85' : dark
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
    const motion = chosen && game.profile.motion ? (game.clock * 0.18) % 1 : 0
    if (alley) {
      g.text(stage.name, center, b + 30, 36, chosen ? gold : text, 'center', titleFont, width - 31)
      g.label(tr('BONUS') + '  /  ' + stage.region, center, b + 63, 25, text, 'center', width - 35)
    } else {
      g.text('0' + round, a + 29, b + 30, 32, locked ? '#736b67' : stage.color, 'center', titleFont, 28)
      g.text(stage.name, a + 51, b + 30, 36, chosen ? gold : text, 'left', titleFont, width - 64)
      g.label(stage.region, center, b + 63, 25, text, 'center', width - 35)
    }
    const cy = b + ht * 0.51
    if (locked) {
      lockedRoute(g, i, center, cy, width * 0.59, 0.89)
    } else {
      map(g, i, a + width * 0.36, cy, width * 0.555, reverse, motion)
      const cx = a + width * 0.8
      if (game.profile.cleared[i]) {
        g.circle(cx, cy, 24, teal)
        g.line([cx - 11, cy, cx - 3, cy + 8, cx + 11, cy - 9], dark, 6)
      } else stageBadge(g, i, cx, cy, 61, beat)
    }
    if (alley) {
      g.label(
        tr('1 LAP  /  {distance} M', { distance: preview(i).lapMetres }),
        center,
        b + ht - 35,
        29,
        locked ? text : teal,
        'center',
        width * 0.8,
      )
      continue
    }
    const statsWidth = width * 0.8
    elevation(g, i, reverse, center - statsWidth / 2, b + ht - 48, statsWidth, 39, locked)
  }
  const footer = y + height
  tear(g, w, h, footer + 4, false)
  const status = practice ? tr('Train') : game.profile.shopDue ? tr('Bike shop') : tr('Start race')
  if (!practice && !game.locked) {
    const record = game.profile.records[index * 2 + Number(reverse)]
    const tip = record.lap
      ? tr('Best lap  {lap}    /    Race  {time}', { lap: duration(record.lap), time: duration(record.race) })
      : tr(reverse ? 'Same start line. Race the other way.' : raceStages[index].tip)
    g.label(tip, x + 19, footer + 61, 30, paper, 'left', span - (touch ? 460 : 765))
  }
  if (!touch)
    g.label(
      pad ? tr('D-pad  /  Select') : tr('Arrow keys  /  Select'),
      x + span - 450,
      footer + 61,
      25,
      teal,
      'right',
      260,
    )
  const buttonY = footer + 23
  const buttonH = 74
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
  g.button('confirmStage', status, x + span - 401, buttonY, 391, buttonH, '', true)
}
