import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { preview } from '../src/game/preview.ts'
import { buy, freshProfile, part, prizes, roster } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { available } from '../src/game/rider.ts'
import { stages } from '../src/game/stages.ts'
import {
  categories,
  catUp,
  enterSeason,
  eventAt,
  finishRound,
  freshSeasons,
  highestCategory,
  loadSeasons,
  previousBest,
  promoted,
  report,
  roundAt,
  schedule,
  scoreSeason,
  seasonDifficulty,
  seasonLaps,
  stockBike,
  type Entry,
  type Finish,
  type RecordBook,
} from '../src/game/season.ts'

const starter: Entry = { avatar: 1, category: 0, reverse: false }
function finish(place = 1, gap = 0.75): Finish {
  const order = [1, 2, 3, 4, 5, 6, 7]
  order.splice(place - 1, 0, 0)
  return { order, times: roster.map((_, id) => 65 + order.indexOf(id) * gap), bestLap: 31, cash: 75 }
}
function fullRun(book: RecordBook, positions: number[], entry = starter) {
  const run = enterSeason(book, entry)
  for (const [slot, event] of schedule.entries()) {
    run.shop = false
    finishRound(book, finish(event === 'alley' ? 8 : (positions[slot] ?? 3)), 1000 + slot)
  }
  return run
}

test('Eight distinct scoring races plus an unranked one-lap delivery sprint in both directions', () => {
  assert.deepEqual(
    schedule.filter((x) => x !== 'alley'),
    [0, 1, 2, 3, 4, 5, 6, 7],
  )
  assert.equal(stages.length, 8)
  assert.equal(eventAt(6).name, 'Hoogerheide')
  assert.equal(roundAt(6), 'Round 7 / 8')
  assert.equal(eventAt(7).name, 'CrossVegas')
  assert.equal(roundAt(7), 'Round 8 / 8')
  assert.equal(schedule.length, 9)
  assert.equal(schedule.at(-1), 'alley')
  assert.deepEqual(categories, ['Cat 4-5', 'Cat 2-3', 'World Cup'])
  assert.deepEqual(
    categories.map((_, i) => seasonLaps(i)),
    [3, 3, 4],
  )
  for (const reverse of [true, false]) {
    for (const [slot, event] of schedule.entries()) {
      const c = new Course(false, event, reverse, seasonLaps(0))
      assert.equal(c.reverse, reverse)
      assert.equal(c.event, eventAt(slot))
      assert.equal(c.laps, event === 'alley' ? 1 : 3)
      assert.equal(preview(event).lapMetres, Math.round(c.length))
      if (event !== 'alley') continue
      assert.notDeepEqual(preview(event).path, preview(0).path)
      const race = new Race(c, freshProfile(), 719)
      const drops = race.items.filter((item) => item.courier)
      const drinks = race.items.filter((item) => item.kind === 'drink')
      assert.equal(race.courierTotal, 4)
      assert.equal(drinks.length, 6)
      const donuts = race.items.filter((item) => item.kind === 'donut')
      assert.equal(donuts.length, 2)
      assert.equal(race.items.length, drops.length + drinks.length + donuts.length)
      assert.deepEqual(
        drops.map((i) => Math.sign(i.side)),
        [-1, 1, -1, 1],
      )
      race.player.cans = 5
      for (const item of drinks) assert.ok(!available(item, race.player))
      race.player.cans = 0
      for (const item of race.items) {
        assert.equal(item.kind, item.courier ? 'cash' : item.alley ? 'drink' : 'donut')
        item.taken = 1 << 1
        assert.ok(available(item, race.player))
        assert.ok(!available(item, race.riders[1]))
        item.taken |= 1
        assert.ok(!available(item, race.player))
      }
      assert.equal(race.courierDrops(), 4)
      assert.equal(race.courierDrops(1), 4)
      assert.equal(race.courierDrops(2), 0)
    }
  }
})

test('Only a complete result changes the rider category. The 80 points have to come from one season', () => {
  const book = freshSeasons()
  assert.throws(() => enterSeason(book, { ...starter, category: 1 }), /locked/)
  for (let n = 0; n < 2; n++) {
    const miss = fullRun(book, [1, 5, 4])
    assert.equal(scoreSeason(miss).scores[0], 79)
    assert.equal(highestCategory(book, 1), 0)
    assert.equal(promoted(miss), false)
  }
  assert.deepEqual(previousBest(book, starter), { total: 79, points: [15, 6, 8, 10, 10, 10, 10, 10] })
  assert.equal(previousBest(book, starter, 0), undefined)
  assert.equal(previousBest(book, { ...starter, reverse: true }), undefined)
  assert.equal(previousBest(book, { ...starter, avatar: 0 }), undefined)
  assert.equal(previousBest(book, { ...starter, category: 1 }), undefined)
  const run = enterSeason(book, starter)
  for (let i = 0; i < 8; i++) {
    run.shop = false
    finishRound(book, finish(1))
  }
  assert.equal(book.records.length, 2)
  assert.equal(scoreSeason(run).scores[0], 120)
  assert.equal(highestCategory(book, 1), 0)
  run.shop = false
  finishRound(book, finish(8))
  assert.throws(() => finishRound(book, finish()), /in progress/)
  assert.equal(book.records.length, 3)
  assert.equal(previousBest(book, starter, 2)?.total, 79)
  assert.equal(previousBest(book, starter)?.total, 120)
  assert.equal(highestCategory(book, 1), 1)
  assert.equal(highestCategory(book, 0), 0)
  assert.equal(highestCategory(book, 3), 0)
  assert.equal(book.active, undefined)
  assert.equal('bike' in book.records.at(-1)!, false)
  for (const category of [1, 2]) {
    const entry = { ...starter, category, reverse: true }
    const next = fullRun(book, [], entry)
    assert.equal(scoreSeason(next).scores[0], catUp)
    assert.equal(promoted(next), category !== 2)
    assert.equal(highestCategory(book, 1), Math.min(2, category + 1))
  }
  assert.deepEqual(loadSeasons(structuredClone(book)), book)
})

test('Four-class saves merge Cat 3 and Cat 2 once and keep World Cup records and checkpoints', () => {
  const book = freshSeasons()
  fullRun(book, [])
  const record = book.records[0]
  const run = enterSeason(book, starter)
  run.bike.cash = 125
  const records = [0, 1, 2, 3].map((category) => ({ ...record, category }))
  for (const [old, current] of [0, 1, 1, 2].entries()) {
    const restored = loadSeasons({ alleyLast: true, records, active: { ...run, category: old } })
    assert.deepEqual(
      restored.records.map((r) => r.category),
      [0, 1, 1, 2],
    )
    assert.deepEqual(restored.active, { ...run, category: current })
    assert.deepEqual(loadSeasons(structuredClone(restored)), restored)
  }
})

test('The standings use the last scoring finish to break a tie. The Alley Cat pays only cash', () => {
  const book = freshSeasons()
  const run = fullRun(book, [2, 1, 2, 1, 2, 1, 2, 1])
  const before = report(run)
  assert.equal(before.place, 1)
  assert.equal(before.wins, 4)
  assert.equal(before.podiums, 8)
  assert.equal(before.nemesis.avatar, 0)
  assert.equal(before.nemesis.wins, 4)
  assert.equal(before.nemesis.losses, 4)
  assert.equal(before.nemesis.gap, 0)
  assert.equal(before.nemesis.margin, 0)
  assert.equal(before.target, undefined)
  assert.equal(run.bike.cash, 4 * (prizes[0] + prizes[1]) + prizes[7] + 9 * 75)
  run.results[8] = finish(1)
  assert.deepEqual(report(run), before)
  run.results = [...run.results.slice(0, 8).reverse(), run.results[8]]
  assert.equal(report(run).place, 2)
  assert.deepEqual(report(run).target, { slot: 1, goal: 'the title', time: 0.76, gain: 3 })
})

test('Replay targets use one real scoring split and distinguish a promotion from a small points gain', () => {
  const run = fullRun(freshSeasons(), [1, 5, 4])
  run.results[2] = finish(4, 0.039)
  run.results[8] = finish(2, 0.005)
  assert.deepEqual(report(run).target, { slot: 2, goal: 'Cat Up', time: 0.04, gain: 2 })
  const loss = fullRun(freshSeasons(), Array(8).fill(8))
  assert.deepEqual(report(loss).target, { slot: 0, goal: undefined, time: 0.76, gain: 1 })
  assert.equal(report({ ...run, results: run.results.slice(0, 6) }).target, undefined)
})

test('Class and round set rival pace independently of the rider, upgrades and earlier losses', () => {
  const book = freshSeasons()
  let last = -1
  for (const category of categories.keys()) {
    const run = enterSeason(book, { ...starter, category })
    const baseline = seasonDifficulty(run)
    assert.equal(baseline, [0.35, 1.325, 2.3][category])
    assert.ok(baseline > last)
    last = baseline
    run.bike.cash = 1000
    buy(run.bike, part.fitness)
    assert.equal(seasonDifficulty(run), baseline)
    const profile = { ...freshProfile(), wins: 150, races: 200, levels: [5, 5, 5, 5] }
    assert.equal(new Race(new Course(), profile, 179, { difficulty: baseline }).difficulty, baseline)
    finishRound(book, finish(1))
    assert.ok(seasonDifficulty(run) > baseline)
    fullRun(book, [], { ...starter, category })
  }
  assert.deepEqual(enterSeason(book, starter).bike, stockBike())
})

test('Old Chicago finishes move to the end without repeating a race, payout or promotion', () => {
  const bonus = finish(8)
  const scored = Array.from({ length: 8 }, (_, i) => ({ ...finish(3), bestLap: 30 + i }))
  const previous = [...scored.slice(0, 4), bonus, ...scored.slice(4)]
  for (let n = 0; n < 9; n++) {
    const saved = {
      records: [{ ...starter, results: previous, completed: 123 }],
      active: { ...starter, results: previous.slice(0, n), shop: n > 0, bike: { ...stockBike(), cash: 200 } },
    }
    const book = loadSeasons(structuredClone(saved))
    assert.deepEqual(book.records[0].results, [...scored, bonus])
    assert.equal(highestCategory(book, starter.avatar), 1)
    assert.deepEqual(loadSeasons(structuredClone(book)), book)
    const run = book.active!
    const done = n > 4 ? n - 1 : n
    assert.deepEqual(run.results, scored.slice(0, done))
    assert.equal(!!run.earlyAlley, n > 4)
    for (const result of scored.slice(done)) {
      run.shop = false
      finishRound(book, result)
    }
    if (n <= 4) {
      assert.ok(book.active)
      run.shop = false
      finishRound(book, bonus)
    }
    assert.equal(book.active, undefined)
    assert.equal(run.bike.cash, 200 + (8 - done) * (prizes[2] + 75) + (n <= 4 ? prizes[7] + 75 : 0))
    assert.deepEqual(book.records[1].results, [...scored, bonus])
    assert.equal(previous.length, 9)
  }
})

test('A partial, damaged or duplicated save cannot award a finish or displace a completed record', () => {
  const book = freshSeasons()
  fullRun(book, [])
  const run = enterSeason(book, starter)
  const broken = finish()
  broken.order[1] = 0
  assert.throws(() => finishRound(book, broken))
  assert.equal(run.results.length, 0)
  finishRound(book, finish())
  assert.throws(() => finishRound(book, finish()))
  buy(run.bike, part.wheels)
  const restored = loadSeasons(structuredClone(book))
  assert.deepEqual(restored, book)
  book.records.push({ ...book.records[0], results: run.results })
  run.bike.levels[0] = -1
  assert.deepEqual(loadSeasons(book), { ...freshSeasons(), records: restored.records })
  assert.deepEqual(loadSeasons(undefined), freshSeasons())
})
