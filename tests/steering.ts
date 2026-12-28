import { boardGap, plankPace } from '../src/game/barriers.ts'
import { hopNow, type Controls } from '../src/game/rider.ts'
import { carryLimit, corneringLevel } from '../src/game/physics.ts'
import { part } from '../src/game/profile.ts'
import type { Race } from '../src/game/race.ts'

// Keep the required tail-of-pack pace when a course gets longer.
export function raceTimeLimit(course: Race['course']) {
  if (course.sandBarn || course.bowl) return (140 * course.length) / 534
  return course.grove ? (140 * course.length) / 524 : 140
}

// Test-only driver. Aim at a point down the road and issue ordinary
// steering inputs. Never write to a rider's position or direction.
export function steer(race: Race, target = 0, direction = 1, avoidTraffic = true) {
  const { player: r, course } = race
  const a = course.frame(r.position, r.side)
  const look = direction * (4.4 + 0.33 * r.speed)
  if (race.traffic && avoidTraffic) target = race.traffic.aim(r, course.local(r.position), look, target, race.time)
  const b = course.frame(r.position + look, target)
  const dx = b.x - a.x,
    dz = b.z - a.z
  const turn = Math.atan2(dz, dx) - a.yaw - r.yaw
  const diff = Math.atan2(Math.sin(turn), Math.cos(turn))
  const rate = 2.75 + corneringLevel(race.levels[part.wheels], r.skills) * 0.115
  const gain = Math.max(1.35, (2 * r.speed) / Math.max(3, Math.hypot(dx, dz)) / rate)
  return Math.max(-1, Math.min(1, gain * Math.sin(Math.min(1.5, Math.max(-1.5, diff)))))
}

// Brake while there is another plank to clear after this one. This is a
// test rider's brake button, separate from the player's manual controls.
export function brakeForBoards({ course, player: r }: Race) {
  const board = course.nextBoard(r.position, r.passedBoard, r.side)
  return (
    board < course.boards.at(-1)! &&
    board - course.local(r.position) < 21 &&
    r.speed > plankPace(course, r.skills) - 1
  )
}
// Slow down before lifting the bike, as a player would on a fast approach.
export function brakeBeforeCarry(race: Race, keys: Controls) {
  const r = race.player
  if (keys.carry && !r.carry && r.speed > carryLimit(race, r)) {
    keys.carry = keys.boost = keys.sprint = false
    keys.brake = true
  }
}
export function tapForBoard({ course, player: r }: Race, lead = 0) {
  const board = course.nextBoard(r.position, r.passedBoard, r.side)
  return !r.queuedHop && !r.carry && !r.crash && hopNow(r, boardGap(course, r, board), lead)
}

// Test-only brake input. Look just under half a second into a descent
// for the tightest part of the next bend. No racing code imports this.
export function brakeForDescent(race: Race) {
  const { course, player } = race
  const h = course.hill
  const s = course.local(player.position)
  if (!h || s < h.crest - 1 || s > h.end || player.speed < 10 || player.carry) return false
  const peak = Math.max(...[0, 2, 4, 6].map((d) => Math.abs(course.curvature(s + d, 5))))
  return player.speed * player.speed * peak > 27
}
