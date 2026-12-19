import { randomSource, TAU } from '../game/math.ts'
import type { Photograph } from '../game/album.ts'

export const printWidth = 920,
  printHeight = 1078
const side = 47,
  top = 38,
  square = printWidth - 2 * side
const w = printWidth,
  h = printHeight
// The outgoing and incoming prints share the screen during a shuffle.
// Reuse two canvases so dirt and grain are only generated once per turn.
const sheets: { seed: number; decoded: boolean; sheet: HTMLCanvasElement }[] = []

export function developStock(photo: Photograph) {
  const decoded = photo.image instanceof HTMLImageElement
  const index = sheets.findIndex((entry) => entry.seed === photo.seed && entry.decoded === decoded)
  if (index >= 0) {
    const hit = sheets[index]
    if (index) sheets.reverse()
    return hit.sheet
  }
  const sheet = sheets.length === 2 ? sheets.pop()!.sheet : document.createElement('canvas')
  if (sheet.width !== w) {
    sheet.width = w
    sheet.height = h
  }
  sheets.unshift({ seed: photo.seed, decoded, sheet })
  const c = sheet.getContext('2d')!
  const random = randomSource(photo.seed)
  const tone = c.createLinearGradient(0, 0, 635, h)
  tone.addColorStop(0, '#ead4b3')
  tone.addColorStop(0.31, '#f6e6cd')
  tone.addColorStop(0.8, '#ebdbbc')
  tone.addColorStop(1, '#e2cba9')
  c.fillStyle = tone
  c.fillRect(0, 0, w, h)
  c.save()
  c.beginPath()
  c.rect(0, 0, w, h)
  c.rect(side, top, square, square)
  c.clip('evenodd')
  // Salt, paper fibres and the darker roll-off at the cut edges.
  const grain = c.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const step = y >= top && y < top + square
    const band = random() * 0.055
    for (let x = 0; x < w; x++) {
      if (step && x === side) x += square
      const i = (y * w + x) * 4,
        shade = random()
      const v = shade < 0.53 ? 34 : 255
      grain.data[i] = v
      grain.data[i + 1] = v * 0.91
      grain.data[i + 2] = v * 0.74
      grain.data[i + 3] = Math.abs(shade - 0.5) * (52 + band * 205)
    }
  }
  // Composite the grain over the stock without replacing its tint.
  const fibre = document.createElement('canvas')
  fibre.width = w
  fibre.height = h
  fibre.getContext('2d')!.putImageData(grain, 0, 0)
  c.drawImage(fibre, 0, 0)
  for (let i = 0; i < 3200; i++) {
    c.fillStyle = i % 2 ? '#65412522' : '#fff3c945'
    c.fillRect(random() * w, random() * h, random() * 4 + 0.3, 0.3 + random())
  }
  c.restore()
  c.fillStyle = '#513123'
  c.fillRect(side - 1, top - 2, square + 2, square + 3)
  c.drawImage(photo.image, side, top, square, square)
  c.fillStyle = '#e9b1820d'
  c.fillRect(side, top, square, square)
  c.save()
  c.beginPath()
  c.rect(side, top, square, square)
  c.clip()
  c.shadowColor = '#321710d1'
  c.shadowBlur = 13
  c.lineWidth = 6
  c.strokeStyle = '#1c1016'
  c.strokeRect(side - 3, top - 3, square + 6, square + 6)
  c.restore()

  const dirt = photo.course === 'Blackwater' ? '48,33,25' : '84,51,25'
  // Each clod deposits a soft rubbed stain surrounded by broken flecks.
  const smear = (x: number, y: number, r: number, amount: number) => {
    c.save()
    c.translate(x, y)
    c.rotate(random() * TAU)
    c.scale(1, 0.31 + random() * 0.63)
    const stain = c.createRadialGradient(0, 0, 0.2, 0, 0, r)
    stain.addColorStop(0, 'rgba(' + dirt + ',.29)')
    stain.addColorStop(0.58, 'rgba(' + dirt + ',.11)')
    stain.addColorStop(1, 'rgba(' + dirt + ',0)')
    c.globalAlpha = amount
    c.fillStyle = stain
    c.fillRect(-r, -r, r * 2, r * 2)
    c.fillStyle = 'rgb(' + dirt + ')'
    for (let i = 0; i < r * 7; i++) {
      const a = random() * TAU,
        d = r * random() ** 1.35
      const u = Math.cos(a) * d,
        v = Math.sin(a) * d,
        k = 0.32 + random() ** 7 * 4.1
      c.globalAlpha = (0.12 + random() * 0.68) * amount
      c.fillRect(u, v, k, k * (0.4 + random()))
      if (k > 2) c.fillRect(u - k * 0.48, v + k * 0.31, k * 1.5, k * 0.53)
    }
    c.restore()
  }
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? w : 0,
      y = i < 2 ? 0 : h
    smear(x, y, 118 + random() * 79, 0.8)
    for (let j = 0; j < 5; j++) {
      smear(
        Math.abs(x - random() ** 2 * 122),
        Math.abs(y - random() ** 2 * 88),
        random() * 37 + 8,
        0.53 + random() * 0.37,
      )
    }
  }
  for (let i = 0; i < 14; i++) {
    const edge = i % 3 === 0
    const x = edge ? (random() > 0.5 ? w - 16 : 16) : random() * w
    const y = edge ? random() * h : i % 3 === 1 ? random() * 32 : h - random() ** 2 * 147
    smear(x, y, 8 + random() ** 2 * 51, 0.3 + 0.54 * random())
  }
  for (let i = 0; i < 5100; i++) {
    const x = random() * w,
      y = random() * h
    if (x > side && x < w - side && y > top && y < top + square) continue
    c.fillStyle = i % 6 ? '#663c2352' : '#331a1281'
    c.fillRect(x, y, 0.4 + random() ** 5 * 2.1, random() * 1.9)
  }
  return sheet
}
