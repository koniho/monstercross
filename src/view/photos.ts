import type { PodiumLayout } from './podium.ts'
import { tape } from './binding.ts'
import type { Session } from '../game/session.ts'
import type { Photograph } from '../game/album.ts'
import { smooth } from '../game/math.ts'
import { dark, paper, gold, teal, pink, flyerFont, titleFont, type Ink } from './ink.ts'
import { captionTime, inscribe } from './lettering.ts'

import { printWidth, printHeight, developStock } from './stock.ts'

const aspect = printHeight / printWidth

// The saved JPEG contains only the exposure. This same drawing routine
// signs the race print, the album page and a full resolution export.
export function print(c: CanvasRenderingContext2D, photo: Photograph, seconds: number, saved: boolean) {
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
  print(canvas.getContext('2d')!, photo, 5, true)
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download =
    [photo.course, photo.date, photo.location, 'Lap ' + photo.lap].join('-').replaceAll(' ', '-') + '.png'
  link.click()
}

function stack(g: Ink, game: Session, x: number, y: number, width: number) {
  const { c } = g
  const { current: photo, selected: index, prints, saved } = game.film
  const count = prints.length
  if (!photo) return
  const age = game.profile.motion ? Math.max(0, game.clock - game.photoAt) : 6
  const turn = game.flipDirection
  const through = 1 - smooth(age / 0.31)
  const height = width * aspect
  const hot = g.hit('holdPrint', x - width * 0.53, y - height * 0.53, width * 1.06, height * 1.06)
  c.save()
  c.translate(x, y)
  c.scale(width / printWidth, width / printWidth)
  c.shadowColor = '#100a10a3'
  c.shadowBlur = 12
  c.shadowOffsetY = 6
  c.shadowOffsetX = 4
  for (let i = Math.min(2, count - 1); i > 0; i--) {
    c.save()
    c.rotate(i === 2 ? -0.152 : 0.092)
    c.translate(-printWidth / 2 + 14 * i, -printHeight / 2 - 11)
    g.rect(0, 0, printWidth, printHeight, i === 2 ? '#efdbb8' : '#f7ebd4')
    c.shadowColor = 'transparent'
    const behind = prints[(index + i) % count]
    c.drawImage(behind.image, 52, 42, 816, 816)
    g.rect(52, 42, 816, 816, '#1c111d55')
    c.restore()
  }
  c.translate(
    turn * through * printWidth * 0.19,
    -through * (turn ? 110 : 42) - (hot && !game.input.usingTouch ? 14 : 0),
  )
  c.rotate(-0.091 + Math.sin(index * 8.77) * 0.018 + turn * through * 0.36)
  c.scale(1 - through * (turn ? 0.5 : 0), 1)
  c.translate(-printWidth / 2, -printHeight / 2)
  g.rect(0, 4, printWidth, printHeight, '#b6a686')
  c.shadowColor = 'transparent'
  print(c, photo, Math.max(0, age - 0.21), saved === photo)
  tape(c, 446, 8, 366, 91, 0.056, photo.seed)
  c.restore()
}

function save(g: Ink, game: Session, x: number, y: number, w: number, h: number) {
  const { film, input } = game
  const saved = film.saved === film.current
  const hot = !saved && !film.saving && g.hit('keep', x, y, w, h)
  const bg = saved ? teal : hot ? paper : gold
  g.plate(x, y, w, h, bg, pink, h * 0.19, h * 0.076)
  let left = x + h * 0.2
  const label = film.saving ? 'Saving…' : saved ? 'Saved' : film.saved ? 'Swap pick' : 'Save photo'
  if (saved) {
    g.line(
      [left + h * 0.085, y + h * 0.51, left + h * 0.22, y + h * 0.64, left + h * 0.48, y + h * 0.29],
      dark,
      h * 0.095,
    )
    left += h * 0.6
  } else if (!input.usingTouch) {
    g.key(input.usingPad ? 'RT' : 'J', left + h * 0.32, y + h * 0.5, h * 0.54, h * 0.54)
    left += h * 0.67
  }
  const right = x + w - h * 0.23
  g.text(label, (left + right) / 2, y + h * 0.5, h * 0.57, dark, 'center', titleFont, right - left)
  if (film.saveMessage.startsWith('Could') || (saved && film.saveMessage.includes('session'))) {
    g.panel(x, y - h * 0.44, w, h * 0.48, dark)
    g.label(film.saveMessage, x + w / 2, y - h * 0.2, h * 0.317, paper, 'center', w * 0.93)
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
