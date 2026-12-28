import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import {
  buy,
  clearsNeeded,
  defaults,
  equipment,
  padDefaults,
  part,
  freshProfile,
  loadProfile,
  price,
  saveKey,
  saveProfile,
  settle,
  validBinding,
} from '../src/game/profile.ts'
import { enterSeason, finishRound, schedule } from '../src/game/season.ts'
import { alleyStage, hoogerheideStage } from '../src/game/stages.ts'
import { afterSeason } from './finished-season.ts'

// No browser is required to exercise the real storage adapter.
function withBrowser(data: string | null, check: () => void) {
  const storage = {
    getItem(key: string) {
      assert.equal(key, saveKey)
      return data
    },
    setItem(key: string, text: string) {
      assert.equal(key, saveKey)
      data = text
    },
  }
  const restore = ['localStorage', 'window'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const)
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  Object.defineProperty(globalThis, 'window', {
    value: { matchMedia: () => ({ matches: true }) },
    configurable: true,
  })
  try {
    check()
  } finally {
    for (const [k, original] of restore) {
      if (original) Object.defineProperty(globalThis, k, original)
      else Reflect.deleteProperty(globalThis, k)
    }
  }
}

test('Retired options cannot override screen steering or the system motion preference', () => {
  for (const steering of [undefined, 'rider', 'screen']) {
    withBrowser(JSON.stringify({ cash: 125, steering, autoCamera: true, motion: true }), () => {
      const p = loadProfile()
      assert.equal(p.motion, false)
      assert.equal(p.cash, 125)
      assert.ok(saveProfile(p))
      const saved = JSON.parse(localStorage.getItem(saveKey)!)
      for (const key of ['autoCamera', 'motion', 'steering']) assert.ok(!(key in saved))
      assert.deepEqual(loadProfile(), p)
    })
  }
  assert.ok(validBinding('KeyV'))
})

test('An old announcer preference is discarded without changing music or effects', () => {
  withBrowser(JSON.stringify({ voice: true, music: false, sfx: true }), () => {
    const p = loadProfile()
    assert.equal('voice' in p, false)
    assert.ok(!p.music && p.sfx)
    saveProfile(p)
    assert.equal('voice' in loadProfile(), false)
  })
})

test('Round-trip keeps the rider, remap, audio channels, records, purchases and cup scores', () => {
  withBrowser(null, () => {
    const p = loadProfile()
    assert.equal(p.motion, false)
    p.muted = true
    p.music = false
    p.haptics = false
    p.stickAim = false
    p.avatar = 3
    p.bindings.sprint = 'KeyZ'
    settle(p, [1, 0, 3, 2, 4, 5, 6, 7], 125, 53.4, 17.6)
    assert.equal(p.cash, 390)
    assert.equal(buy(p, 0), true)
    assert.equal(buy(p, part.drink), true)
    assert.equal(p.cash, 235)
    assert.equal(saveProfile(p), true)
    assert.deepEqual(loadProfile(), p)
  })
})

test('Old saves free up L, C and the fixed Space jump without resetting progress or custom controls', () => {
  const { sprint, ...rest } = defaults
  const old = { ...rest, jump: 'KeyJ', carry: 'KeyC' }
  for (const keys of [old, { ...defaults, jump: 'KeyL' }, { ...defaults, carry: 'KeyC' }]) {
    const bindings = { ...keys, action: 'Space', brake: 'KeyU' }
    withBrowser(JSON.stringify({ cash: 410, bindings }), () => {
      const p = loadProfile()
      assert.equal(p.cash, 410)
      assert.deepEqual(p.bindings, { ...defaults, brake: 'KeyU' })
      assert.ok(saveProfile(p))
      assert.deepEqual(loadProfile().bindings, p.bindings)
    })
  }
  const custom = { ...old, pedal: 'KeyK', jump: 'KeyB', carry: 'KeyJ' }
  withBrowser(JSON.stringify({ bindings: custom }), () => {
    assert.deepEqual(loadProfile().bindings, { ...defaults, pedal: 'KeyK', carry: 'KeyJ', sprint: 'KeyX' })
  })
})

test('Unassign reserved keys even after swaps, preserving other valid remaps and avoiding conflicts', () => {
  const keys = defaults
  for (const action of ['Space', 'KeyL']) {
    const bindings = { ...keys, action, pedal: 'KeyI' }
    withBrowser(JSON.stringify({ bindings }), () => {
      assert.deepEqual(loadProfile().bindings, { ...keys, pedal: 'KeyI' })
    })
  }
  const swapped = { ...defaults, action: 'KeyW', pedal: 'Space', sprint: 'KeyL', carry: 'KeyU', jump: 'KeyJ' }
  withBrowser(JSON.stringify({ bindings: swapped }), () => {
    assert.deepEqual(loadProfile().bindings, { ...defaults, carry: 'KeyU' })
  })
})

test('Old, corrupt and blocked storage fall back to safe values', () => {
  withBrowser(JSON.stringify({ avatar: 7, cash: 920, levels: [2, 4, 0, 1, 1] }), () => {
    const p = loadProfile()
    assert.equal(p.avatar, 0)
    assert.equal(p.cash, 920)
    assert.deepEqual(p.levels, [2, 4, 0, 0])
  })
  withBrowser('broken!', () => {
    const p = loadProfile()
    assert.equal(p.races, 0)
    assert.deepEqual(p.bindings, defaults)
    Object.defineProperty(globalThis, 'localStorage', {
      get() {
        throw new Error('Blocked')
      },
      configurable: true,
    })
    assert.equal(saveProfile(p), false)
    assert.equal(loadProfile().cash, 0)
  })
  withBrowser(
    JSON.stringify({
      races: 3,
      bestLap: -1,
      cash: '55',
      avatar: 11,
      cans: 99,
      levels: [8, -4],
      scores: [8, 124],
      bindings: { ...defaults, sprint: 'KeyW' },
    }),
    () => {
      const p = loadProfile()
      assert.equal(p.races, 3)
      assert.equal(p.avatar, 0)
      assert.equal(p.cash, 0)
      assert.equal(p.cans, 3)
      assert.equal(p.bestLap, 0)
      assert.deepEqual(p.levels, [5, 0, 0, 0])
      assert.deepEqual(p.scores, [8, 45, 0, 0, 0, 0, 0, 0])
      assert.deepEqual(p.bindings, defaults)
    },
  )
  for (const k of ['KeyP', 'KeyR', 'KeyM', 'KeyF', 'KeyH', 'KeyL', 'KeyC', 'Space', 'ArrowUp', 'Escape', 'Tab'])
    assert.ok(!validBinding(k))
  for (const k of [...Object.values(defaults), 'Digit1', 'KeyZ']) assert.ok(validBinding(k))
})

test('Old Training becomes Fitness and the highest bike upgrade carries over to Monster Wheels', () => {
  const old = { ...freshProfile(), levels: [1, 2, 3, 4, 5], cans: 2, cash: 120, races: 8 }
  withBrowser(JSON.stringify(old), () => {
    const p = loadProfile()
    assert.deepEqual(p, { ...old, motion: false, levels: [5, 2, 3, 0] })
    assert.equal(equipment[part.fitness].name, 'Fitness')
    assert.equal(equipment[part.skills].name, 'Skills')
    assert.equal(equipment[part.wheels].name, 'Monster Wheels')
    assert.equal(price(p, part.wheels), Infinity)
    assert.equal(price(p, part.skills), 120)
    assert.ok(buy(p, part.skills))
    assert.deepEqual(p.levels, [5, 2, 3, 1])
    assert.equal(p.cash, 0)
    assert.equal(p.cans, 2)
    assert.ok(saveProfile(p))
    assert.deepEqual(loadProfile(), p)
  })
})

test('Monster Wheels keeps the best old rank without folding Skills or cans into it on reload', () => {
  for (const [levels, expected] of [
    [
      [4, 1, 3, 2, 0],
      [4, 1, 3, 0],
    ],
    [
      [1, 2, 3, 4, 2],
      [4, 2, 3, 0],
    ],
    [
      [1, 2, 3, 5, 4, 2],
      [4, 2, 3, 5],
    ],
    [
      [2, 1, 0, 2, 1, 3],
      [3, 1, 0, 2],
    ],
    [
      [4, 3, 2, 1, 0, 1],
      [4, 3, 2, 1],
    ],
    [
      [1, 2, 3, 5],
      [1, 2, 3, 5],
    ],
    [
      [-1, 2, 3, 5, 9, 1.5],
      [5, 2, 3, 5],
    ],
  ]) {
    const old = { ...freshProfile(), levels, cash: 370, cans: 3 }
    withBrowser(JSON.stringify(old), () => {
      const p = loadProfile()
      assert.deepEqual(p, { ...old, motion: false, levels: expected })
      assert.ok(saveProfile(p))
      assert.deepEqual(loadProfile(), p)
    })
  }
})

test('Older saves keep points, keys, levels and the original course records', () => {
  withBrowser(
    JSON.stringify({
      races: 8,
      avatar: 3,
      cash: 198,
      scores: [30, 16],
      bestLap: 22,
      bestRace: 72,
      bindings: { ...defaults, pedal: 'KeyI', jump: 'KeyL' },
      levels: [3, 2],
    }),
    () => {
      const p = loadProfile()
      assert.equal(p.round, 2)
      assert.equal(p.records.length, 18)
      assert.deepEqual(p.records[0], { lap: 22, race: 72 })
      assert.deepEqual(p.records[1], { lap: 0, race: 0 })
      assert.equal(p.bindings.pedal, 'KeyI')
      assert.equal(p.cash, 198)
      assert.equal(p.scores[0], 30)
      assert.equal(p.levels[0], 3)
      assert.ok(saveProfile(p))
      assert.deepEqual(loadProfile(), p)
    },
  )
})

test('Jingle Cross inherits access but keeps its own times and leaves Costa Blanca in the season book', () => {
  const { costaBlancaRecords: _, ...old } = freshProfile()
  old.unlocked = 5
  old.cleared[2] = true
  old.records[4] = { lap: 19, race: 60 }
  old.records[5] = { lap: 20, race: 70 }
  old.records[6] = { lap: 29, race: 95 }
  const result = { order: [0, 1, 2, 3, 4, 5, 6, 7], times: [60, 61, 62, 63, 64, 65, 66, 67], bestLap: 19, cash: 10 }
  const rider = { avatar: 0, category: 0, reverse: false }
  const slot = schedule.indexOf(2)
  old.seasons.records.push({ ...rider, results: schedule.map(() => result), completed: 1000 })
  const active = enterSeason(old.seasons, rider)
  active.results = schedule.slice(0, slot + 1).map(() => result)
  active.bike.cash = 1200
  withBrowser(JSON.stringify(old), () => {
    const p = loadProfile()
    assert.equal(p.unlocked, 9) // The other eight season podiums carry over.
    assert.equal(p.cleared[2], true)
    assert.deepEqual(p.costaBlancaRecords, old.records.slice(4, 6))
    assert.deepEqual(p.records.slice(4, 6), [
      { lap: 0, race: 0 },
      { lap: 0, race: 0 },
    ])
    assert.deepEqual(p.records[6], old.records[6])
    assert.equal(p.seasons.records[0].results[slot].retired, 'Costa Blanca')
    assert.equal(p.seasons.active?.results[slot].retired, 'Costa Blanca')
    assert.equal(p.seasons.active?.bike.cash, 1200)
    assert.ok(settle(p, result.order, 0, 93, 28, 2, false).personalBest)
    const run = enterSeason(p.seasons, rider)
    run.results = schedule.slice(0, slot).map(() => result)
    assert.ok(finishRound(p.seasons, { ...result, bestLap: 28 }).personalBest)
    assert.ok(saveProfile(p))
    const reloaded = loadProfile()
    assert.deepEqual(reloaded.records[4], { lap: 28, race: 93 })
    assert.deepEqual(reloaded.costaBlancaRecords, p.costaBlancaRecords)
    assert.equal(reloaded.seasons.records[0].results[slot].retired, 'Costa Blanca')
    assert.equal(reloaded.seasons.active?.results[slot].retired, undefined)
  })
})

test('The 534 m Jingle Cross retains its results without competing with the new Krumpit lap', () => {
  const { shortJingleRecords: _, courseVersion: _version, ...old } = freshProfile()
  old.records[4] = { race: 104, lap: 31 }
  old.records[5] = { race: 110, lap: 33 }
  old.cleared[2] = true
  old.unlocked = 8
  old.records.length = 18
  old.records[14] = { race: 120, lap: 35 }
  old.next = { stage: 7, reverse: true }
  const active = enterSeason(old.seasons, { avatar: 0, category: 0, reverse: false })
  const result = {
    order: [0, 1, 2, 3, 4, 5, 6, 7],
    times: [104, 106, 109, 111, 112, 115, 119, 122],
    bestLap: 31,
    cash: 0,
  }
  active.results = [result, result, result]
  withBrowser(JSON.stringify(old), () => {
    const p = loadProfile()
    assert.ok(p.cleared[2])
    assert.deepEqual(p.shortJingleRecords, old.records.slice(4, 6))
    assert.ok(p.records.slice(4, 6).every((r) => !r.race && !r.lap))
    assert.equal(p.seasons.active?.results[2].retired, 'Jingle Cross (534 m)')
    assert.deepEqual(p.next, { stage: 7, reverse: false })
    assert.equal(clearsNeeded(p, 7), 0)
    assert.equal(clearsNeeded(p, hoogerheideStage), 0)
    assert.equal(clearsNeeded(p, alleyStage), 0) // First two podiums in the active season.
    assert.deepEqual(p.records[14], old.records[14])
    assert.ok(settle(p, result.order, 0, 125, 40, 2, false, true).personalBest)
    assert.ok(saveProfile(p))
    assert.deepEqual(loadProfile(), p)
  })
})

test('Retired races keep their season finishes and times without clearing their replacements', () => {
  const { vegasInfernoRecords: _, courseVersion: _version, ...old } = freshProfile()
  old.unlocked = 8
  old.cleared[6] = true
  old.records.length = 16
  old.records[12] = { lap: 33, race: 108 }
  old.records[13] = { lap: 35, race: 112 }
  old.records[14] = { lap: 28, race: 95 }
  old.records[15] = { lap: 29, race: 97 }
  const rider = { category: 0, avatar: 0, reverse: false }
  const results = schedule.map((_, i) => ({
    order: [0, 1, 2, 3, 4, 5, 6, 7],
    times: [90, 93, 94, 95, 99, 100, 102, 105],
    bestLap: 20 + i,
    cash: 12,
  }))
  old.seasons.records.push({ ...rider, completed: 1234, results })
  const active = enterSeason(old.seasons, rider)
  active.results = results.slice(0, 7)
  active.bike.cash = 750
  active.shop = true
  withBrowser(JSON.stringify(old), () => {
    const p = loadProfile()
    assert.equal(p.unlocked, 9)
    assert.ok(!p.cleared[hoogerheideStage] && !p.cleared[7])
    assert.deepEqual(p.retiredBeachRecords, old.records.slice(12, 14))
    assert.deepEqual(p.vegasInfernoRecords, old.records.slice(14))
    assert.ok(p.records.slice(12).every((r) => !r.lap && !r.race))
    const checkpoint = p.seasons.active!
    assert.equal(checkpoint.results[6].retired, 'Montrose Cross')
    assert.equal(checkpoint.bike.cash, 750)
    assert.ok(checkpoint.shop)
    assert.equal(schedule[checkpoint.results.length], 7)
    const archived = p.seasons.records[0].results
    assert.deepEqual(
      archived.slice(6).map((r) => r.retired),
      ['Montrose Cross', 'Vegas Inferno', undefined],
    )
    checkpoint.shop = false
    assert.ok(finishRound(p.seasons, { ...results[7], bestLap: 40 }).personalBest)
    assert.ok(settle(p, results[0].order, 0, 111, 36, 7, false).personalBest)
    assert.ok(saveProfile(p))
    const reloaded = loadProfile()
    assert.equal(reloaded.seasons.active?.results[7].retired, undefined)
    assert.deepEqual(reloaded.seasons.records[0].results, archived)
    assert.deepEqual(reloaded.records[14], { lap: 36, race: 111 })
    assert.deepEqual(reloaded.vegasInfernoRecords, old.records.slice(14))
    const next = enterSeason(reloaded.seasons, rider)
    next.results = results.slice(0, 6)
    assert.ok(finishRound(reloaded.seasons, { ...results[6], bestLap: 48 }).personalBest)
  })
})

test('The longer Hoogerheide keeps short-lap results separate from current times and earlier Montrose seasons', () => {
  const { shortHoogerheideRecords: _, courseVersion: _version, ...old } = freshProfile()
  old.unlocked = 9
  old.cleared[8] = true
  old.records[16] = { lap: 33, race: 101 }
  old.records[17] = { lap: 34, race: 107 }
  const slot = schedule.indexOf(hoogerheideStage)
  const result = {
    order: [0, 1, 2, 3, 4, 5, 6, 7],
    times: [101, 103, 104, 105, 106, 107, 108, 109],
    bestLap: 33,
    cash: 10,
  }
  const rider = { avatar: 0, category: 0, reverse: false }
  const active = enterSeason(old.seasons, rider)
  active.results = schedule.slice(0, slot + 1).map(() => result)
  old.seasons.records.push({ ...rider, results: schedule.map(() => result), completed: 2000 })
  const earlier = schedule.map(() => ({ ...result }))
  old.seasons.records.push({ ...rider, results: earlier, completed: 1000 })
  old.seasons.records[1].results[slot].retired = 'Montrose Cross'
  // No Chicago podium. A clear on old course ID 8 belongs to Hoogerheide.
  for (const run of old.seasons.records)
    run.results[schedule.indexOf('alley')] = { ...result, order: [1, 2, 3, 0, 4, 5, 6, 7] }
  withBrowser(JSON.stringify(old), () => {
    const p = loadProfile()
    assert.equal(p.unlocked, 9)
    assert.ok(p.cleared[hoogerheideStage])
    assert.ok(!p.cleared[alleyStage])
    assert.deepEqual(p.shortHoogerheideRecords, old.records.slice(16, 18))
    assert.deepEqual(p.records.slice(12), freshProfile().records.slice(12))
    assert.equal(p.seasons.active?.results[slot].retired, 'Hoogerheide (524 m)')
    assert.equal(p.seasons.records[0].results[slot].retired, 'Hoogerheide (524 m)')
    assert.equal(p.seasons.records[1].results[slot].retired, 'Montrose Cross')
    const finish = settle(p, result.order, 0, 131, 42, hoogerheideStage, true)
    assert.ok(finish.personalBest && saveProfile(p))
    const reopened = loadProfile()
    assert.deepEqual(reopened.records[hoogerheideStage * 2 + 1], { lap: 42, race: 131 })
    assert.deepEqual(reopened.shortHoogerheideRecords, p.shortHoogerheideRecords)
    assert.deepEqual(reopened.seasons, p.seasons)
  })
})

test('Ten-course saves keep both directions, clears, the shop queue and season results across reloads', () => {
  const { courseVersion: _, ...old } = afterSeason()
  old.unlocked = 10
  old.shopDue = true
  old.records = Array.from({ length: 20 }, (_, i) => ({ lap: 21 + i, race: 67 + i }))
  old.cleared = Array.from({ length: 10 }, (_, i) => [0, 1, 2, 3, 4, 5, 6, 9].includes(i))
  for (const [stage, expected] of [
    [6, hoogerheideStage],
    [8, hoogerheideStage],
    [7, 7],
    [9, alleyStage],
  ]) {
    const next = { stage, reverse: true }
    withBrowser(JSON.stringify({ ...old, next }), () => {
      const p = loadProfile()
      assert.deepEqual(p.next, { stage: expected, reverse: true })
      assert.ok(p.shopDue)
      assert.equal(p.unlocked, 9)
      assert.deepEqual(p.cleared, [true, true, true, true, true, true, false, false, true])
      assert.deepEqual(p.retiredBeachRecords, old.records.slice(12, 14))
      assert.deepEqual(p.records, [
        ...old.records.slice(0, 12),
        ...old.records.slice(16, 18),
        ...old.records.slice(14, 16),
        ...old.records.slice(18),
      ])
      assert.deepEqual(p.seasons, old.seasons)
      assert.ok(saveProfile(p))
      assert.deepEqual(loadProfile(), p)
    })
  }
})

test('A per-course save becomes one route choice without combining directional times', () => {
  const old = { ...afterSeason(), round: 1, reverse: [false, true] }
  old.records[2] = { lap: 29, race: 93 }
  old.records[3] = { lap: 31, race: 100 }
  for (const next of [undefined, { stage: 1, reverse: false }]) {
    withBrowser(JSON.stringify({ ...old, next }), () => {
      const p = loadProfile()
      assert.equal(p.reverse, next === undefined)
      assert.deepEqual(p.records, old.records)
      p.reverse = !p.reverse
      assert.ok(saveProfile(p))
      assert.deepEqual(loadProfile(), p)
    })
  }
})

test('The original 465 m Chicago times stay archived when the same slot opens Hoogerheide', () => {
  const { shortBeachRecords: _, courseVersion, ...old } = freshProfile()
  old.records.length = 14
  const reverse = [false, false, false, false, false, false, true]
  old.round = 4
  old.cash = 325
  old.levels[2] = 3
  old.records[9] = { lap: 25, race: 91 }
  old.records[12] = { lap: 24, race: 78 }
  old.records[13] = { lap: 27, race: 87 }
  withBrowser(JSON.stringify({ ...old, reverse }), () => {
    const p = loadProfile()
    assert.deepEqual(p, {
      ...old,
      courseVersion,
      motion: false,
      reverse: freshProfile().reverse,
      records: [...old.records.slice(0, 12), ...freshProfile().records.slice(12)],
      shortBeachRecords: old.records.slice(12),
    })
    const result = settle(p, [0, 1, 2, 3, 4, 5, 6, 7], 0, 98, 32, 6, true)
    assert.ok(result.personalBest && saveProfile(p))
    const reopened = loadProfile()
    assert.deepEqual(reopened, p)
    assert.deepEqual(reopened.shortBeachRecords, old.records.slice(12))
    assert.deepEqual(reopened.records[13], { lap: 32, race: 98 })
  })
})

test('A six-stage save can record Hoogerheide times without moving the Cup or touching old records', () => {
  const old = { ...freshProfile(), reverse: [false, false, false, false, false, true] }
  old.round = 5
  old.records.length = 12
  old.records[11] = { lap: 30, race: 95 }
  old.scores[0] = 75
  withBrowser(JSON.stringify(old), () => {
    const p = loadProfile()
    assert.deepEqual(p.records.slice(0, 12), old.records)
    assert.deepEqual(p.reverse, freshProfile().reverse)
    for (const reverse of [false, true]) {
      const time = reverse ? 88 : 91
      const result = settle(p, [0, 1, 2, 3, 4, 5, 6, 7], 0, time, 27, 6, reverse)
      assert.ok(result.single && result.personalBest && !result.cupOver)
      assert.equal(p.records[12 + Number(reverse)].race, time)
    }
    assert.equal(p.cash, 700)
    assert.equal(p.round, 5)
    assert.deepEqual(p.scores, old.scores)
    assert.equal(p.records[12].race, 91)
    assert.equal(p.records[13].race, 88)
    assert.ok(saveProfile(p))
    assert.deepEqual(loadProfile(), p)
  })
})

test('A single event pays out, consumes cans and tracks a separate time without advancing the Cup', () => {
  const p = freshProfile(),
    order = [0, 1, 2, 3, 4, 5, 6, 7]
  settle(p, order, 25, 81, 26)
  const scores = [...p.scores]
  assert.ok(buy(p, part.drink))
  for (const reverse of [true, false]) {
    const result = settle(p, order, 20, 85, 27, 4, reverse, true)
    assert.equal(result.single, true)
    assert.equal(result.personalBest, true)
    assert.equal(result.cupOver, false)
  }
  assert.equal(p.round, 1)
  assert.equal(p.cans, 0)
  assert.equal(p.cash, 375 - 45 + 2 * 370)
  assert.deepEqual(p.scores, scores)
  assert.deepEqual(p.records[9], { lap: 27, race: 85 })
  assert.equal(settle(p, order, 0, 86, 28, 4, true, true).personalBest, false)
  assert.deepEqual(p.records[9], { lap: 27, race: 85 })
})

test('Shop denies overspending and caps five levels and three extra cans', () => {
  const p = freshProfile()
  assert.equal(buy(p, 0), false)
  assert.equal(p.cash, 0)
  p.cash = 100000
  for (let slot = 0; slot < equipment.length; slot++) {
    const limit = slot === part.drink ? 3 : 5
    for (let i = 0; i < limit; i++) {
      const prev = p.cash
      const cost = price(p, slot)
      assert.ok(buy(p, slot))
      assert.equal(p.cash, prev - cost)
    }
    const balance = p.cash
    assert.equal(price(p, slot), Infinity)
    assert.equal(buy(p, slot), false)
    assert.equal(p.cash, balance)
  }
  assert.equal(buy(p, 10), false)
  assert.equal(p.cans, 3)
  settle(p, [7, 6, 5, 4, 3, 2, 1, 0], 0, 67, 21)
  assert.equal(p.cans, 0)
  assert.deepEqual(p.levels, [5, 5, 5, 5])
})

test('Cup winner, final race winner and times are independent. A new cup keeps upgrades and cash', () => {
  const p = freshProfile(),
    order = [0, 1, 2, 3, 4, 5, 6, 7]
  const first = settle(p, order, 50, 53, 16.1)
  assert.equal(first.cupOver, false)
  assert.equal(p.cash, 400)
  assert.ok(buy(p, 2))
  settle(p, order, 0, 51.8, 17)
  for (let i = 2; i < 5; i++) {
    assert.equal(settle(p, order, 0, 55, 17).cupOver, false)
    assert.equal(p.round, i + 1)
  }
  const last = settle(p, [1, 2, 0, 3, 4, 5, 6, 7], 75, 59, 18)
  assert.equal(last.rank, 2)
  assert.ok(last.cupOver)
  assert.equal(last.order[0], 1)
  assert.equal(last.displayOrder[0], 0)
  assert.equal(last.bonus, 400)
  assert.equal(p.cups, 1)
  assert.equal(p.bestLap, 16.1)
  assert.equal(p.bestRace, 51.8)
  assert.equal(p.wins, 5)
  assert.equal(p.scores[0], 85)
  assert.equal(p.cash, 2340)
  const seventh = settle(p, order, 0, 55, 16.4)
  assert.equal(seventh.cupOver, false)
  assert.equal(p.cups, 1)
  assert.equal(p.levels[2], 1)
  assert.equal(p.scores[0], 15)
  assert.equal(p.cash, 2690)
})

test('Upgrade old saves without blocking scheduled or previously ridden courses or assuming any podiums', () => {
  for (const [data, count] of [
    [{}, 2],
    [{ round: 4 }, 5],
    [{ round: 0, next: { stage: 6, reverse: true } }, 7],
    [{ records: [...Array(15).fill(null), { race: 110 }] }, 8],
    [{ records: [...Array(12).fill(null), { race: 110 }] }, 7],
  ] as const)
    withBrowser(JSON.stringify(data), () => {
      const p = loadProfile()
      assert.equal(p.unlocked, count)
      assert.equal(p.cleared.some(Boolean), false)
      saveProfile(p)
      assert.deepEqual(loadProfile(), p)
    })
})

test('Controller buttons load only as a complete set without duplicates', () => {
  const swapped = { ...padDefaults, pedal: 'PadRB', sprint: 'PadB', carry: 'PadA' }
  withBrowser(JSON.stringify({ padBindings: swapped }), () => assert.deepEqual(loadProfile().padBindings, swapped))
  const { jump: _, ...missing } = padDefaults
  for (const padBindings of [
    undefined,
    null,
    'PadA',
    missing,
    { ...padDefaults, pedal: 'PadA' },
    { ...padDefaults, pedal: 'Escape' },
    { ...padDefaults, pedal: 4 },
  ])
    withBrowser(JSON.stringify({ cash: 410, padBindings }), () => {
      const p = loadProfile()
      assert.deepEqual(p.padBindings, padDefaults)
      assert.equal(p.cash, 410)
    })
})
