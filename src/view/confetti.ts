import * as T from 'three'
import { sprays } from '../game/celebration.ts'
import { randomSource, smooth, TAU, wrap } from '../game/math.ts'
import { aqua, dark, gold, paper, pink, teal } from '../palette.ts'
import { Batch } from './batch.ts'
import type { Friend } from './friends.ts'

const colors = [gold, '#ffe27a', pink, gold, aqua, paper, '#ff8a2b', teal]
const sky = 11.5
export const sprayers = [3, 6]

// Every scrap follows the scene clock, so a skipped or repeated shot
// always finds the air just as full.
export class Confetti extends T.Group {
  private readonly scraps = new Batch(false, new T.MeshBasicMaterial())
  private readonly litter = new Batch(false)
  private readonly foam = new Batch(false, new T.MeshBasicMaterial({ transparent: true, opacity: 0.86 }))
  private readonly cans = new Batch(false)
  private readonly pieces: number[][]
  constructor() {
    super()
    const rand = randomSource(2031)
    this.pieces = Array.from({ length: 300 }, () => Array.from({ length: 6 }, rand))
    for (let i = 0; i < 260; i++) {
      const x = (rand() - 0.5) * 27,
        z = -2 + rand() * 9
      this.litter.box(colors[i % colors.length], x, 0.02, z, 0.2, 0.014, 0.12, 0, rand() * TAU)
    }
    this.litter.end()
    this.add(this.scraps, this.litter, this.foam, this.cans)
  }

  draw(friends: Friend[], time: number, party: number | undefined, motion: boolean) {
    const t = party ?? time
    const b = this.scraps
    b.begin()
    // Keep a few pieces drifting behind the photos without crossing the print.
    const count = party === undefined ? 70 : this.pieces.length
    for (let i = 0; i < count; i++) {
      const [x, z, speed, phase, spin, start] = this.pieces[i]
      const y = wrap(start * sky - t * (1.25 + speed * 1.15), sky)
      const depth = party === undefined ? -2.4 - z * 4 : -4.5 + z * 9
      const turn = t * (2 + spin * 5) + phase * TAU
      b.box(
        colors[i % colors.length],
        (x - 0.5) * 27 + 0.5 * Math.sin(t * 1.3 + phase * TAU),
        y,
        depth,
        0.19,
        0.012,
        0.12,
        turn,
        phase * TAU,
        turn * 0.7,
      )
    }
    b.end()

    this.foam.begin()
    this.cans.begin()
    if (party !== undefined)
      for (const rank of sprayers) {
        const p = friends[rank]
        const side = rank === 3 ? -1 : 1
        const hand = p.world(p.arm(-side).hand)
        const c = this.cans
        c.push(hand.x + side * 0.05, hand.y + 0.06, hand.z + 0.14, 0, 0, -side * 0.72)
        c.part('disc', dark, 0, 0.06, 0, 0.15, 0.52, 0.15)
        c.part('disc', pink, 0, 0.08, 0, 0.156, 0.2, 0.156)
        c.part('disc', '#cfd8e2', 0, 0.33, 0, 0.13, 0.05, 0.13)
        c.pop()
        const [from, to] = sprays.find(([a, z]) => party >= a && party < z + 1.2) ?? []
        if (from === undefined || to === undefined || !motion) continue
        const mouth = hand.clone().add(new T.Vector3(side * 0.31, 0.32, 0.14))
        for (let i = 0; i < 90; i++) {
          const [a, d, e, f] = this.pieces[i + (side > 0 ? 100 : 0)]
          const age = wrap(party * 0.95 + a * 1.15, 1.15)
          const born = party - age
          if (born < from || born > to) continue
          const push = 0.72 + 0.28 * Math.sin(born * 9)
          const vx = side * (3.3 + d * 1.6) * push,
            vy = (6.5 + e * 1.7) * push
          const size = (0.05 + 0.1 * f) * (1 - 0.6 * smooth((age - 0.6) / 0.55))
          this.foam.ball(
            i % 4 ? '#ffe9f2' : '#ff7fae',
            mouth.x + vx * age,
            Math.max(0.05, mouth.y + vy * age - 5.4 * age * age),
            // Arc behind the podium riders, clear of their faces.
            mouth.z - (2.6 + a * 1.3) * age,
            size,
          )
        }
      }
    this.cans.end()
    this.foam.end()
  }

  dispose() {
    for (const b of [this.scraps, this.litter, this.foam, this.cans]) b.dispose()
  }
}
