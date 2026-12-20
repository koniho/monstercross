import { clamp, smooth } from './math.ts'
import type { Rider } from './rider.ts'

// The driver sits alongside the open lane. Measure the swinging panel
// from its front hinge in the same local axes the vehicle model uses.
export const carBody = { halfLength: 2.49, halfWidth: 1.05 }
export const door = { hinge: 1.16, length: 1.68, angle: 1.31 }
export interface ParkedCar {
  s: number
  side: number
  halfWidth: number
  halfLength: number
  signal?: number
  angle: number
  blink: boolean
}

export function updateCar(car: ParkedCar, time: number, riders: readonly Rider[], length: number) {
  if (car.signal === undefined) {
    for (const rider of riders) {
      if (rider.finish || rider.crash) continue
      const gap = car.s - (rider.position < 0 ? rider.position + length : rider.position)
      if (Math.abs(gap) > 31) continue
      const speed = rider.speed * Math.cos(rider.yaw)
      if (gap * speed <= 0 || Math.abs(gap) < 6 || Math.abs(gap) > Math.max(13, 1.3 * Math.abs(speed))) continue
      car.signal = time
      break
    }
    if (car.signal === undefined) return
  }
  // Two warning flashes, swing out, linger, then close slowly. Waiting
  // or braking works even when a second rider arrives behind you.
  const t = time - car.signal
  car.blink = t < 1.97 && t % 0.28 < 0.17
  car.angle = door.angle * smooth((t - 0.56) / 0.29) * (1 - smooth((t - 1.57) / 0.4))
  if (t > 3.2) car.signal = undefined
}

export function doorContact(car: ParkedCar, rider: Rider, local: number) {
  if (car.angle < 0.08 || Math.abs(local - car.s) > 3.2 || rider.crash || rider.recovery || rider.groundSpeed < 0.1)
    return false
  const sign = Math.sign(car.side)
  const x = car.s + door.hinge - local
  const z = car.side - sign * car.halfWidth - rider.side
  const cos = Math.cos(rider.yaw),
    sin = Math.sin(rider.yaw)
  const along = Math.cos(car.angle),
    inward = sign * Math.sin(car.angle)
  // Four overlapping discs cover the door, including its free edge.
  // Use actual bike heading so turning round doesn't change the hit area.
  for (let i = 0; i <= 3; ++i) {
    const d = door.length * (i / 3)
    const dx = x - along * d,
      dz = z - inward * d
    const u = dx * cos + dz * sin
    const v = dz * cos - dx * sin
    if ((u - clamp(u, -1.14, 1.2)) ** 2 + v * v < 0.57 ** 2) return true
  }
  return false
}
