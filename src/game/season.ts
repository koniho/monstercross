import { tr } from '../i18n/index.ts'
import { avatarFor, equipment, playable, points, prizes, roster } from './lineup.ts'
import type { Race } from './race.ts'
import type { Result } from './profile.ts'
import { alleyCat, stages } from './stages.ts'

const classes = [
  { name: 'Cat 4-5', laps: 3, difficulty: 0.35 },
  { name: 'Cat 2-3', laps: 3, difficulty: 1.325 },
  { name: 'World Cup', laps: 4, difficulty: 2.3 },
] as const
export const categories = classes.map((c) => c.name)
// Course IDs are stable for Courses records. They needn't be in series order.
export const circuit = [0, 1, 2, 3, 4, 5, 6, 7] as const
export const finalStage = circuit[circuit.length - 1]
export const catUp = circuit.length * points[2] // Average third or better across the eight scoring races.
export const seasonLaps = (category: number) => classes[category].laps
// Vegas settles the points. Chicago closes the season with one unscored lap.
export const schedule = [...circuit, 'alley'] as const
export const eventAt = (slot: number) => (schedule[slot] === 'alley' ? alleyCat : stages[schedule[slot]])
export const roundAt = (slot: number) =>
  schedule[slot] === 'alley' ? tr('Bonus') : tr('Round {n} / {total}', { n: slot + 1, total: circuit.length })

export interface Bike {
  levels: number[]
  cash: number
  cans: number
}
export function stockBike(): Bike {
  return { levels: equipment.slice(0, -1).map(() => 0), cash: 0, cans: 0 }
}

export interface Entry {
  avatar: number
  category: number
  reverse: boolean
}
export interface Finish {
  retired?: 'Costa Blanca' | 'Jingle Cross (534 m)' | 'Montrose Cross' | 'Vegas Inferno' | 'Hoogerheide (524 m)'
  // Rider zero is always the human. Times are indexed by race ID, not place.
  order: number[]
  times: number[]
  bestLap: number
  cash: number
}
export interface Season extends Entry {
  results: Finish[]
  // An older checkpoint may have already paid out the bonus after round four.
  earlyAlley?: Finish
}
export interface Checkpoint extends Season {
  bike: Bike
  // Saved between races. After round eight this covers the reunion and invitation.
  shop: boolean
  // Only the active run references the negatives. Never put images in localStorage.
  films?: string[]
  celebrated?: true
}
export interface RecordBook {
  alleyLast?: true
  combinedCats?: true
  active?: Checkpoint
  records: (Season & { completed: number })[]
  // A developer profile can pin its picker. Never read this value from a save.
  categoryLimit?: number
}
export const freshSeasons = (): RecordBook => ({ alleyLast: true, combinedCats: true, records: [] })

export function scoreSeason(run: Season) {
  const scores = roster.map(() => 0)
  let last = roster.map((_, i) => i)
  const rounds = run.results.filter((_, i) => schedule[i] !== 'alley')
  for (const { order } of rounds) {
    order.forEach((id, place) => {
      scores[id] += points[place]
    })
    last = order
  }
  // Stable sort breaks a points tie in favour of the better final finish.
  const order = last.slice().sort((a, b) => scores[b] - scores[a])
  return { scores, order, rounds, place: order.indexOf(0) + 1 }
}

export function promoted(run: Season) {
  return (
    run.results.length === schedule.length &&
    run.category < categories.length - 1 &&
    scoreSeason(run).scores[0] >= catUp
  )
}

export function highestCategory(book: RecordBook, avatar: number) {
  if (book.categoryLimit !== undefined) return book.categoryLimit
  let highest = 0
  for (const record of book.records) {
    if (record.avatar === avatar && record.category >= highest && promoted(record)) highest = record.category + 1
  }
  return highest
}

// An archive page compares against the rider's history at the time, never
// against a later season, a different class or the opposite route.
export function previousBest(book: RecordBook, entry: Entry, before = book.records.length) {
  let best: { total: number; points: number[] } | undefined
  for (let i = 0; i < before; i++) {
    const run = book.records[i]
    if (run.avatar !== entry.avatar || run.category !== entry.category || run.reverse !== entry.reverse) continue
    const { scores, rounds } = scoreSeason(run)
    if (!best || scores[0] > best.total)
      best = { total: scores[0], points: rounds.map((r) => points[r.order.indexOf(0)]) }
  }
  return best
}

export function enterSeason(book: RecordBook, entry: Entry): Checkpoint {
  const { avatar, category, reverse } = entry
  if (!validEntry(entry) || category > highestCategory(book, avatar)) throw new Error('Category locked')
  return (book.active = { avatar, category, reverse, results: [], bike: stockBike(), shop: false })
}

// Opponents progress at a fixed rate for the class and round. No input from
// the rider's previous career, this bike's purchases or the archive.
export function seasonDifficulty(run: Checkpoint) {
  const progress = Math.min(run.results.length, circuit.length - 1)
  return classes[run.category].difficulty + progress * 0.1
}

// Finishers are timed at the stripe. If the simulation times out on a
// straggler, keep that rider behind all finishers in distance order.
export function raceFinish(race: Race): Finish {
  const trailing = race.riders.filter((r) => !race.results.includes(r.id)).sort((a, b) => b.position - a.position)
  return {
    order: race.results.concat(trailing.map((r) => r.id)),
    times: race.riders.map((r) => Math.round(r.finish * 1000) / 1000),
    bestLap: Math.min(...race.player.splits),
    cash: race.player.cash,
  }
}

// A single save replaces the last checkpoint with the completed result.
// Neither a shop visit nor re-opening the sheet can credit a second finish.
export function finishRound(book: RecordBook, finish: Finish, completed = Date.now()): Result {
  const run = book.active
  if (!run || run.shop || run.results.length >= schedule.length) throw new Error('No race in progress')
  if (!validResult(finish)) throw new Error('Incomplete finish')
  const slot = run.results.length
  const rank = finish.order.indexOf(0)
  const purse = prizes[rank]
  const personalBest = book.records.every(
    (record) =>
      record.avatar !== run.avatar ||
      record.reverse !== run.reverse ||
      record.category !== run.category ||
      record.results[slot].retired !== finish.retired ||
      record.results[slot].bestLap > finish.bestLap,
  )
  run.results.push(finish)
  run.bike.cash += purse + finish.cash
  run.bike.cans = 0
  run.shop = true
  if (run.earlyAlley && run.results.length === circuit.length) {
    run.results.push(run.earlyAlley)
    delete run.earlyAlley
  }
  if (run.results.length === schedule.length) {
    const { avatar, category, reverse, results } = run
    book.records.push({ avatar, category, reverse, results, completed })
    delete book.active
  }
  return {
    purse,
    cash: finish.cash,
    bonus: 0,
    personalBest,
    unlockedStage: undefined,
    single: schedule[slot] === 'alley',
    standings: scoreSeason(run).order,
    cupOver: false,
    rank,
    order: finish.order,
    displayOrder: finish.order,
  }
}

// The closest points rival is the one worth watching on the next start.
// Use actual head-to-head times to distinguish equal gaps.
export function report(run: Season) {
  const { rounds, scores, order, place } = scoreSeason(run)
  const places = rounds.map((r) => r.order.indexOf(0))
  const rivals = order
    .filter((id) => id !== 0)
    .map((id) => {
      const wins = rounds.filter((r, i) => r.order.indexOf(id) > places[i]).length
      const timed = rounds.filter((r) => r.times[id] > 0)
      const margin = timed.length
        ? timed.reduce((sum, r) => sum + r.times[id] - r.times[0], 0) / timed.length
        : undefined
      return {
        id,
        avatar: avatarFor(id, run.avatar),
        wins,
        losses: rounds.length - wins,
        margin,
        gap: scores[0] - scores[id],
      }
    })
  const nemesis = rivals
    .slice()
    .sort(
      (a, b) => Math.abs(a.gap) - Math.abs(b.gap) || Math.abs(a.margin ?? Infinity) - Math.abs(b.margin ?? Infinity),
    )[0]
  const wins = places.filter((p) => p === 0).length
  const podiums = places.filter((p) => p < 3).length
  return {
    rounds,
    scores,
    place,
    order,
    places,
    rivals,
    nemesis,
    wins,
    podiums,
    target: replayTarget(run, scores[0], place),
  }
}

// Find a specific finish the player could turn around next time. Passing a
// rival also takes points away from them and can change the last-race tie break.
function replayTarget(run: Season, total: number, place: number) {
  if (run.results.length !== schedule.length) return
  const chasingPromotion = run.category < categories.length - 1 && total < catUp
  if (!chasingPromotion && place === 1) return
  const chances: { slot: number; time: number; gain: number; goal?: string }[] = []
  run.results.forEach((row, slot) => {
    if (schedule[slot] === 'alley' || row.retired) return
    const rank = row.order.indexOf(0)
    for (let i = rank - 1; i >= 0; i--) {
      const timeToBeat = row.times[row.order[i]]
      if (!timeToBeat) continue
      const time = (Math.floor(Math.round(1000 * Math.max(0, row.times[0] - timeToBeat)) / 10) + 1) / 100
      const gain = points[i] - points[rank]
      const order = row.order.filter((id) => id !== 0)
      order.splice(i, 0, 0)
      const results = run.results.slice()
      results[slot] = { ...row, order }
      const goal = chasingPromotion
        ? total + gain >= catUp
          ? 'Cat Up'
          : undefined
        : scoreSeason({ ...run, results }).place === 1
          ? 'the title'
          : undefined
      chances.push({ slot, time, gain, goal })
      if (goal) break
    }
  })
  return chances.sort((a, b) => Number(!!b.goal) - Number(!!a.goal) || a.time - b.time || b.gain - a.gain)[0]
}

// Corrupt or incomplete entries cannot become records or open a class.
// A broken checkpoint must not cost a rider their finished seasons.
function validEntry(run: Entry) {
  return (
    !!run &&
    playable.includes(run.avatar) &&
    Number.isInteger(run.category) &&
    !!categories[run.category] &&
    typeof run.reverse === 'boolean'
  )
}

function validResult(row: Finish) {
  const field = roster.length
  return (
    !!row &&
    Array.isArray(row.order) &&
    row.order.length === field &&
    new Set(row.order).size === field &&
    row.order.every((id) => Number.isInteger(id) && !!roster[id]) &&
    Array.isArray(row.times) &&
    row.times.length === field &&
    row.times[0] > 0 &&
    row.times.every((t) => Number.isFinite(t) && t >= 0) &&
    Number.isFinite(row.bestLap) &&
    row.bestLap > 0 &&
    Number.isSafeInteger(row.cash) &&
    row.cash >= 0
  )
}

export function loadSeasons(saved: RecordBook | undefined, categoryLimit?: number) {
  const book = freshSeasons()
  // Old Cat 2 and World Cup used indices 2 and 3. Map both before checking
  // unlocks so a Cat 2 race can't become a World Cup result on reload.
  function currentClass<T extends Entry>(entry: T): T {
    return !saved?.combinedCats && (entry?.category === 2 || entry?.category === 3)
      ? { ...entry, category: entry.category - 1 }
      : entry
  }
  if (categoryLimit !== undefined) book.categoryLimit = categoryLimit
  if (Array.isArray(saved?.records)) {
    const unlocked = roster.map(() => 0)
    for (const original of saved.records) {
      const r = currentClass(original)
      if (
        validEntry(r) &&
        Number.isSafeInteger(r.completed) &&
        r.completed > 0 &&
        r.completed <= 8.64e15 &&
        Array.isArray(r.results) &&
        r.results.length === schedule.length &&
        r.results.every(validResult) &&
        r.category <= (categoryLimit ?? unlocked[r.avatar])
      ) {
        // Migrate before checking promotion so the old bonus never counts
        // as Blackwater or steals the tie-break from Vegas.
        const record = saved.alleyLast
          ? r
          : { ...r, results: [...r.results.slice(0, 4), ...r.results.slice(5), r.results[4]] }
        book.records.push(record)
        if (promoted(record)) unlocked[r.avatar] = Math.max(unlocked[r.avatar], r.category + 1)
      }
    }
  }
  const run = saved?.active && currentClass(saved.active)
  if (
    !run ||
    !validEntry(run) ||
    run.category > highestCategory(book, run.avatar) ||
    !Array.isArray(run.results) ||
    run.results.length >= schedule.length ||
    !run.results.every(validResult) ||
    (run.earlyAlley !== undefined &&
      (!saved?.alleyLast ||
        !validResult(run.earlyAlley) ||
        run.results.length < 4 ||
        run.results.length >= circuit.length)) ||
    typeof run.shop !== 'boolean' ||
    (run.shop && !run.results.length)
  )
    return book
  const bike = run.bike
  if (
    bike &&
    Number.isSafeInteger(bike.cash) &&
    bike.cash >= 0 &&
    Number.isInteger(bike.cans) &&
    bike.cans >= 0 &&
    bike.cans <= 3 &&
    Array.isArray(bike.levels) &&
    bike.levels.length === equipment.length - 1 &&
    bike.levels.every((l) => Number.isInteger(l) && l >= 0 && l <= 5)
  ) {
    const active =
      !saved?.alleyLast && run.results.length > 4
        ? { ...run, earlyAlley: run.results[4], results: [...run.results.slice(0, 4), ...run.results.slice(5)] }
        : { ...run }
    // Optional photo references must never invalidate a playable checkpoint.
    // A season saved before the change can have gaps in its roll list.
    if (active.celebrated !== true || active.results.length !== circuit.length) delete active.celebrated
    if (!active.celebrated && Array.isArray(active.films)) {
      active.films = active.films
        .slice(0, active.results.length)
        .map((id) => (typeof id === 'string' && id.length <= 64 ? id : ''))
    } else delete active.films
    book.active = active
  }
  return book
}
