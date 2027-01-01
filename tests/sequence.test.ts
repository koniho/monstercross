import { firstPodiumReview } from '../src/game/review.ts'
import { strict as assert } from 'node:assert'
import { test, type TestContext } from 'node:test'
import { cupSize, freshProfile, saveKey, stageOrder } from '../src/game/profile.ts'
import { Session } from '../src/game/session.ts'
import { fieldExit } from '../src/game/field.ts'
import { neutral } from '../src/game/rider.ts'
import { fixed } from '../src/input.ts'
import { alleyStage, hoogerheideStage, stages } from '../src/game/stages.ts'
import { circuit, schedule, highestCategory, stockBike, freshSeasons, enterSeason } from '../src/game/season.ts'
import { stageCards } from '../src/game/selection.ts'
import { afterSeason } from './finished-season.ts'

// Exercise the complete results, storage and grid transitions. Only skip the
// time spent racing, which is covered by the browser Cup and race tests.
function environment(t: TestContext, profile = freshProfile()) {
  const window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) })
  const document = Object.assign(new EventTarget(), { getElementById: () => ({ textContent: '' }) })
  const saves = new Map([[saveKey, JSON.stringify(profile)]])
  const localStorage = {
    getItem: (key: string) => saves.get(key) ?? null,
    setItem: (key: string, value: string) => {
      assert.ok(
        key === saveKey ||
          key === 'monstercross.review.requested' ||
          key === 'monstercross.dev.access' ||
          key.startsWith(saveKey + '.dev.'),
      )
      saves.set(key, value)
    },
  }
  for (const [name, value] of Object.entries({ window, document, localStorage })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  return window
}

test('The season picker moves between rows with W/S and makes choices with A/D or the arrow keys', (t) => {
  const window = environment(t, { ...freshProfile(), trainingSeen: true })
  const game = new Session(true)
  const key = (code: string) => {
    window.dispatchEvent(Object.assign(new Event('keydown'), { code }))
    window.dispatchEvent(Object.assign(new Event('keyup'), { code }))
  }
  const choice = () => [game.riderRow, game.riderIndex, game.category]
  game.act('help')
  game.act('devPanel')
  game.act('devChoose', 2)
  game.profile.motion = true
  // A rider's custom racing keys shouldn't change the direction of the menu keys.
  Object.assign(game.profile.bindings, { pedal: 'KeyS', brake: 'KeyW', left: 'KeyQ', right: 'KeyE' })
  game.act('play')
  key('KeyS') // Jump past the intro with the first navigation press.
  assert.equal(game.screen, 'riders')
  assert.deepEqual(choice(), ['category', 0, 2])
  key('KeyA')
  assert.deepEqual(choice(), ['category', 0, 1])
  key('ArrowUp')
  assert.deepEqual(choice(), ['rider', 0, 1])
  key('ArrowRight')
  assert.deepEqual(choice(), ['rider', 1, 1])
  key('KeyA')
  key('ArrowDown')
  assert.deepEqual(choice(), ['category', 0, 1])
  key('ArrowLeft')
  assert.deepEqual(choice(), ['category', 0, 0])
  key('KeyD')
  key('KeyW')
  key('KeyD')
  assert.deepEqual(choice(), ['rider', 1, 1])
  game.act('category', 2)
  game.input.command('PadLeft')
  assert.deepEqual(choice(), ['category', 1, 1])
  game.act('pick', 3)
  game.input.command('PadRight')
  assert.deepEqual(choice(), ['rider', 0, 1])
  key('KeyS')
  key('Tab')
  game.input.command('PadRB')
  game.input.command('PadLB')
  game.act('direction')
  assert.ok(game.reverseUnlocked && !game.reversed)
  key('KeyK')
  assert.equal(game.season?.category, 1)
  assert.equal(game.race.course.laps, 3)
  assert.equal(game.race.course.reverse, false)
  assert.equal(game.input.menuKeys, undefined)
  assert.equal(game.input.bindings.pedal, 'KeyS')
})

test('A locked category cannot change the rider or start a harder season', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  const game = new Session()
  game.profile.motion = false
  game.act('play')
  assert.equal(game.riderRow, 'rider')
  game.input.command('ArrowDown')
  game.input.command('ArrowRight')
  assert.equal(game.riderRow, 'category')
  assert.equal(game.riderIndex, 0)
  assert.equal(game.category, 0)
  assert.match(game.notice, /80 points in Cat 4-5/)
  game.input.command('ArrowUp')
  assert.equal(game.notice, '')
  game.input.command('ArrowRight')
  assert.equal(game.riderIndex, 1)
  game.input.command('KeyJ')
  assert.equal(game.season?.category, 0)
  assert.equal(game.season?.avatar, 1)
})

test('Training keeps position and progress through R, LB, pause and Controls', (t) => {
  environment(t)
  const game = new Session()
  game.act('training')
  const race = game.race
  race.player.position += 5
  race.training!.done.add('pedal')
  const position = race.player.position
  function checkRide() {
    game.input.command('KeyR')
    game.input.command('PadLB')
    game.act('restart')
    assert.equal(game.race, race)
    assert.equal(race.player.position, position)
    assert.ok(race.training!.done.has('pedal'))
  }
  checkRide()
  assert.equal(game.screen, 'race')
  game.input.command('Escape')
  assert.deepEqual(game.pauseRows, ['resume', 'help', 'title'])
  checkRide()
  assert.equal(game.screen, 'pause')
  game.input.command('ArrowDown')
  game.input.command('PadA')
  assert.equal(game.screen, 'controls')
  game.input.command('Escape')
  game.input.command('KeyJ')
  assert.equal(game.screen, 'race')
  checkRide()
  game.input.command('Escape')
  game.input.command('ArrowUp')
  game.input.command('KeyK')
  assert.equal(game.screen, 'title')
})

test('A stalled audio device cannot trap the rider on the opening animation', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  const game = new Session()
  game.titlePosition = () => 0.005
  game.profile.motion = true
  game.act('play')
  for (let i = 0; i < 120; i++) game.update(1 / 60)
  assert.equal(game.screen, 'opening')
  assert.ok(game.titleTime > 1.7)
  for (let i = 0; i < 60; i++) game.update(1 / 60)
  assert.equal(game.screen, 'riders')
})

function rideThroughExit(game: Session) {
  const intro = game.introTraining
  const saved = localStorage.getItem(saveKey)
  Object.assign(game.race.player, { position: fieldExit.x, side: fieldExit.z + 10, yaw: -Math.PI / 2 })
  game.input.read = () => ({ ...neutral(), pedal: true })
  for (let i = 0; i < 180 && game.screen === 'race'; i++) game.update(1 / 60)
  assert.ok(!game.race.training && !game.result)
  if (intro) {
    assert.equal(game.screen, 'grid')
    assert.equal(new Session().profile.seasons.active?.avatar, game.riderIndex)
  } else assert.equal(localStorage.getItem(saveKey), saved)
}

test('The Training gate works on the first ride and in free practice without completing any drills', (t) => {
  environment(t)
  const intro = new Session()
  intro.profile.motion = false
  intro.act('play')
  assert.equal(intro.screen, 'riders')
  intro.act('pick', 1)
  intro.act('startSeason')
  assert.equal(intro.screen, 'welcome')
  intro.act('training')
  assert.ok(intro.introTraining && !intro.race.training!.done.size)
  assert.equal(intro.race.player.avatar, 1)
  assert.ok(!intro.profile.seasons.active)
  rideThroughExit(intro)
  assert.equal(intro.season?.avatar, 1)

  const practice = new Session()
  assert.ok(!practice.firstPlay)
  practice.act('training')
  const r = practice.race.player
  r.position += 7
  const x = r.position
  for (const key of ['KeyT', 'Tab', 'PadRB']) {
    practice.input.command(key)
    assert.equal(practice.screen, 'race')
    assert.equal(r.position, x)
    assert.equal(practice.race.player, r)
  }
  practice.act('pause')
  practice.act('resume')
  rideThroughExit(practice)
  assert.equal(practice.screen, 'title')
})

test('Desktop first play picks a rider before Mika, remembers Training and offers the choice again after reset', async (t) => {
  const window = environment(t)
  const game = new Session()
  game.act('play')
  game.input.command('Escape')
  assert.ok(game.firstPlay)
  game.input.command('KeyK')
  game.update(2.3)
  assert.equal(game.screen, 'riders')
  game.input.command('ArrowLeft')
  game.input.command('KeyK')
  assert.equal(game.screen, 'welcome')
  assert.ok(game.firstPlay && new Session().firstPlay)
  game.input.command('Escape')
  assert.equal(game.screen, 'riders')
  assert.equal(game.riderIndex, 3)
  game.input.command('KeyJ')
  game.input.command('KeyK')
  assert.ok(game.introTraining && game.trainingKeyboard)
  assert.equal(game.race.player.avatar, 3)
  assert.equal(game.profile.seasons.active, undefined)
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW' }))
  game.input.command('Enter')
  assert.equal(game.screen, 'grid')
  assert.equal(game.season?.avatar, 3)
  assert.ok(!game.trainingKeyboard && !game.race.training && !game.input.read(game.race, 1 / 60).pedal)
  const reloaded = new Session()
  reloaded.profile.motion = false
  reloaded.act('play')
  assert.equal(reloaded.screen, 'replace')
  reloaded.act('replaceSeason')
  assert.equal(reloaded.screen, 'riders')
  reloaded.act('title')
  t.mock.method(reloaded.album, 'clear', async () => true)
  reloaded.act('help')
  reloaded.act('resetAll')
  reloaded.input.command('ArrowRight', 'right')
  reloaded.input.command('KeyJ')
  await Promise.resolve()
  assert.equal(reloaded.screen, 'title')
  assert.ok(new Session().firstPlay)
  reloaded.act('play')
  assert.equal(reloaded.screen, 'riders')
  reloaded.input.command('KeyJ')
  assert.equal(reloaded.screen, 'welcome')
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyD' }))
  reloaded.input.command('KeyK')
  assert.equal(reloaded.screen, 'grid')
  assert.equal(reloaded.race.course.stage, 0)
  assert.ok(reloaded.season && !reloaded.race.training && !new Session().firstPlay)
})

test('First touch play goes to Mika, then either way out leads to season entry', (t) => {
  const window = environment(t)
  window.matchMedia = () => ({ matches: true })
  for (const ride of [false, true]) {
    localStorage.setItem(saveKey, JSON.stringify(freshProfile()))
    const game = new Session()
    assert.ok(game.input.usingTouch && game.firstPlay)
    game.profile.motion = false
    game.act('play')
    assert.equal(game.screen, 'riders')
    game.act('pick', 1)
    game.act('startSeason')
    assert.equal(game.screen, 'welcome')
    game.act('training')
    assert.ok(game.introTraining && !game.trainingKeyboard && !game.season)
    if (ride) rideThroughExit(game)
    else game.act('startSeason')
    assert.equal(game.screen, 'grid')
    assert.equal(game.race.player.avatar, 1)
    assert.ok(!game.race.training && !new Session().firstPlay)
  }
})

test('Returning players with races skip introductory Training on desktop and touch', (t) => {
  const window = environment(t)
  for (const matches of [true, false]) {
    localStorage.setItem(saveKey, JSON.stringify({ ...freshProfile(), races: 1 }))
    window.matchMedia = () => ({ matches })
    const game = new Session()
    game.profile.motion = false
    game.act('play')
    assert.ok(game.screen === 'riders' && game.seasonPicker)
    game.act('startSeason')
    assert.equal(game.screen, 'grid')
  }
})
function finish(game: Session, rank = 0) {
  game.update(0.8)
  assert.equal(game.screen, 'race')
  const { race } = game
  race.results.push(...race.riders.map((r) => r.id))
  for (const r of race.riders) {
    r.finish = 60 + r.id
    r.splits = race.course.alley ? [r.finish] : [20, 20, 20 + r.id]
  }
  if (rank) race.results.splice(rank, 0, race.results.shift()!)
  race.phase = 'done'
  game.update(0.01)
  assert.equal(game.screen, 'podium')
}

function chooseNextStage(game: Session, stage = game.stageIndex) {
  assert.equal(game.screen, 'stages')
  assert.equal(game.pickedStage, game.race.course.stage)
  assert.equal(game.reversed, game.profile.reverse)
  assert.ok(game.profile.shopDue)
  game.act('selectStage', stage)
  game.act('confirmStage')
  assert.equal(game.screen, 'shop')
  assert.equal(game.stageIndex, stage)
  assert.ok(!game.profile.shopDue)
}

test('The finish camera shows the crossing for half a second before the longer victory pose', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  for (const [place, motion, crossingFrame] of [
    [1, true, 1 / 60],
    [1, true, 0.15],
    [2, true, 1 / 60],
    [1, false, 1 / 60],
  ] as const) {
    localStorage.setItem(saveKey, JSON.stringify(freshProfile()))
    const game = new Session()
    game.profile.motion = motion
    game.act('riders')
    game.act('stages')
    game.act('selectStage', 0)
    game.act('confirmStage')
    game.update(0.8)
    assert.equal(game.screen, 'race')
    const { race } = game
    const line = race.course.length * race.course.laps
    race.phase = 'running'
    race.time = 60
    for (const r of race.riders) {
      r.launched = true
      r.speed = 10
      r.lap = race.course.laps - 1
      r.splits = [20, 20]
      r.lastLapAt = 40
      r.nextGate = race.course.gates.length
      r.position = line - 0.01 - r.id * 2
    }
    if (place === 2) race.riders[1].position = line - 0.001
    game.update(crossingFrame)
    assert.equal(race.phase, 'coast')
    const time = race.player.finish
    const crossingSpeed = race.player.speed
    assert.equal(race.place, place)
    if (motion && place === 1) assert.ok(race.player.position - line < 0.1, 'First close-up skipped the stripe')
    let frames = 0
    let riding = 0
    while (game.screen === 'race' && frames < 360) {
      assert.equal(race.player.finish, time)
      assert.equal(race.player.speed, crossingSpeed)
      assert.equal(race.finishShot, motion)
      if (motion && place === 1) {
        for (const r of race.riders.slice(1)) {
          if (r.finish) assert.ok(r.position < race.player.position, 'A chaser rode through the winner')
        }
      }
      if (race.reactionTime(race.player) < 0) riding++
      if (frames === 24 && place === 1 && motion) {
        assert.ok(race.player.position > line + 1 && race.player.position < line + 2)
        assert.ok(race.reactionTime(race.player) < 0)
      }
      game.update(1 / 60)
      frames++
    }
    assert.equal(game.screen, 'podium')
    if (motion) {
      assert.ok(Math.abs(riding / 60 - (place === 1 ? 0.5 : 0)) < 0.03)
      assert.ok(Math.abs((frames - riding) / 60 - (place === 1 ? 4.42 : 3.42)) < 0.05)
    } else {
      assert.equal(riding, 0)
      assert.ok(Math.abs(frames / 60 - 1.4) < 0.04)
    }
  }
})

test('Release ignores developer preferences and does not accept panel commands or a forged category cap', (t) => {
  const p = freshProfile()
  p.seasons.categoryLimit = 2
  environment(t, p)
  localStorage.setItem('monstercross.dev.access', 'unlocked')
  const game = new Session()
  game.act('help')
  game.act('devPanel')
  game.act('devChoose', 2)
  game.act('devChoose', 4)
  assert.equal(game.screen, 'controls')
  assert.equal(game.devPanel, false)
  assert.equal(game.access, 'saved')
  assert.equal(game.maxCategory, 0)
  assert.equal(game.profile.unlocked, 2)
})

test('Dev access switches profiles without forging promotions, replacing a real save or mixing albums', (t) => {
  const p = freshProfile()
  p.unlocked = 5
  p.cash = 572
  p.muted = true
  p.bindings.carry = 'KeyX'
  p.avatar = 1
  p.levels[0] = 4
  environment(t, p)
  let game = new Session(true)
  const open = () => {
    game.act('help')
    game.act('devPanel')
    assert.equal(game.devPanel, true)
  }
  const originalAlbum = game.album
  game.input.command('KeyH')
  game.input.command('ArrowUp')
  game.input.command('KeyJ')
  assert.equal(game.devPanel, true)
  game.input.command('Escape')
  assert.equal(game.devPanel, false)
  assert.equal(game.screen, 'controls')
  game.input.command('KeyJ')
  game.input.command('ArrowDown')
  game.input.command('ArrowDown')
  game.input.command('KeyJ')
  assert.equal(game.screen, 'title')
  assert.equal(game.access, 'unlocked')
  assert.notEqual(game.album, originalAlbum)
  assert.equal(game.profile.muted, true)
  assert.equal(game.profile.bindings.carry, 'KeyX')
  assert.equal(game.profile.unlocked, stageOrder.length)
  assert.equal(game.profile.seasons.records.length, 0)
  assert.equal(game.maxCategory, 2)
  game.act('riders')
  game.act('stages')
  game.act('selectStage', stages.length - 1)
  game.act('confirmStage')
  assert.equal(game.race.course.stage, stages.length - 1)
  game.act('pause')
  open()
  game.act('back')
  game.act('back')
  assert.equal(game.screen, 'pause')
  game.act('title')
  open()
  game.act('devChoose', 0)
  assert.equal(game.album, originalAlbum)
  assert.equal(game.profile.cash, 0)
  game.profile.motion = false
  game.act('play')
  game.act('startSeason')
  finish(game)
  game.act('shop')
  const normal = localStorage.getItem(saveKey)
  game.act('title')
  open()
  game.act('devChoose', 2)
  game.profile.motion = false
  game.act('play')
  game.act('pick', 3)
  assert.equal(game.category, 2)
  game.act('startSeason')
  assert.equal(game.season?.category, 2)
  assert.equal(game.race.course.laps, 4)
  finish(game)
  game = new Session(true)
  assert.equal(game.access, 'unlocked')
  assert.equal(game.profile.seasons.active?.category, 2)
  game.act('continueSeason')
  for (let i = 1; i < schedule.length; i++) {
    if (schedule[i] === 'alley') {
      assert.equal(game.screen, 'celebration')
      game.input.command('KeyJ')
      assert.equal(game.screen, 'invite')
      game.input.command('KeyJ')
    } else game.act('next')
    assert.equal(game.race.course.laps, schedule[i] === 'alley' ? 1 : 4)
    finish(game)
    game.act('shop')
  }
  game = new Session(true)
  assert.equal(game.profile.seasons.records[0].category, 2)
  open()
  game.act('devChoose', 1)
  assert.equal(game.access, 'locked')
  assert.equal(game.maxCategory, 0)
  assert.equal(game.profile.unlocked, 2)
  game.act('riders')
  game.act('stages')
  game.act('selectStage', 7)
  game.act('confirmStage')
  assert.equal(game.screen, 'stages')
  assert.ok(game.locked)
  game.act('title')
  open()
  game.act('devChoose', 0)
  assert.equal(game.profile.seasons.active?.category, 0)
  assert.equal(game.profile.seasons.active?.results.length, 1)
  assert.equal(game.profile.seasons.records.length, 0)
  assert.equal(game.profile.unlocked, 6)
  assert.equal(game.profile.cash, 0)
  assert.deepEqual(game.profile.levels, stockBike().levels)
  assert.equal(localStorage.getItem(saveKey), normal)
  assert.equal(new Session().profile.seasons.active?.results.length, 1)
})

test('The developer panel can test either Alley Cat direction and Back returns to settings', (t) => {
  environment(t)
  const game = new Session(true)
  for (const reverse of [false, true]) {
    game.act('help')
    game.act('devPanel')
    game.act('resetAll')
    assert.equal(game.resetChoice, undefined)
    game.act('devChoose', 3 + Number(reverse))
    assert.equal(game.devPanel, false)
    assert.equal(game.screen, 'grid')
    assert.ok(game.practiceLap)
    assert.ok(game.race.course.alley)
    assert.equal(game.race.course.reverse, reverse)
    finish(game)
    game.act('shop')
  }
})

test('Jingle Cross preview is a single non-scoring dev lap with no unlock or shop changes', (t) => {
  const profile = freshProfile()
  profile.shopDue = true
  environment(t, profile)
  const live = new Session()
  live.practiceRoute(2, false)
  assert.equal(live.screen, 'title')
  const game = new Session(true)
  const before = structuredClone(game.profile)
  for (const reverse of [false, true]) {
    game.practiceRoute(2, reverse)
    assert.ok(game.practiceLap && game.unranked)
    assert.deepEqual(game.bike, stockBike())
    const beforeRestart = game.race
    game.input.command('KeyR')
    assert.equal(game.race, beforeRestart)
    game.input.command('Escape')
    game.input.command('KeyR')
    assert.equal(game.screen, 'pause')
    assert.equal(game.race, beforeRestart)
    game.input.command('ArrowDown')
    game.input.command('Enter')
    assert.notEqual(game.race, beforeRestart)
    assert.equal(game.race.course.event.name, 'Jingle Cross')
    assert.equal(game.race.course.reverse, reverse)
    assert.equal(game.race.course.laps, 1)
    finish(game)
    assert.equal(game.result!.purse, 0)
    game.act('shop')
    assert.equal(game.screen, 'title')
    assert.ok(!game.practiceLap)
    assert.deepEqual(game.profile, before)
  }
})

test('A local city practice lap leaves the active season, Cup shop, upgrades and records alone', (t) => {
  const p = freshProfile()
  p.shopDue = true
  p.cash = 985
  p.levels[0] = 2
  environment(t, p)
  const game = new Session()
  game.profile.seasons.active = {
    avatar: 1,
    category: 0,
    reverse: false,
    results: [],
    bike: { ...stockBike(), cash: 104 },
    shop: false,
  }
  const before = structuredClone(game.profile)
  for (const reverse of [false, true]) {
    game.practiceRoute('alley', reverse)
    assert.equal(game.unranked, true)
    assert.deepEqual(game.bike, stockBike())
    game.act('pause')
    game.act('restart')
    assert.equal(game.race.course.alley, true)
    assert.equal(game.race.course.reverse, reverse)
    game.race.player.cash = 300
    finish(game)
    assert.equal(game.result!.purse, 0)
    assert.equal(game.result!.cash, 0)
    game.act('shop')
    assert.equal(game.screen, 'title')
    assert.deepEqual(game.profile, before)
  }
})

test('A season can stop at a shop or a start grid. Resume never pays twice or borrows a Cup bike', (t) => {
  const legacy = freshProfile()
  legacy.levels = [4, 3, 5, 1]
  legacy.cash = 1210
  legacy.races = 162
  legacy.wins = 91
  legacy.cans = 3
  legacy.scores[0] = 12
  legacy.round = 1
  legacy.shopDue = true
  Reflect.deleteProperty(legacy, 'seasons')
  environment(t, legacy)
  let game = new Session()
  assert.deepEqual(game.profile.seasons, freshSeasons())
  game.input.command('KeyJ')
  game.input.command('KeyK')
  game.input.command('Tab')
  game.input.command('KeyT')
  assert.equal(game.screen, 'riders')
  assert.ok(game.seasonPicker && !game.reversed)
  game.input.command('KeyJ')
  assert.equal(game.screen, 'grid')
  assert.deepEqual(game.bike, stockBike())
  assert.deepEqual(game.race.levels, [0, 0, 0, 0])
  assert.equal(game.race.player.cans, 1)
  assert.equal(game.race.course.stage, 0)
  assert.equal(game.race.course.reverse, false)
  assert.equal(game.race.course.laps, 3)
  assert.equal(game.race.difficulty, 0.35)
  finish(game)
  assert.equal(game.bike.cash, 350)
  game = new Session()
  game.input.command('KeyJ')
  assert.equal(game.screen, 'shop')
  assert.equal(game.season?.results.length, 1)
  assert.equal(game.bike.cash, 350)
  game.act('buy', 1)
  game.act('buy', 4)
  assert.equal(game.bike.cash, 200)
  game.input.command('Tab')
  assert.equal(game.screen, 'records')
  assert.equal(game.sheetMode, 'live')
  assert.equal(game.sheet?.stats.scores[0], 15)
  assert.equal(game.profile.seasons.records.length, 0)
  game.act('rematch')
  assert.equal(game.screen, 'records')
  game.input.command('Escape')
  game.input.command('Enter')
  assert.equal(game.race.player.cans, 2)
  game.update(1)
  game.input.command('Escape')
  const checkpoint = structuredClone(game.profile.seasons)
  game.update(10)
  assert.equal(game.screen, 'pause')
  game.act('title')
  game.act('training')
  assert.ok(game.race.training)
  rideThroughExit(game)
  assert.equal(game.screen, 'title')
  game = new Session()
  game.input.command('KeyJ')
  assert.equal(game.race.course.stage, 1)
  assert.equal(game.race.course.reverse, false)
  assert.equal(game.race.player.cans, 2)
  assert.equal(game.race.levels[1], 1)
  assert.deepEqual(game.profile.seasons, checkpoint)
  const { seasons, ...after } = game.profile
  legacy.cleared[0] = true
  legacy.unlocked++
  assert.deepEqual(after, { ...legacy, ...stockBike(), shopDue: false })
})

test('CrossVegas goes straight to the reunion. Resume keeps the photos until the invitation, then returns there', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  let game = new Session()
  game.profile.motion = false
  game.act('play')
  game.act('startSeason')
  const ids: string[] = []
  for (let i = 0; i < 8; i++) {
    if (i) game.act('next')
    finish(game)
    ids.push(game.film.id)
    assert.equal(game.podiumLabel, i === 7 ? 'Celebrate' : 'Bike shop')
    game.update(0.3)
    game.input.command('KeyK')
    assert.equal(game.screen, i === 7 ? 'celebration' : 'shop')
  }
  const bike = structuredClone(game.bike)
  game.act('buy', 0)
  assert.deepEqual(game.bike, bike)
  for (let visit = 0; visit < 2; visit++) {
    game = new Session()
    game.act('continueSeason')
    assert.equal(game.screen, 'celebration')
    assert.deepEqual(game.bike, bike)
    assert.deepEqual(game.season?.films, ids)
    game.update(2)
    const at = game.celebration!.time
    game.input.command('KeyH')
    assert.equal(game.screen, 'controls')
    game.update(8)
    game.input.command('KeyH')
    assert.equal(game.screen, 'celebration')
    assert.equal(game.celebration!.time, at)
    assert.ok(!game.profile.seasons.records.length)
  }
  game.input.command('Escape')
  assert.equal(game.screen, 'invite')
  game = new Session()
  game.act('continueSeason')
  assert.equal(game.season?.films, undefined)
  assert.equal(game.screen, 'invite')
  game.act('next')
  assert.equal(game.screen, 'grid')
  assert.deepEqual(game.bike, bike)
  finish(game)
  assert.equal(game.profile.seasons.records.length, 1)
  assert.ok(!('films' in game.profile.seasons.records[0]))
  assert.ok(!('celebrated' in game.profile.seasons.records[0]))
})

test('A save that already raced Chicago goes from the CrossVegas celebration to results', (t) => {
  const profile = afterSeason()
  const previous = profile.seasons.records.pop()!
  const run = enterSeason(profile.seasons, { avatar: previous.avatar, category: 0, reverse: false })
  run.earlyAlley = previous.results.at(-1)
  run.results = previous.results.slice(0, circuit.length - 1)
  environment(t, profile)
  const game = new Session()
  game.act('continueSeason')
  assert.equal(game.race.course.stage, circuit.at(-1))
  finish(game)
  game.act(game.podiumAction)
  assert.equal(game.screen, 'celebration')
  game.act('next')
  assert.equal(game.screen, 'records')
  assert.equal(game.profile.seasons.records.length, 1)
  assert.deepEqual(game.profile.seasons.records[0].results.at(-1), run.earlyAlley)
})

test('A full season unlocks the next field for the chosen rider, and a rematch starts from scratch', async (t) => {
  environment(t)
  let game = new Session()
  game.input.command('PadA')
  game.input.command('PadA')
  assert.equal(game.screen, 'riders')
  game.input.command('PadLeft')
  assert.equal(game.riderIndex, 3)
  game.act('category', 2)
  assert.equal(game.category, 0)
  game.input.command('PadRB')
  game.input.command('PadA')
  assert.equal(game.screen, 'welcome')
  game.input.command('PadA')
  assert.ok(game.introTraining)
  assert.equal(game.race.player.avatar, 3)
  game.input.command('PadRS')
  for (const [slot, event] of schedule.entries()) {
    assert.equal(game.race.course.stage, event === 'alley' ? stages.length : event)
    assert.equal(game.race.course.reverse, false)
    assert.equal(game.reverseUnlocked, false)
    assert.equal(game.profile.seasons.records.length, 0)
    assert.equal(game.race.player.avatar, 3)
    finish(game, event === 'alley' ? 7 : 2)
    game.update(8.1)
    if (slot === 8) break
    if (slot === 7) {
      assert.equal(game.screen, 'celebration')
      assert.equal(game.celebration?.stage, event)
      assert.equal(game.celebration?.place, 3)
      assert.equal(game.celebration?.avatars[2], 3)
      assert.ok(game.postRide && game.season?.shop)
      assert.equal(game.profile.seasons.records.length, 0)
      game.input.command('PadRight')
      assert.ok(game.celebration?.shot.sharing)
      game.input.command('PadA')
      assert.equal(game.celebration, undefined)
      assert.equal(game.season?.films, undefined)
      assert.equal(game.screen, 'invite')
      assert.match(game.invitation.join(' '), /Chicago/)
      assert.ok(game.postRide && game.season?.shop)
      game.input.command('PadB')
      assert.equal(game.screen, 'title')
      game.input.command('PadA')
      assert.equal(game.screen, 'invite')
      game.input.command('PadA')
    } else {
      assert.equal(game.screen, 'shop')
      game.act('buy', 2)
      game.input.command('Enter')
    }
  }
  assert.equal(game.screen, 'records')
  assert.equal(game.sheetMode, 'final')
  assert.equal(game.sheet?.stats.scores[0], 80)
  assert.equal(game.profile.seasons.records.length, 1)
  assert.ok(game.reverseUnlocked)
  assert.equal(game.profile.seasons.active, undefined)
  game.input.command('KeyK')
  assert.equal(game.screen, 'grid')
  assert.equal(game.season?.category, 1)
  assert.equal(game.season?.avatar, 3)
  assert.deepEqual(game.bike, stockBike())
  game.act('title')
  game = new Session()
  const book = game.profile.seasons
  assert.equal(highestCategory(book, 3), 1)
  assert.equal(highestCategory(book, 1), 0)
  assert.equal(book.active?.category, 1)
  game.input.command('PadRB')
  assert.equal(game.screen, 'records')
  game.act('catUp')
  assert.equal(game.screen, 'records')
  game.input.command('PadB')
  assert.deepEqual(
    game.titleActions.map((a) => game.titleLabel(a)),
    ['Resume season', 'New season', 'Just Race!'],
  )
  game.input.command('ArrowRight')
  game.input.command('KeyJ')
  assert.equal(game.screen, 'replace')
  game.input.command('PadA')
  assert.equal(game.screen, 'grid')
  assert.equal(book.active?.category, 1)
  game.act('title')
  game.input.command('ArrowRight')
  game.input.command('KeyK')
  assert.equal(game.screen, 'replace')
  game.input.command('PadRight')
  game.input.command('PadA')
  game.input.command('KeyJ')
  assert.equal(game.category, 1)
  game.input.command('ArrowDown')
  assert.equal(game.category, 1)
  game.input.command('ArrowLeft')
  assert.equal(game.category, 0)
  assert.equal(book.active?.category, 1)
  game.input.command('KeyJ')
  assert.equal(game.screen, 'grid')
  assert.equal(book.active?.category, 0)
  assert.equal(book.records.length, 1)
  for (let i = 0; i < 9; i++) {
    finish(game, 7)
    game.act(game.podiumAction)
    if (i < 7) game.act('next')
    if (i === 7) {
      assert.equal(game.celebration?.place, 8)
      game.input.command('KeyK')
      assert.equal(game.screen, 'invite')
      game.input.command('KeyK')
    }
  }
  assert.equal(game.screen, 'records')
  assert.equal(game.sheet?.stats.scores[0], 8)
  assert.equal(game.profile.seasons.records.length, 2)
  game.act('leaveRecords')
  game.input.command('KeyR')
  assert.equal(game.sheetMode, 'archive')
  game.input.command('PadLeft')
  assert.equal(game.sheet?.stats.scores[0], 80)
  game.input.command('PadRight')
  assert.equal(game.sheet?.stats.scores[0], 8)
  game.input.command('KeyJ')
  assert.equal(game.screen, 'grid')
  assert.equal(book.active?.category, 0)
  assert.deepEqual(game.bike, stockBike())
  game.act('help')
  game.act('resetAll')
  game.act('confirmReset')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(game.screen, 'title')
  assert.equal(game.season, undefined)
  assert.deepEqual(new Session().profile.seasons, freshSeasons())
  assert.ok(!game.reverseUnlocked && !new Session().reverseUnlocked)
})
test('A last-place season unlocks Reverse in Stages for every rider without promoting or opening courses', (t) => {
  environment(t, afterSeason())
  const game = new Session()
  game.profile.motion = false
  game.act('play')
  assert.equal(game.screen, 'riders')
  assert.equal(game.maxCategory, 0)
  game.act('pick', 1)
  game.act('direction')
  assert.ok(game.reverseUnlocked && !game.reversed)
  game.input.command('Escape')
  game.input.command('KeyT')
  game.input.command('KeyK')
  game.act('selectStage', -1)
  game.input.command('Tab')
  assert.ok(game.reversed)
  game.act('selectStage', 2)
  assert.ok(game.locked && game.reversed)
  game.input.command('PadX')
  assert.ok(game.locked && !game.reversed)
  game.act('selectStage', 0)
  for (const key of ['Tab', 'PadX', 'Tab']) {
    const before = game.reversed
    game.input.command(key)
    assert.equal(game.reversed, !before)
  }
  game.act('back')
  assert.equal(game.screen, 'title')
  game.act('play')
  assert.ok(!game.reversed && game.seasonPicker)
  game.act('startSeason')
  assert.ok(!game.race.course.reverse && !game.season?.reverse)
  assert.equal(game.profile.reverse, true)
})

test('Stage direction survives browsing, Training, Back and reload without changing a queued Cup', (t) => {
  const p = afterSeason()
  p.unlocked = stageOrder.length
  p.next = { stage: 0, reverse: false }
  environment(t, p)
  const game = new Session()
  game.act('riders')
  game.act('stages')
  game.act('direction', 1)
  game.act('direction', 1)
  for (const { id } of stageCards) {
    game.act('selectStage', id)
    assert.equal(game.reversed, true)
  }
  game.act('back')
  game.act('stages')
  game.input.command('KeyJ')
  assert.ok(game.reversed)
  game.act('selectStage', -1)
  game.act('confirmStage')
  assert.ok(game.race.training && !game.race.course.reverse)
  const reload = new Session()
  reload.act('riders')
  reload.act('stages')
  assert.ok(reload.reversed)
  assert.deepEqual(reload.profile.next, p.next)
  reload.act('direction', 0)
  reload.act('direction', 0)
  assert.ok(!reload.reversed)
  reload.act('direction', 1)
  reload.act('selectStage', 1)
  reload.act('confirmStage')
  assert.ok(reload.race.course.reverse && !reload.scoring)
  finish(reload)
  reload.act('stages')
  assert.ok(reload.reversed)
  assert.deepEqual(reload.profile.next, p.next)
  chooseNextStage(reload, 0)
  reload.act('next')
  assert.ok(reload.race.course.reverse && reload.scoring)
})

test('An old reverse checkpoint can resume, but queued reverse stages need a completed season', (t) => {
  const p = freshProfile()
  p.next = { stage: 0, reverse: true }
  p.reverse = true
  p.records[1] = { race: 92, lap: 28 }
  enterSeason(p.seasons, { avatar: 1, category: 0, reverse: true })
  environment(t, p)
  const game = new Session()
  assert.deepEqual(game.profile.records[1], p.records[1])
  assert.deepEqual(game.profile.next, { stage: 0, reverse: false })
  assert.ok(!game.reverseUnlocked && !game.profile.reverse)
  game.act('continueSeason')
  assert.ok(game.race.course.reverse)
  game.act('title')
  game.act('riders')
  game.act('stages')
  for (const key of ['Tab', 'PadX']) {
    game.input.command(key)
    assert.ok(!game.reversed)
  }
  game.act('direction')
  game.act('confirmStage')
  assert.ok(!game.race.course.reverse)
})

test('Stages follows the season rounds and keeps the Chicago bonus separate from the saved season', (t) => {
  const p = afterSeason()
  p.unlocked = stageOrder.length
  p.round = 3
  p.next = { stage: 3, reverse: true }
  const saved = enterSeason(p.seasons, { avatar: 1, category: 0, reverse: true })
  saved.bike.cash = 215
  environment(t, p)
  const game = new Session()
  const book = structuredClone(game.profile.seasons)
  assert.ok(book.active)
  game.act('riders')
  game.act('stages')
  assert.deepEqual(
    stageCards.filter((card) => card.round).map((card) => card.id),
    circuit,
  )
  assert.deepEqual(
    stageCards.filter((card) => card.round).map((card) => card.round),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  game.act('selectStage', 0)
  game.input.command('ArrowDown')
  assert.equal(game.pickedStage, 5)
  game.input.command('ArrowUp')
  assert.equal(game.pickedStage, 0)
  for (const stage of [...circuit.slice(1), alleyStage, -1, 0]) {
    game.input.command('ArrowRight')
    assert.equal(game.pickedStage, stage)
  }
  game.act('selectStage', 7)
  game.input.command('ArrowRight')
  assert.equal(game.pickedStage, alleyStage)
  game.input.command('ArrowUp')
  assert.equal(game.pickedStage, circuit[3])
  game.input.command('ArrowDown')
  assert.equal(game.pickedStage, alleyStage)
  game.act('direction')
  game.act('confirmStage')
  assert.equal(game.race.course.alley, true)
  assert.equal(game.race.course.laps, 1)
  assert.equal(game.race.course.reverse, true)
  assert.equal(game.scoring, false)
  assert.equal(game.season, undefined)
  finish(game)
  assert.ok(game.result?.single)
  assert.equal(game.profile.records[alleyStage * 2 + 1].lap, 60)
  assert.equal(game.profile.records[alleyStage * 2].lap, 0)
  assert.equal(game.profile.round, p.round)
  assert.deepEqual(game.profile.next, p.next)
  game.update(0.5)
  assert.equal(game.podiumLabel, 'Choose track')
  game.input.command('KeyK')
  chooseNextStage(game, hoogerheideStage)
  game.input.command('Enter')
  assert.equal(game.race.course.stage, hoogerheideStage)
  finish(game, 7)
  game.update(8)
  assert.equal(game.screen, 'stages')
  assert.equal(game.pickedStage, hoogerheideStage)
  assert.deepEqual(game.profile.next, p.next)
  assert.deepEqual(new Session().profile.seasons, book)
})
test('The Cup returns to Stages at every stop and preserves its forward and reverse schedule', (t) => {
  environment(t, afterSeason())
  let game = new Session()
  game.act('riders')
  game.act('pick', 3)
  game.act('stages')
  game.act('confirmStage')
  for (let pass = 0; pass < 2; pass++)
    for (const [i, stage] of stageOrder.entries()) {
      const reverse = pass === 1
      assert.equal(game.screen, 'grid')
      assert.deepEqual(
        [game.race.course.stage, game.race.course.reverse, game.race.player.avatar],
        [stage, reverse, 3],
      )
      const startCash = game.profile.cash
      finish(game)
      const bonus = i >= cupSize
      assert.equal(game.result?.single, bonus)
      assert.equal(game.result?.cupOver, i === cupSize - 1)
      assert.equal(game.profile.scores[0], Math.min(cupSize, i + 1) * 15)
      assert.ok(game.profile.cash > startCash)
      const last = i === stageOrder.length - 1
      const expected = [last ? 0 : stageOrder[i + 1], last ? !reverse : reverse]
      assert.deepEqual([game.stageIndex, game.reverse], expected)
      assert.equal(game.countdown, 8)
      game.update(7.98)
      assert.equal(game.countdown, 1)
      assert.equal(game.screen, 'podium')
      game.update(0.03)
      assert.equal(game.screen, 'stages')
      assert.equal(game.countdown, undefined)
      assert.equal(game.race.course.stage, stage)
      const payout = game.profile.cash
      game.update(12)
      chooseNextStage(game)
      game.input.command('Enter')
      assert.equal(game.profile.cash, payout)
      assert.equal(game.screen, 'grid')
      assert.deepEqual([game.race.course.stage, game.race.course.reverse], expected)
      if (i === cupSize - 1 || last) {
        game = new Session()
        assert.deepEqual([game.stageIndex, game.reverse], expected)
        game.act('next')
      }
    }
  assert.ok(
    game.profile.records.every((record, i) => record.lap === (i >= alleyStage * 2 ? 60 : 20) && record.race === 60),
  )
  assert.equal(game.profile.races, stageOrder.length * 2)
  assert.equal(game.profile.cups, 2)
  assert.equal(game.profile.round, 0)
})
test('Shop, lost focus and manual start keep one queued race and one payout', (t) => {
  const window = environment(t)
  const game = new Session()
  game.act('next')
  finish(game)
  game.update(0.4)
  game.input.command('KeyK')
  chooseNextStage(game)
  game.act('buy', 0)
  game.update(30)
  assert.equal(game.screen, 'shop')
  assert.equal(game.profile.levels[0], 1)
  game.input.command('Enter')
  assert.equal(game.race.levels[0], 1)
  assert.equal(game.race.course.stage, 1)
  finish(game)
  window.dispatchEvent(new Event('blur'))
  game.update(30)
  assert.equal(game.screen, 'podium')
  assert.equal(game.countdown, undefined)
  game.input.command('KeyK')
  chooseNextStage(game)
  game.update(0.4)
  game.input.command('Enter')
  assert.equal(game.race.course.stage, 2)
  finish(game)
  game.update(0.4)
  game.input.command('KeyK')
  chooseNextStage(game)
  game.update(0.4)
  game.input.command('Enter')
  assert.equal(game.race.course.stage, 3)
  assert.equal(game.profile.races, 3)
})
test('A direct link returns to the map and off-schedule choices leave a saved Cup intact', (t) => {
  const profile = afterSeason()
  profile.round = 2
  profile.unlocked = stageOrder.length
  profile.next = { stage: 2, reverse: true }
  environment(t, profile)
  const game = new Session()
  game.linkedStage = alleyStage
  game.act('riders')
  game.act('stages')
  game.act('direction')
  game.act('confirmStage')
  for (const stage of [0, 1, 3, 4]) {
    finish(game)
    assert.ok(game.result?.single)
    assert.equal(game.profile.round, 2)
    assert.deepEqual(game.profile.next, profile.next)
    game.update(8)
    chooseNextStage(game, stage)
    game.act('next')
    assert.equal(game.screen, 'grid')
    assert.equal(game.race.course.stage, stage)
  }
  const restored = new Session()
  assert.equal(restored.stageIndex, 2)
  assert.ok(restored.reverse)
  assert.equal(restored.profile.races, 4)
  assert.ok(restored.scoring)
})

test('The map remains available from the podium via keyboard, controller and old next-race commands', (t) => {
  environment(t)
  const game = new Session()
  game.act('next')
  for (const key of ['KeyK', 'PadA', 'PadB', 'Escape', 'next', 'shop']) {
    finish(game)
    game.update(0.5)
    const pending = game.nextLabel
    const cash = game.profile.cash
    if (key === 'next' || key === 'shop') game.act(key)
    else game.input.command(key)
    assert.equal(game.screen, 'stages', key)
    chooseNextStage(game)
    assert.equal(game.nextLabel, pending)
    game.update(1)
    game.input.command('Enter')
    assert.equal(game.screen, 'grid')
    assert.equal(game.profile.cash, cash)
    assert.equal(game.race.course.event.name, pending.split('  /')[0])
  }
})
test('Two buttons in a single gamepad sample cannot skip stage selection or spend the prize', (t) => {
  environment(t)
  const game = new Session()
  game.act('next')
  finish(game)
  game.update(0.5)
  const cash = game.profile.cash
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const navigator = { getGamepads: () => [{ connected: true, buttons, axes: [0, 0] }] }
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  buttons[0].pressed = buttons[3].pressed = true
  game.input.pollPad()
  game.input.pollPad()
  assert.equal(game.screen, 'stages')
  assert.equal(game.profile.cash, cash)
  buttons[0].pressed = buttons[3].pressed = false
  game.input.pollPad()
  buttons[3].pressed = true
  game.input.pollPad()
  assert.equal(game.screen, 'shop')
  assert.equal(game.stageIndex, 0)
  assert.equal(game.profile.cash, cash)
  buttons[3].pressed = false
  game.input.pollPad()
  buttons[3].pressed = true
  game.input.pollPad()
  assert.equal(game.screen, 'grid')
})
test('The post-ride music lasts through stage selection and the shop until the grid', (t) => {
  environment(t)
  const game = new Session()
  game.act('riders')
  game.act('stages')
  assert.ok(!game.postRide)
  game.act('confirmStage')
  finish(game)
  assert.ok(game.postRide)
  game.update(9)
  assert.equal(game.screen, 'stages')
  assert.ok(game.postRide)
  chooseNextStage(game)
  assert.ok(game.postRide)
  const next = game.stageIndex
  for (const key of ['KeyT', 'PadX']) {
    game.input.command(key)
    assert.equal(game.screen, 'shop')
  }
  game.act('stages')
  game.act('selectStage', 0)
  game.act('confirmStage')
  assert.equal(game.screen, 'shop')
  game.input.command('KeyH')
  assert.ok(game.postRide)
  game.input.command('Escape')
  assert.equal(game.screen, 'shop')
  game.input.command('Enter')
  assert.equal(game.screen, 'grid')
  assert.equal(game.race.course.stage, next)
  assert.ok(!game.postRide)
})

test('Reloading Just Race! keeps the award on record but starts a fresh bike without a shop visit', (t) => {
  environment(t)
  const game = new Session()
  game.act('next')
  finish(game)
  assert.ok(game.profile.shopDue && game.bike.cash > 0)
  const resumed = new Session()
  resumed.act('next')
  assert.equal(resumed.screen, 'grid')
  assert.equal(resumed.bike.cash, 0)
  assert.equal(resumed.profile.races, 1)
  assert.deepEqual(resumed.profile.records, game.profile.records)
})

test('Next track takes the selected rider and session upgrades through Alley Cat, then wraps', (t) => {
  const p = afterSeason()
  p.unlocked = stageOrder.length
  environment(t, p)
  const game = new Session()
  const pad = gamepad(t)
  game.input.command('KeyT')
  game.input.command('ArrowRight', 'right')
  game.input.command('KeyK')
  game.act('confirmStage')
  for (const [i, stage] of stageOrder.entries()) {
    assert.equal(game.race.course.stage, stage)
    assert.equal(game.race.player.avatar, 1)
    finish(game)
    const next = stageOrder[(i + 1) % stageOrder.length]
    assert.equal(game.nextTrack?.stage, next)
    game.update(0.4)
    if (i % 2) pad.press(game, 3)
    else game.input.command('Enter')
    assert.equal(game.screen, 'shop')
    assert.equal(game.stageIndex, next)
    if (!i) {
      game.act('buy', 0)
      game.act('buy', 4)
      const reload = new Session()
      assert.deepEqual(reload.bike.levels, stockBike().levels)
      assert.equal(reload.bike.cans, 0)
      assert.equal(reload.bike.cash, 0)
    }
    game.act('next')
    assert.equal(game.race.levels[0], 1)
    if (!i) assert.equal(game.race.player.cans, 2)
  }
  assert.equal(game.race.course.stage, stageOrder[0])
  assert.ok(game.race.course.reverse)
  game.act('pause')
  game.act('title')
  assert.equal(game.bike.cash, 0)
  assert.equal(game.bike.cans, 0)
  assert.equal(game.profile.shopDue, false)
  game.act('stages')
  assert.equal(game.screen, 'riders')
  game.act('stages')
  game.act('confirmStage')
  assert.equal(game.screen, 'grid')
  assert.deepEqual(game.race.levels, stockBike().levels)
})

test('Next track follows the course just raced even if a different Cup round is queued and respects locks', (t) => {
  const p = freshProfile()
  p.round = 4
  environment(t, p)
  const game = new Session()
  game.act('stages')
  game.act('stages')
  game.act('selectStage', 0)
  game.act('confirmStage')
  finish(game, 6)
  assert.equal(game.nextTrack?.stage, 1)
  game.act('nextTrack')
  assert.equal(game.screen, 'shop')
  assert.equal(game.stageIndex, 1)
  game.act('next')
  finish(game, 6)
  assert.equal(game.nextTrack?.stage, 2)
  assert.ok(game.nextTrack?.locked)
  game.act('nextTrack')
  assert.equal(game.screen, 'podium')
  game.act('stages')
  chooseNextStage(game, 0)
  assert.equal(game.profile.round, 4)
})

function gamepad(t: TestContext) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const navigator = { getGamepads: () => [{ connected: true, buttons, axes: [0, 0] }] }
  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'navigator', previous)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  const hold = (game: Session, i: number, pressed: boolean) => {
    buttons[i].pressed = pressed
    game.input.pollPad()
  }
  const press = (game: Session, i: number) => {
    hold(game, i, true)
    hold(game, i, false)
  }
  return { hold, press }
}

test('A controller can remap and swap race buttons without changing menus or keys', (t) => {
  environment(t)
  const { hold, press } = gamepad(t)
  const game = new Session()
  const keys = { ...game.profile.bindings }
  press(game, 8)
  assert.equal(game.screen, 'controls')
  assert.equal(game.cursor, 0)
  assert.ok(game.padControls)
  // Pedal on the right bumper. Select and Start are never assigned.
  press(game, 0)
  assert.equal(game.rebind, 'pedal')
  press(game, 8)
  press(game, 14)
  assert.equal(game.rebind, 'pedal')
  press(game, 5)
  assert.equal(game.rebind, undefined)
  assert.equal(game.profile.padBindings.pedal, 'PadRB')
  // Start cancels.
  press(game, 0)
  press(game, 9)
  assert.equal(game.rebind, undefined)
  assert.equal(game.screen, 'controls')
  assert.equal(game.profile.padBindings.pedal, 'PadRB')
  // Y belongs to Hop, so it needs a second press and trades places.
  press(game, 0)
  hold(game, 3, true)
  assert.equal(game.swapWith, 'jump')
  assert.equal(game.profile.padBindings.pedal, 'PadRB')
  hold(game, 3, false)
  hold(game, 3, true)
  // A held button must not reopen the row it was just assigned to.
  game.input.pollPad()
  assert.equal(game.rebind, undefined)
  hold(game, 3, false)
  assert.equal(game.profile.padBindings.pedal, 'PadY')
  assert.equal(game.profile.padBindings.jump, 'PadRB')
  // Steering is fixed.
  press(game, 13)
  press(game, 13)
  press(game, 0)
  assert.equal(game.rebind, undefined)
  assert.ok(game.notice)
  assert.deepEqual(game.profile.bindings, keys)
  assert.deepEqual(new Session().profile.padBindings, game.profile.padBindings)
  assert.equal(game.input.label('pedal'), 'Y')
  assert.equal(game.input.label('left'), 'LS')
  press(game, 1)
  assert.equal(game.screen, 'title')
  press(game, 0)
  assert.equal(game.screen, 'opening')
  game.act('help')
  game.act('defaults')
  assert.equal(game.profile.padBindings.pedal, 'PadRT')
})

test('Remapped buttons drive the race, and a menu press never pedals off the line', (t) => {
  environment(t)
  const { hold } = gamepad(t)
  const game = new Session()
  Object.assign(game.profile.padBindings, {
    pedal: 'PadA',
    sprint: 'PadLB',
    carry: 'PadRT',
    boost: 'PadB',
    jump: 'PadX',
  })
  const read = () => game.input.read(game.race, 1 / 60)
  hold(game, 0, true)
  game.act('next')
  assert.equal(game.screen, 'grid')
  game.input.pollPad()
  assert.equal(read().pedal, false)
  hold(game, 0, false)
  read()
  hold(game, 0, true)
  assert.equal(read().pedal, true)
  read()
  assert.equal(read().pedal, true)
  hold(game, 0, false)
  read()
  assert.equal(read().pedal, false)
  hold(game, 7, true)
  assert.equal(read().carry, true)
  hold(game, 7, false)
  read()
  hold(game, 1, true)
  assert.equal(read().boost, true)
  hold(game, 1, false)
  hold(game, 2, true)
  assert.equal(read().jump, true)
  hold(game, 2, false)
  read()
  hold(game, 4, true)
  for (let i = 0; i < 20; i++) read()
  assert.equal(read().sprint, true)
})

test('Enter starts the game from the title, skips the opening and resumes a season', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  const game = new Session()
  game.input.command('Enter')
  assert.equal(game.screen, 'opening')
  game.input.command('Enter')
  assert.equal(game.screen, 'riders')
  game.input.command('Enter')
  assert.equal(game.screen, 'grid')
  const { season } = game
  game.act('title')
  assert.equal(game.screen, 'title')
  game.input.command('Enter')
  assert.equal(game.screen, 'grid')
  assert.equal(game.season, season)
})

test('Just Race! opens from the title. Changing riders keeps the selected course and skips categories', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  const game = new Session()
  game.profile.motion = true
  assert.deepEqual(
    game.titleActions.map((a) => game.titleLabel(a)),
    ['Start season', 'Just Race!'],
  )
  game.input.command('KeyJ')
  assert.equal(game.screen, 'opening')
  game.update(2.25)
  assert.equal(game.screen, 'opening')
  game.update(0.02)
  assert.equal(game.screen, 'riders')
  game.input.command('ArrowRight', 'right')
  assert.equal(game.riderIndex, 1)
  assert.equal(game.seasonPicker, true)
  game.input.command('KeyT')
  game.input.command('PadX')
  game.act('stages')
  assert.equal(game.screen, 'riders')
  game.input.command('Escape')
  game.input.command('ArrowRight')
  game.input.command('KeyJ')
  assert.equal(game.screen, 'riders')
  assert.equal(game.seasonPicker, false)
  game.input.command('Escape')
  assert.equal(game.screen, 'title')
  game.input.command('KeyT')
  game.input.command('KeyK')
  assert.equal(game.screen, 'stages')
  game.act('selectStage', 2)
  assert.equal(game.locked, true)
  game.act('direction')
  game.act('confirmStage')
  assert.equal(game.screen, 'stages')
  game.input.command('KeyR')
  assert.equal(game.screen, 'riders')
  assert.equal(game.seasonPicker, false)
  game.input.command('ArrowRight', 'right')
  game.input.command('Escape')
  assert.equal(game.riderIndex, 0)
  assert.equal(game.pickedStage, 2)
  assert.equal(game.screen, 'stages')
  game.act('selectStage', 1)
  game.input.command('PadRB')
  game.input.command('PadRight')
  game.input.command('PadA')
  assert.equal(game.screen, 'stages')
  assert.equal(game.pickedStage, 1)
  assert.equal(new Session().profile.avatar, 1)
  game.act('direction')
  game.input.command('KeyJ')
  assert.equal(game.screen, 'grid')
  assert.equal(game.race.player.avatar, 1)
  assert.equal(game.race.course.stage, 1)
  assert.equal(game.race.course.reverse, false)
})

test('Palmarès shows completed season standings independently of photos, the bonus lap and a new checkpoint', async (t) => {
  const profile = afterSeason()
  const run = profile.seasons.records[0]
  run.completed = new Date(2026, 11, 9, 12).getTime()
  // The player wins every scoring round, then finishes last in the Alley Cat.
  for (const result of run.results.slice(0, circuit.length)) {
    result.order = [0, 1, 2, 3, 4, 5, 6, 7]
    result.times[0] = 83
  }
  enterSeason(profile.seasons, { avatar: 1, category: 0, reverse: false })
  environment(t, profile)
  const game = new Session()
  const before = structuredClone(game.profile.seasons)
  game.profile.motion = false
  game.input.command('KeyL')
  assert.ok(game.album.front)
  assert.deepEqual(game.album.finishes, [
    { place: 1, rider: 'Trackstand', category: 'Cat 4-5', points: '120 pts', date: '09 DEC 2026' },
  ])
  assert.equal(await game.album.flip(1), false)
  assert.ok(game.album.front)
  game.input.command('PadB')
  assert.deepEqual(game.album.finishes, [])
  assert.deepEqual(game.profile.seasons, before)
})

test('Palmarès reverses smoothly on Back and clears the book only after it leaves', (t) => {
  environment(t)
  const game = new Session()
  game.profile.motion = true
  let clears = 0
  const close = game.album.close.bind(game.album)
  game.album.close = () => {
    clears++
    close()
  }
  game.act('album')
  assert.equal(game.screen, 'album')
  assert.equal(game.underlay, 'title')
  assert.equal(game.albumProgress, 0)
  game.update(0.48)
  const halfway = game.albumProgress
  assert.ok(halfway > 0 && halfway < 1)
  game.input.command('Escape')
  game.act('closePhotos')
  assert.equal(game.albumProgress, halfway)
  game.update(0.1)
  assert.ok(game.albumProgress > 0 && game.albumProgress < halfway)
  assert.equal(game.screen, 'album')
  assert.equal(clears, 0)
  game.update(1)
  assert.equal(clears, 1)
  assert.equal(game.screen, 'title')
  assert.equal(game.albumProgress, 0)
  game.input.command('KeyL')
  game.update(1.5)
  assert.equal(game.albumProgress, 1)
  game.input.command('PadB')
  game.update(0.25)
  assert.equal(game.screen, 'album')
  assert.equal(clears, 1)
  game.input.command('Space')
  game.update(1)
  assert.equal(game.screen, 'title')
  assert.equal(clears, 2)
})

test('Closing Palmarès waits for a fresh title exchange without rewinding the song', (t) => {
  environment(t)
  const game = new Session()
  let song = 1.4
  game.titlePosition = () => song
  game.update(song)
  game.act('album')
  game.update(2)
  game.act('closePhotos')
  song = 4.15
  game.update(0.75)
  game.update(0.01)
  assert.equal(game.screen, 'title')
  assert.equal(game.titleTime, song)
  assert.equal(game.banter, undefined)
  song = 13.01
  game.update(8.86)
  assert.equal(game.banter?.line[0], 1)
})

test('The results sheet keeps photo selection inline. The full album opens from the title', (t) => {
  environment(t)
  const game = new Session()
  game.profile.motion = true
  game.act('next')
  finish(game)
  game.update(1.5)
  const result = game.result
  for (const key of ['Space', 'KeyL', 'KeyV']) {
    game.input.command(key)
    assert.equal(game.screen, 'podium')
  }
  game.act('album')
  assert.equal(game.screen, 'podium')
  assert.equal(game.result, result)
  game.input.command('KeyK')
  chooseNextStage(game)
  game.input.command('Escape')
  assert.equal(game.screen, 'title')
  game.profile.motion = false
  game.act('album')
  assert.equal(game.albumProgress, 1)
  game.act('closePhotos')
  assert.equal(game.screen, 'title')
  assert.equal(game.albumProgress, 0)
})

test('The stage picker distinguishes the scheduled bonus and saves a manual change of direction', (t) => {
  const profile = afterSeason()
  profile.unlocked = stages.length
  profile.reverse = true
  profile.next = { stage: cupSize, reverse: true }
  environment(t, profile)
  const game = new Session()
  game.act('riders')
  game.act('stages')
  assert.equal(game.pickedMode, 'Bonus race')
  assert.ok(game.reversed)
  game.act('selectStage', 0)
  assert.equal(game.pickedMode, 'Cup stage')
  game.act('selectStage', 1)
  assert.equal(game.pickedMode, 'Single race')
  game.act('selectStage', cupSize)
  game.act('direction')
  game.act('confirmStage')
  assert.equal(game.single, undefined)
  assert.deepEqual(new Session().profile.next, { stage: cupSize, reverse: false })
  finish(game)
  assert.equal(game.profile.round, 0)
  assert.equal(game.race.course.event.name, 'Hoogerheide')
  assert.deepEqual(game.profile.next, { stage: 7, reverse: false })
  const reload = new Session()
  reload.act('next')
  assert.equal(reload.screen, 'grid')

  assert.ok(reload.race.course.vegas)
  finish(reload)
  assert.deepEqual(reload.profile.next, { stage: alleyStage, reverse: false })
  reload.act('stages')
  chooseNextStage(reload)
  reload.act('next')
  assert.ok(reload.race.course.alley)
  finish(reload)
  assert.deepEqual(reload.profile.next, { stage: 0, reverse: true })
})

test('Help, a background finish and tuning runs leave the next race under player control', (t) => {
  const window = environment(t)
  const game = new Session()
  game.act('next')
  finish(game)
  game.act('help')
  game.act('back')
  game.update(9)
  assert.equal(game.screen, 'podium')
  assert.equal(game.countdown, undefined)
  game.act('next')
  chooseNextStage(game)
  game.act('next')
  game.update(1)
  game.race.phase = 'coast'
  window.dispatchEvent(new Event('blur'))
  game.race.phase = 'running'
  finish(game)
  assert.equal(game.countdown, undefined)
  const next = structuredClone(game.profile.next)
  game.act('stages')
  chooseNextStage(game)
  game.act('practice')
  finish(game)
  assert.ok(game.unranked)
  assert.equal(game.countdown, undefined)
  assert.deepEqual(game.profile.next, next)
  assert.equal(game.profile.races, 2)
})

test('A cash shortfall buzzes once and flashes only the attempted shop item', (t) => {
  environment(t)
  const game = new Session()
  game.act('shop')
  const sounds: string[] = []
  game.onMenu = (name) => sounds.push(name)
  game.profile.cash = 0
  game.input.command('KeyK')
  assert.deepEqual(sounds, ['shortfall'])
  assert.equal(game.notice, '')
  assert.equal(game.profile.levels[0], 0)
  game.input.command('ArrowDown')
  game.update(0.06)
  assert.equal(game.selection, 1)
  assert.equal(game.shortfall?.slot, 0)
  game.update(0.15)
  assert.ok(!game.shortfall)
  game.act('buy', 2)
  assert.equal(sounds.at(-1), 'shortfall')
  assert.equal(game.profile.cash, 0)
  game.profile.cash = 400
  game.input.command('KeyJ')
  assert.equal(sounds.at(-1), 'spend')
  assert.ok(!game.shortfall)
  assert.equal(game.profile.levels[2], 1)
  assert.equal(game.notice, '')
  game.profile.levels[2] = 5
  game.act('buy', 2)
  assert.equal(sounds.at(-1), 'deny')
  assert.equal(game.notice, 'Maxed out')
  game.act('buy', 1)
  assert.equal(game.profile.levels[1], 1)
  assert.equal(game.notice, '')
})

for (const code of ['KeyJ', 'KeyK']) {
  test(code + ' starts cleanly, buys once per press, and can confirm Next race', (t) => {
    const window = environment(t)
    const game = new Session()
    const press = (repeat = false) => window.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat }))
    const release = () => window.dispatchEvent(Object.assign(new Event('keyup'), { code }))
    game.act('riders')
    press()
    assert.equal(game.screen, 'stages')
    release()
    press()
    assert.equal(game.screen, 'grid')
    for (let i = 0; i < 65; i++) game.update(1 / 60)
    assert.equal(game.screen, 'race')
    press(true)
    release()
    game.update(1 / 60)
    assert.equal(game.race.launch, undefined)
    assert.ok(!game.race.player.carry && !game.race.player.queuedHop)
    finish(game)
    game.act('stages')
    chooseNextStage(game)
    game.profile.cash = 600
    game.input.command('ArrowDown')
    for (const key of ['Space', 'KeyC']) game.input.command(key)
    assert.equal(game.profile.cash, 600)
    press()
    press(true)
    release()
    assert.deepEqual(game.profile.levels, [0, 1, 0, 0])
    assert.equal(game.profile.cash, 495)
    game.input.command('ArrowUp')
    game.input.command('ArrowUp')
    press()
    assert.equal(game.screen, 'grid')
    release()
    assert.equal(game.race.levels[1], 1)
  })
}

test('Reset All defaults to Cancel, waits for Palmarès, and resets only the career across reloads', async (t) => {
  const profile = freshProfile()
  profile.avatar = 3
  profile.levels = [5, 2, 1, 5]
  profile.cash = 225
  profile.cans = 2
  profile.races = 13
  profile.wins = 3
  profile.cups = 1
  profile.scores[0] = 45
  profile.round = 3
  profile.next = { stage: 3, reverse: true }
  profile.unlocked = stages.length
  profile.cleared.fill(true)
  profile.reverse = true
  profile.records[7] = { lap: 21, race: 65 }
  profile.shortBeachRecords[1] = { lap: 18, race: 57 }
  profile.bestLap = 18
  profile.bestRace = 57
  profile.shopDue = true
  const settings = {
    bindings: { ...profile.bindings, carry: 'KeyB' },
    music: false,
    sfx: false,
    muted: true,
    haptics: false,
  }
  Object.assign(profile, settings)
  environment(t, profile)
  const game = new Session()
  const clearing = Promise.withResolvers<boolean>()
  const clear = t.mock.method(game.album, 'clear', () => clearing.promise)
  const send = (key: string) => game.input.command(key, fixed[key])
  const before = structuredClone(game.profile)
  game.act('confirmReset')
  game.act('help')
  game.act('confirmReset')
  send('ArrowUp')
  send('KeyJ')
  assert.equal(game.resetChoice, 'cancelReset')
  send('KeyK')
  assert.equal(game.resetChoice, undefined)
  send('Enter')
  send('ArrowRight')
  send('Escape')
  assert.equal(game.screen, 'controls')
  assert.deepEqual(game.profile, before)
  assert.equal(clear.mock.callCount(), 0)
  send('KeyJ')
  send('ArrowRight')
  assert.equal(game.resetChoice, 'confirmReset')
  send('KeyK')
  send('Escape')
  send('ArrowLeft')
  game.act('confirmReset')
  game.act('next')
  assert.equal(clear.mock.callCount(), 1)
  assert.equal(game.screen, 'controls')
  assert.equal(game.resetChoice, 'resetting')
  clearing.resolve(true)
  await clearing.promise
  assert.equal(game.screen, 'title')
  assert.equal(game.resetChoice, undefined)
  assert.deepEqual(game.profile, { ...freshProfile(), ...settings })
  assert.deepEqual(new Session().profile, game.profile)
  assert.equal(game.input.bindings.carry, 'KeyB')
  assert.equal(game.riderIndex, game.profile.avatar)
  game.act('next')
  assert.equal(game.screen, 'grid')
  assert.equal(game.race.difficulty, 0)
  assert.deepEqual(game.race.levels, [0, 0, 0, 0])
  assert.equal(game.race.player.cans, 1)
  finish(game)
  game.act('stages')
  chooseNextStage(game)
  game.act('next')
  assert.equal(game.race.difficulty, 0.28)
  assert.equal(game.profile.unlocked, 3)
})

test('Reset from a paused single race discards the old route even without upgrades', async (t) => {
  const profile = afterSeason()
  profile.unlocked = stages.length
  profile.races = 9
  environment(t, profile)
  const game = new Session()
  game.act('riders')
  game.act('stages')
  game.act('selectStage', stages.length - 1)
  game.act('direction')
  game.act('confirmStage')
  game.update(0.8)
  assert.ok(game.race.difficulty > 0 && game.race.course.reverse)
  const previous = game.race
  game.act('pause')
  game.act('help')
  game.act('resetAll')
  game.input.command('PadB')
  game.act('back')
  game.act('resume')
  assert.equal(game.race, previous)
  game.act('help')
  game.act('resetAll')
  game.input.command('PadRight')
  game.input.command('PadA')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(game.screen, 'title')
  assert.notEqual(game.race, previous)
  assert.equal(game.result, undefined)
  assert.equal(game.stageIndex, 0)
  assert.equal(game.reverse, false)
  assert.equal(game.scoring, true)
  assert.deepEqual(game.profile, freshProfile())
  game.act('riders')
  game.act('stages')
  assert.equal(game.pickedStage, 0)
  game.act('selectStage', 2)
  assert.equal(game.locked, true)
  game.act('selectStage', -1)
  assert.equal(game.pickedMode, 'Training')
})

test('Training comes first on the stage sheet, uses the chosen rider and never advances a Cup', (t) => {
  environment(t)
  const g = new Session()
  g.input.command('KeyT')
  assert.equal(g.screen, 'riders')
  g.input.command('PadB')
  assert.equal(g.screen, 'title')
  g.input.command('Tab')

  g.input.command('ArrowRight', 'right')
  g.input.command('KeyK')
  assert.equal(g.screen, 'stages')
  g.input.command('ArrowLeft', 'left')
  assert.equal(g.pickedMode, 'Training')
  g.input.command('KeyJ')
  assert.ok(g.race.training && g.race.player.avatar === 1)
  assert.equal(g.profile.unlocked, 2)
  assert.equal(g.profile.races, 0)
})

test('A first podium in either mode unlocks one course and Just Race! leaves the saved season intact', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  const game = new Session()
  game.profile.motion = false
  game.act('play')
  game.act('startSeason')
  finish(game, 2)
  assert.equal(game.result?.unlockedStage, 2)
  assert.equal(new Session().profile.unlocked, 3)
  game.act('shop')
  game.act('buy', 0)
  const saved = structuredClone(game.profile.seasons)
  game.act('title')
  game.act('play')
  assert.equal(game.screen, 'replace')
  game.input.command('Escape')
  assert.equal(game.screen, 'title')
  game.act('play')
  game.act('replaceSeason')
  game.act('pick', 1)
  game.input.command('Escape')
  assert.deepEqual(new Session().profile.seasons, saved)
  game.input.command('ArrowLeft')
  game.input.command('KeyK')
  assert.equal(game.screen, 'riders')
  game.input.command('KeyK')
  assert.equal(game.screen, 'stages')
  game.act('confirmStage')
  finish(game)
  assert.equal(game.result?.unlockedStage, undefined)
  assert.equal(game.profile.unlocked, 3)
  game.act('stages')
  game.act('selectStage', 1)
  game.act('confirmStage')
  game.act('next')
  finish(game, 1)
  assert.equal(game.result?.unlockedStage, 3)
  const again = new Session()
  assert.equal(again.profile.unlocked, 4)
  assert.deepEqual(again.profile.seasons, saved)
  again.act('play')
  again.input.command('KeyJ')
  assert.equal(again.screen, 'shop')
  assert.deepEqual(again.bike, saved.active?.bike)
  again.act('next')
  finish(again)
  assert.equal(again.result?.unlockedStage, undefined)
  assert.equal(again.profile.unlocked, 4)
})

test('A podium in a saved season earns credit even when that course is still locked in Just Race!', (t) => {
  const p = afterSeason()
  p.seasons.records[0].results[7].order = [0, 1, 2, 3, 4, 5, 6, 7]
  environment(t, p)
  const game = new Session()
  assert.equal(game.profile.unlocked, 3)
  assert.equal(game.profile.cleared[7], true)
  game.act('toggleMute')
  assert.equal(new Session().profile.unlocked, 3)
})

test('The first podium on each venue opens one new course. Repeats and fourth place never unlock', (t) => {
  environment(t, afterSeason())
  const g = new Session()
  g.act('riders')
  const enter = (i: number, reverse = false) => {
    g.act('stages')
    assert.equal(g.screen, 'stages')
    g.act('selectStage', i)
    if (g.reversed !== reverse) g.act('direction')
    g.act('confirmStage')
    if (g.screen === 'shop') g.act('next')
    assert.equal(g.screen, 'grid')
    assert.equal(g.race.course.stage, i)
  }
  assert.equal(g.profile.unlocked, 2)
  enter(1)
  finish(g, 3)
  assert.equal(g.profile.unlocked, 2)
  enter(1, true)
  finish(g, 2)
  assert.equal(g.result?.unlockedStage, 2)
  assert.equal(new Session().profile.unlocked, 3)
  enter(1)
  finish(g)
  assert.equal(g.result?.unlockedStage, undefined)
  assert.equal(g.profile.unlocked, 3)
  enter(0)
  finish(g, 1)
  assert.equal(g.profile.unlocked, 4)
  assert.equal(new Session().profile.cleared.filter(Boolean).length, 2)
})

test('Missing both opening podiums holds the Cup while the map offers an eligible replay', (t) => {
  environment(t)
  let g = new Session()
  for (let i = 0; i < 2; i++) {
    g.act('next')
    finish(g, 6)
    g.act('stages')
    chooseNextStage(g)
  }
  const scores = [...g.profile.scores]
  g = new Session()
  assert.equal(g.scheduled, 2)
  assert.equal(g.stageIndex, 1)
  assert.ok(!g.scoring)
  g.act('next')
  assert.equal(g.race.course.stage, 1)
  finish(g, 1)
  assert.deepEqual(g.profile.scores, scores)
  assert.equal(g.profile.round, 2)
  g.act('stages')
  chooseNextStage(g)
  g.act('next')
  assert.equal(g.race.course.stage, 2)
  assert.ok(g.scoring)
})

test('A link to the current Cup course remains a single. A locked link cannot start a race', (t) => {
  const p = afterSeason()
  p.next = { stage: 0, reverse: false }
  environment(t, p)
  const game = new Session()
  game.linkedStage = stages.length - 1
  game.act('riders')
  game.act('stages')
  assert.equal(game.pickedMode, 'Locked')
  for (const k of ['KeyJ', 'KeyK', 'Enter', 'PadA']) game.input.command(k)
  assert.equal(game.screen, 'stages')
  assert.ok(!game.reversed)
  assert.deepEqual(game.profile, p)
  game.act('back')
  game.act('title')
  game.linkedStage = 0
  game.act('riders')
  game.act('stages')
  assert.equal(game.pickedMode, 'Single race')
  game.act('direction')
  game.act('confirmStage')
  assert.ok(game.race.course.reverse && !game.scoring)
  finish(game, 2)
  assert.equal(game.profile.unlocked, 3)
  assert.equal(game.profile.round, 0)
  const reload = new Session()
  assert.equal(reload.scoring, true)
  assert.equal(reload.reverse, false)
  assert.deepEqual(reload.profile.next, p.next)
})

test('Clearing every standalone course keeps the circuit forward until a season is complete', (t) => {
  environment(t)
  let game = new Session()
  assert.deepEqual(stageOrder, [0, 1, 2, 3, 4, 5, 6, 7, 8])
  for (const [i, stage] of stageOrder.entries()) {
    assert.equal(game.stageIndex, stage)
    game.act('next')
    finish(game, 2)
    assert.equal(game.profile.unlocked, Math.min(stageOrder.length, 3 + i))
    assert.equal(game.result?.unlockedStage, stageOrder[i + 2])
    game = new Session()
    assert.equal(game.profile.shopDue, false)
  }
  assert.equal(game.stageIndex, 0)
  assert.equal(game.reverse, false)
  assert.equal(game.reverseUnlocked, false)
  assert.ok(game.profile.cleared.every(Boolean))
  game.act('next')
  finish(game)
  assert.equal(game.result?.unlockedStage, undefined)
})

test('Fresh title has one Start action, then Back exposes both modes without skipping Mika', (t) => {
  environment(t)
  const game = new Session()
  assert.deepEqual(game.titleActions, ['play'])
  assert.equal(game.titleLabel('play'), 'Start')
  game.input.command('ArrowRight')
  assert.equal(game.cursor, 0)
  game.input.command('KeyJ')
  game.input.command('Escape')
  assert.deepEqual(game.titleActions, ['play', 'stages'])
  assert.equal(game.titleLabel('play'), 'Start season')
  assert.ok(game.firstPlay)
})

test('Native review waits for a top three finish and never repeats across modes or reloads', (t) => {
  environment(t, { ...freshProfile(), trainingSeen: true })
  let count = 0
  const run = (rank: number, season: boolean) => {
    const game = new Session()
    game.review = firstPodiumReview({
      present() {
        count++
      },
    })
    game.profile.motion = false
    if (season) {
      game.act('play')
      game.act('startSeason')
    } else {
      game.act('riders')
      game.act('stages')
      game.act('selectStage', 0)
      game.act('confirmStage')
    }
    finish(game, rank)
    game.update(1)
    return game
  }
  const fourth = run(3, false)
  fourth.update(1)
  assert.equal(count, 0)
  const third = run(2, true)
  assert.equal(count, 0)
  third.update(0.3)
  assert.equal(count, 1)
  third.update(9)
  assert.equal(third.screen, 'podium')
  const first = run(0, false)
  first.update(1)
  assert.equal(count, 1)
  assert.ok(first.countdown)
})

test('Leaving a podium during Play preparation cancels presentation without spending the request', async (t) => {
  environment(t)
  let here = true
  let requests = 0
  const review = firstPodiumReview({
    prepare: async () => {},
    present() {
      requests++
    },
  })
  const ask = () =>
    review(
      () => here,
      () => {},
    )
  const pending = ask()
  here = false
  await pending
  assert.equal(requests, 0)
  here = true
  await Promise.all([ask(), ask()])
  assert.equal(requests, 1)
})
