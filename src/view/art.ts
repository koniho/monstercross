import grimRiderURL from '../art/grim-rider.webp'
import atlasURL from '../art/couriers.webp'
import sprintURL from '../art/sprint.webp'
import drinkURL from '../art/crossed-heart.webp'
import chargeURL from '../art/charge.webp'
import boostURL from '../art/controls/boost.svg?inline'
import { randomSource } from '../game/math.ts'

export const grimRider = new Image()
export const portraits = new Image()
export const sprintFaces = new Image()
export const canArt = new Image()
export const chargeFaces = new Image()
export const mascot = 8
export const wear = document.createElement('canvas')

export const boostIcon = new Image()
boostIcon.alt = ''
boostIcon.draggable = false
boostIcon.src = boostURL

export async function loadArt() {
  grimRider.src = grimRiderURL
  portraits.src = atlasURL
  sprintFaces.src = sprintURL
  canArt.src = drinkURL
  chargeFaces.src = chargeURL
  const random = randomSource(44)
  wear.width = 512
  wear.height = 512
  const c = wear.getContext('2d')!
  // Transparent pinholes and dry-brush scratches across the type and panels.
  for (let i = 0; i < 26200; i++) {
    const x = random() * 512,
      y = random() * 512
    const thick = random() ** 6 * 2.2
    c.fillStyle = i % 3 === 0 ? '#fff6d9' : '#1f0d0b'
    c.globalAlpha = random() ** 3 * 0.44
    c.fillRect(x, y, 1 + thick, 1 + random())
    if (i % 76 === 0) {
      c.strokeStyle = c.fillStyle
      c.lineWidth = 0.45 + random() * 0.75
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + random() * 15, y - 2.7)
      c.stroke()
    }
  }
  await Promise.all(
    [grimRider, portraits, sprintFaces, canArt, chargeFaces, boostIcon].map((image) => image.decode()),
  )
}
