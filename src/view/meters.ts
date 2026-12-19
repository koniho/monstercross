import type { Rider } from '../game/rider.ts'
import { clamp, mix, smooth } from '../game/math.ts'
import { aqua, dark, empty, gold, pink, teal } from '../palette.ts'
import type { Ink } from './ink.ts'

// Leave a clear view of the turf between efforts. Use the same marks
// on the field and in a race, including when a boost and sprint overlap.
export function effortMeter(g: Ink, rider: Rider, x: number, bottom: number, scale: number, motion = true) {
  const pickup = rider.staminaPickup
  const stamina = rider.sprint || rider.stamina < 1 || !!pickup
  if (rider.finish || (!stamina && !rider.boost)) return 0
  // Keep the old fill through the red hit. Drain from the right as the
  // white flash clears. The fastest roll still has time to settle.
  const fall = motion && rider.crash ? rider.staminaAtFall : undefined
  const age = fall ? fall.duration - rider.crash : Infinity
  const flash = age < 0.1 ? '#ff2838' : age < 0.18 ? '#ffffff' : undefined
  const gain = motion && pickup && pickup.age < 0.46
  const color = flash ?? (gain ? aqua : rider.exhausted ? pink : rider.sprint ? gold : teal)
  // A handup takes effect on contact. Let the refill catch up to the
  // live level, even when the rider spends it sprinting straight away.
  const fill = fall
    ? mix(fall.value, rider.stamina, smooth((age - 0.1) / 0.35))
    : gain
      ? mix(pickup.from, rider.stamina, smooth(pickup.age / 0.36))
      : rider.stamina
  const height = (stamina ? 30 : 0) + (rider.boost ? 14 : 0) + 9
  const { c } = g
  c.save()
  c.translate(x, bottom)
  c.scale(scale, scale)
  g.plate(-126, -height, 252, height, dark, flash ?? teal, 9, 4, 3)
  if (stamina) {
    for (let i = 0; i < 12; i++) {
      const amount = clamp(fill * 12 - i, 0, 1)
      const x = -114 + i * 19
      if (amount < 1) g.panel(x, 9 - height, 16, 20, empty, 3)
      // Keep the leading edge parallel to the empty slot as it drains.
      if (amount > 0) g.panel(x, 9 - height, 3 + 13 * amount, 20, color, 3)
    }
  }
  if (rider.boost) {
    g.rect(-114, -16, 226, 9, empty)
    g.rect(-114, -16, (226 * rider.boost) / rider.boostTime, 9, aqua)
  }
  c.restore()
  return height
}
