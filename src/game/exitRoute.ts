import { betweenExitPosts, fence, fieldExit, planks, sandPit } from './field.ts'
import { turnTape } from './turns.ts'
import { clamp } from './math.ts'

// A metre grid is enough to lead a beginner around the planks, hairpins
// and sand without asking for another hop. Build it only on the last drill.
const width = fence.x * 2 + 1
// Continue the route through the gate. Even at the line the arrow should
// keep pointing out of the field, with room to ride past the posts.
const north = fieldExit.z - 6
const cell = (x: number, z: number) => (Math.round(z) - north) * width + Math.round(x) + fence.x
const xOf = (i: number) => (i % width) - fence.x
const zOf = (i: number) => Math.floor(i / width) + north
const goal = cell(fieldExit.x, north)

function routes() {
  const next = new Int16Array(width * (fence.z - north + 1))
  const block = (x: number, z: number, w: number, h: number) => {
    for (let row = Math.ceil(z - h); row <= z + h; row++)
      next.fill(-1, cell(Math.ceil(x - w), row), cell(Math.floor(x + w), row) + 1)
  }
  // The gap between the outer hairpin and the fence still fits a rider.
  for (const rail of turnTape) for (const p of rail) block(p.x, p.z, 1.3, 1.3)
  for (const p of planks) block(p.x, p.z, 1.6, p.half + 1.6)
  const { start, end, z, half } = sandPit
  block((start + end) / 2, z, (end - start) / 2 + 1, half + 1)

  const queue = [goal]
  next[goal] = goal
  const steps = [1, -1, width, -width]
  // Flood out from the gate. Each visited cell points one step back.
  function fill(inset: number, includeHazards: boolean) {
    for (let i = 0; i < queue.length; i++) {
      for (const step of steps) {
        const n = queue[i] + step
        if (next[n] > 0 || (!includeHazards && next[n] === -1)) continue
        if (n < 0 || Math.abs(xOf(n)) > fence.x - inset || zOf(n) > fence.z - inset) continue
        if (zOf(n) < fieldExit.z + inset && Math.abs(xOf(n) - fieldExit.x) > fieldExit.half - inset) continue
        next[n] = queue[i]
        queue.push(n)
      }
    }
  }
  fill(2, false)
  // A last drill can end inside the sand or against tape. Give those
  // positions a way back to grass, without allowing shortcuts through them.
  const grass = next.slice()
  fill(1, true)
  return { grass, next }
}

let field: ReturnType<typeof routes> | undefined

function exitTarget(x: number, z: number) {
  // At either post the nearest grid cell can round onto the fence.
  if (betweenExitPosts(x) && z < fieldExit.z + 9) return { x: fieldExit.x, z: north }
  const { grass, next } = (field ??= routes())
  function clear(n: number) {
    const dx = xOf(n) - x
    const dz = zOf(n) - z
    const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * 2)
    for (let i = 1; i < count; i++) if (grass[cell(x + (dx * i) / count, z + (dz * i) / count)] <= 0) return false
    return true
  }
  // Aim straight through the opening whenever possible. Otherwise look
  // along the detour as far as the next stretch of clear ground allows.
  if (clear(goal)) return { x: fieldExit.x, z: north }
  const from = cell(x, clamp(z, fieldExit.z + 1, fence.z - 1))
  let target = next[from]
  while (target !== goal && grass[target] > 0 && clear(next[target])) target = next[target]
  return { x: xOf(target), z: zOf(target) }
}

// Project a point just ahead on the turf so the cue matches the direction
// of a thumb push, even on the hill or when the gate is behind the camera.
export function exitSight(x: number, z: number) {
  const target = exitTarget(x, z)
  const dx = target.x - x
  const dz = target.z - z
  const step = 0.3 / Math.max(0.3, Math.hypot(dx, dz))
  return { x: x + dx * step, z: z + dz * step }
}
