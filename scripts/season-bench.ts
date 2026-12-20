// Exercise whole seasons with ordinary steering inputs and reproducible fields.
// Compare the same rider and start seed across all three classes.
import { strict as assert } from 'node:assert'
import { Course } from '../src/game/course.ts'
import { Race } from '../src/game/race.ts'
import { freshProfile, buy, points, part } from '../src/game/profile.ts'
import {
  categories,
  schedule,
  stockBike,
  seasonDifficulty,
  seasonLaps,
  raceFinish,
  finishRound,
  report,
  type Checkpoint,
  type RecordBook,
} from '../src/game/season.ts'
import { carryTime, neutral, STEP } from '../src/game/rider.ts'
import { releaseWindow } from '../src/game/physics.ts'
import { steer, brakeBeforeCarry, brakeForDescent, brakeForBoards, tapForBoard } from '../tests/steering.ts'

const seed = Number(process.argv.slice(2).find((s) => !s.startsWith('--')) ?? 719)
const reverse = process.argv.includes('--reverse')
const spend = !process.argv.includes('--stock')
const expert = process.argv.includes('--expert')
const attack = expert || process.argv.includes('--attack')
for (const [category, name] of categories.entries()) {
  const run: Checkpoint = { avatar: 0, category, reverse, results: [], shop: false, bike: stockBike() }
  const book: RecordBook = { active: run, records: [] }
  const podium = []
  let best = 0,
    player = 0
  for (const [slot, stage] of schedule.entries()) {
    run.shop = false
    const course = new Course(false, stage, reverse, seasonLaps(category))
    const race = new Race(course, { ...freshProfile(), ...run.bike }, seed + slot, {
      difficulty: seasonDifficulty(run),
    })
    const r = race.player
    const keys = neutral()
    for (let step = 0; step < 460 / STEP && race.phase !== 'done'; step++) {
      if (step % (attack ? 6 : 12) === 0) {
        const s = course.local(r.position)
        const ahead = s + 4.4 + r.speed * 0.33
        // A shove can leave even the steady rider on the inside of a
        // divider. Follow that lane until it rejoins the main road.
        const cut = course.shortcut(ahead)
        const inside = cut && s >= cut.start ? cut.branch(cut.band(s).near, r.side, course.width(s)) : undefined
        const sand = course.surface(s) === 'sand'
        const mud = course.bogAt(s)
        keys.pedal = race.phase !== 'ready'
        keys.steer = steer(
          race,
          cut && (inside ?? expert)
            ? cut.aim(course, ahead, expert)
            : course.runUpAt(ahead, 8, 1)
              ? -1.8
              : !attack
                ? 0
                : course.alley
                  ? course.handups.reduce(
                      (target, d, i) => (Math.abs(d - ahead) < 10 ? race.items[i].side : target),
                      0,
                    )
                  : course.vegas
                    ? course.stripLine(ahead)
                    : sand || mud
                      ? (race.mud.best(ahead, r.side) ?? 0)
                      : course.surface(ahead) === 'ice'
                        ? course.snowLine(ahead)
                        : course.launches.some((x) => Math.abs(ahead - x) < 10)
                          ? course.launchLine(ahead)
                          : Math.max(-1.7, Math.min(1.7, course.curvature(ahead, 6) * 17)),
        )
        keys.brake = brakeForDescent(race) || brakeForBoards(race)
        keys.carry =
          !r.mountQueued &&
          !releaseWindow(course, r) &&
          (!!course.runUpAt(s, Math.max(4.5, r.speed * (carryTime(r) + 0.13))) ||
            (!!mud && s < mud.end - 2) ||
            (sand && (course.beach !== undefined || r.exhausted || r.carry)))
        keys.sprint =
          !keys.brake &&
          !keys.carry &&
          (sand ||
            (attack && r.stamina > (expert ? 0.12 : 0.3)) ||
            (r.lap === course.laps - 1 && s > course.length - 35))
        keys.jump = tapForBoard(race)
        keys.boost =
          attack &&
          r.cans > 0 &&
          r.boost === 0 &&
          (expert
            ? !keys.brake && (keys.carry || (s > 30 && Math.abs(keys.steer) < 0.3 && s < course.length - 20))
            : !keys.carry && s > 50 && s < 63)
        brakeBeforeCarry(race, keys)
      } else keys.jump = false
      race.tick(keys)
      race.events.length = 0
    }
    assert.equal(race.phase, 'done', course.event.name)
    const f = raceFinish(race)
    assert.ok(
      f.times.every((t) => t > 0),
      course.event.name + ' DNF ' + f.times.join(' '),
    )
    finishRound(book, f)
    const leader = Math.min(...f.times.slice(1))
    if (stage !== 'alley') {
      best += leader
      player += r.finish
    }
    podium.push(f.order.indexOf(0) + 1)
    if (process.argv.includes('--detail'))
      console.log(
        course.event.name,
        'rider',
        r.finish.toFixed(1),
        'fastest rival',
        leader.toFixed(1),
        'points',
        stage === 'alley' ? 0 : points[f.order.indexOf(0)],
      )
    if (spend && book.active) {
      const parts = expert
        ? [part.fitness, part.drivetrain, part.wheels, part.skills]
        : [part.skills, part.wheels, part.fitness, part.drivetrain]
      if (expert) {
        while (buy(run.bike, part.drink)) {}
      }
      for (let i = 0; i < (expert ? 8 : 1); i++) {
        if (expert) parts.sort((a, b) => run.bike.levels[a] - run.bike.levels[b])
        if (!parts.some((upgrade) => buy(run.bike, upgrade))) break
      }
    }
  }
  assert.equal(book.records.length, 1)
  const result = report(run)
  console.log(
    name,
    reverse ? 'reverse' : 'forward',
    expert ? 'expert' : attack ? 'attack' : 'steady',
    spend ? 'shop' : 'stock',
    podium.join(' '),
    result.scores[0] + ' pts',
    'place',
    result.place,
    'rider',
    player.toFixed(1),
    'fastest rivals',
    best.toFixed(1),
  )
}
