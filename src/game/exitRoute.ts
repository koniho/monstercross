import { betweenExitPosts, fence, fieldExit, planks, sandPit } from './field.ts'
import { turnTape } from './turns.ts'
import { clamp } from './math.ts'

// A metre grid is enough to lead a beginner around the planks, hairpins
// and sand without asking for another hop. Build it only on the last drill.
const width = fence.x * 2 + 1
const cell = (x: number, z: number) => (Math.round(z) + fence.z) * width + Math.round(x) + fence.x
const xOf = (i: number) => (i % width) - fence.x
const zOf = (i: number) => Math.floor(i / width) - fence.z
const approach = cell(fieldExit.x, fieldExit.z + 3)

function routes() {
  const next = new Int16Array(width * (fence.z * 2 + 1))
  const block = (x: number, z: number, w: number, h: number) => {
    for (let row = Math.ceil(z - h); row <= z + h; row++)
      next.fill(-1, cell(Math.ceil(x - w), row), cell(Math.floor(x + w), row) + 1)
  }
  // The gap between the outer hairpin and the fence still fits a rider.
  for (const rail of turnTape) for (const p of rail) block(p.x, p.z, 1.3, 1.3)
  for (const p of planks) block(p.x, p.z, 1.6, p.half + 1.6)
  const { start, end, z, half } = sandPit
  block((start + end) / 2, z, (end - start) / 2 + 1, half + 1)

  const queue = [approach]
  next[approach] = approach
  const steps = [1, -1, width, -width]
  // Flood out from the gate. Each visited cell points one step back.
  function fill(inset: number, includeHazards: boolean) {
    for (let i = 0; i < queue.length; i++) {
      for (const step of steps) {
        const n = queue[i] + step
        if (next[n] > 0 || (!includeHazards && next[n] === -1)) continue
        if (Math.abs(xOf(n)) > fence.x - inset || Math.abs(zOf(n)) > fence.z - inset) continue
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
  if (betweenExitPosts(x) && z < fieldExit.z + 9) return { x: fieldExit.x, z: fieldExit.z - 4 }
  const { grass, next } = (field ??= routes())
  const from = cell(x, clamp(z, -fence.z + 1, fence.z - 1))
  let target = next[from]
  // Look as far down the route as the rider can see along clear ground.
  // This keeps the pointer steady along long diagonals.
  while (target !== approach && grass[target] > 0) {
    const n = next[target]
    const dx = xOf(n) - x
    const dz = zOf(n) - z
    const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * 2)
    let i = 1
    while (i < count && grass[cell(x + (dx * i) / count, z + (dz * i) / count)] >= 0) i++
    if (i < count) break
    target = n
  }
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
