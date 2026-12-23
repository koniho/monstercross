import { fence, fieldStart, planks, practiceHill, sandPit } from '../src/game/field.ts'
import type { Race } from '../src/game/race.ts'
import { drills, type Drill } from '../src/game/training.ts'
import { turnsStart } from '../src/game/turns.ts'

// Isolate the approach to each obstacle in a fresh field. In the game the
// rider reaches these spots by riding there from the one starting circle.
const approaches: Partial<Record<Drill, { x: number; z: number }>> = {
  steer: { x: -42, z: 18 },
  hop: { x: -29, z: -8 },
  carry: { x: planks[0].x - 12, z: planks[0].z },
  plank: { x: planks[0].x - 22, z: planks[0].z },
  double: { x: planks[1].x - 23, z: planks[1].z },
  sand: { x: sandPit.start - 14, z: sandPit.z },
  handup: { x: -45, z: -30 },
  turns: { x: turnsStart.x - 7, z: turnsStart.z },
  hill: { x: practiceHill.x, z: fence.z - 3 },
}

export function approach(race: Race, id: Drill) {
  const spot = approaches[id] ?? fieldStart
  const yaw = id === 'hill' ? -Math.PI / 2 : 0
  Object.assign(race.player, { position: spot.x, side: spot.z, yaw, travelYaw: yaw })
}

// Exercise Mika's normal next-drill logic. The hill and taped turns have
// location-based calls as soon as the rider enters them.
export function coachApproach(race: Race, id: Drill) {
  approach(race, id)
  if (id === 'hill') return
  if (id === 'turns') {
    race.player.position = turnsStart.x
    race.training!.turns.ride(turnsStart.x, turnsStart.z, 0)
    return
  }
  for (const drill of drills) {
    if (drill.id === id) break
    race.training!.done.add(drill.id)
  }
}
