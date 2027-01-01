import { keyName } from '../keyboard.ts'
import { tr } from '../i18n/index.ts'
import { smooth, mix } from '../game/math.ts'
import { categories, roundAt } from '../game/season.ts'
import { roster } from '../game/profile.ts'
import type { Session } from '../game/session.ts'
import { grimRider } from './art.ts'
import {
  dark,
  flyerFont,
  type Ink,
  drawLogo,
  teal as cyan,
  pink,
  gold as yellow,
  paper as stock,
  aqua,
} from './ink.ts'
import { drawOpening, pulse } from './opening.ts'

import { disc, mesh, tear } from './flyer.ts'

// The same sheet changes from a wide race banner to a vertical handbill.
// All coordinates include the title's safe area above the torn footer.
function layout(w: number, h: number, minTap: number) {
  const tall = h > w * 0.87
  const footer = tall
    ? Math.max(1.64 * minTap, Math.min(h * 0.125, w * 0.269))
    : Math.min(156, Math.max(145, h * 0.187))
  const floor = h - footer
  // Account for the printed buttons as well as their minimum tap targets.
  // Keep both pedals in view when the cap has to drop below the buttons.
  const tools = minTap ? Math.max(minTap, 101) : 80
  const bike = tall ? Math.min(w * 0.99, floor * 0.762) : Math.min(w * 0.627, floor * 1.115, h - tools - 12)
  const safeTop = Math.max(96, minTap) + 24
  const scale = tall
    ? Math.min(w / 845, floor / 1220, (0.42 * floor - safeTop) / 402)
    : Math.min(w / 1490, floor / 644)
  const x = tall ? w / 2 : Math.max(w * 0.272, w / 2 - bike * 0.46)
  const y = tall ? Math.max(floor * 0.28, safeTop + 205 * scale) : floor * 0.46
  const riderX = tall ? w * 0.52 : x + 361 * scale + bike * 0.44
  const overlap = riderX + 0.09 * bike > w - tools * 3.23
  const riderY = tall
    ? Math.max(floor * 0.47 + bike * 0.45, floor - bike * 0.461)
    : Math.max(floor * 0.091 + bike * 0.466, floor - bike * 0.455, overlap ? bike * 0.5 + tools + 6 : 0)
  return { tall, floor, bike, x, y, scale, riderX, riderY, minTap }
}

type Layout = ReturnType<typeof layout>

// The disk and the spoke lines are printed on separate plates. Only the
// spoke plate rolls. This keeps the rider drawing sharp between accents.
function backdrop(g: Ink, w: number, h: number, a: Layout, t: number, beat: number) {
  const c = g.c
  g.rect(0, 0, w, h, stock)
  const { bike, riderX, riderY, tall, floor } = a
  c.save()
  c.translate(riderX, riderY)
  c.scale(bike / 1000, bike / 1000)
  c.translate(115, -32)
  c.rotate(-0.146)
  disc(g, t, beat)
  c.rotate(-0.23)
  g.poly([-2600, 133, 2400, 32, 2700, 1740, -2780, 1900], cyan)
  g.line([-2600, 100, 2400, 0], cyan, 10)
  g.line([-2600, 77, 2400, -23], cyan, 3)
  for (let i = 0; i < 11; i++) {
    const x = 128 + i * 94
    g.line([x, 88, x + 430, 655], stock, i % 3 === 0 ? 11 : 4)
  }
  c.restore()
  c.save()
  c.translate(0, floor)
  c.rotate(-0.156)
  const s = tall ? 1.8 : 1
  c.scale(s, s)
  g.poly([0, -104, 210, -99, 700, 200, -30, 380], pink)
  g.line([-20, -125, 320, -116], pink, 8)
  g.line([-10, -152, 170, -147], pink, 3)
  c.restore()
  mesh(g, tall)
}

function tag(g: Ink, game: Session, x: number, y: number, span: number) {
  const ex = game.banter
  if (!ex) return
  const {
    age,
    left,
    line: [id, words],
  } = ex
  const c = g.c
  const motion = game.profile.motion
  const pop = motion ? smooth(age / 0.09) * smooth(left / 0.1) : 1
  const jump = motion ? Math.sin(age * 22) * Math.exp(-age * 7) : 0
  c.save()
  c.translate(x + (1 - pop) * -88, y)
  c.globalAlpha *= pop
  const size = (span / 719) * (1 + jump * 0.067)
  c.scale(size, size)
  c.rotate(-0.029 - 0.045 * jump)
  g.poly([-246, -42, 346, -54, 340, 43, -239, 36], dark)
  g.poly([-249, -49, 349, -61, 340, 36, -239, 29], stock, dark, 6)
  g.portrait(id, -350, -76, 133, 130, 6, true)
  g.panel(-371, 32, 176, 40, roster[id].color, 8, dark, 5)
  g.label(roster[id].name, -283, 51, 30, id === 1 ? stock : dark, 'center', 156)
  g.text(tr(words).toUpperCase(), 62, -14, 40, dark, 'center', flyerFont, 517)
  c.restore()
}

function albumTab(g: Ink, game: Session, w: number, a: Layout) {
  const { c } = g
  const { cover } = game.album
  const touch = game.input.usingTouch
  const scale = touch ? Math.min(w / 580, Math.max(1.13, a.minTap / 70)) : 1
  const x = g.safeLeft + (touch ? 15 * scale : 28),
    y = touch ? 10 * scale : 18
  const span = touch ? 201 : 245
  const recordX = x + (span + 10) * scale
  const rw = touch ? 162 : 204
  const glow = g.hit('records', recordX, y, rw * scale, 73 * scale) && !touch
  c.save()
  c.translate(recordX, y - (glow ? 3 : 0))
  c.scale(scale, scale)
  c.rotate(0.016)
  const recordFace = glow ? yellow : dark
  const recordInk = glow ? dark : stock
  g.panel(1, 8, rw - 5, 62, pink, 12, dark, 3)
  g.panel(4, 1, rw - 4, 64, recordFace, 12, stock, 3)
  const wordX = (rw - (touch ? 0 : 41)) / 2
  g.text(tr('RECORDS'), wordX, 31, 32, recordInk, 'center', flyerFont, wordX * 2 - 32)
  if (!touch) g.key(game.input.usingPad ? 'RB' : keyName('KeyR'), rw - 34, 31, 32, 32, recordInk, recordFace)
  c.restore()
  const hot = g.hit('album', x, y, span * scale, 73 * scale) && !touch
  const face = hot ? yellow : dark,
    text = hot ? dark : stock
  c.save()
  c.translate(x, y - (hot ? 3 : 0))
  c.scale(scale, scale)
  c.rotate(-0.021)
  g.panel(1, 8, span - 5, 62, cyan, 12, dark, 3)
  g.panel(4, 1, span - 4, 64, face, 12, stock, 3)
  if (cover) {
    c.save()
    c.translate(34, 33)
    c.rotate(hot ? -0.25 : -0.139)
    g.rect(-27, -30, 54, 65, stock)
    g.rect(-24, -27, 48, 48, dark)
    c.drawImage(cover, -23, -26, 46, 46)
    g.line([-17, 27, 8, 25], dark, 1.5)
    c.restore()
  }
  const left = cover ? 65 : 16
  const right = span - (touch ? 19 : 58)
  g.text(tr('PALMARÈS'), (left + right) / 2, 22, 32, text, 'center', flyerFont, right - left)
  g.label(tr('Photo album'), (left + right) / 2, 49, 21, hot ? dark : aqua, 'center', right - left)
  if (!touch) g.key(game.input.usingPad ? 'LT' : keyName('KeyL'), span - 34, 31, 32, 32, text, face)
  c.restore()
}

function startButton(g: Ink, game: Session, w: number, h: number, a: Layout, t: number, beat: number) {
  const { floor, minTap } = a
  const depth = h - floor
  const height = Math.max(minTap, depth * 0.64)
  const active = game.profile.seasons.active
  const actions = game.titleActions
  const gap = height * 0.32
  const space = w - g.safeLeft - g.safeRight - (actions.length - 1) * gap - 60
  const width = Math.min(space / actions.length, height * (active ? 4.5 : 5.25))
  const cy = Math.min(floor + depth * 0.53, h - g.safeBottom - height * 0.55)
  const { c } = g
  for (const [i, action] of actions.entries()) {
    const resume = active && action === 'continueSeason'
    const selected = game.screen === 'opening' ? action === 'play' : game.cursor === i
    const arrows = actions.length > 1 && selected && !game.input.usingTouch
    const hint =
      actions.length === 1
        ? ''
        : action === 'stages'
          ? tr('Pick a track')
          : resume
            ? roster[active.avatar].name +
              '  /  ' +
              tr(categories[active.category]) +
              '  /  ' +
              roundAt(active.results.length)
            : tr('8 races for the title')
    const cx = (w + g.safeLeft - g.safeRight) / 2 + (i - (actions.length - 1) / 2) * (width + gap)
    const hover =
      game.screen === 'title' &&
      g.hit(action, cx - width / 2, cy - height / 2, width, height) &&
      !game.input.usingTouch
    c.save()
    c.translate(cx, cy - (hover ? 4 : 0) + (selected ? Math.sin(t * 3.5) * 2 : 0))
    c.rotate(i ? 0.016 : -0.023)
    const pulse = selected ? 1 + 0.017 * beat : 0.96
    c.scale(pulse, pulse)
    const face = hover ? stock : selected ? yellow : aqua
    const left = -width * 0.5
    g.panel(left + height * 0.08, -height * 0.42, width, height, selected ? pink : cyan, height * 0.16)
    g.panel(left, -height * 0.5, width, height, face, height * 0.16)
    if (arrows) {
      for (const side of [-1, 1])
        g.chevron(side * width * 0.382, -height * 0.17, side * height * 0.14, height * 0.34, dark)
    }
    g.text(
      game.titleLabel(action).toUpperCase(),
      0,
      hint ? -height * 0.138 : 0,
      height * (hint ? 0.492 : 0.61),
      dark,
      'center',
      flyerFont,
      width * (arrows ? 0.68 : 0.84),
    )
    if (hint) g.label(hint, 0, height * 0.228, height * 0.241, dark, 'center', width * 0.7)
    c.restore()
  }
}

export function poster(g: Ink, game: Session, w: number, h: number, unit: number) {
  const a = layout(w, h, game.input.usingTouch ? 44 / unit : 0)
  const { c } = g
  const { bike, x, y, scale, riderX, riderY, tall, floor } = a
  const opening = game.screen === 'opening'
  const p = game.profile
  const t = p.motion ? game.clock : 0
  const beat = p.motion && !game.soundBlocked && p.music && !p.muted ? pulse(game.titleTime) : 0
  const wind = opening ? smooth((game.titleTime - 0.035) / 0.425) : 0
  // Keep the flyer on opaque paper throughout the wipe. No race scene
  // or lineup shows through before the interactive picker.
  if (opening) g.rect(0, 0, w, h, dark)
  if (wind < 1) {
    c.save()
    c.globalAlpha = 1 - wind
    backdrop(g, w, h, a, t, beat)
    // The low pedal and chainring overlap the torn edge of the flyer.
    const drop = opening ? smooth(game.titleTime / 0.175) : 0
    const edge = mix(floor, h, drop)
    if (drop < 1) tear(g, w, h, edge, tall)
    c.save()
    const exit = opening ? smooth((game.titleTime - 0.012) / 0.293) : 0
    const size = bike * mix(1 + 0.005 * beat, 0.75, exit)
    const centerX = riderX + exit * bike * (tall ? 0.08 : 0.76)
    // Anchor the cropped front tyre to the moving paper as the rider
    // shrinks. On tall screens slide down clear of the lettering too.
    const slide = edge - floor + (tall ? exit * h * 0.48 : (bike - size) * 0.5)
    c.translate(centerX, riderY + slide + Math.sin(t * 2.73) * 4)
    c.rotate(-0.024 * exit)
    c.drawImage(grimRider, -size * 0.5, -size * 0.5, size, size)
    c.restore()
    if (!opening) {
      drawLogo(g, x, y, scale * (1 + 0.012 * beat), beat)
      albumTab(g, game, w, a)
      tag(
        g,
        game,
        tall ? x : x - 10 * scale,
        tall ? floor * 0.89 : floor * 0.85,
        tall ? Math.min(w * 0.888, floor * 0.8) : scale * 635,
      )
    }
    // Drop the controls before the rider crosses their position on phones.
    if (drop < 1) {
      // The source cuts off at the front tyre. Tuck that edge behind
      // the paper, ending in the gap just before the chainring.
      tear(g, centerX - size * 0.06, h, edge, tall)
      c.globalAlpha *= 1 - drop
      c.translate(0, drop * (h - floor))
      startButton(g, game, w, h, a, t, beat)
    }
    c.restore()
  }
  if (opening) {
    drawOpening(g, w, h, game.titleTime, game.input.usingPad, a)
    g.hit('riders', 0, 0, w, h)
  }
}
