// Stress the real stick response with repeatable, imprecise swipes.
// This driver can see the course. It measures control changes, not human skill.
import { strict as assert } from 'node:assert'
import { Course } from '../src/game/course.ts'
import { clamp, randomSource } from '../src/game/math.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { STEP, neutral } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import { RaceCamera, screenOffset, steeringProjection } from '../src/view/camera.ts'
import { TouchControls } from '../src/touch.ts'
import { brakeForBoards, brakeForDescent, steer, tapForBoard } from '../tests/steering.ts'

// Landscape 844 × 390 CSS pixels. Stick diameter is 37vh on this screen.
const radius = 390 * 0.37 * 0.31
const reaction = Math.round(0.2 / STEP)
const lag = Math.round(0.067 / STEP)
const travel = 460 * 2 * STEP

type Mode = 'rider' | 'button' | 'screen'
function lap(course: Course, seed: number, mode: Mode) {
  const race = new Race(course, freshProfile(), seed)
  race.phase = 'running'
  const player = race.player
  const touch = new TouchControls()
  const camera = new RaceCamera()
  const noise = randomSource(seed * 562 + 2 * course.stage * 19 + Number(course.reverse) * 19)
  const jitter = () => (noise() + noise() + noise() + noise() + noise() + noise() - 3) * 4.5
  let x = 0,
    y = 0,
    last = 0,
    ticks = 0
  let switches = 0,
    extraBrake = 0,
    distance = 0,
    offset = 0
  let target = { x: 0, y: 0, brake: false },
    queued = target
  while (player.position < course.length && ticks < 150 / STEP) {
    const s = course.local(player.position)
    const view = mode === 'screen' ? camera.update(race, 844 / 390, true, true, STEP, true) : undefined
    if (ticks % reaction === 0) {
      const lane = course.runUpAt(s, 10, 5) ? 1.25 : 0
      const turn = clamp(steer(race, lane), -1, 1)
      // Overshoot, downward thumb arc on a turn, and hand jitter on both axes.
      const reach = Math.sign(turn) * Math.sqrt(Math.abs(turn)) * 45 * 1.15
      const brake = brakeForDescent(race) || brakeForBoards(race)
      if (view) {
        // Aim at the same point as steer() through the current race camera.
        // Keep this test-only target out of the player's input code.
        const a = course.frame(player.position, player.side)
        const b = course.frame(player.position + 4.4 + 0.33 * player.speed, lane)
        const origin = screenOffset(view, a)
        const ahead = screenOffset(view, a, b)
        const angle = Math.atan2(ahead.y - origin.y, ahead.x - origin.x)
        queued = {
          x: Math.cos(angle) * radius * 1.15 + jitter(),
          y: Math.sin(angle) * radius * 1.15 + jitter(),
          brake,
        }
      } else
        queued = {
          x: reach + jitter(),
          y: (brake && mode === 'rider' ? radius : Math.abs(reach) * 0.31) + jitter(),
          brake,
        }
    }
    if (ticks % reaction === lag) target = queued
    if (ticks % 2 === 0) {
      const dx = clamp(target.x - x, -travel, travel),
        dy = clamp(target.y - y, -travel, travel)
      distance += Math.hypot(dx, dy)
      x += dx
      y += dy
      if (view) {
        const lens = steeringProjection(view, course.frame(player.position, player.side))
        touch.point(x / radius, y / radius, lens)
      } else touch.drag(x / radius, y / radius)
    }
    const input = neutral()
    const heading = mode === 'screen' ? course.yaw(player.position) + player.yaw : undefined
    touch.brakeHeld = mode === 'screen' && target.brake
    touch.apply(input, STEP, heading)
    // This comparison isolates a separate brake from the steering change.
    if (mode === 'button') {
      input.pedal = !target.brake
      input.brake = target.brake
      input.brakePressure = 1
    }
    const bog = course.bogAt(s, 2)
    input.carry = !!bog && s < bog.end - 1
    input.action = tapForBoard(race)
    if (input.brake && !target.brake) extraBrake += STEP
    if (Math.abs(input.steer) > 0.1) {
      if (last * input.steer < 0) switches++
      last = input.steer
    }
    offset += Math.abs(player.side)
    race.tick(input)
    ticks++
  }
  assert.ok(player.position >= course.length, course.event.name + ' did not complete a lap')
  const tape = race.events.filter((e) => !e.rider && e.kind === 'rail').length
  return { tape, switches, extraBrake, distance, offset: offset / ticks, seconds: ticks * STEP }
}

const compare = process.argv.includes('--compare')
const seeds = compare ? [129, 841, 1328, 1993, 2760, 3999] : [335, 777, 2026]
const modes: Mode[] = compare ? ['rider', 'button', 'screen'] : ['rider']
for (const mode of modes) {
  const runs = stages.flatMap((_, i) =>
    [false, true].flatMap((reverse) => {
      const course = new Course(false, i, reverse)
      return seeds.map((seed) => lap(course, seed, mode))
    }),
  )
  const average = (k: keyof (typeof runs)[number]) => runs.reduce((n, run) => n + run[k], 0) / runs.length
  console.log(mode, 'mean over', runs.length, 'eight-rider laps with simulated thumb input')
  console.log('Tape hits', average('tape').toFixed(3), 'Steering reversals', average('switches').toFixed(1))
  console.log('Braking outside deliberate pulls (s)', average('extraBrake').toFixed(3))
  console.log('Distance from centre (m)', average('offset').toFixed(3), 'Lap time (s)', average('seconds').toFixed(3))
  console.log('Stick travel (CSS px)', average('distance').toFixed(1))
}
