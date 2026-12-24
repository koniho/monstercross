import * as T from 'three'
import { partyTime, biteAt, biteCut, raiseAt, toastCut, toasts, leapCut } from '../game/celebration.ts'
import { mix, smooth, TAU } from '../game/math.ts'
import { dark, gold, pink, teal } from '../palette.ts'
import { Batch, canvasTexture } from './batch.ts'
import type { Friend } from './friends.ts'

export const medalRadius = 0.43
export const ribbonLength = 0.92
const metals = [
  { light: '#fff3b0', mid: '#ffc21f', deep: '#b56a08' },
  { light: '#ffffff', mid: '#cfd9e6', deep: '#6f7c93' },
  { light: '#ffd2a4', mid: '#d9803c', deep: '#7f3a17' },
]

// A chainring rim around laurels and the finishing place.
function casting(rank: number) {
  const { light, mid, deep } = metals[rank]
  return canvasTexture(256, 256, (c) => {
    c.translate(128, 128)
    const shine = c.createLinearGradient(-110, -120, 100, 120)
    for (const [i, shade] of [mid, light, mid, light, mid].entries()) shine.addColorStop(i / 4, shade)
    c.fillStyle = deep
    c.fillRect(-128, -128, 256, 256)
    c.fillStyle = shine
    c.beginPath()
    for (let i = 0; i <= 48; i++) {
      const a = (i * TAU) / 48,
        r = i % 2 ? 122 : 113
      c.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
    c.fill()
    c.lineWidth = 6
    c.strokeStyle = deep
    c.beginPath()
    c.arc(0, 0, 97, 0, TAU)
    c.stroke()
    c.fillStyle = deep
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const a = Math.PI / 2 - side * (0.42 + i * 0.33)
        c.save()
        c.translate(77 * Math.cos(a), 77 * Math.sin(a))
        c.rotate(a + side * 0.55)
        c.beginPath()
        c.ellipse(0, 0, 7, 17, 0, 0, TAU)
        c.fill()
        c.restore()
      }
    c.font = '400 128px Bangers'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = 15
    c.strokeStyle = deep
    c.strokeText(String(rank + 1), -3, 8)
    c.fillStyle = light
    c.fillText(String(rank + 1), -3, 8)
  })
}

function star() {
  return canvasTexture(128, 128, (c) => {
    c.translate(64, 64)
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 34)
    glow.addColorStop(0, '#fffbe0')
    glow.addColorStop(1, '#ffd45a00')
    c.fillStyle = glow
    c.fillRect(-64, -64, 128, 128)
    c.fillStyle = '#fffdf0'
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 7 : 62
      c.lineTo(r * Math.sin((i * TAU) / 8), r * Math.cos((i * TAU) / 8))
    }
    c.fill()
  })
}

const bell = (t: number, center: number, width: number) => 1 - smooth(Math.abs(t - center) / width)

// Which hand has the medal. The winner swaps hands above their head
// between the two toasts, so each neighbour gets the near side.
export const swapAt = (toasts[0] + toasts[1]) / 2
export function medalHand(rank: number, t: number) {
  if (rank === 0) return t > swapAt && t < leapCut ? -1 : 1
  return rank === 1 ? -1 : 1
}

// Where the medal hangs. It swings under the hand on its ribbon, comes up to the
// winner's teeth, or rests on the chest while photos go around.
export function hangMedal(p: Friend, rank: number, t: number | undefined) {
  const [x, y, z] = p.shoulders
  const neck = [1, -1].map((side) => p.world([x - 0.02, y + 0.13, z + side * 0.13]))
  if (t === undefined) {
    const at = p.world([x + 0.37 * p.build.width + 0.05, y - 0.31, z + 0.012 * Math.sin(p.time * 2.3 + rank)])
    return { at, roll: 0, yaw: p.yaw, from: neck, held: false }
  }
  const hand = p.world(p.arm(medalHand(rank, t)).hand)
  const inward = [0, 1, -1][rank]
  let angle = 0.34 * Math.sin(t * 5.1 + rank * 1.9)
  let yaw = 0.3 * Math.sin(t * 3.7 + rank)
  let length = ribbonLength
  // Silver whirls theirs around like a lasso whenever nobody needs it.
  const lasso = rank === 1 && t < toastCut - 0.3 ? smooth((t + 3.8) / 0.4) * (1 - smooth((t - 2.6) / 0.4)) : 0
  if (lasso) angle = mix(angle, ((t * 7.4) % TAU) - Math.PI, lasso)
  if (t >= toastCut && t < leapCut) {
    // Wind up away from the other medal, then knock the two together.
    const [i, side] = rank === 0 ? (t < swapAt ? [0, -1] : [1, 1]) : [rank - 1, inward]
    const near = bell(t, toasts[i], t < toasts[i] ? 0.34 : 0.62)
    const swing = 0.62 * (1 - smooth((t - toasts[i] - 0.3) / 0.45))
    angle = mix(-side * swing + 0.16 * Math.sin(t * 6), 0, near)
    // Gather the ribbon above the winner's head while it changes hands.
    if (rank === 0) {
      angle *= smooth(Math.abs(t - swapAt) / 0.26)
      length *= 1 - 0.6 * bell(t, swapAt, 0.38)
    }
    yaw *= 1 - near
  }
  const at = hand.clone()
  at.x += length * Math.sin(angle)
  at.y -= length * Math.cos(angle)
  at.z += 0.16
  const bite = rank === 0 && t >= biteCut && t < toastCut ? 1 - smooth((t - raiseAt + 0.42) / 0.4) : 0
  if (bite) {
    // Pinch the rim. The medal stays in the fingers as it tips to the mouth.
    const pinch = hand.clone().add(new T.Vector3(0.26, 0.2, 0.15))
    at.lerp(pinch, bite)
    angle *= 1 - bite
    const tip = smooth((t - biteAt + 0.62) / 0.34) - smooth((t - biteAt - 0.42) / 0.36)
    yaw = mix(yaw, 0.14 + 0.95 * tip, bite)
  }
  return { at, roll: angle, yaw, from: [hand], held: bite > 0.5 }
}

export class Medals extends T.Group {
  private readonly discs: T.Mesh<T.CylinderGeometry, T.MeshLambertMaterial[]>[]
  private readonly glints: T.Sprite[]
  private readonly ribbon = new Batch(false)
  constructor() {
    super()
    const shape = new T.CylinderGeometry(medalRadius, medalRadius, 0.085, 36)
    // Stand the coin up, with the number the right way round on both faces.
    shape.rotateY(Math.PI / 2)
    shape.rotateX(Math.PI / 2)
    this.discs = metals.map(({ mid }, rank) => {
      const map = casting(rank)
      const face = new T.MeshLambertMaterial({ map, emissive: mid, emissiveIntensity: 0.24 })
      const rim = new T.MeshLambertMaterial({ color: mid, emissive: mid, emissiveIntensity: 0.2 })
      return new T.Mesh(shape, [rim, face, face])
    })
    const map = star()
    this.glints = metals.map(
      () => new T.Sprite(new T.SpriteMaterial({ map, blending: T.AdditiveBlending, depthTest: false })),
    )
    this.add(...this.discs, this.ribbon, ...this.glints)
  }

  draw(friends: Friend[], t: number | undefined, motion: boolean) {
    const b = this.ribbon
    b.begin()
    for (const [rank, disc] of this.discs.entries()) {
      const { at, roll, yaw, from, held } = hangMedal(friends[rank], rank, t)
      disc.position.copy(at)
      disc.rotation.set(0, yaw, roll, 'YXZ')
      const eye = new T.Vector3(0, medalRadius * 0.97, 0).applyEuler(disc.rotation).add(at)
      const across = new T.Vector3(1, 0, 0).applyEuler(disc.rotation)
      b.ball(metals[rank].deep, eye.x, eye.y, eye.z, 0.085, 0.085, 0.05)
      const strip = (a: T.Vector3, c: T.Vector3) => {
        for (const [i, color] of [teal, gold, pink].entries()) {
          const shift = across.clone().multiplyScalar((i - 1) * 0.055)
          b.beam(color, a.clone().add(shift).toArray(), c.clone().add(shift).toArray(), 0.056, 'box')
        }
      }
      if (from.length === 2) for (const end of from) strip(end, eye)
      else if (held) {
        // The loose loop hangs below the fingers while the medal is in them.
        const low = from[0].clone().add(new T.Vector3(-0.05, -0.86, 0.12))
        strip(from[0], low)
        b.ball(dark, low.x, low.y, low.z, 0.1, 0.05, 0.05)
      } else {
        strip(from[0], eye)
        // Both tails show above the fist.
        const tail = from[0].clone().add(new T.Vector3(0.1 * Math.sin((t ?? 0) * 8), 0.24, 0))
        strip(from[0], tail)
      }
      const glint = this.glints[rank]
      let flash = 0
      if (t !== undefined) {
        flash = motion ? bell((t + 4 + rank * 0.71) % 2.1, 0.3, 0.24) * 0.72 : 0.55
        if (rank === 0) flash = Math.max(flash, 1.5 * bell(t, raiseAt + 0.42, 0.44))
        if (t >= toastCut && t < leapCut) {
          const i = rank === 2 ? 1 : 0
          const hit = Math.max(bell(t - 0.08, toasts[i], 0.2), rank === 0 ? bell(t - 0.08, toasts[1], 0.2) : 0)
          flash = Math.max(flash * 0.4, 1.4 * hit)
        }
        if (t > partyTime - 0.2) flash = 0
      }
      glint.visible = flash > 0.02
      glint.scale.setScalar(0.95 * flash)
      glint.material.rotation = 0.5 * flash
      glint.position.copy(at).add(new T.Vector3(0.26, 0.27, 0.12))
    }
    b.end()
  }

  dispose() {
    this.ribbon.dispose()
    this.discs[0].geometry.dispose()
    this.glints[0].material.map!.dispose()
    for (const { material } of this.discs)
      for (const m of new Set(material)) {
        m.map?.dispose()
        m.dispose()
      }
    for (const { material } of this.glints) material.dispose()
  }
}
