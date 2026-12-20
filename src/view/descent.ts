import { axleHeight, frontAxle, knobDepth, knobRadius, rearAxle, riderScale } from '../game/barriers.ts'
import { onTreads, treads, type Course, type Frame } from '../game/course.ts'
import { clamp, mix, smooth, TAU } from '../game/math.ts'
import type { Rider } from '../game/rider.ts'

const radius = (knobRadius + knobDepth / 2) * riderScale
const wheelbase = (frontAxle - rearAxle) * riderScale

// Solve the two wheel supports against the same horizontal caps we draw.
// The tyre rolls around the previous lip until it touches the next tread.
// All movement is local to the bike. The physics and camera stay on the grade.
export function descentPose(c: Course, r: Rider, f: Frame, tilt: number, motion: boolean) {
  if (r.jump || r.carry || r.crash || r.onFoot >= 1 || c.field) return
  const flight = c.descentAt(r.position, 2)
  if (!flight || !onTreads(flight, r.side)) return
  const { count, step, cap } = treads(flight)
  const width = -step
  const here = c.local(r.position) - flight.crest
  const length = flight.foot - flight.crest
  const contact = (flight.fullStairs ? 1 : smooth(r.side / 0.42)) * (1 - smooth(r.onFoot))
  const brace = contact * smooth((here + 1.8) / 2.2) * smooth((length + 1.8 - here) / 2.2)
  const gradeStretch = Math.max(0.38, 1 - f.bend * r.side)
  const along = Math.cos(r.yaw) / gradeStretch
  const speed = smooth(r.groundSpeed / 11)
  const rumble = motion ? 1 - 0.6 * smooth((r.groundSpeed - 11) / 13) : 0
  const wheel = (axle: number, angle: number) => {
    const d = riderScale * (axle * Math.cos(angle) - axleHeight * Math.sin(angle))
    const s = here + d * along
    const side = r.side + d * Math.sin(r.yaw)
    const lane = flight.fullStairs ? 1 : smooth(side / 0.36)
    const floor = c.height(flight.crest + s, side)
    let ground = floor + radius
    // The nearest higher corner can still support a round tyre even
    // when the axle is already over the next step on a tight inside bend.
    const i = clamp(Math.floor(s / width), 0, count - 1)
    const edge = flight.crest + i * width
    if (s >= -radius && s < length + 2 * radius && lane) {
      const top = c.height(edge) + cap
      const x = s - i * width
      const dist = Math.max(0, -x, x - width) * gradeStretch
      ground = Math.max(ground, top + Math.sqrt(Math.max(0, radius ** 2 - dist ** 2)))
      for (let j = 1; j <= i; j++) {
        const back = (x + (j - 1) * width) * gradeStretch
        if (back >= radius) break
        ground = Math.max(ground, c.height(edge - j * width) + cap + Math.sqrt(radius ** 2 - back ** 2))
      }
      // At speed the wheels skim between lips. Reduce the high-frequency
      // vibration without pushing a tyre through an edge.
      const span = smooth(s / width) * smooth((length - s) / width)
      const rise = top - cap - c.height(edge + width)
      const skim = floor + cap + rise + Math.hypot(1, rise / (width * gradeStretch)) * radius
      ground = mix(floor + radius, mix(ground, Math.max(ground, skim), (1 - rumble) * span), lane)
    }
    return ground - f.y - riderScale * (axle * Math.sin(angle) + axleHeight * Math.cos(angle))
  }
  // Changing the pitch also shifts the axles along the course. Settle
  // both contacts together, especially at the crest and the last step.
  let pitch = 0
  let front = 0
  let rear = 0
  for (let i = 0; i < 4; i++) {
    front = wheel(frontAxle, tilt + pitch)
    rear = wheel(rearAxle, tilt + pitch)
    if (Math.abs(front - rear) < 0.006 || i === 3) break
    pitch = clamp(pitch + ((front - rear) * 0.7) / wheelbase, -0.4 * contact, 0.4 * contact)
  }
  const blend = smooth((here + 2) / 0.6) * smooth((length + 2 - here) / 0.6)
  pitch *= blend
  const height = blend * contact * Math.max(0, front, rear)
  // Arms catch the first impact, legs follow as the back wheel comes over.
  // Group successive blows into a slower compression so the action still
  // reads at race speed. The phase stops when the wheels stop.
  const phase = (here / (4 * width)) * TAU
  const load = (offset: number) => (motion ? speed * (0.5 + 0.5 * Math.cos(phase - offset)) : 0)
  return {
    height,
    pitch,
    brace,
    arms: 0.72 * load(0) + 0.28 * rumble * clamp(front / 0.52, 0, 1),
    legs: 0.72 * load(1.85) + 0.28 * rumble * clamp(rear / 0.52, 0, 1),
  }
}

export type DescentPose = ReturnType<typeof descentPose>
