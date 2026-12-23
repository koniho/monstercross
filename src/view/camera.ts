import type { PerspectiveCamera } from 'three'
import type { Frame } from '../game/course.ts'
import type { Race } from '../game/race.ts'
import { clamp, mix, signed, smooth, TAU } from '../game/math.ts'
import { fence, practiceHill, sideline } from '../game/field.ts'

// Both views look down from the same side. Project elevations onto the
// ground plane so the rider stays framed on both decks and on the wall.
export const eyeY = 106
export const eyeZ = 85
const elevation = eyeZ / eyeY
export const vertical = eyeY / Math.hypot(eyeY, eyeZ)
const plane = (p: { y: number; z: number }) => p.z - p.y * elevation

export interface View {
  x: number
  z: number
  height: number
  pitch?: number
  bearing?: number
  // Move the pivot from the rider to the lane centre as we turn in.
  alleyBlend?: number
  laneOffset?: number
}

type Point = { x: number; y: number; z: number }

// A small, fixed offset per hillside exposes the side of the grade.
// No camera roll or tracking the bars, including on reverse laps.
const hillsideAngle = [0.36, -0.31, -0.29, -0.29, -0.46, -0.29, -0.32, 0.28, -0.3, 1.11]
const streetPitch = 0.49
const velodromeLead = 28 // Metres to start the sweep before the wood.
const phoneHeight = 16 // Metres across the short edge at the closest zoom.

export function raceLens({ pitch = 0, bearing = 0, height }: Pick<View, 'height' | 'pitch' | 'bearing'>) {
  const amount = pitch < 0.006 ? 0 : pitch
  const angle = Math.atan2(eyeY, eyeZ) - amount * 0.413
  return {
    sin: Math.sin(angle),
    cos: Math.cos(angle),
    bearing: amount ? bearing : 0,
    side: amount ? Math.sin(bearing) : 0,
    front: amount ? Math.cos(bearing) : 1,
    distance: amount ? height / (amount * 0.78) : Infinity,
  }
}

// Invert the screen projection at the tyres. A hillside changes the
// apparent direction of the bike even with a fixed camera. Resolve the
// local grade along the camera's two axes, independently of course direction.
export function steeringProjection(
  view: Parameters<typeof raceLens>[0],
  ground?: Pick<Frame, 'yaw' | 'slope' | 'camber'>,
) {
  const { sin, cos, bearing } = raceLens(view)
  if (!ground) return { vertical: sin, across: 0, bearing }
  const angle = ground.yaw + bearing
  const dx = Math.cos(angle),
    dz = Math.sin(angle)
  const across = cos * (ground.slope * dx - ground.camber * dz)
  const toward = cos * (ground.slope * dz + ground.camber * dx)
  // Keep the mapping stable where a steep bank is nearly edge-on.
  return { vertical: Math.max(0.18, sin - toward), across, bearing }
}

// Perspective projection onto the plane through the tyres. Use it to
// look ahead into the next bend, even when the approach is foreshortened.
function relative(lens: ReturnType<typeof raceLens>, here: Point, p: Point, lane = 0) {
  const dx = p.x - here.x,
    dy = p.y - here.y,
    dz = p.z - here.z
  const along = dx * lens.side + dz * lens.front
  const depth = along * lens.cos + dy * lens.sin
  const scale = 1 / Math.max(0.25, 1 - depth / lens.distance)
  return {
    x: (dx * lens.front - dz * lens.side + lane) * scale - lane,
    y: (along * lens.sin - dy * lens.cos) * scale,
  }
}

export function screenOffset(view: View, here: Point, p: Point = here) {
  const shift = here === p ? { x: 0, y: 0 } : relative(raceLens(view), here, p, view.laneOffset)
  return { x: here.x - view.x + shift.x, y: (plane(here) - view.z) * vertical + shift.y }
}

// Shift the image plane for look-ahead. The lens pivots about the tyres,
// so a change in perspective alone cannot jerk the rider across the screen.
export function frameHill(camera: PerspectiveCamera, view: View, here: Point) {
  const { distance, side, front, cos, sin } = raceLens(view)
  if (!Number.isFinite(distance)) return
  const shift = screenOffset(view, here)
  const offset = view.laneOffset ?? 0
  const x = here.x - front * offset,
    z = here.z + side * offset
  camera.position.set(x + side * cos * distance, here.y + sin * distance, z + front * cos * distance)
  camera.lookAt(x, here.y, z)
  camera.fov = (360 / Math.PI) * Math.atan(view.height / (2 * distance))
  camera.near = Math.max(distance * 0.07, distance - 140)
  camera.far = distance + mix(320, 78, view.alleyBlend ?? 0)
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[8] = (-2 * (shift.x - offset)) / (view.height * camera.aspect)
  camera.projectionMatrix.elements[9] = (2 * shift.y) / view.height
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  // Keep haze continuous as the focus shifts from the ground to the bike.
  return distance + (1 - (view.pitch ?? 0)) * (here.y * sin + (here.z - view.z) * cos)
}

// Measure both rails in screen space. A distant summit can project well
// beyond the north edge of a map drawn at ground level.
const courseBounds = new WeakMap<Race['course'], View & { width: number }>()
function roadBounds(course: Race['course']) {
  let result = courseBounds.get(course)
  if (result) return result
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (let i = 0; i < course.length; i += 0.75) {
    for (const sign of [-1, 1]) {
      const p = course.frame(i, sign * course.width(i))
      left = Math.min(left, p.x)
      right = Math.max(right, p.x)
      top = Math.min(top, plane(p))
      bottom = Math.max(bottom, plane(p))
    }
  }
  result = { x: (left + right) / 2, z: (top + bottom) / 2, width: right - left, height: (bottom - top) * vertical }
  courseBounds.set(course, result)
  return result
}

// Fit the entire circuit between the thumb controls in landscape, or
// below the lap strip when the phone is held upright.
export function fixedView(race: Race, aspect: number, touch: boolean): View {
  if (race.training) {
    const portrait = touch && aspect < 1
    const height = Math.max(
      (fence.x * 2 + sideline + 5) / aspect,
      (fence.z * 2 + 2) * vertical * (portrait ? 2.5 : touch ? 1.94 : 1.67),
    )
    return { x: -sideline / 2, z: ((portrait ? 0.052 : touch ? -0.014 : -0.035) * height) / vertical, height }
  }
  const box = roadBounds(race.course)
  const portrait = touch && aspect < 1
  const width = (box.width + 8) * (touch && !portrait ? 2 : 1)
  if (race.course.hill) {
    // Keep the entire road between the timer and the tallest possible
    // remount prompt, including on the narrowest touch display.
    const top = portrait ? 0.21 : touch ? 0.14 : 0.115
    const bottom = portrait ? 0.715 - 206 * Math.min(1 / 935, (2.37 * aspect) / 1440) : touch ? 0.705 : 0.805
    const height = Math.max(width / aspect, box.height / (bottom - top))
    const lift = (1 - top - bottom) / 2
    return { x: box.x, z: box.z + (height * lift) / vertical, height }
  }
  const clearance = portrait ? 3.1 : touch ? 1.59 : 1.17
  const height = Math.max(width / aspect, (box.height + 3) * clearance)
  const lift = !touch ? 0 : portrait ? 0.07 : 0.046
  return { x: box.x, z: box.z + (height * lift) / vertical, height }
}

// Plan by course distance, including the approach across the line on
// laps 2 and 3. Never cue a feature from before the start or after the finish.
function ahead(race: Race, marker: number) {
  if (!Number.isFinite(marker)) return Infinity
  const { course, player } = race
  const gap = course.gap(marker, player.position)
  const at = player.position + gap
  return at >= 0 && at < course.laps * course.length ? gap : Infinity
}

function remountCue(race: Race) {
  const { course } = race
  let cue = 0,
    hold = false
  for (const climb of course.runUps) {
    const crest = ahead(race, climb.crest)
    cue = Math.max(cue, smooth((41 - crest) / 23) * smooth((crest + 23) / 17))
    if (crest <= 6 && crest >= -3) hold = true
  }
  if (course.beach) {
    // Approach at speed, then hold the framing for the shared exit even
    // when the rider slows to run or accelerates back onto the grass.
    const exit = ahead(race, course.beach.end)
    if (exit <= 5 && exit >= -2.5) hold = true
    cue = Math.max(cue, smooth((48 - exit) / 24) * smooth((exit + 19) / 15))
  }
  if (course.bogs.length > 1) {
    for (const { end } of course.bogs) {
      const exit = ahead(race, end)
      if (exit <= 5 && exit >= -2.5) hold = true
      cue = Math.max(cue, smooth((37 - exit) / 21) * smooth((exit + 19) / 15))
    }
  }
  return { cue, hold }
}

// Fit both ends of the last plank from the approach. The diagonal
// under the bridge needs more height, the Vegas triple more width.
function barrierSize({ course }: Race) {
  if (!course.boards.length) return { width: 0, height: 0 }
  const first = course.boards[0],
    last = course.boards.at(-1)!
  const start = course.frame(first - 10)
  let width = 0,
    height = 0
  for (const side of [-1, 1]) {
    const end = course.frame(last, side * course.width(last))
    width = Math.max(width, Math.abs(end.x - start.x))
    height = Math.max(height, Math.abs(plane(end) - plane(start)) * vertical)
  }
  return { width: width * 1.72, height: height * 1.98 }
}

export class RaceCamera {
  private race?: Race
  private aspect = 0
  private touch = false
  private automatic = true
  private zoom = 0
  private pitch = 0
  private bank = 0
  private blend = 1
  private barrierSize = { width: 0, height: 0 }
  private lastStreet = 0
  private backtrack = 0
  private follow: View = { x: 0, z: 0, height: 0 }

  update(race: Race, aspect: number, touch: boolean, automatic: boolean, dt: number, motion: boolean): View {
    const changed = this.race !== race || aspect !== this.aspect || touch !== this.touch
    const cut = changed || !motion || (dt === 0 && this.automatic !== automatic)
    if (this.race !== race) this.barrierSize = barrierSize(race)
    this.race = race
    this.aspect = aspect
    this.touch = touch
    this.automatic = automatic
    // A live V switch eases between views. The pause menu can preview
    // its new framing immediately, without advancing the simulation.
    this.blend = cut ? Number(automatic) : clamp(this.blend + ((automatic ? 1 : -1) * dt) / 0.46, 0, 1)
    const { course, player: r } = race
    // Use actual travel, not steering. A spin in place can't rotate the
    // alley camera. Pedalling back opens the normal street view so the
    // player can see behind them without reversing the stick projection.
    if (course.alley) {
      const travel = clamp(this.lastStreet - r.position, -16 * dt, 16 * dt)
      this.backtrack = changed ? 0 : clamp(this.backtrack + travel, 0, 18)
      this.lastStreet = r.position
    }
    const portrait = touch && aspect < 1
    const phone = touch && !portrait
    const speed = r.launched ? r.speed : 11.5
    // Don't lurch into the back of the bike when it lands, rubs the
    // tape or loses a wheel. Open the lens faster than it closes.
    const target = smooth((Math.max(speed, r.launch ? 11.5 : 0) - 5) / 20)
    if (changed) this.zoom = target
    else if (!r.crash && !r.jump) {
      const rate = target > this.zoom ? 4.6 : 1.65
      this.zoom = mix(this.zoom, target, 1 - Math.exp(-rate * dt))
    }
    // Treat a set as one obstacle. Reveal the last plank before
    // takeoff, then keep the same scale through the last landing.
    if (race.training) {
      // An open field has no road to sample. Lead the tyres, with a short
      // pan so pivots at the fence and skids never spin the camera.
      // Approach low enough to see the climb in profile. Rise above
      // the crown to see the landing and the fence on the far side.
      const ground = course.frame(r.position, r.side)
      const reveal = motion ? smooth(ground.y / practiceHill.height) : 0
      if (changed || !motion) this.pitch = reveal
      else this.pitch += clamp((reveal - this.pitch) * (1 - Math.exp(-dt * 5)), -dt, dt)
      const base = touch ? Math.max(phoneHeight, (portrait ? 24 : 32) / aspect) : Math.max(25, 39 / aspect)
      const height = base * (1 + this.pitch * 0.22)
      const ease = changed ? 1 : 1 - Math.exp(-dt * 5)
      // Start closer to centre on a phone to keep Mika in frame. Look
      // farther ahead as the rider picks up speed across the field.
      const pace = Math.min(r.speed, 19)
      const lead = phone ? 1 + 0.23 * pace : 2.4 + 0.16 * pace
      const guard = (v: number, current: number, limit: number) => clamp(mix(current, v, ease), -limit, limit)
      // Look diagonally across the practice lanes. The angle is independent
      // of the handlebars, including when the rider skids or doubles back.
      const t = smooth(this.blend)
      // A thumb held along the hill should still point along it at
      // the crest. Keep the long axis closer to vertical on phones.
      const west = phone && motion ? smooth((practiceHill.half + 5 - Math.abs(r.position - practiceHill.x)) / 10) : 0
      const pitch = (0.95 - 0.66 * this.pitch) * t
      const bearing = -mix(0.42 + 0.25 * this.pitch, 0.22 + 0.1 * this.pitch, west) * t
      const lens = raceLens({ height, pitch, bearing })
      const heading = r.travelYaw + lens.bearing
      const width = height * aspect
      const pan = guard(Math.cos(heading) * lead, this.follow.x - r.position, width * 0.132)
      // The coach stays by the drill. Keep the view with the player.
      const x = r.position + pan
      const at = plane(ground)
      const z =
        at +
        guard(
          (Math.sin(heading) * lead * lens.sin) / vertical + height * (portrait ? 0.054 : -0.061),
          this.follow.z - at,
          height * (portrait ? 0.113 : 0.083),
        )
      this.follow = { x, z, height }
      const fixed = fixedView(race, aspect, touch)
      return { x: mix(fixed.x, x, t), z: mix(fixed.z, z, t), height: mix(fixed.height, height, t), pitch, bearing }
    }
    const gap = ahead(race, course.boards[0])
    const { cue, hold } = remountCue(race)
    const barriers = smooth((70 - gap) / 48) * smooth((gap + 70) / 32)
    const approach = barriers * smooth((gap + 20) / 20)
    const speedZoom = this.zoom * (1 - cue)
    // Move in as the course rises, then let the valley open beyond the
    // crest. The plank takeoffs and remount lens remain protected.
    const hill = course.hill
    const s = course.local(r.position)
    let reveal = 0
    let bank = 0
    const followTerrain = motion && !course.practice && r.launched
    const bend = followTerrain && course.vegas ? course.deckAt(s, velodromeLead) : undefined
    // The northbound bridge is last in reverse. Follow the upper road's
    // distance so the earlier pass under the same span stays overhead.
    const schelde = followTerrain && course.bowl ? course.flyovers.find((span) => span.name === 'Schelde') : undefined
    const crossing = schelde ? smooth((Math.min(s - schelde.foot, schelde.end - s) + 32) / 35) : 0
    if (bend?.bank) {
      // Start on the approach and hold the inside view across the crown.
      // Use distance along the upper road so the tunnel stays overhead.
      const start = bend.foot - velodromeLead
      const end = bend.end + velodromeLead
      const enter = (s - start) / (bend.crest - start)
      const leave = (end - s) / (end - bend.drop)
      bank = 1.22 * smooth(Math.min(enter, leave))
      reveal = bank
    } else if (crossing) {
      // Swing round the approach bend, then hold the diagonal through
      // the lane choice, remount and far lip before easing back out.
      bank = 1.08 * crossing
      reveal = bank
    } else if (followTerrain && !course.deckAt(s)) {
      if (course.bowl) {
        // Look across the steps before the dismount. Ease around the
        // crest to put the sandy drop in profile, then open the view
        // over the switchbacks. Follow the terrain in either direction.
        const flight = course.hillSteps[0]
        const at = (s - flight.crest) * (course.reverse ? -1 : 1)
        const foot = -Math.abs(flight.crest - flight.foot)
        const enter = smooth((at - foot + 23) / 33)
        const leave = 1 - smooth((at - 16) / 58)
        reveal = enter * leave
        bank = reveal * smooth((at + 20) / 21)
      } else if (hill && s >= hill.start && s <= hill.end) {
        const rise = Math.min(48, (hill.crest - hill.start) * 0.65)
        const drop = Math.min(65, (hill.end - hill.crest) * 0.89)
        const strength = course.mountain ? 1 : course.stage === 0 ? 0.64 : 0.8
        const valley = 1 - 0.31 * smooth((s - hill.crest - 6) / 35)
        reveal = strength * smooth((s - hill.start) / rise) * smooth((hill.end - s) / drop) * valley
      } else if (course.highBank && course.stage !== 1) {
        reveal = 0.52 * smooth((course.height(s) - 6.5) / 8)
      } else if (!hill || course.stage === 3) {
        reveal = 0.34 * smooth(course.height(s) / 2.6)
      }
      if (course.stage === 1) {
        // Namur's crossfall is clearest 20 m past the foot of The Wall,
        // before the summit turns edge-on. Frame that same slope both ways.
        const at = course.reverse ? course.traverse.end - s : s - course.traverse.start
        bank = smooth(1 - Math.abs(at - 20) / 40)
        reveal = Math.max(reveal, bank)
      }
      reveal *= 1 - smooth((55 - gap) / 38) * smooth((gap + 58) / 22)
    }
    // A steady three-quarter view shows the trusses and the second
    // facade of each tower. Keep the compass fixed across both bridges.
    if (course.alley) reveal = streetPitch
    const velodrome = course.vegas && (bank > 0 || this.bank > 0)
    if (changed || !motion) {
      this.pitch = reveal
      this.bank = bank
    } else if (!r.jump && !r.crash && !hold) {
      // The short wooden approach needs to settle by the apex even at a sprint.
      const step = dt * (velodrome ? 0.72 : crossing ? 0.8 : 0.5)
      this.pitch += clamp(reveal - this.pitch, -step, step)
      this.bank += clamp(bank - this.bank, -step, step)
    }
    // Keep the whole plank set in view and preserve the minimum sight
    // distance when both the climb and a slow rider bring the lens in.
    const minHeight = touch ? phoneHeight : 0
    const cruise = touch
      ? Math.max(minHeight + 6 * speedZoom, (20 + 6 * speedZoom) / aspect)
      : Math.max(35 + 18 * speedZoom, (54 + 16 * speedZoom) / aspect)
    const wide = touch
      ? Math.max(22, this.barrierSize.height, (portrait ? 48 : 32) / aspect, this.barrierSize.width / aspect)
      : Math.max(54, 70 / aspect)
    let desired = Math.max(minHeight, mix(cruise * (1 - (touch ? 0.084 : 0.19) * this.pitch), wide, barriers))
    if (!touch) desired *= 1 - 0.3 * this.bank
    // Centre the starting rows between the thumbs. In town the player
    // can also ride back through the start, into negative race distance.
    const rollout = phone ? smooth(((course.alley ? Math.abs(r.position) : r.position) + 3.5) / 16) : 1
    // Leave space for the back row on the diagonal Iowa grid on tablets.
    if (course.sandBarn && rollout < 1) desired = mix(Math.max(desired, 26 / aspect), desired, rollout)
    // Show the descent off Krumpit in reverse and the bend over the
    // Brabant stairs before the remount locks the lens.
    if (touch && ((course.sandBarn && course.reverse) || course.grove) && hill)
      desired += 3.5 * this.pitch * smooth((s - hill.crest + 14) / 10)
    const here = course.frame(r.position, r.side)
    const z = plane(here)
    // Look up from the low side of the wooden bowl or the muddy gutter.
    const bankAngle = course.bowl ? -1.02 : course.vegas ? -0.34 : 0.74
    const bearing = (this.pitch - this.bank) * hillsideAngle[course.stage] + bankAngle * this.bank
    // Fitting the whole city on one screen makes the bike only a few
    // pixels tall. Reduce Motion keeps the same framing all the way
    // through town, with no camera cuts, zoom or swings at junctions.
    if (course.alley && !motion) {
      this.follow = { x: here.x, z, height: touch ? 26 : 46, pitch: this.pitch, bearing }
      return this.follow
    }
    // A steep descent towards the camera can hide the road even at
    // walking pace. Leave room for the next nine metres before easing.
    const cutLane = course.alley ? course.shortcut(s) : undefined
    const returning = course.alley ? smooth((this.backtrack - 1) / 17) : 0
    // Let the look-ahead cross the mouth of the alley gradually, too.
    const laneWeight = cutLane ? smooth((cutLane.sign * r.side - 2) / 9) : 0
    const lookAt = (delta: number) => {
      const at = course.alley ? s + delta * (1 - 2 * returning) : r.position + delta
      if (cutLane && laneWeight && at >= cutLane.start && at < cutLane.end)
        return course.frame(at, cutLane.sign * cutLane.band(at).line * laneWeight)
      return course.frame(at)
    }
    const sight = phone || velodrome ? lookAt(9) : undefined
    if (sight) {
      const p = relative(raceLens({ height: desired, pitch: this.pitch, bearing }), here, sight)
      desired = Math.max(desired, Math.abs(p.y) / 0.54, Math.abs(p.x) / (0.54 * aspect))
    }
    // Limit the fractional change per second, even when the rider
    // suddenly lands, brakes or uses a can in the middle of a cue.
    let height = this.follow.height
    if (changed) height = desired
    else if (!r.jump && !r.crash && !hold && (gap > 9.5 || gap < -38)) {
      const speedLimit = 0.38 * dt
      const step = Math.log(desired / height) * (1 - Math.exp(-10 * dt))
      height *= Math.exp(clamp(step, -speedLimit, speedLimit))
      if (Math.abs(height - desired) < height * 0.0002 && dt > 0) height = desired
    }
    const width = height * aspect
    // Sample the next arc of road, not the moving bars. Counter-steering,
    // a shoulder check or turning in the air must not whip the camera.
    const look = mix(10 + 12 * speedZoom, 26, approach)
    const turn = lookAt(look * 0.62)
    const far = lookAt(look * 1.15)
    const lens = raceLens({ height, pitch: this.pitch, bearing })
    const nearPoint = relative(lens, here, turn)
    const exitPoint = relative(lens, here, far)
    const aheadX = mix(nearPoint.x, exitPoint.x, 0.58)
    const aheadZ = mix(nearPoint.y, exitPoint.y, 0.58) / vertical
    const maxX = width * (touch ? 0.19 : 0.176)
    const maxZ = (height * (portrait ? 0.092 : touch ? 0.15 : 0.163)) / vertical
    const lift = portrait ? (0.068 * height) / vertical : 0
    const lead = mix((touch ? 0.55 : 0.49) + speedZoom * 0.055, 0.63, approach)
    const aimX = here.x + clamp(aheadX * lead, -maxX, maxX) * rollout
    let aimZ = z + lift + clamp(aheadZ * lead, -maxZ, maxZ)
    // Looking ahead into Iowa's first bend puts the far row under READY.
    // Frame the middle of the grid at jersey height until the pack rolls out.
    if (course.sandBarn && rollout < 1) aimZ = mix(plane(course.frame(-6)) - elevation * 1.3, aimZ, rollout)
    const ease = changed ? 1 : 1 - Math.exp(-dt * 11)
    let panX = mix(this.follow.x, aimX, ease)
    let panZ = mix(this.follow.z, aimZ, ease)
    if (sight) {
      // Pan just enough to keep that stretch clear of the screen edge
      // while the zoom catches up. Keep the rider inside the usual bounds.
      const p = relative(lens, here, sight)
      const xEnd = here.x + p.x,
        zEnd = z + p.y / vertical
      panX = clamp(panX, xEnd - 0.44 * width, xEnd + 0.44 * width)
      panZ = clamp(panZ, zEnd - (0.44 * height) / vertical, zEnd + (0.44 * height) / vertical)
    }
    this.follow = {
      x: clamp(panX, here.x - maxX, here.x + maxX),
      z: clamp(panZ, z + lift - maxZ, z + lift + maxZ),
      height,
      pitch: this.pitch,
      bearing,
    }
    // Keep the street framing live throughout the sweep, including
    // the look-ahead into the right-angle turn at the far end.
    if (cutLane && motion && this.blend === 1 && returning < 1) {
      const { along, across } = cutLane.local(here.x, here.z)
      const start = 6.2
      const end = cutLane.length - 16
      if (along > start && along < end && Math.abs(across) < cutLane.halfLane) {
        // Ease by distance like a hill. Shorten both ramps on short
        // blocks so the lens is steady over the mid-alley hurdle.
        const middle = cutLane.length / 2
        const entry = (along - start) / Math.min(28, middle - 8 - start)
        const exit = (end - along) / Math.min(27, end - middle - 4)
        const t = smooth(Math.min(entry, exit)) * (1 - returning)
        // Southbound streets already point down-left. Keep that direction
        // on screen, with the camera ahead and the road below the rider.
        const front = cutLane.frontView
        const direction = front ? -1 : 1
        const turn = signed((-direction * Math.PI) / 2 - cutLane.yaw - bearing, TAU)
        // Perspective enlarges a near obstacle. Pull back a little so
        // approaching bins and planks enter the frame in time to react.
        const laneHeight = Math.max(front ? 18 : 11.6, 14.2 / aspect)
        const size = height * (laneHeight / height) ** t
        // Blend the rider's position in screen units. Interpolating
        // world metres directly would shove them off-centre as we zoom.
        const scale = ((1 - t) * size) / height
        const offset = across * t * direction
        return {
          x: here.x + (this.follow.x - here.x) * scale - offset,
          z: z + (this.follow.z - z) * scale - (size * (front ? -0.193 : 0.286) * t) / vertical,
          height: size,
          pitch: mix(this.pitch, front ? 0.91 : 1.105, t),
          bearing: bearing + turn * t,
          laneOffset: offset,
          alleyBlend: t,
        }
      }
    }
    if (this.blend === 1) return this.follow
    const fixed = fixedView(race, aspect, touch)
    if (!this.blend) return fixed
    const t = smooth(this.blend)
    return {
      x: mix(fixed.x, this.follow.x, t),
      z: mix(fixed.z, this.follow.z, t),
      height: mix(fixed.height, height, t),
      pitch: this.pitch * t,
      bearing: bearing * t,
    }
  }
}
