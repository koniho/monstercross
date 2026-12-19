import { mix } from './math.ts'

// The street grid stays square. Only the footpaths and the double-deck
// drive have continuous curves. Distances here are in the forward survey.
export const fountain = { x: -112, z: -108, radius: 16 }
export const park = { west: -166, north: -164, width: 152, depth: 114, entry: 26, walk: 27, ring: 28, exit: 31 }
export const lowerWacker = {
  node: 43,
  z: 28,
  start: -122,
  entry: -92,
  middle: -12,
  exit: 72,
  end: 102,
  width: 5.5,
}
type Point = [number, number]
type Survey = { x: number; z: number; s: number; yaw: number }

function arc(points: Point[], x: number, z: number, radius: number, start: number, end: number) {
  const count = Math.ceil((Math.abs(end - start) * radius) / 0.2)
  for (let i = 1; i <= count; i++) {
    const a = mix(start, end, i / count)
    points.push([x + radius * Math.cos(a), z + radius * Math.sin(a)])
  }
}

// Two tangent arcs keep the riverfront bends wide enough for a pack
// without a hard turn or a kink in the kerb at either end.
function bend(points: Point[], x: number, z: number, to: number, end: number) {
  const dz = end - z,
    dx = to - x
  const r = (dx * dx + dz * dz) / (4 * dz)
  const turn = 2 * Math.atan(dz / dx)
  const a = (Math.sign(r) * Math.PI) / 2
  arc(points, x, z + r, Math.abs(r), -a, -a + turn)
  arc(points, to, end - r, Math.abs(r), a + turn, a)
}

function promenade(points: Point[]) {
  const { x, z, radius } = fountain
  // Both arms of the path meet the round walk tangentially. Leave a
  // planted island between them, so the exit never crosses the entry.
  const r = 14,
    half = Math.PI / 2
  const a = Math.acos((z + 144 - r) / (radius + r))
  const d = (radius + r) * Math.sin(a)
  points.push([x + d, -144])
  arc(points, x + d, -144 + r, r, -half, a - 3 * half)
  arc(points, x, z, radius, a - half, 3 * half - a)
  arc(points, x - d, -144 + r, r, half - a, -half)
}

export function riverfrontLeg(node: number, points: Survey[], x: number, z: number) {
  const path: Point[] = []
  const road = lowerWacker
  const first = points.at(-1)!
  if (node === park.walk) {
    // The low diagonal walk has a straight run at the park hurdle.
    for (let i = 1; i < 300; i++) {
      const t = i / 300
      path.push([mix(first.x, x, t), mix(first.z, z, t * t * (3 - 2 * t))])
    }
  } else if (node === park.ring) promenade(path)
  else if (node === road.node + 1) {
    bend(path, first.x, first.z, -56, 48)
    bend(path, -56, 48, x, z)
  } else if (node === road.node + 2) {
    path.push([7, first.z])
    bend(path, 7, first.z, 41, 40)
    bend(path, 41, 40, x, z)
  } else return
  // Snap the total to a surveyed metre to keep the rest of the grid
  // on exact 20 cm samples, including the switchbacks in reverse.
  const index = points.length
  let length = 0
  for (const [u, v] of path) {
    const last = points.at(-1)!
    length += Math.hypot(u - last.x, v - last.z)
    points.push({ x: u, z: v, s: length, yaw: 0 })
  }
  const last = points.at(-1)!
  const gap = Math.hypot(x - last.x, z - last.z)
  if (gap < 1e-5) points.pop()
  else length += gap
  const metres = Math.round(length)
  for (let i = index; i < points.length; i++) points[i].s = first.s + points[i].s * (metres / length)
  return first.s + metres
}
