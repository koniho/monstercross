import { clamp } from './math.ts'
import { stages, type Weather } from './stages.ts'

export const roster = [
  { name: 'Trackstand', color: '#ffdb22', trim: '#151d39', skin: '#c07951', bib: 17 },
  { name: 'Jett', color: '#ed2346', trim: '#fff6de', skin: '#955139', bib: 1 },
  { name: 'Mika', color: '#08c7e8', trim: '#1d2956', skin: '#f4b47c', bib: 23 },
  { name: 'Bonk', color: '#f87516', trim: '#4a2134', skin: '#e8a46a', bib: 88 },
  { name: 'Lola', color: '#ba62ff', trim: '#faf6d7', skin: '#c0845f', bib: 9 },
  { name: 'Sprout', color: '#86ec32', trim: '#113751', skin: '#ffb385', bib: 42 },
  { name: 'Kit', color: '#ff55a7', trim: '#4a1744', skin: '#f8bf91', bib: 13 },
  { name: 'Diesel', color: '#2d60ee', trim: '#eaf8ff', skin: '#f4aa79', bib: 65 },
]
export const playable: readonly number[] = [0, 1, 3]
export const prizes = [350, 265, 210, 170, 140, 120, 100, 85]
export const points = [15, 12, 10, 8, 6, 4, 2, 1]
// Bonus races have their own records and prize money. Keep existing
// six-round Cup saves on the same schedule, including the final payout.
export const cupSize = 6
// The field lives in the picker, outside race IDs, records and Cup scoring.
export const trainingStage = -1
const startingCourses = 2

// The six scored rounds and the two bonus venues make one pass. Keep the
// order of venues when changing direction, including on the way back.
export function nextCourse(stage: number, reverse: boolean) {
  const next = (stage + 1) % stages.length
  return { stage: next, reverse: next === 0 ? !reverse : reverse }
}
export const weatherCycle: Weather[] = stages.map((stage) => stage.weather)
// The order is shared by the shop, saved levels and the race simulation.
export const part = { wheels: 0, drivetrain: 1, fitness: 2, skills: 3, drink: 4 } as const
export const equipment = [
  { name: 'Monster Wheels', effect: 'More grip and speed, sharper turns and faster crash recovery.', cost: 110 },
  { name: 'Drivetrain', effect: 'Get up to speed faster from the start and out of turns.', cost: 105 },
  { name: 'Fitness', effect: 'Ride faster, sprint longer and recover stamina sooner.', cost: 145 },
  { name: 'Skills', effect: 'Get on and off faster. Hop higher. Hold speed in sand.', cost: 120 },
  { name: 'Crossed Heart', effect: 'One extra boost. Pack up to 3 cans for the next race.', cost: 45 },
]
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
export const steeringModes = ['rider', 'screen'] as const

// Reset the career in place without changing the player's controls or preferences.
export function freshProgress() {
  return {
    races: 0,
    unlocked: startingCourses,
    cleared: stages.map(() => false),
    round: 0,
    shopDue: false,
    next: undefined as ReturnType<typeof nextCourse> | undefined,
    reverse: stages.map(() => false),
    records: Array.from({ length: stages.length * 2 }, () => ({ lap: 0, race: 0 })),
    shortBeachRecords: [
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
    steering: 'screen' as (typeof steeringModes)[number],
    motion: true,
    autoCamera: true,
    bindings: { ...defaults },
  }
}
export type Profile = ReturnType<typeof freshProfile>
export const saveKey = 'monstercross.cowbell.v1'

export function loadProfile(): Profile {
  const p = freshProfile()
  try {
    p.motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    p.autoCamera = p.motion
    const v = JSON.parse(localStorage.getItem(saveKey) || '{}')
    if (!v || typeof v !== 'object') return p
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
    // Old saves resume their Cup with the rider's selected direction.
    const next = v.next
    if (
      typeof next?.reverse === 'boolean' &&
      Number.isInteger(next.stage) &&
      (next.stage === p.round || (!p.round && next.stage >= cupSize && next.stage < stages.length))
    )
      p.next = { stage: next.stage, reverse: next.reverse }
    p.reverse = p.reverse.map((_, i) => v.reverse?.[i] === true)
    // The extended Chicago lap has its own times in both directions.
    // Archive the 465 m course once, keeping the six Cup pairs in place.
    const chicago = cupSize * 2
    for (const [i, record] of p.records.entries()) {
      const archived = p.shortBeachRecords[i - chicago]
      for (const kind of ['lap', 'race'] as const) {
        const t = v.records?.[i]?.[kind]
        if (archived) {
          const old = v.shortBeachRecords ? v.shortBeachRecords[i - chicago]?.[kind] : t
          if (Number.isFinite(old) && old > 0) archived[kind] = old
          if (!v.shortBeachRecords) continue
        }
        if (Number.isFinite(t) && t > 0) record[kind] = t
      }
    }
    if (legacy) p.records[0] = { lap: p.bestLap, race: p.bestRace }
    // Earlier saves don't include finishing positions. Keep every course
    // with a recorded ride and the scheduled course, without inventing wins.
    if (Number.isInteger(v.unlocked)) {
      p.unlocked = clamp(v.unlocked, startingCourses, stages.length)
      p.cleared = p.cleared.map((_, i) => i < p.unlocked && v.cleared?.[i] === true)
    } else {
      p.unlocked = Math.max(startingCourses, (p.next?.stage ?? p.round) + 1)
      p.records.forEach((record, i) => {
        if (record.race || record.lap) p.unlocked = Math.max(p.unlocked, Math.floor(i / 2) + 1)
      })
      if (p.shortBeachRecords.some((r) => r.race || r.lap)) p.unlocked = Math.max(p.unlocked, cupSize + 1)
    }
    for (const k of ['muted', 'sfx', 'music', 'haptics', 'motion', 'shopDue'] as const) {
      if (typeof v[k] === 'boolean') p[k] = v[k]
    }
    if (steeringModes.includes(v.steering)) p.steering = v.steering
    // Migrate reduced-motion saves to the stationary course overview.
    // An explicit camera choice always wins, independently of effects.
    p.autoCamera = typeof v.autoCamera === 'boolean' ? v.autoCamera : p.motion && p.autoCamera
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
  }
  return p
}

export function retiredKey(code: string) {
  return code === 'Space' || code === 'KeyC'
}

function reservedKey(code: string) {
  return retiredKey(code) || code === 'KeyL'
}

export function validBinding(code: string) {
  return (
    !reservedKey(code) &&
    /^(Key[A-Z]|Digit[0-9]|ShiftLeft|ShiftRight|Comma|Period|Slash)$/.test(code) &&
    !['KeyR', 'KeyM', 'KeyP', 'KeyH', 'KeyF'].includes(code)
  )
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(saveKey, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}

export function price(p: Profile, slot: number) {
  if (!equipment[slot]) return Infinity
  if (slot === part.drink) return p.cans < 3 ? equipment[slot].cost : Infinity
  const level = p.levels[slot]
  return level < 5 ? equipment[slot].cost + level * 65 : Infinity
}

export function buy(p: Profile, slot: number) {
  const cost = price(p, slot)
  if (!Number.isFinite(cost) || cost > p.cash) return false
  p.cash -= cost
  if (slot === part.drink) p.cans++
  else p.levels[slot]++
  return true
}

export function settle(
  p: Profile,
  order: number[],
  cash: number,
  time: number,
  lap: number,
  stage = p.round,
  reverse = p.reverse[stage],
  single = stage >= cupSize,
) {
  const rank = order.indexOf(0)
  // Each distinct venue earns one unlock, in either direction. Use the
  // finish order here, before a Cup finale switches to the standings.
  let unlockedStage: number | undefined
  if (rank >= 0 && rank < 3 && stage < p.unlocked && !p.cleared[stage]) {
    p.cleared[stage] = true
    if (p.unlocked < stages.length) unlockedStage = p.unlocked++
  }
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
