import { keyName } from '../keyboard.ts'
import { displayDate, tr } from '../i18n/index.ts'
import { points, prizes, roster } from '../game/profile.ts'
import { categories, catUp, eventAt, highestCategory, roundAt, schedule, promoted } from '../game/season.ts'
import { printDate } from '../game/photos.ts'
import type { Session } from '../game/session.ts'
import { mesh, tear } from './flyer.ts'
import {
  aqua,
  dark,
  duration,
  empty,
  flyerFont,
  gold,
  type Ink,
  money,
  ordinal,
  paper,
  pink,
  shade,
  teal,
  titleFont,
} from './ink.ts'

export function categoryPicker(g: Ink, game: Session, x: number, y: number) {
  const { usingPad: pad, usingTouch: touch } = game.input
  const max = game.maxCategory
  const focus = touch || game.riderRow === 'category'
  g.label(tr('Category'), x + 6, y + 415, 26, dark)
  const goal =
    game.category === categories.length - 1 ? tr('Win the World Cup') : tr('{count} pts to Cat Up', { count: catUp })
  g.label(game.notice || goal, x + 651, y + 415, 25, dark, 'right', 482)
  categories.forEach((name, i) => {
    const a = x + 6 + 220 * i
    const selected = game.category === i
    const locked = i > max
    const over = g.hit('category', a - 5, y + 433, 210, 96, i)
    const fg = locked ? empty : selected || over ? dark : paper
    g.plate(
      a,
      y + 440,
      200,
      80,
      locked ? '#d7cbbb' : selected ? (focus ? gold : aqua) : over ? teal : dark,
      selected && focus ? pink : teal,
      11,
      5,
      4,
    )
    if (locked) {
      g.line(
        [a + 18, y + 478, a + 18, y + 467, a + 23, y + 462, a + 30, y + 462, a + 34, y + 467, a + 34, y + 478],
        fg,
        4,
      )
      g.rect(a + 14, y + 475, 24, 19, fg)
      g.circle(a + 26, y + 483, 3, paper)
    }
    g.text(tr(name), a + (locked ? 115 : 100), y + 480, 40, fg, 'center', titleFont, locked ? 133 : 170)
  })
  g.button(
    'startSeason',
    game.firstPlay ? tr('Next') : tr('Race!'),
    x + 100,
    y + 604,
    460,
    88,
    pad ? 'A' : keyName('KeyJ'),
    true,
  )
}

export function replaceSeason(g: Ink, game: Session, w: number, h: number) {
  const run = game.profile.seasons.active!
  const cx = w / 2,
    cy = h / 2
  g.rect(0, 0, w, h, dark)
  g.dots(0, 0, w, h, shade, 17, 5)
  g.plate(cx - 487, cy - 220, 974, 440, paper, pink, 26, 15)
  g.checkers(cx - 387, cy - 178, 70, 11, teal)
  g.headline(tr('REPLACE SEASON?'), cx, cy - 80, 78, 797, 'center')
  g.label(
    roster[run.avatar].name + '  /  ' + tr(categories[run.category]) + '  /  ' + roundAt(run.results.length),
    cx,
    cy - 6,
    36,
    dark,
    'center',
  )
  g.label(tr('Choosing Race! replaces this season and its bike.'), cx, cy + 39, 27, dark, 'center', 790)
  g.button(
    'title',
    tr('Back'),
    w - g.safeRight - 246,
    30,
    216,
    game.input.usingTouch ? 90 : 60,
    game.input.usingPad ? 'B' : 'Esc',
  )
  g.button('continueSeason', tr('Resume season'), cx - 390, cy + 83, 376, 90, '', !game.cursor)
  g.button('replaceSeason', tr('New season'), cx + 10, cy + 83, 370, 90, '', !!game.cursor)
}

type Sheet = NonNullable<Session['sheet']>
const playerName = (sheet: Sheet, id: number) =>
  id === 0 ? tr('You') : roster[id === sheet.run.avatar ? 0 : id].name

// The stamped result is always the season total. The time belongs to this
// particular race and is never combined across courses.
function log(g: Ink, sheet: Sheet, x: number, y: number, w: number) {
  const { run } = sheet
  const cols = [0.095, 0.59, 0.768, 0.943].map((n) => x + n * w)
  g.rect(x, y, w, 43, dark)
  for (const [i, name] of [tr('Race'), tr('Place'), tr('Time'), tr('Points')].entries())
    g.label(name, cols[i], y + 20, 25, aqua, i ? 'right' : 'left')
  schedule.forEach((stage, i) => {
    const row = run.results[i] ?? (stage === 'alley' ? run.earlyAlley : undefined)
    const cy = y + 64 + i * 40
    const bonus = stage === 'alley'
    const next = i === run.results.length
    const bg = bonus ? aqua : next ? gold : i % 2 ? '#e7d9c6' : paper
    g.rect(x, cy - 20, w, 40, bg)
    const ink = row || next || bonus ? dark : '#796d66'
    g.label(bonus ? '★' : String(i + 1), x + w * 0.046, cy, 25, ink, 'center', 36)
    g.text(row?.retired ?? eventAt(i).name, cols[0], cy, 30, ink, 'left', titleFont, bonus ? w * 0.16 : w * 0.381)
    if (bonus)
      g.label(
        row ? tr('{amount} cash', { amount: money(row.cash + prizes[row.order.indexOf(0)]) }) : tr('Cash only'),
        x + w * 0.264,
        cy,
        23,
        ink,
        'left',
        w * 0.2,
      )
    if (!row) {
      g.label(next ? tr('Next up') : bonus ? tr('Unsanctioned') : '—', cols[3], cy, 24, ink, 'right', w * 0.39)
      return
    }
    const place = row.order.indexOf(0)
    if (place === 0) g.panel(cols[1] - 55, cy - 16, 66, 32, gold, 7)
    g.label(ordinal(place + 1), cols[1], cy, 27, ink, 'right')
    g.label(duration(row.times[0]), cols[2], cy, 27, ink, 'right', w * 0.16)
    g.label(bonus ? '—' : String(points[place]), cols[3], cy, 27, ink, 'right', w * 0.154)
  })
}

function standings(g: Ink, sheet: Sheet, x: number, y: number, w: number) {
  const { run, stats } = sheet
  g.rect(x, y, w, 43, dark)
  const cols = [0.146, 0.525, 0.665, 0.839, 0.957].map((n) => x + n * w)
  for (const [i, name] of [tr('Rider'), tr('W – L'), tr('Win %'), tr('Avg gap'), tr('Pts')].entries())
    g.label(name, cols[i], y + 20, 25, aqua, i ? 'right' : 'left')
  stats.order.forEach((id, i) => {
    const opp = stats.rivals.find((r) => r.id === id)
    const cy = y + 66 + i * 45
    g.rect(x, cy - 22.5, w, 45, !id ? gold : i % 2 ? '#e7d9c6' : paper)
    g.label(ordinal(i + 1), x + 31, cy, 23, dark, 'center')
    g.portrait(opp?.avatar ?? run.avatar, x + w * 0.088, cy - 15, 32, 31, 2)
    g.text(playerName(sheet, id), cols[0], cy, 29, dark, 'left', titleFont, w * 0.206)
    if (opp) {
      g.label(opp.wins + ' – ' + opp.losses, cols[1], cy, 26, dark, 'right')
      g.label(Math.round((100 * opp.wins) / stats.rounds.length) + '%', cols[2], cy, 25, dark, 'right')
      g.label(
        opp.margin === undefined ? '—' : (opp.margin >= 0 ? '+' : '') + opp.margin.toFixed(2) + 's',
        cols[3],
        cy,
        25,
        dark,
        'right',
        w * 0.153,
      )
    }
    g.label(String(stats.scores[id]), cols[4], cy, 29, dark, 'right')
  })
}

function trend(g: Ink, sheet: Sheet, x: number, y: number, w: number) {
  const { stats } = sheet
  g.panel(x, y, w, 52, teal, 9, dark, 4)
  g.text(tr('Points per race'), x + 20, y + 26, 36, dark, 'left', titleFont, w * 0.55)
  const best = sheet.best
  if (best) {
    g.line([x + w * 0.625, y + 25, x + w * 0.665, y + 25], dark, 4)
    g.line([x + w * 0.675, y + 25, x + w * 0.715, y + 25], dark, 4)
  }
  g.label(
    best ? tr('Best {count} pts', { count: best.total }) : stats.rounds.length + ' / 8',
    x + w - 24,
    y + 25,
    26,
    dark,
    'right',
    w * 0.235,
  )
  const left = x + 45,
    bottom = y + 200
  const tick = (w - 77) / 7
  for (const n of [0, 5, 10, 15]) {
    const h = bottom - n * 8
    g.label(String(n), left - 13, h, 24, empty, 'right')
    g.line([left, h, x + w - 14, h], n === 0 ? dark : '#b9ac9d', n === 0 ? 3 : 1.5)
  }
  if (best) {
    g.c.save()
    g.c.setLineDash([11, 7])
    g.line(
      best.points.flatMap((pts, i) => [left + tick * i, bottom - pts * 8]),
      dark,
      4,
    )
    g.c.restore()
  }
  const line = stats.places.flatMap((place, i) => [left + tick * i, bottom - points[place] * 8])
  if (line.length > 2) {
    g.poly([left, bottom, ...line, line.at(-2)!, bottom], pink + '42')
    g.line(line, pink, 7)
  }
  for (let i = 0; i < 8; ++i) {
    const xx = left + i * tick
    g.label(String(i + 1), xx, bottom + 20, 26, dark, 'center')
    if (i < stats.places.length) g.circle(xx, line[2 * i + 1], 8, stats.places[i] === 0 ? gold : paper, dark, 4)
  }
}

function duel(g: Ink, sheet: Sheet, x: number, y: number, w: number) {
  const { stats } = sheet
  const { avatar, wins, losses, gap } = stats.nemesis
  const { target } = stats
  g.panel(x, y, w, 146, dark, 12)
  if (target) {
    g.panel(x + 2, y + 106, w - 4, 40, gold, 7)
    g.label(
      eventAt(target.slot).name +
        '  /  ' +
        tr('{time}s faster for {goal}', {
          time: target.time.toFixed(2),
          goal: target.goal
            ? tr(target.goal)
            : '+' + tr(target.gain === 1 ? '{count} pt' : '{count} pts', { count: target.gain }),
        }),
      x + w / 2,
      y + 125,
      27,
      dark,
      'center',
      w * 0.897,
    )
  }
  if (target) y -= 13
  g.portrait(avatar, x + 24, y + 21, target ? 89 : 103, target ? 89 : 103, 7)
  g.label(tr('Closest rival'), x + 146, y + (target ? 38 : 26), 22, aqua)
  g.text(roster[avatar].name, x + 146, y + 71, 46, paper, 'left', titleFont, w * 0.38)
  g.label(
    tr('{wins} W   /   {losses} L', { wins, losses }),
    x + 146,
    y + (target ? 99 : 114),
    target ? 22 : 26,
    paper,
  )
  g.label(
    gap === 0 ? tr('Tied') : tr(Math.abs(gap) === 1 ? '{count} pt' : '{count} pts', { count: Math.abs(gap) }),
    x + w - 29,
    y + 61,
    34,
    gold,
    'right',
    w * 0.24,
  )
  if (gap) g.label(gap > 0 ? tr('Behind you') : tr('Ahead of you'), x + w - 29, y + 99, 22, paper, 'right', w * 0.25)
}

function summary(g: Ink, sheet: Sheet, x: number, y: number, w: number, locked: boolean) {
  const { run, stats } = sheet
  g.panel(x, y, w, 109, dark, 14)
  g.portrait(run.avatar, x + 24, y + 13, 84, 83, 6, true)
  g.text(roster[run.avatar].name, x + 126, y + 39, 47, paper, 'left', titleFont, w * 0.164)
  g.label(
    tr(categories[run.category]) + (run.reverse ? '  /  ' + tr('Reverse') : ''),
    x + 126,
    y + 81,
    24,
    aqua,
    'left',
    w * 0.163,
  )
  const cells = [
    [tr('Place'), ordinal(stats.place)],
    [tr('Points'), String(stats.scores[0])],
    [tr('Wins'), String(stats.wins)],
    [tr('Podiums'), String(stats.podiums)],
  ]
  for (const [i, [label, value]] of cells.entries()) {
    const cx = x + w * (0.355 + 0.105 * i)
    g.line([cx - 0.054 * w, y + 26, cx - 0.062 * w, y + 84], empty, 3)
    g.label(label, cx, y + 27, 23, aqua, 'center')
    g.text(value, cx - 3, y + 70, 51, i === 1 ? gold : paper, 'center', titleFont, w * 0.087)
  }
  const cx = x + w * 0.861
  const done = run.results.length === schedule.length
  const left = catUp - stats.scores[0]
  const finalClass = run.category === categories.length - 1
  const won = finalClass ? stats.place === 1 : promoted(run)
  const gap = stats.scores[stats.order[0]] - stats.scores[0]
  const title = finalClass
    ? won
      ? tr('Leading')
      : gap
        ? tr(gap === 1 ? '{count} pt back' : '{count} pts back', { count: gap })
        : done
          ? tr('Lost on tie')
          : tr('Tied on points')
    : left > 0
      ? tr(
          done
            ? left === 1
              ? '{count} pt short'
              : '{count} pts short'
            : left === 1
              ? '{count} pt to go'
              : '{count} pts to go',
          { count: left },
        )
      : done && !locked
        ? tr('Cat Up!')
        : tr('Target hit!')
  const sub = locked
    ? tr('Dev  /  Locked')
    : finalClass
      ? tr('World Cup')
      : won
        ? tr('{category} unlocked', { category: tr(categories[run.category + 1]) })
        : tr('{count} pts to Cat Up', { count: catUp })
  g.c.save()
  g.c.translate(cx, y + 54)
  g.c.rotate(-0.036)
  g.plate(-w * 0.121, -42, w * 0.242, 85, won || (left <= 0 && !finalClass) ? gold : aqua, pink, 10, 5, 4)
  g.text(done && finalClass && won ? tr('Champion!') : title, 0, -13, 41, dark, 'center', flyerFont, w * 0.209)
  g.label(sub, 0, 22, 23, dark, 'center', w * 0.207)
  g.c.restore()
}

function pages(g: Ink, game: Session, x: number, y: number) {
  const count = game.profile.seasons.records.length
  if (count <= 1) return
  for (const side of [-1, 1]) {
    const cx = x + side * 115
    const hot = g.hit('browse', cx - 44, y - 44, 88, 88, side)
    g.plate(cx - 39, y - 36, 78, 72, hot ? gold : aqua, dark, 8, 4, 4)
    g.c.save()
    g.c.translate(cx, y)
    g.c.scale(side, 1)
    g.chevron(-13, -19, 26, 38, dark)
    g.c.restore()
  }
  g.label(game.recordIndex + 1 + ' / ' + count, x, y, 32, dark, 'center', 131)
}

export function seasonSheet(g: Ink, game: Session, w: number, h: number) {
  const { sheet, recordIndex, sheetMode, profile, input } = game
  const archive = sheetMode === 'archive',
    live = sheetMode === 'live'
  const margin = Math.max((w - 1530) / 2, 31 + Math.max(g.safeLeft, g.safeRight))
  const width = w - 2 * margin
  const top = (h - 810) / 2
  const foot = Math.min(h - g.safeBottom - 104, top + 692)
  const pad = input.usingPad
  const x = margin
  const key = pad ? 'A' : keyName('KeyJ')
  g.rect(0, 0, w, h, paper)
  mesh(g)
  g.poly([w * 0.58, 0, w, 0, w, h * 0.16], teal)
  g.line([w * 0.65, 0, w, h * 0.124], paper, 5)
  tear(g, w, h, foot - 26)
  if (!sheet) {
    g.checkers(w / 2 - 362, h / 2 - 208, 52, 14, pink)
    g.headline(tr('SEASON RECORDS'), w / 2, h / 2 - 74, 113, width * 0.79, 'center')
    g.label(tr('Finish a season to put your name on the sheet.'), w / 2, h / 2 + 33, 37, dark, 'center', w * 0.88)
    g.checkers(w / 2 - 362, h / 2 + 111, 52, 14, teal)
  } else {
    const { run } = sheet
    const date = profile.seasons.records[recordIndex]?.completed
    const title = archive ? tr('SEASON RECORDS') : live ? tr('STANDINGS') : tr('SEASON RESULTS')
    g.headline(title, x + 8, top + 60, 74, width * 0.48)
    if (archive) pages(g, game, x + width * 0.612, top + 61)
    const stamp = live ? tr('In progress') : displayDate(printDate(new Date(date)))
    g.panel(x + width * 0.754, top + 32, width * 0.243, 60, gold, 11, dark, 5)
    g.label(stamp, x + width * 0.875, top + 60, 32, dark, 'center', width * 0.217)
    summary(g, sheet, x, top + 118, width, game.access === 'locked')
    const tableWidth = width * 0.577
    const gap = width * 0.032
    const a = x + tableWidth + gap
    const b = width - tableWidth - gap
    const cy = top + 248
    if (game.showRivals) standings(g, sheet, x, cy, tableWidth)
    else log(g, sheet, x, cy, tableWidth)
    trend(g, sheet, a, cy, b)
    duel(g, sheet, a, cy + 254, b)
    if (!live && !profile.seasons.active && highestCategory(profile.seasons, run.avatar) > run.category)
      g.button(
        'catUp',
        tr(categories[run.category + 1]),
        x + width * 0.472,
        foot,
        width * 0.211,
        83,
        pad ? 'RB' : keyName('KeyK'),
      )
  }
  const mainX = x + width * 0.697
  const buttonWidth = width * 0.303
  const active = profile.seasons.active
  if (!live) g.button('leaveRecords', tr('Title'), x, foot, width * 0.18, 83, pad ? 'B' : 'Esc')
  if (sheet)
    g.button(
      'rivals',
      game.showRivals ? tr('Race log') : tr('Head to head'),
      live ? x : x + width * 0.196,
      foot,
      width * 0.26,
      83,
      pad ? 'X' : 'Tab',
    )
  if (live) g.button('leaveRecords', tr('Bike shop'), mainX, foot, buttonWidth, 83, key, true)
  else if (active) g.button('continueSeason', tr('Resume season'), mainX, foot, buttonWidth, 83, key, true)
  else if (!sheet)
    g.button('play', game.firstPlay ? tr('Start game') : tr('Start season'), mainX, foot, buttonWidth, 83, key, true)
  else g.button('rematch', tr('Run it back'), mainX, foot, buttonWidth, 83, key, true)
}
