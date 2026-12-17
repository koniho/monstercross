import type { Rider } from '../game/rider.ts'
import { aqua, dark, empty, gold, pink, teal } from '../palette.ts'
import type { Ink } from './ink.ts'

// Leave a clear view of the turf between efforts. Use the same marks
// on the field and in a race, including when a boost and sprint overlap.
export function effortMeter(g: Ink, rider: Rider, x: number, bottom: number, scale: number) {
  const stamina = rider.sprint || rider.stamina < 1
  if (rider.finish || rider.crash || (!stamina && !rider.boost)) return 0
  const color = rider.exhausted ? pink : rider.sprint ? gold : teal
  const height = (stamina ? 30 : 0) + (rider.boost ? 14 : 0) + 9
  const { c } = g
  c.save()
  c.translate(x, bottom)
  c.scale(scale, scale)
  g.plate(-126, -height, 252, height, dark, teal, 9, 4, 3)
  if (stamina)
    for (let i = 0; i < 12; i++) g.panel(-114 + i * 19, 9 - height, 16, 20, i / 12 < rider.stamina ? color : empty, 3)
  if (rider.boost) {
    g.rect(-114, -16, 226, 9, empty)
    g.rect(-114, -16, (226 * rider.boost) / rider.boostTime, 9, rider.spicy ? pink : aqua)
  }
  c.restore()
  return height
}
