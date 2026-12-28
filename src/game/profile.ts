import { clamp } from './math.ts'
import { alleyStage, hoogerheideStage, raceStages, stages, type Weather } from './stages.ts'

import { equipment, part, playable, points, prizes, roster } from './lineup.ts'
import { categories, circuit, freshSeasons, loadSeasons, schedule, type Bike } from './season.ts'
export { equipment, part, playable, points, prizes, roster } from './lineup.ts'

// Bonus races have their own records and prize money. Keep existing
// six-round Cup saves on the same schedule, including the final payout.
export const cupSize = 6
// The field lives in the picker, outside race IDs, records and Cup scoring.
export const trainingStage = -1
export const startingCourses = 2

export const stageOrder: readonly number[] = [...circuit, alleyStage]
export function clearsNeeded(p: Profile, stage: number) {
  return Math.max(0, stageOrder.indexOf(stage) + 1 - p.unlocked)
}

export function nextCourse(stage: number, reverse: boolean, allowReverse: boolean) {
  const next = stageOrder[(stageOrder.indexOf(stage) + 1) % stageOrder.length]
  return { stage: next, reverse: allowReverse && (next === 0 ? !reverse : reverse) }
}
export const weatherCycle: Weather[] = stages.map((stage) => stage.weather)
export const defaults = {
  pedal: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'KeyJ',
  carry: 'KeyK',
  boost: 'ShiftLeft',
}
export type Binding = keyof typeof defaults
export type Bindings = Record<Binding, string>
export const bindingKeys = Object.keys(defaults) as Binding[]

// Race controls only. Menus keep A, B and the triggers where players expect
// them, and steering stays on the stick and D-pad.
export const padDefaults = {
  pedal: 'PadRT',
  brake: 'PadLT',
  sprint: 'PadA',
  carry: 'PadB',
  boost: 'PadX',
  jump: 'PadY',
}
export type PadBinding = keyof typeof padDefaults
export type PadBindings = Record<PadBinding, string>
export const padBindingKeys = Object.keys(padDefaults) as PadBinding[]
const padButtons = ['PadA', 'PadB', 'PadX', 'PadY', 'PadLB', 'PadRB', 'PadLT', 'PadRT']
export const validPadButton = (code: string) => padButtons.includes(code)

// Reset the career in place without changing the player's controls or preferences.
export function freshProgress() {
  return {
    courseVersion: 2,
    seasons: freshSeasons(),
    trainingSeen: false,
    races: 0,
    unlocked: startingCourses,
    cleared: raceStages.map(() => false),
    round: 0,
    shopDue: false,
    next: undefined as ReturnType<typeof nextCourse> | undefined,
    reverse: false,
    records: Array.from({ length: raceStages.length * 2 }, () => ({ lap: 0, race: 0 })),
    shortJingleRecords: [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ],
    costaBlancaRecords: [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ],
    shortBeachRecords: [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ],
    retiredBeachRecords: [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ],
    shortHoogerheideRecords: [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ],
    vegasInfernoRecords: [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ],
    cash: 0,
    wins: 0,
    cups: 0,
    bestLap: 0,
    bestRace: 0,
    avatar: 0,
    scores: roster.map(() => 0),
    levels: equipment.slice(0, -1).map(() => 0),
    cans: 0,
  }
}

export function freshProfile() {
  return {
    ...freshProgress(),
    muted: false,
    sfx: true,
    music: true,
    haptics: true,
    stickAim: true,
    motion: true,
    bindings: { ...defaults },
    padBindings: { ...padDefaults },
  }
}
export type Profile = ReturnType<typeof freshProfile>
export const saveKey = 'monstercross.cowbell.v1'

export const accessModes = ['saved', 'locked', 'unlocked'] as const
export type Access = (typeof accessModes)[number]
const profileKey = (access: Access) => (access === 'saved' ? saveKey : saveKey + '.dev.' + access)

// A completed season unlocks reverse stages for every rider, even without a Cat Up.
export function canReverse(p: Profile, access: Access) {
  return access === 'saved' ? p.seasons.records.length > 0 : access === 'unlocked'
}

// Each test profile has its own checkpoint, results and album. The
// ordinary loader always enforces earned access, even on debug devices.
export function applyAccess(p: Profile, access: Access) {
  if (access === 'saved') return
  p.unlocked = access === 'locked' ? startingCourses : stageOrder.length
  p.seasons.categoryLimit = access === 'locked' ? 0 : categories.length - 1
}

export function loadProfile(access: Access = 'saved', preferences?: Profile): Profile {
  const p = freshProfile()
  if (preferences) {
    // A new test save should not turn the music back on or remap keys.
    for (const option of ['muted', 'music', 'sfx', 'haptics', 'stickAim'] as const) p[option] = preferences[option]
    p.bindings = { ...preferences.bindings }
    p.padBindings = { ...preferences.padBindings }
  }
  try {
    p.motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const v = JSON.parse(localStorage.getItem(profileKey(access)) || '{}')
    if (!v || typeof v !== 'object') return p
    p.seasons = loadSeasons(v.seasons, access === 'unlocked' ? categories.length - 1 : undefined)
    p.trainingSeen = v.trainingSeen === true
    if (playable.includes(v.avatar)) p.avatar = v.avatar
    for (const k of ['races', 'cash', 'wins', 'cups', 'cans'] as const) {
      if (Number.isSafeInteger(v[k]) && v[k] >= 0) p[k] = Math.min(v[k], k === 'cans' ? 3 : 1e8)
    }
    for (const k of ['bestLap', 'bestRace'] as const) {
      if (Number.isFinite(v[k]) && v[k] > 0) p[k] = v[k]
    }
    // The original profile tracked progress through three rounds via the
    // total race count. Keep any unfinished Cup, plus its existing points.
    const legacy = !Number.isInteger(v.round)
    p.round = legacy ? p.races % 3 : clamp(v.round, 0, cupSize - 1)
    // Older saves could queue a reverse Cup before finishing a season.
    const allowReverse = canReverse(p, access)
    // Unversioned saves used 6 for the retired beach, 8 for Hoogerheide
    // and 9 for Alley Cat. Both layouts have had 18 time slots, so array
    // length alone can't tell them apart. A queued beach ride now skips
    // ahead to Hoogerheide, but its records and clears never follow it.
    const previous = (v.courseVersion ?? 1) < p.courseVersion
    const savedStage = (stage: number) => {
      if (previous && stage === hoogerheideStage) return 8
      if (previous && stage === alleyStage) return 9
      return stage
    }
    const next = v.next
    let queued = next?.stage
    if (previous) {
      if (queued === 6 || queued === 8) queued = hoogerheideStage
      else if (queued === 9) queued = alleyStage
    }
    if (
      typeof next?.reverse === 'boolean' &&
      Number.isInteger(queued) &&
      (queued === p.round || (!p.round && queued >= cupSize && queued < raceStages.length))
    )
      p.next = { stage: queued, reverse: allowReverse && next.reverse }
    // Old saves remembered a direction per venue. Start the shared picker
    // in the direction of the queued race, without merging any times.
    if (allowReverse)
      p.reverse = typeof v.reverse === 'boolean' ? v.reverse : (p.next?.reverse ?? v.reverse?.[p.round] === true)
    // Keep old times in their original direction without setting a PB on
    // a replacement course. Unraced rounds in a checkpoint use today's route.
    const iowa = 2
    for (const run of [...p.seasons.records, p.seasons.active]) {
      if (!run) continue
      const third = run.results[schedule.indexOf(iowa)]
      if (third && !third.retired) {
        if (!v.costaBlancaRecords) third.retired = 'Costa Blanca'
        else if (!v.shortJingleRecords) third.retired = 'Jingle Cross (534 m)'
      }
      // The series changed when CrossVegas gained its banked flyover.
      if (!v.vegasInfernoRecords) {
        if (run.results[6]) run.results[6].retired = 'Montrose Cross'
        if (run.results[7]) run.results[7].retired = 'Vegas Inferno'
      } else if (!v.shortHoogerheideRecords) {
        const short = run.results[schedule.indexOf(hoogerheideStage)]
        if (short && !short.retired) short.retired = 'Hoogerheide (524 m)'
      }
    }
    const archives = [
      [iowa, 'costaBlancaRecords'],
      [iowa, 'shortJingleRecords'],
      [7, 'vegasInfernoRecords'],
      [hoogerheideStage, 'shortHoogerheideRecords'],
    ] as const
    const copyTime = (record: Profile['records'][number], old?: Profile['records'][number]) => {
      if (!old) return
      for (const kind of ['lap', 'race'] as const) {
        const t = old[kind]
        if (Number.isFinite(t) && t > 0) record[kind] = t
      }
    }
    for (const [direction, short] of p.shortBeachRecords.entries()) {
      const retired = previous ? v.records?.[12 + direction] : undefined
      copyTime(short, v.shortBeachRecords ? v.shortBeachRecords[direction] : retired)
      copyTime(
        p.retiredBeachRecords[direction],
        previous && v.shortBeachRecords ? retired : v.retiredBeachRecords?.[direction],
      )
    }
    for (const [stage, key] of archives) {
      if (key === 'shortJingleRecords' && !v.costaBlancaRecords) continue
      for (const [direction, saved] of p[key].entries()) {
        copyTime(saved, v[key] ? v[key][direction] : v.records?.[savedStage(stage) * 2 + direction])
      }
    }
    for (const [i, record] of p.records.entries()) {
      const id = Math.floor(i / 2)
      if (archives.some(([stage, key]) => stage === id && !v[key])) continue
      copyTime(record, v.records?.[savedStage(id) * 2 + (i % 2)])
    }
    if (legacy) p.records[0] = { lap: p.bestLap, race: p.bestRace }
    // Earlier saves don't include finishing positions. Keep every course
    // with a recorded ride and the scheduled course, without inventing wins.
    if (Number.isInteger(v.unlocked)) {
      p.unlocked = clamp(v.unlocked, startingCourses, stageOrder.length)
      p.cleared = p.cleared.map((_, i) => v.cleared?.[savedStage(i)] === true)
    } else {
      const retain = (stage: number) => (p.unlocked = Math.max(p.unlocked, stageOrder.indexOf(stage) + 1))
      retain(p.next?.stage ?? p.round)
      if ([...p.shortBeachRecords, ...p.retiredBeachRecords].some((r) => r.lap || r.race)) retain(hoogerheideStage)
      p.records.forEach((record, i) => {
        if (record.race || record.lap) retain(Math.floor(i / 2))
      })
      for (const [stage, key] of archives) {
        if (p[key].some((r) => r.race || r.lap)) retain(stage)
      }
    }
    // Credit podiums in saves from before seasons shared the course list.
    if (access === 'saved') {
      const { records, active } = p.seasons
      for (const run of [...records, active]) {
        run?.results.forEach((result, slot) => {
          if (!result.retired) clearCourse(p, stageOrder[slot], result.order.indexOf(0))
        })
      }
      if (active?.earlyAlley) clearCourse(p, alleyStage, active.earlyAlley.order.indexOf(0))
    }
    for (const k of ['muted', 'sfx', 'music', 'haptics', 'stickAim', 'shopDue'] as const) {
      if (typeof v[k] === 'boolean') p[k] = v[k]
    }
    p.scores = p.scores.map((_, i) =>
      Number.isInteger(v.scores?.[i]) ? clamp(v.scores[i], 0, legacy ? 45 : cupSize * points[0]) : 0,
    )
    const levels = Array.isArray(v.levels) ? v.levels : []
    const level = (i: number) => (Number.isInteger(levels[i]) ? clamp(levels[i], 0, 5) : 0)
    p.levels = p.levels.map((_, i) => level(i))
    // Both older shops put tires first and wheels and handling last.
    // Five slots predate Skills. Training already occupies the Fitness slot.
    if (levels.length === 5 || levels.length === 6) {
      p.levels[part.wheels] = Math.max(level(0), level(levels.length - 2), level(levels.length - 1))
      if (levels.length === 5) p.levels[part.skills] = 0
    }
    const buttons = padBindingKeys.map((k) => v.padBindings?.[k])
    if (buttons.every(validPadButton) && new Set(buttons).size === buttons.length)
      padBindingKeys.forEach((k, i) => (p.padBindings[k] = buttons[i]))
    // Keep custom controls across both the original C/J and later J/K/L layouts.
    // Tap and hold now follow sprint. Reserve surviving assignments before
    // replacing reserved keys so custom steering and pedaling stay intact.
    const saved = v.bindings
    if (saved && typeof saved === 'object') {
      const used = new Set<string>()
      const missing: Binding[] = []
      const legacyPair = !('sprint' in saved)
      for (const k of bindingKeys) {
        const code = saved[k]
        if (reservedKey(code) || (legacyPair && k === 'sprint')) {
          missing.push(k)
          continue
        }
        if (typeof code !== 'string' || !validBinding(code) || used.has(code)) return p
        used.add(code)
      }
      for (const k of missing) {
        saved[k] = [defaults[k], 'KeyX', 'KeyZ', ...Object.values(defaults)].find((code) => !used.has(code))
        used.add(saved[k])
      }
      for (const k of bindingKeys) p.bindings[k] = saved[k]
    }
  } catch {
    /* Storage may be blocked. The same profile still works in memory. */
  } finally {
    applyAccess(p, access)
  }
  return p
}

function reservedKey(code: string) {
  return code === 'Space' || code === 'KeyC' || code === 'KeyL'
}

export function validBinding(code: string) {
  return (
    !reservedKey(code) &&
    /^(Key[A-Z]|Digit[0-9]|ShiftLeft|ShiftRight|Comma|Period|Slash)$/.test(code) &&
    !['KeyR', 'KeyM', 'KeyP', 'KeyH', 'KeyF'].includes(code)
  )
}

export function saveProfile(p: Profile, access: Access = 'saved') {
  try {
    // The system's reduced-motion preference is read on each device.
    const { motion: _motion, ...saved } = p
    localStorage.setItem(profileKey(access), JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}

export function price(p: Bike, slot: number) {
  if (!equipment[slot]) return Infinity
  if (slot === part.drink) return p.cans < 3 ? equipment[slot].cost : Infinity
  const level = p.levels[slot]
  return level < 5 ? equipment[slot].cost + level * 65 : Infinity
}

export function buy(p: Bike, slot: number) {
  const cost = price(p, slot)
  if (!Number.isFinite(cost) || cost > p.cash) return false
  p.cash -= cost
  if (slot === part.drink) p.cans++
  else p.levels[slot]++
  return true
}

// A first podium at each venue opens one course across both modes and directions.
// A season can visit a venue before it is available in Just Race!
export function clearCourse(p: Profile, stage: number, rank: number) {
  if (p.seasons.categoryLimit !== undefined || rank < 0 || rank >= 3 || p.cleared[stage] !== false) return
  p.cleared[stage] = true
  if (p.unlocked < stageOrder.length) return stageOrder[p.unlocked++]
}

export function settle(
  p: Profile,
  order: number[],
  cash: number,
  time: number,
  lap: number,
  stage = p.round,
  reverse = p.reverse,
  single = stage >= cupSize,
) {
  const rank = order.indexOf(0)
  const unlockedStage = clearsNeeded(p, stage) ? undefined : clearCourse(p, stage, rank)
  if (!single) {
    if (!p.round) p.scores.fill(0)
    order.forEach((id, i) => {
      p.scores[id] += points[i]
    })
    p.round = (p.round + 1) % cupSize
  }
  const standings = order.slice().sort((a, b) => p.scores[b] - p.scores[a])
  const cupOver = !single && p.round === 0
  const champion = cupOver && standings[0] === 0
  const purse = prizes[rank],
    bonus = champion ? 400 : 0
  const record = p.records[stage * 2 + Number(reverse)]
  const personalBest = !record.lap || lap < record.lap
  if (personalBest) record.lap = lap
  if (!record.race || time < record.race) record.race = time
  if (!p.bestLap || lap < p.bestLap) p.bestLap = lap
  if (!p.bestRace || time < p.bestRace) p.bestRace = time
  p.cash += purse + bonus + cash
  p.cans = 0
  p.races++
  if (!rank) p.wins++
  if (champion) p.cups++
  return {
    purse,
    cash,
    bonus,
    personalBest,
    unlockedStage,
    single,
    standings,
    cupOver,
    rank,
    order,
    displayOrder: cupOver ? standings : order,
  }
}

export type Result = ReturnType<typeof settle>
