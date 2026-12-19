import { preview, type Preview } from '../game/preview.ts'
import type { Session } from '../game/session.ts'
import { trainingStage } from '../game/profile.ts'
import { stages } from '../game/stages.ts'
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
  const color = locked ? '#776f69' : stages[index].color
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
  g.label(lapMetres + ' m / lap', 0, 0, 23, ink, 'left', 92)
  g.poly([97, 7, 107, -8, 111, -1, 117, -11, 127, 7], color)
  g.label(peak + ' m', 177, 0, 23, ink, 'right', 45)
  c.restore()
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
  g.line([-54, -3, -54, -11, -49, -16, -41, -16, -36, -11, -36, -3], paper, 5)
  g.rect(-59, -5, 28, 20, paper)
  g.circle(-45, 3, 4, dark)
  g.rect(-47, 4, 4, 7, dark)
  g.text('Locked', 19, 0, 36, paper, 'center', titleFont, 88)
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
  g.line(path, stages[index].color, 4.4, true)
  markings(g, track, false)
  const sign = reversed ? -1 : 1
  for (let i = 0; i < 3; i++) {
    const k = ((Math.floor(256 * (i / 3 + beat)) * sign + 512) % 256) * 2
    const next = (k + 4 * sign + 512) % 512
    c.save()
    c.translate(path[k], path[k + 1])
    c.rotate(Math.atan2(path[next + 1] - path[k + 1], path[next] - path[k]))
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
  const cols = game.stageColumns
  const span = Math.min(w - 116, 1356)
  const rows = Math.ceil((stages.length + 1) / cols)
  const rowH = Math.min(209, (h - 289) / rows)
  const step = span / cols
  const height = rows * rowH
  const x = (w - span) / 2
  const y = (h - height) / 2 - 9
  const record = game.profile.records[index * 2 + Number(game.reversed)]
  const timer =
    practice || game.locked
      ? ''
      : record.lap
        ? 'Best lap  ' + duration(record.lap) + '    /    Race  ' + duration(record.race)
        : stages[index].tip
  g.rect(0, 0, w, h, paper)
  mesh(g, false)
  g.checkers(x + 6, y - 35, Math.floor(span / 11), 11, pink)
  g.headline('CHOOSE A STAGE', x + 7, y - 89, 76, 544)
  if (!touch)
    g.label(pad ? 'D-pad  /  Select' : 'Arrow keys  /  Select', x + span - 260, y - 86, 25, dark, 'right', 260)
  // Leave a thumb-sized target above the checks even on short screens.
  const backH = touch ? 90 : 57
  g.button('back', 'Back', x + span - 214, y - (87.5 + backH / 2), 201, backH, pad ? 'B' : 'Esc')
  for (let i = trainingStage; i < stages.length; i++) {
    const field = i === trainingStage
    const stage = stages[i]
    const slot = i + 1
    const a = x + (slot % cols) * step + 10
    const b = y + Math.floor(slot / cols) * rowH + 10
    const width = step - 20,
      ht = rowH - 20
    const chosen = i === index
    const over = g.hit('selectStage', a, b, width, ht, i)
    const locked = i >= game.profile.unlocked
    const pickedColor = chosen ? gold : over ? teal : locked ? '#958d85' : dark
    const flip = chosen ? game.reversed : i === game.stageIndex ? game.reverse : game.profile.reverse[i]
    if (chosen) g.panel(a + 5, b + 8, width + 3, ht + 1, pink, 14, dark, 4)
    g.panel(a, b, width, ht, locked ? '#d4cbbd' : chosen || over ? shade : dark, 14, pickedColor, chosen ? 12 : 5)
    const beat = chosen && game.profile.motion ? Math.sin(game.clock * 5.4) : 0
    if (field) {
      const unit = Math.min(ht / 150, 1.3)
      trainingBadge(g, a + width * 0.27, b + ht / 2, Math.min(ht * 0.94, width * 0.33), beat)
      g.c.save()
      g.c.translate(a + width * 0.705, b + ht * 0.49)
      g.c.rotate(-0.055)
      g.text('GET', 0, -ht * 0.18, 47 * unit, teal, 'center', titleFont, width * 0.41)
      g.text('TRAINED', 0, ht * 0.154, 64 * unit, chosen ? gold : paper, 'center', titleFont, width * 0.45)
      g.c.restore()
      continue
    }
    const scale = Math.min(1, ht / 191)
    const heading = Math.min(1, Math.max(0.87, ht / 171))
    const mapWidth = Math.min((ht - 85 * scale) * 1.8, width * 0.45)
    g.text('0' + (i + 1), a + 26, b + 34 * heading, 42 * heading, locked ? '#736b67' : stage.color)
    g.text(
      stage.name,
      a + 83 * heading,
      b + 34 * heading,
      44 * heading,
      locked ? '#494240' : chosen ? gold : paper,
      'left',
      titleFont,
      width - 169 * heading,
    )
    const textX = a + width * 0.269
    const cy = b + ht * 0.62
    if (locked) {
      lockedRoute(g, i, textX, cy, mapWidth, Math.min(ht / 178, width / 420))
    } else {
      map(g, i, textX, cy, mapWidth, flip, chosen && game.profile.motion ? (game.clock * 0.18) % 1 : 0)
      if (game.profile.cleared[i]) {
        const cx = a + width - 43 * heading,
          cy = b + 36 * heading
        g.circle(cx, cy, 23 * heading, teal)
        g.line(
          [cx - 11 * heading, cy, cx - 3 * heading, cy + 8 * heading, cx + 11 * heading, cy - 9 * heading],
          dark,
          6 * heading,
        )
      } else stageBadge(g, i, a + width - 41 * heading, b + 37 * heading, 54 * heading, beat)
    }
    const tx = a + width * 0.738
    const statsWidth = width * 0.4
    g.label(
      stage.region + (!locked && flip ? ' / Reverse' : ''),
      tx,
      b + ht * 0.407,
      28 * scale,
      locked ? '#494240' : paper,
      'center',
      statsWidth,
    )
    elevation(g, i, flip, tx - statsWidth / 2, b + ht * 0.735, statsWidth, ht * 0.23, locked)
  }
  const footer = y + height
  tear(g, w, h, footer + 4, false)
  const status = practice ? 'Train' : 'Start race'
  if (timer) g.label(timer, x + 19, footer + 61, 30, paper, 'left', 548)
  const buttonY = footer + 23
  const buttonH = 74
  const toggleX = x + span - 734,
    toggleW = 316
  if (game.locked) {
    const remaining = index - game.profile.unlocked + 1
    g.label(
      remaining + (remaining === 1 ? ' more clear' : ' more clears'),
      x + span - 274,
      buttonY + buttonH / 2,
      40,
      gold,
      'center',
    )
    return
  }
  if (!practice)
    g.button(
      'direction',
      game.reversed ? 'Forward' : 'Reverse',
      toggleX,
      buttonY,
      toggleW,
      buttonH,
      pad ? 'X' : 'Tab',
      false,
    )
  g.button('confirmStage', status, x + span - 401, buttonY, 391, buttonH, '', true)
}
