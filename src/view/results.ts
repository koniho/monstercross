import { keyName } from '../keyboard.ts'
import { tr } from '../i18n/index.ts'
import type { Session } from '../game/session.ts'
import { catUp, categories, scoreSeason } from '../game/season.ts'
import { raceStages } from '../game/stages.ts'
import { randomSource } from '../game/math.ts'
import {
  type Ink,
  dark,
  gold,
  paper,
  pink,
  aqua,
  teal,
  shade,
  empty,
  titleFont,
  labelFont,
  flyerFont,
  ordinal,
  duration,
  money,
} from './ink.ts'
import { resultPhotos } from './photos.ts'
import { podiumLayout, type PodiumLayout } from './podium.ts'

function headline(g: Ink, game: Session, layout: PodiumLayout) {
  const { stand, heading, tall } = layout
  const { course } = game.race
  const result = game.result!
  const place = result.displayOrder.indexOf(0) + 1
  const message = result.bonus
    ? tr('CUP CHAMP!')
    : result.cupOver
      ? tr('{place} IN CUP!', { place: ordinal(place) })
      : place === 1
        ? tr('VICTORY!')
        : tr('{place} PLACE!', { place: ordinal(place) })
  const event = game.unranked ? tr('Tuning run') : course.event.name + (course.reverse ? '  /  ' + tr('Reverse') : '')
  const size = Math.min(heading * 0.59, stand.w * 0.16)
  const span = Math.min(stand.w * 0.81, size * 6.75)
  const ribbon = Math.min(span * 0.91, size * (course.reverse ? 5.2 : 3.65))
  const c = g.c
  c.save()
  c.translate(stand.x, heading * 0.54)
  c.rotate(-0.035)
  const y = -size * 0.46
  g.panel(-ribbon / 2 + 3, y - size * 0.255 + 5, ribbon, size * 0.49, dark, size * 0.11)
  g.panel(-ribbon / 2, y - size * 0.255, ribbon, size * 0.49, pink, size * 0.11)
  g.label(event, 0, y, size * 0.342, dark, 'center', ribbon * 0.87)
  const center = size * (tall ? 0.37 : 0.34)
  g.text(message, 0, center + size * 0.078, size, dark, 'center', flyerFont, span, size * 0.165)
  g.text(message, 0, center, size, gold, 'center', flyerFont, span, size * 0.123)
  c.restore()
}

// Torn edges keep the sheet separate from the painted scene while the
// horizontal rows and time columns stay aligned.
function standings(g: Ink, game: Session, area: PodiumLayout['board']) {
  const { x, y, w, h } = area
  const result = game.result!
  const { race, profile } = game
  const c = g.c
  const rng = randomSource(47)
  const edge = (start: number, direction: number) => {
    const points: number[] = []
    for (let i = 0; i <= 39; i++) {
      const t = i / 39
      points.push(start + direction * t * w, (rng() - 0.5) * h * 0.023)
    }
    return points
  }
  c.save()
  c.translate(x, y)
  const torn = edge(0, 1).concat(edge(w, -1).map((v, i) => (i % 2 ? v + h : v)))
  c.shadowColor = '#27120a85'
  c.shadowOffsetX = 4
  c.shadowOffsetY = 9
  c.shadowBlur = 10
  g.poly(torn, dark)
  c.shadowColor = 'transparent'
  const row = h * 0.081
  const time = w * (result.single ? 0.741 : 0.784)
  const pts = w * 0.947
  const mw = Math.min(0.063 * w, row * 0.6)
  const head = Math.min(0.098 * w, h * 0.071)
  const season = game.season ? scoreSeason(game.season) : undefined
  const kind = game.season
    ? race.course.alley
      ? 'Alley Cat'
      : tr('Round {n} / {total}', { n: season!.rounds.length, total: 8 })
    : result.cupOver
      ? tr('Cup standings')
      : tr('Race results')
  // Keep separate space for both headings, even when a translation
  // uses the full width of the points column.
  g.text(kind, w * 0.052, h * 0.06, head, gold, 'left', titleFont, w * 0.51)
  g.label(result.cupOver ? tr('Final race') : tr('Time'), w * 0.741, h * 0.069, mw * 0.74, paper, 'right', w * 0.158)
  g.label(
    race.course.alley ? tr('DROPS') : result.single ? tr('Best lap') : season ? tr('Total pts') : tr('Cup pts'),
    pts,
    h * 0.069,
    mw * 0.74,
    paper,
    'right',
    w * 0.18,
  )
  result.displayOrder.forEach((id, i) => {
    const cy = h * 0.155 + i * row
    const fg = id ? paper : dark
    const color = id ? (i % 2 ? shade : dark) : gold
    const inset = id ? 0.026 * w : -0.017 * w
    if (!id) g.panel(inset + 3, cy - row * 0.36, w - inset * 2, row * 0.894, pink, row * 0.13)
    g.panel(inset, cy - row * 0.447, w - inset * 2, row * 0.894, color, row * 0.13)
    g.label(ordinal(i + 1), w * 0.093, cy, mw * 0.83, fg, 'center', w * 0.1)
    const face = Math.min(w * 0.081, row * 0.705)
    g.portrait(race.riders[id].avatar, w * 0.193 - face / 2, cy - face / 2, face, face, face * 0.059)
    g.text(race.name(id), w * 0.26, cy, mw * 1.075, fg, 'left', titleFont, w * (result.single ? 0.234 : 0.272))
    g.label(duration(race.riders[id].finish), time, cy, mw, fg, 'right', w * 0.218)
    g.label(
      race.course.alley
        ? race.courierDrops(id) + ' / ' + race.courierTotal
        : result.single
          ? duration(Math.min(...race.riders[id].splits))
          : String((season?.scores ?? profile.scores)[id]),
      pts,
      cy,
      mw,
      fg,
      'right',
      w * 0.192,
    )
  })
  const a = w * 0.062
  const b = w * 0.942
  const prize = result.purse + result.cash + result.bonus
  g.line([a, h * 0.782, b, h * 0.778], teal, 2)
  if (!game.unranked) {
    g.label(tr('Prize  /  {place}', { place: ordinal(result.rank + 1) }), a, h * 0.819, mw * 0.82, paper)
    g.label(money(result.purse), b, h * 0.819, mw * 0.88, aqua, 'right')
    const extras = race.course.vegas
      ? tr('Handups + race bonuses')
      : tr(result.bonus ? 'Handups + holeshot + cup' : 'Handups + holeshot')
    g.label(extras, a, h * 0.873, mw * 0.82, paper, 'left', w * 0.66)
    g.label(money(result.cash + result.bonus), b, h * 0.873, mw * 0.88, aqua, 'right')
  }
  g.text(game.unranked ? tr('Unranked') : tr('Earned'), a, h * 0.938, head * 0.86, gold)
  g.text(money(game.unranked ? 0 : prize), b, h * 0.938, head, gold, 'right')
  c.restore()
}

function footer(g: Ink, game: Session, w: number, h: number, layout: PodiumLayout) {
  const { foot, margin, tall, board } = layout
  const depth = h - foot
  const next = game.nextTrack
  const gap = depth * 0.17
  const width = tall ? Math.min(next ? (w - 2 * margin - gap) / 2 : w - 2 * margin, depth * 4.5) : board.w
  const span = next ? width * 2 + gap : width
  const start = tall ? (w - span) / 2 : board.x + board.w - span
  const lap = game.race.riders.map((r) => Math.min(...r.splits))
  const winner = lap.indexOf(Math.min(...lap))
  const best = duration(lap[0])
  const unlock = game.unranked ? undefined : game.result?.unlockedStage
  const unlocked = unlock === undefined ? '' : raceStages[unlock].name
  const stripe = foot + depth * 0.024
  g.poly([0, stripe, w, foot, w, h, 0, h], dark)
  g.line([0, stripe, w, foot], paper, depth * 0.032)
  if (tall) {
    g.label(
      unlocked
        ? tr('Unlocked') + '   /   ' + unlocked
        : tr('Your best lap') + '    ' + best + (game.result?.personalBest ? '    ' + tr('New best!') : ''),
      w / 2,
      foot + depth * 0.192,
      Math.min(w * 0.047, depth * 0.18),
      paper,
      'center',
      w - 2 * margin,
    )
  } else {
    const span = start - margin
    const run = game.season
    const scoring = run && scoreSeason(run)
    const need = scoring && catUp - scoring.scores[0]
    const stats =
      run && scoring
        ? [
            [
              tr(categories[run.category]),
              ordinal(scoring.place) + '  /  ' + tr('{count} pts', { count: scoring.scores[0] }),
            ],
            game.race.course.alley
              ? [tr('Unsanctioned'), tr('Cash only')]
              : run.category === categories.length - 1
                ? [tr('Leader'), game.race.name(scoring.order[0])]
                : [
                    tr('Cat Up'),
                    need! > 0
                      ? tr(game.seasonOver ? '{count} pts short' : '{count} pts left', { count: need! })
                      : tr('Target hit!'),
                  ],
            game.seasonOver
              ? [tr('Final race'), duration(game.race.player.finish)]
              : [tr('Next up'), game.event.name],
          ]
        : [
            [
              tr('Holeshot'),
              game.race.holeshot < 0 ? '-' : game.race.name(game.race.holeshot) + (game.unranked ? '' : '  +$50'),
            ],
            unlocked
              ? [tr('Unlocked'), unlocked]
              : winner
                ? [tr('Fastest lap'), game.race.name(winner) + '  ' + duration(lap[winner])]
                : [tr('Race time'), duration(game.race.player.finish)],
            [game.result!.personalBest ? tr('New best lap') : winner ? tr('Your best lap') : tr('Fastest lap'), best],
          ]
    stats.forEach(([title, value], i) => {
      const x = margin + ((i + 0.5) * span) / 3
      const max = span * 0.287
      if (i) g.line([x - span / 6 + 4, foot + depth * 0.23, x - span / 6 - 4, foot + depth * 0.81], empty, 3)
      g.label(title, x, foot + depth * 0.29, depth * 0.2, i === 2 ? gold : aqua, 'center', max)
      g.text(value, x, foot + depth * 0.638, depth * 0.326, paper, 'center', titleFont, max)
    })
  }
  const size = Math.min(depth * (tall ? 0.45 : 0.638), width * 0.25)
  const center = foot + depth * (tall ? 0.595 : 0.497)
  const hitY = foot + (tall ? depth * 0.315 : 0)
  const { usingPad: pad, usingTouch: touch } = game.input
  function choice(x: number, shortcut: boolean) {
    const track = shortcut ? next : undefined
    const locked = track?.locked
    const hot = !locked && g.hit(track ? 'nextTrack' : game.podiumAction, x, hitY, width, h - hitY)
    const primary = track || !next || next.locked
    const bg = locked ? shade : hot ? paper : primary ? gold : aqua
    const ink = locked ? paper : dark
    const cy = center - (hot ? 4 : 0)
    g.plate(x, cy - size / 2, width, size, bg, locked ? empty : primary ? pink : teal, size * 0.19, size * 0.078)
    let left = x + size * 0.31
    if (!touch && !locked) {
      const key = track ? (pad ? 'Y' : 'Enter') : pad ? 'A' : keyName('KeyK')
      const space = size * (key === 'Enter' ? 1 : 0.51)
      g.key(key, left + space / 2, cy, space, size * 0.515, dark, bg)
      left += space + size * 0.125
    }
    let right = x + width - size * 0.53
    if (!locked) g.chevron(right, cy - size * 0.229, size * 0.238, size * 0.458, dark)
    else right += size * 0.22
    const countdown = game.countdown
    if (!track && countdown !== undefined) {
      const clock = right - size * 0.49
      g.circle(clock, cy, size * 0.341, dark)
      g.text(countdown + 's', clock, cy - size * 0.01, size * 0.412, bg, 'center', labelFont)
      right -= size * 0.9
    }
    const mid = (left + right) / 2
    const room = right - left - size * 0.15
    if (track) {
      g.text(tr(locked ? 'Locked' : 'Next track'), mid, cy - size * 0.14, size * 0.48, ink, 'center', titleFont, room)
      g.label(track.name, mid, cy + size * 0.24, size * 0.27, ink, 'center', room)
    } else g.text(game.podiumLabel, mid, cy, size * 0.63, dark, 'center', titleFont, room)
  }
  choice(start, false)
  if (next) choice(start + width + gap, true)
}

export function results(g: Ink, game: Session, w: number, h: number) {
  const layout = podiumLayout(w, h, !!game.film.current)
  if (game.feedback.confetti > 0 && game.profile.motion) {
    const rng = randomSource(60)
    const c = g.c
    c.save()
    c.globalAlpha = Math.min(1, game.feedback.confetti * 2.7)
    for (let i = 0; i < 110; i++) {
      const x = rng() * w
      const y = ((rng() * h + (311 + 122 * rng()) * game.elapsed) % (h + 300)) - 150
      c.save()
      c.translate(x, y)
      c.rotate(i + game.clock * 3.5)
      g.rect(0, 0, 5, 13, [pink, gold, paper, aqua][i % 4])
      c.restore()
    }
    c.restore()
  }
  headline(g, game, layout)
  standings(g, game, layout.board)
  resultPhotos(g, game, layout.photo)
  footer(g, game, w, h, layout)
}
