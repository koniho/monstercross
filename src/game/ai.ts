import type { Traffic } from './traffic.ts'
import { boardGap, plankPace } from './barriers.ts'
import { streetGap, tapeClearance } from './shortcut.ts'
import { onTreads, type Course } from './course.ts'
import type { MudTracks } from './mud.ts'
import { clamp, mix, signed, smooth, TAU } from './math.ts'
import { available, carryTime, packedSandGrip, STEP, type Handup, type Rider } from './rider.ts'

// Jett is the returning champ. A preference is a line choice, not a lane.
export const rivals = [
  { pace: 1, line: 0, reaction: 0, nerve: 1, specialty: 'all', mass: 1 },
  { pace: 0.978, line: -0.7, reaction: 0.16, nerve: 0.92, specialty: 'climb', mass: 1 },
  { pace: 0.964, line: 1.1, reaction: 0.24, nerve: 0.81, specialty: 'mud', mass: 0.92 },
  { pace: 0.948, line: 2.1, reaction: 0.31, nerve: 0.77, specialty: 'elbows', mass: 1.24 },
  { pace: 0.96, line: -1.7, reaction: 0.21, nerve: 0.85, specialty: 'sand', mass: 0.96 },
  { pace: 0.935, line: 0.5, reaction: 0.38, nerve: 0.64, specialty: 'grass', mass: 0.91 },
  { pace: 0.955, line: -2.3, reaction: 0.29, nerve: 0.72, specialty: 'sprint', mass: 0.95 },
  { pace: 0.941, line: 1.7, reaction: 0.35, nerve: 0.71, specialty: 'mud', mass: 1.18 },
]

// Compare cumulative progress, including laps. A gap across a flyover
// or the start stripe must never turn into a lead in the other direction.
export function racePressure(previous: number, gap: number, deficit: number, remaining: number, time: number) {
  // Leave room to recover if the player has lost the lead. A rider more
  // than 72 m off the player's wheel can still chase the back of the pack.
  const relief = smooth((deficit - 6) / 36) * (0.7 - 0.7 * smooth((gap - 36) / 36))
  const chase = smooth((gap - 6) / 30) * (1 - relief)
  const ease = smooth((-gap - 18) / 54)
  const target = (chase - ease) * smooth((time - 4) / 5)
  const next = mix(previous, target, STEP / (Math.abs(target) > Math.abs(previous) ? 1.35 : 0.65))
  // Ease out as the leader approaches the sprint. No intervention at the line.
  const limit = smooth((remaining - 50) / 65)
  return clamp(next, -limit, limit)
}

export function rideAI(
  r: Rider,
  pack: Rider[],
  course: Course,
  tracks: MudTracks,
  items: Handup[],
  time: number,
  random: () => number,
  difficulty: number,
  vehicles?: Traffic,
) {
  const mind = r.ai,
    keys = mind.controls,
    spec = rivals[r.id]
  keys.action = keys.boost = false
  keys.pedal = time >= r.reaction
  if (time < mind.nextThink) return keys
  const skill = Math.min(0.98, spec.nerve * 0.81 + difficulty * 0.052 + Math.max(0, mind.pressure) * 0.12)
  mind.nextThink = time + 0.045 + (1 - skill) * 0.121 + random() * 0.041
  const s = r.position
  const local = course.local(s)
  const look = 3.7 + r.speed * 0.34
  const turn = signed(course.yaw(s + look) - course.yaw(s), TAU)
  const climb = course.runUpAt(local, 13)
  const board = course.nextBoard(r.position, r.passedBoard, r.side)
  const nearBoards = boardGap(course, r, board)
  // Overcook some corners, then gather it back up. A rider who has
  // just recovered gets a stretch of uninterrupted decision making.
  if (time > mind.thinkAgain && !r.blocked && !r.crash && Math.abs(turn) > 0.46 && random() < 0.08 * (1.5 - skill)) {
    mind.mistake = time + 0.37 + random() * 0.49
    mind.thinkAgain = mind.mistake + 2.45
  }
  const late = mind.mistake > time && !r.blocked
  let target = spec.line * 0.73 + clamp(turn * 1.2, -1.4, 1.4) * skill
  target += 0.75 * Math.sin(0.96 * time + r.id * 3.8)
  for (const item of items) {
    // Shortcut steering below follows the safe line through the bins.
    // Never chase a can across a wall from the parallel street.
    if (item.alley) continue
    const gap = course.gap(item.s, s)
    if (gap < 0 || gap > 14 || !available(item, r) || (item.kind === 'cash' && r.id === 1)) continue
    if (Math.abs(item.side - r.side) < 4 || (item.kind === 'drink' && !r.cans)) {
      target = item.side * 0.9
    }
  }

  // Count riders alongside or just ahead. A clear leader can still hop.
  const approach = (course.alley || board === course.boards[0]) && nearBoards < 18
  let traffic = 0
  let followLimit = Infinity
  let crowded = false
  for (const other of pack) {
    if (r === other || other.finish) continue
    const progress = course.gap(other.position, s)
    if (course.alley && Math.abs(progress) > 21) continue
    const city = course.alley && streetGap(course, other, r, progress)
    const delta = city ? city.gap : progress
    const offset = Math.abs(city ? city.side : r.side - other.side)
    if (city && delta > 0 && delta < 8 && offset < 2.6) {
      // Keep a passing line when there's room. If the whole lane is
      // narrowing, leave a bike length before the rider ahead brakes.
      crowded = true
      if (offset < 1.5 && !other.crash) {
        const gap = 3.3 + r.speed * 0.1
        const floor = other.blocked ? 6 : 13
        followLimit = Math.min(followLimit, Math.max(floor, other.groundSpeed + 2.3 * (delta - gap)))
      }
    }
    if (approach && delta >= -1.5 && delta <= 5.5 && offset < 3.1) {
      // One fall directly in the landing lane can block it on its own.
      traffic += other.crash && delta > 0 && offset < 1.9 ? 2 : 1
    }
    if (delta <= 0 || delta > 6 || offset > 1.9) continue
    if (delta > 4 && !mind.effort && other.speed > r.speed) target = other.side
    else if (r.speed > other.speed - 0.6 && (delta < 3.5 || spec.specialty !== 'elbows')) {
      const dir = Math.abs(other.side) > 1.6 ? -Math.sign(other.side) : Math.sign(r.side - other.side) || 1
      target = other.side + dir * 2.35
    }
  }

  const run = climb?.fullStairs || r.id % 3 === 2
  const mud = course.bogAt(s)
  const inMud = !!mud
  const remount = mud && course.bogs.length > 1 && local > mud.end - 2.6
  const shoulderMud =
    (r.id + r.lap) % 3 === 0 || (inMud && r.speed < 8.8 && r.balance < 0.38 && r.id !== 2) || (inMud && r.carry)
  if (!shoulderMud && skill > 0.56 && course.surface(s + look) === 'mud') {
    // The lead bike picks its own route. Following riders can read a
    // groove that is actually there, or stay wide to overtake.
    const rut = tracks.best(s + look, target)
    if (rut !== undefined && Math.abs(rut - target) < 2.1 + skill)
      target = rut + Math.sin(time * 4 + r.id) * 1.57 * (1 - skill)
  }
  const crossfall = course.camber(s + look)
  if (Math.abs(crossfall) > 0.06 && skill > 0.57) target += 0.6 * Math.sign(crossfall)
  // The first bike cuts a line. Later riders can follow it or risk
  // sprinting through fresh sand to pass. Run if the effort gives out.
  const sand = course.surface(s) === 'sand'
  const rideSand = spec.specialty === 'sand' || (r.id + r.lap) % 3 !== 0
  const shoulderSand = sand && !r.mountQueued && !r.stepsRun && (r.carry || r.sandTime > 1.18)
  if (rideSand && !shoulderSand && course.surface(s + look) === 'sand') {
    const rut = tracks.best(s + look, target)
    if (rut !== undefined) target = rut + spec.line * (1 - skill) * 0.42
    else if (!late) target += clamp(turn * 2, -1.4, 1.4) * skill
  }
  // Commit to a shortcut early or leave space to overtake. Different
  // riders take chances on different laps, even at the same gate.
  if (course.launches.some((pad, i) => Math.abs(local + look - pad) < 8 && (r.id + i + r.lap) % 4 !== 0))
    target = course.launchLine(s + look) + spec.line * (1 - skill)
  if (course.vegas && course.surface(s + look) === 'cobbles' && (r.id + r.lap) % 3 !== 0 && !late)
    target = course.stripLine(s + look) + spec.line * 0.44
  if (course.surface(s + look) === 'ice' && (skill > 0.59 || r.speed < 11))
    target = course.snowLine(s + look) + spec.line * 0.26
  // Once the field stretches out, even the back row has room to
  // follow the firm, high side of the traverse.
  if (course.highBank && Math.abs(crossfall) > 0.1 && (skill > 0.59 || r.behind > 25))
    target = 2 * Math.sign(crossfall) + spec.line * 0.45
  // Keep separate passing lines when the entire field must dismount.
  if (climb && !climb.fullStairs) target = run ? -1.93 : 1.9
  if (late) target = -Math.sign(turn) * 4.8
  if (r.blocked) {
    target = -r.blocked
    mind.mistake = 0
    mind.thinkAgain = time + 2
  }
  const safe = course.width(s + look) - 1.28
  mind.target = clamp(target, -safe, safe)
  let junction = Infinity
  let inAlley = false
  if (course.alley) {
    const cut = course.shortcut(s + look)
    if (cut) {
      const lane =
        s >= cut.start
          ? cut.branch(cut.band(s, tapeClearance).near, r.side, course.width(s) - tapeClearance)
          : undefined
      // Couriers know different alleys. Follow the route the pack actually
      // left us on once the streets split, even after a shoulder check.
      // Stagger preferred shortcuts across the grid so the same set
      // of riders doesn't queue behind one another at every entrance.
      const slot = (course.cuts.length + 3 - r.id + course.cuts.indexOf(cut)) % course.cuts.length
      if (lane ?? slot < (r.id === 1 ? 5 : 2 + (r.id % 3))) {
        inAlley = true
        mind.target = cut.aim(course, s + look, !late)
        junction = Math.min(Math.abs(s - cut.enter), Math.abs(s - cut.leave))
      }
    }
    if (junction === Infinity) {
      junction = course.bends.find((v) => v > s - 1) ?? Infinity
      junction -= s
      if (junction < 17 && !late && !r.blocked) mind.target *= crowded ? 0.92 : 0.48
    }
  }
  if (vehicles && !inAlley) mind.target = vehicles.aim(r, local, look, mind.target, time)
  // Aim down the track in world space. Nobody gets a free rotation from
  // the spline. At low speed the rider can pivot back off the tape.
  const here = course.frame(s, r.side)
  const goal = course.frame(s + look, mind.target)
  const dx = goal.x - here.x,
    dz = goal.z - here.z
  const error = signed(Math.atan2(dz, dx) - here.yaw - r.yaw, TAU)
  const gain = Math.max(1.34, (2 * r.speed) / (Math.max(3, Math.hypot(dx, dz)) * (2.65 + difficulty * 0.105)))
  keys.steer = clamp(gain * Math.sin(clamp(error, -1.53, 1.53)) * (late ? 0.18 : 1), -1, 1)

  // Decide once per plank. NEEKO prefers to dismount, and the rest can
  // miss their timing independently, including after a good first jump.
  const plan = course.alley ? board : r.lap * course.boards.length + course.boards.indexOf(board) + 1
  if (nearBoards < 18 && mind.plan !== plan) {
    mind.plan = plan
    mind.miss = random() > skill
  }
  const set = course.boards
  const between = r.passedBoard > 0 && local < (course.alley ? r.passedBoard : set.at(-1)!) + 1.8
  // Stay on foot if an elbow sends us across the seam of a split ramp.
  // A mounted rider can meet another riser even just short of the crest.
  const onSteps = !!climb && local >= climb.foot && (onTreads(climb, r.side) || (r.carry && r.stepsRun > 0))
  // After clipping a plank, take the remaining boards on foot instead
  // of attempting the same jump again from a standing start.
  // Chasers who missed a clean set on a mountain lap save their
  // legs for the climb by taking the next set on foot.
  const cautious = course.mountain && r.chasing && r.cleanHops < r.lap * set.length
  // Commit while there's still room to lift. Once the first bound starts,
  // the normal between-plank rule keeps the bike up through the whole set.
  const congested =
    approach && !r.jump && (r.carry || (traffic >= 2 && nearBoards > r.speed * (carryTime(r) + 0.035)))
  const runBoards =
    congested ||
    r.id === 5 ||
    cautious ||
    (between && (r.boardHit || r.carry)) ||
    (course.vegas && (r.id + r.lap) % 4 === 0)
  // Commit to the running line while still riding across to it. Waiting
  // until the front tyre reaches that lane can make the lift impossible.
  const liftLead = r.speed * (carryTime(r) + 0.12)
  const dismount = Math.max(4.2, liftLead + (congested ? 3 : 1.2))
  // With no escape ramp, allow the same lifting room as for a barrier.
  const stairLead = climb?.fullStairs ? dismount : liftLead
  const runIn =
    run &&
    !!climb &&
    local < climb.crest - 2.3 &&
    (r.carry || ((!late || climb.fullStairs) && climb.foot - local < Math.max(4.5, stairLead)))
  keys.carry =
    runIn ||
    (onSteps && (!r.carry || (!r.mountQueued && (r.stepsRun < 5.5 || local < climb.crest - 2.3)))) ||
    (runBoards && (nearBoards < dismount || (r.carry && (approach || between)))) ||
    shoulderSand ||
    (inMud && shoulderMud && !remount)
  keys.action =
    !keys.carry &&
    !r.carry &&
    (!r.jump || r.hopped) &&
    r.hopDelay < 0.2 &&
    !r.queuedHop &&
    nearBoards < Math.max(1, r.speed * 0.32) &&
    !mind.miss &&
    !late
  const finishing = r.lap === course.laps - 1 && local > course.length - 50
  // Chasers on mountain stages go again just over half stamina and can
  // spend what they recovered on foot. They still have to pedal and rest.
  const chasing = course.mountain && r.chasing
  const startEffort = (chasing ? 0.57 : 0.85) - difficulty * 0.024
  const reserve = 0.62 - difficulty * 0.065
  if (!mind.effort && (r.stamina > startEffort || finishing)) mind.effort = true
  if (r.stamina < (finishing ? 0.04 : chasing ? Math.min(0.32, reserve) : reserve) || r.crash > 0) mind.effort = false
  keys.sprint = mind.effort && Math.abs(turn) < 0.52 && !late && !r.blocked && time > 0.85
  if (inMud) keys.sprint = !shoulderMud && !late && r.stamina > 0.06
  if (sand && r.sandGrip < packedSandGrip) keys.sprint = !keys.carry && !late && r.stamina > 0.06
  // Save a drink for the long pitches if the bunch got away. The same
  // stock of cans and the same traction limits apply to everyone.
  const mountain = course.mountain
  const chaseHill = !!mountain && r.behind > 30 && local >= mountain.start && local < mountain.crest - 28
  keys.boost =
    r.cans > 0 &&
    r.boost <= 0 &&
    time > 2 &&
    Math.abs(turn) < 0.3 &&
    (finishing || chaseHill || (local > 56 && local < 70 && (r.id % 3 === r.lap || r.cans > 1)))
  const ice = course.surface(s + look) === 'ice'
  if (mountain && local >= mountain.crest - 3 && local < mountain.end && !r.carry) {
    // Judge the next apex independently of the turn already in progress.
    // A late read or a wide line can still send a rival into the tape.
    const ahead = Math.abs(course.curvature(s + look * (0.42 + skill * 0.32), 5))
    const bend = Math.max(ahead, Math.abs(course.curvature(s, 5)))
    keys.brake = !late && !r.blocked && r.speed > 11 && r.speed * r.speed * bend > (ice ? 23 : 25) + spec.nerve * 5
  } else
    keys.brake =
      !late && Math.abs(turn) > (ice ? 0.48 : 0.7) + skill * 0.31 && r.speed > (ice ? 7.2 : 8.2) + skill * 7.4
  // Ease off before the set. The late riders can still overcook the
  // entry, and a dismount carries through all the planks in one run.
  if (!course.alley && !runBoards && !late && nearBoards < 10 + r.speed * 0.3 && board !== set.at(-1)) {
    keys.sprint = keys.boost = false
    keys.brake ||= r.speed > plankPace(course) - 0.85 + (1 - skill) * 3.4
  }
  // Brake for the junction, then sprint down the long straight between
  // buildings. Reading the main street's turn here would brake too late.
  if (course.alley && !late && junction < 3 + r.speed * 0.42) {
    keys.sprint = false
    keys.brake = r.speed > 12.4 + skill * 4.3
  }
  if ((inAlley || junction < 17) && !r.blocked && !r.jump && r.speed > followLimit) {
    keys.sprint = keys.boost = false
    keys.brake = true
  }
  return keys
}
