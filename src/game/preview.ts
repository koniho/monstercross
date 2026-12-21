import { Course } from './course.ts'
import { alleyStage } from './stages.ts'

// Use the same spline as the race, even for the intersection in Wisconsin.
// Cache the projection so opening the selector doesn't build every 3D venue.
export type Preview = {
  stage: number
  path: number[]
  cuts: number[][]
  highlights: number[][]
  gates: number[][]
  profile: number[]
  peak: number
  lapMetres: number
  centerX: number
  centerZ: number
  scale: number
}
const previews = new Map<number, Preview>()
export function preview(stage: number | 'alley') {
  if (stage === 'alley') stage = alleyStage
  let track = previews.get(stage)
  if (!track) {
    const course = new Course(false, stage)
    const path: number[] = [],
      highlights: number[][] = []
    const profile: number[] = []
    let peak = 0
    const start = course.height(0)
    let run: number[] | undefined
    for (let i = 0; i < 256; i++) {
      const s = (i * course.length) / 256
      const f = course.frame(s)
      if (!course.alley) path.push(f.x, f.z)
      // Metres above the grid. Use the same vertical scale for every route.
      const rise = f.y - start
      peak = Math.max(peak, rise)
      if (i % 2 === 0) profile.push((50 * i) / 256, rise)
      // Keep the fast and slow sectors fixed when the direction changes.
      const marked = course.vegas
        ? course.surface(s) === 'mud'
        : course.beach
          ? course.surface(s) === 'sand'
          : course.highBank
            ? f.y > 7
            : course.bogs.length
              ? course.inBog(s)
              : course.event.weather === 'Wind'
                ? course.surface(s) === 'sand'
                : course.surface(s) === 'ice'
      if (!marked) run = undefined
      else {
        if (!run) {
          run = []
          highlights.push(run)
        }
        run.push(f.x, f.z)
      }
    }
    const gates = (course.vegas ? course.boards : course.launches).map((s) => {
      const a = course.frame(s, -2.3),
        b = course.frame(s, 2.3)
      return [a.x, a.z, b.x, b.z]
    })
    profile.push(50, 0)
    // Fit long mountain circuits without stretching their turns. Track art,
    // hand-painted landmarks and the live dots share one projection.
    if (course.park && course.lower) {
      // Keep every city corner sharp, sampling just the two winding
      // stretches between them. The overlay follows the underground road.
      const stops = [0, ...course.bends]
      for (const { start, end } of [course.park, course.lower]) {
        for (let s = start + 3; s < end; s += 3) stops.push(s)
        stops.push(end)
      }
      const bore: number[] = []
      for (const s of stops.sort((a, b) => a - b)) {
        const { x, z } = course.frame(s)
        path.push(x, z)
        if (s >= course.lower.entry && s <= course.lower.exit) bore.push(x, z)
      }
      highlights.push(bore)
    }
    const cuts = course.cuts.map((cut) => {
      const a = course.frame(cut.enter),
        b = course.frame(cut.leave)
      return [a.x, a.z, b.x, b.z]
    })
    const xs = path.filter((_, i) => i % 2 === 0)
    const zs = path.filter((_, i) => i % 2 === 1)
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2
    const centerZ = (Math.min(...zs) + Math.max(...zs)) / 2
    const scale = Math.min(1, 103 / (Math.max(...xs) - Math.min(...xs)), 53 / (Math.max(...zs) - Math.min(...zs)))
    for (const line of [path, ...cuts, ...highlights, ...gates])
      for (let i = 0; i < line.length; i++) line[i] = (line[i] - (i % 2 ? centerZ : centerX)) * scale
    track = {
      stage: course.stage,
      path,
      cuts,
      highlights,
      gates,
      profile,
      peak: Math.round(peak * 10) / 10,
      lapMetres: Math.round(course.length),
      centerX,
      centerZ,
      scale,
    }
    previews.set(stage, track)
  }
  return track
}
