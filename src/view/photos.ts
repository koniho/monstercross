import { keyName } from '../keyboard.ts'
import { tr } from '../i18n/index.ts'
import type { PodiumLayout } from './podium.ts'
import { tape } from './binding.ts'
import type { Session } from '../game/session.ts'
import type { Photograph } from '../game/album.ts'
import { mix, smooth, wrap } from '../game/math.ts'
import { dark, paper, gold, teal, pink, flyerFont, titleFont, type Ink } from './ink.ts'
import { captionTime, inscribe } from './lettering.ts'

import { printWidth, printHeight, developStock } from './stock.ts'

const aspect = printHeight / printWidth

// The saved JPEG contains only the exposure. This same drawing routine
// signs the race print, the album page and a full resolution export.
// Only the results screen supplies a playhead. Saved prints are already dry.
export function print(
  c: CanvasRenderingContext2D,
  photo: Photograph,
  seconds = captionTime(photo) + 1,
  saved = true,
) {
  c.save()
  c.drawImage(developStock(photo), 0, 0)
  inscribe(c, photo, seconds)
  const stampAge = seconds - captionTime(photo)
  if (saved && stampAge >= 0) {
    c.translate(816, 1010)
    c.rotate(-0.18)
    const scale = 0.82 + 0.19 * Math.exp(-stampAge * 9) * Math.cos(stampAge * 23)
    c.scale(scale, scale)
    c.strokeStyle = c.fillStyle = '#da2a49'
    c.lineWidth = 5
    c.beginPath()
    c.arc(0, 0, 59, 0, Math.PI * 2)
    c.stroke()
    c.beginPath()
    c.arc(0, 0, 51, 0, Math.PI * 2)
    c.lineWidth = 2
    c.stroke()
    c.font = '41px ' + flyerFont
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('MCX', 0, -1)
    for (const sign of [-1, 1]) c.fillRect(-21, sign * 26, 42, 4)
  }
  c.restore()
}

export function downloadPrint(photo: Photograph) {
  const canvas = document.createElement('canvas')
  canvas.width = printWidth
  canvas.height = printHeight
  print(canvas.getContext('2d')!, photo)
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download =
    [photo.course, photo.date, photo.location, tr('Lap {n}', { n: photo.lap })].join('-').replaceAll(' ', '-') +
    '.png'
  link.click()
}

function stack(g: Ink, game: Session, x: number, y: number, width: number) {
  const { c } = g
  const { current: photo, selected: index, prints, saved } = game.film
  const count = prints.length
  if (!photo) return
  const age = game.profile.motion ? Math.max(0, game.clock - game.photoAt) : 6
  const slide = game.profile.motion && count > 1 ? game.photoSlide : undefined
  const elapsed = slide ? game.clock - slide.at : Infinity
  const direction = slide?.step ?? 1
  const depth = Math.min(2, count - 1)
  const height = width * aspect
  const hot = g.hit('holdPrint', x - width * 0.53, y - height * 0.53, width * 1.06, height * 1.06)
  const hover = hot && !game.input.usingTouch ? 14 : 0
  c.save()
  c.translate(x, y)
  c.scale(width / printWidth, width / printWidth)
  c.shadowColor = '#100a10a3'
  c.shadowBlur = 12
  c.shadowOffsetY = 6
  c.shadowOffsetX = 4

  function card(i: number, seconds: number) {
    const sheet = prints[i]
    c.translate(-printWidth / 2, -printHeight / 2)
    g.rect(0, 4, printWidth, printHeight, '#b6a686')
    c.shadowColor = 'transparent'
    print(c, sheet, Math.max(0, seconds - 0.21), saved === sheet)
    tape(c, 446, 8, 366, 91, 0.056, sheet.seed)
  }
  const angle = (i: number) => -0.091 + Math.sin(i * 8.77) * 0.018
  const fan = (i: number) => (i === 2 ? -0.152 : 0.092)

  // Pull the old top sheet toward the open side of the screen, then
  // change draw order while the corners of the two prints are clear.
  const moving = slide && elapsed < 0.46
  const under = elapsed >= 0.2
  const promote = smooth(elapsed / 0.29)
  function outgoing() {
    if (!slide) return
    const back = smooth((elapsed - 0.2) / 0.26)
    const out = smooth(elapsed / 0.2) - back
    const end = count <= 3 ? depth : 0
    c.save()
    c.translate(out * printWidth * 1.21 + 14 * end * back, -hover * (1 - back) + out * out * 232 - back * 11)
    c.rotate(mix(angle(slide.from), end ? fan(end) : angle(index), back) + direction * out * 0.12)
    c.shadowBlur += out * 8
    c.shadowOffsetY += out * 8
    card(slide.from, slide.age)
    c.restore()
  }
  if (moving && under) outgoing()
  for (let i = depth; i > 0; i--) {
    const behind = wrap(index + direction * i, count)
    if (moving && behind === slide.from) continue
    c.save()
    c.rotate(mix(fan(Math.min(2, i + 1)), fan(i), promote))
    c.translate(-printWidth / 2 + 14 * i, -printHeight / 2 - 11)
    g.rect(0, 0, printWidth, printHeight, i === 2 ? '#efdbb8' : '#f7ebd4')
    c.shadowColor = 'transparent'
    c.drawImage(prints[behind].image, 52, 42, 816, 816)
    g.rect(52, 42, 816, 816, '#1c111d55')
    c.restore()
  }
  c.save()
  const enter = slide ? 0 : 1 - smooth(age / 0.31)
  c.translate(14 * (1 - promote), -11 * (1 - promote) - 42 * enter - hover * promote)
  c.rotate(mix(fan(1), angle(index), promote))
  card(index, age)
  c.restore()
  if (moving && !under) outgoing()
  c.restore()
}

function save(g: Ink, game: Session, x: number, y: number, w: number, h: number) {
  const { film, input } = game
  const saved = film.saved === film.current
  const hot = !saved && !film.saving && g.hit('keep', x, y, w, h)
  const bg = saved ? teal : hot ? paper : gold
  g.plate(x, y, w, h, bg, pink, h * 0.19, h * 0.076)
  let left = x + h * 0.2
  const label = tr(film.saving ? 'Saving…' : saved ? 'Saved' : film.saved ? 'Swap pick' : 'Save photo')
  if (saved) {
    g.line(
      [left + h * 0.085, y + h * 0.51, left + h * 0.22, y + h * 0.64, left + h * 0.48, y + h * 0.29],
      dark,
      h * 0.095,
    )
    left += h * 0.6
  } else if (!input.usingTouch) {
    g.key(input.usingPad ? 'RT' : keyName('KeyJ'), left + h * 0.32, y + h * 0.5, h * 0.54, h * 0.54)
    left += h * 0.67
  }
  const right = x + w - h * 0.23
  g.text(label, (left + right) / 2, y + h * 0.5, h * 0.57, dark, 'center', titleFont, right - left)
  if (film.saveMessage === 'Could not save. Try again.' || (saved && film.saveMessage === 'Kept for this session')) {
    g.panel(x, y - h * 0.44, w, h * 0.48, dark)
    g.label(tr(film.saveMessage), x + w / 2, y - h * 0.2, h * 0.317, paper, 'center', w * 0.93)
  }
}

export function resultPhotos(g: Ink, game: Session, area: PodiumLayout['photo']) {
  if (!game.film.current) return
  const { x, y, w, h } = area
  const button = game.input.usingTouch ? Math.min(w * 0.356, h * 0.19) : Math.min(w * 0.248, h * 0.142)
  const size = Math.min(w * 0.97, (h - button * 1.67) / aspect)
  const top = y + (h - size * aspect - button * 1.46) * 0.5
  stack(g, game, x + w / 2, top + (size * aspect) / 2, size)
  save(g, game, x, top + size * aspect + button * 0.5, w, button)
}
