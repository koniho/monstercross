import { strict as assert } from 'node:assert'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { journalLines } from '../src/game/journal.ts'
import { cupSize } from '../src/game/profile.ts'
import { afterSeason } from './finished-season.ts'

await mkdir('playtest', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5298, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
let browser
const errors = []
const url = server.resolvedUrls.local[0]
async function visit(touch = false, blocked = false) {
  const page = await browser.newPage(
    touch
      ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 720 } },
  )
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Race photo unavailable')) errors.push(m.text())
  })
  if (blocked)
    await page.addInitScript(() =>
      Object.defineProperty(window, 'indexedDB', {
        get() {
          throw new DOMException('Disabled', 'SecurityError')
        },
      }),
    )
  await page.goto(url)
  await screen(page, 'title')
  await page.evaluate(() => {
    game.profile.unlocked = 8
  })
  return page
}
// Use a separate book for the contact sheets so none of these picks
// affect the Palmarès or the race shots checked below.
async function seasonPrints(page) {
  const result = await page.evaluate(async () => {
    const { Album } = await import('/src/game/album.ts')
    const { Film } = await import('/src/game/photos.ts')
    const album = new Album('season-prints-test')
    const films = Array.from({ length: 8 }, () => new Film())
    const ids = films.map((film) => film.id)
    const image = document.createElement('canvas')
    image.width = image.height = 16
    for (const [slot, film] of films.entries()) {
      // The first frame develops asynchronously after the finish.
      film.developing = Promise.resolve().then(() =>
        film.develop({
          image,
          seed: slot,
          date: film.date,
          score: slot + 1,
          location: 'Finish',
          course: 'Course ' + slot,
          lap: 1,
          reverse: false,
        }),
      )
      album.retain(slot, film)
    }
    const seeds = async (rolls = ids) => (await album.seasonPrints(rolls)).map((p) => [p.seed, p.kept])
    const unpicked = await seeds()
    // Change a pick at the last second, just before the shop closes.
    await album.keep(films[2], films[2].current, 2)
    void album.keep(films[2], { ...films[2].current, seed: 28 }, 2)
    const changed = await seeds()
    const otherSeason = await seeds(ids.map((id) => id + '-different'))
    for (const film of films) if (film !== films[2]) void album.keep(film, film.current, 3)
    const all = await seeds()
    await album.clearSeason()
    const permanent = await seeds()
    await album.clear()
    return { unpicked, changed, otherSeason, all, permanent, reset: await seeds() }
  })
  assert.deepEqual(result.unpicked, [
    [7, false],
    [0, false],
    [6, false],
    [1, false],
  ])
  assert.deepEqual(result.changed, [
    [28, true],
    [0, false],
    [7, false],
    [1, false],
  ])
  assert.deepEqual(result.otherSeason, [])
  assert.deepEqual(
    result.all,
    [0, 1, 28, 3, 4, 5, 6, 7].map((id) => [id, true]),
  )
  assert.deepEqual(result.permanent, result.all)
  assert.deepEqual(result.reset, [])
}

async function screen(page, name) {
  try {
    await page.waitForFunction((name) => window.game?.screen === name, name, { timeout: 6000 })
  } catch (error) {
    const state = await page.evaluate(() => window.game?.screen)
    console.error('Expected', name, 'got', state, errors)
    throw error
  }
}

// Skip only the ride between sites. Race physics and the game loop make the
// actual shutter decision and WebGL photographs each player's current pose.
async function run(page, index, reverse = false, place = 1) {
  if (reverse) await page.evaluate((book) => (game.profile.seasons = book), afterSeason().seasons)
  await page.evaluate(
    ([index, reverse]) => {
      if (index === undefined) {
        game.single = undefined
        game.profile.next = undefined
      } else {
        game.single = index
        game.singleReverse = reverse
      }
      game.act('next')
      game.update(0.8)
      game.race.phase = 'running'
      game.race.time = 4
      window.shutters = 0
      window.flashes = 0
      window.startSound ??= mixer.menu.bind(mixer)
      mixer.menu = (name) => {
        if (name === 'shutter') {
          window.shutters++
          if (stage.effects.flash?.strength > 0) window.flashes++
        }
        window.startSound(name)
      }
    },
    [index, reverse],
  )
  await screen(page, 'race')
  assert.equal(await page.evaluate(() => game.film.prints.length), 0)
  for (let i = 0; i < 3; i++) {
    await page.evaluate((i) => {
      const { player, course, photographer, riders } = game.race,
        lap = i
      if (i) {
        for (const r of riders) Object.assign(r, { position: photographer.gate + 76, speed: 0 })
        for (let tick = 0; tick < 4600 && photographer.phase !== 'aim'; tick++) photographer.update(game.race)
        if (photographer.phase !== 'aim') throw Error('No return to the stand')
        game.race.time += 25
      }
      const spot = photographer.site
      const air = spot.name === 'Ring of fire' || spot.name === 'Double planks' || spot.name === 'Ski Jump'
      Object.assign(player, {
        lap,
        position: lap * course.length + spot.mark + [0, -1, 1][lap] * spot.spread + 0.05,
        side: (lap - 1) * 1.2,
        launched: true,
        crash: 0,
        yaw: 0,
        passedBoard: 0,
        boardHit: false,
        jump: air ? 1.3 : 0,
        jumpVelocity: 0,
        speed: 14,
        steer: 0,
        spin: i,
      })
    }, i)
    await page.waitForFunction((n) => game.film.prints.length === n, i + 1, { timeout: 4500 })
  }
  const roll = await page.evaluate(() => ({
    clicks: window.shutters,
    flashes: window.flashes,
    motion: game.profile.motion,
    frames: game.film.prints.map((p) => ({
      name: p.location,
      course: p.course,
      lap: p.lap,
      reverse: p.reverse,
      width: p.image.width,
      // Reject an empty render target.
      colors: new Set(new Uint32Array(p.image.getContext('2d').getImageData(323, 323, 160, 160).data.buffer)).size,
    })),
  }))
  assert.equal(roll.clicks, 3)
  assert.equal(roll.flashes, roll.motion ? 3 : 0)
  assert.equal(new Set(roll.frames.map((p) => p.name)).size, 2)
  assert.equal(new Set(roll.frames.map((p) => p.name + p.lap)).size, 3)
  assert.ok(roll.frames.every((p) => p.reverse === reverse && p.width === 816 && p.colors > 75))
  await page.evaluate((place) => {
    const r = game.race
    r.holeshot = 1
    const order = r.riders.map((a) => a.id).filter((id) => id !== 0)
    order.splice(place - 1, 0, 0)
    r.results.push(...order)
    r.riders.forEach((a) => {
      const rank = order.indexOf(a.id)
      a.finish = 91 + rank
      a.splits = [30, 30, 31 + rank]
    })
    r.phase = 'done'
  }, place)
  await screen(page, 'podium')
  await page.waitForFunction(() => hud.hits.some((hit) => hit.action === 'stages'))
  await page.waitForFunction(() => stage.showcase.stand.children.length === 3 && stage.showcase.pendant.visible)
  assert.ok(await page.evaluate(() => !hud.hits.some((hit) => hit.action === 'next')))
  // The schedule can already point at the next course when the results
  // arrive. Check the live scene against the course that was photographed.
  const award = await page.evaluate(() => {
    const { stand, batch, pendant, scene } = stage.showcase
    return {
      course: game.race.course.stage,
      venue: stand.stage,
      pendant: pendant.stage,
      necklaces: scene.children.filter((child) => child.isSprite && child.visible).length,
      collarX: pendant.position.x,
      places: stand.children.length,
      solidSteps: stand.children.every(
        (mesh) =>
          mesh.isMesh &&
          mesh.material.isMeshLambertMaterial &&
          mesh.material.vertexColors &&
          !mesh.material.map &&
          !mesh.geometry.attributes.uv,
      ),
      riders: batch.instances('face')?.count,
      wheels: batch.instances('tire')?.count ?? 0,
    }
  })
  assert.equal(award.venue, award.course)
  assert.equal(award.pendant, award.course)
  assert.equal(award.necklaces, 1)
  assert.ok(award.solidSteps)
  assert.ok(Math.abs(award.collarX) < 0.1)
  assert.deepEqual([award.places, award.riders, award.wheels], [3, 3, 0])
  return roll.frames[0].course
}
async function tap(page, action, delta, vertical = false) {
  // Let the canvas replace the old hit boxes after a navigation.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  await page.waitForFunction((action) => hud.hits.some((h) => h.action === action), action, { timeout: 3500 })
  const { x, y } = await page.evaluate((action) => {
    const hit = hud.hits.find((h) => h.action === action)
    return { x: (hit.x + hit.w / 2) * hud.unit, y: (hit.y + hit.h / 2) * hud.unit }
  }, action)
  if (!delta) return page.touchscreen.tap(x, y)
  const cdp = await page.context().newCDPSession(page)
  for (const [type, offset] of [
    ['touchStart', 0],
    ['touchMove', delta],
    ['touchEnd', 0],
  ]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [vertical ? { x, y: y + offset } : { x: x + offset, y }],
    })
  }
  await cdp.detach()
}
async function journal(page, place) {
  const [finish, note, announcement, location] = await page.evaluate(() => [
    game.album.current.place,
    game.album.note,
    document.getElementById('status').textContent,
    game.album.current.location,
  ])
  assert.equal(finish, place)
  assert.ok(journalLines[place - 1].includes(note))
  assert.ok(announcement.includes(note) && !announcement.includes(location))
  return note
}
async function opening(page, count) {
  await screen(page, 'album')
  await page.waitForFunction(
    (n) =>
      game.albumProgress === 1 &&
      !game.albumClosing &&
      game.album.count === n &&
      !game.album.loading &&
      game.album.front &&
      !game.album.current &&
      !game.album.note &&
      hud.hits.some((h) => h.action === (n ? 'flip' : 'closePhotos')) &&
      !hud.hits.some((h) => h.action === 'download'),
    count,
    { timeout: 5000 },
  )
  assert.ok(await page.evaluate(() => document.getElementById('status').textContent.includes('Season finishes')))
}
async function waitForPrint(page, count) {
  await opening(page, count)
  if (await page.evaluate(() => game.input.usingTouch)) await tap(page, 'flip')
  else await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => game.album.index === 0 && !game.album.loading && game.album.current !== undefined)
}
async function seedFinishes(page) {
  await page.evaluate((record) => {
    game.profile.seasons.records = Array.from({ length: 6 }, (_, i) => ({
      ...record,
      avatar: i ? 1 : 3,
      completed: new Date(2026, 11, i + 1, 12).getTime(),
    }))
  }, afterSeason().seasons.records[0])
}
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-gpu', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  })
  const page = await visit()
  await seasonPrints(page)
  const press = (k) => page.keyboard.press(k)
  await press('l')
  await opening(page, 0)
  assert.equal(await page.evaluate(() => game.album.finishes.length), 0)
  await press('Escape')
  await screen(page, 'title')
  const first = await run(page, 0)
  const index = await page.evaluate(() => game.film.selected)
  assert.ok(await page.evaluate(() => game.countdown > 0))
  await press('ArrowLeft')
  assert.equal(await page.evaluate(() => game.film.selected), (index + 2) % 3)
  // Sample the two full-size sheets during an actual keyboard turn.
  // The old print must be on top on the way out and underneath on the way back.
  const frames = await page.evaluate(() => {
    const c = hud.c
    const draw = c.drawImage
    const now = game.clock
    const slides = []
    let layers
    c.drawImage = function (image, ...args) {
      if (image.width === 920 && image.height === 1078) {
        const m = this.getTransform()
        const center = m.transformPoint({ x: image.width / 2, y: image.height / 2 })
        layers.push(center.x / (Math.hypot(m.a, m.b) * image.width))
      }
      return draw.call(this, image, ...args)
    }
    try {
      for (const age of [0.1, 0.2, 0.32, 0.5]) {
        game.clock = game.photoSlide.at + age
        layers = []
        hud.draw()
        slides.push(layers)
      }
      return slides
    } finally {
      game.clock = now
      delete c.drawImage
    }
  })
  const [leaving, clear, returning, settled] = frames
  assert.ok(leaving[1] > leaving[0] + 0.4)
  assert.ok(Math.abs(clear[1] - clear[0]) > 1.1)
  assert.ok(returning[0] > returning[1] + 0.4)
  assert.equal(settled.length, 1)
  await page.evaluate(() => game.update(9))
  assert.ok(await page.evaluate(() => !game.countdown && game.screen === 'podium'))
  assert.deepEqual(
    await page.evaluate(() => hud.hits.filter((h) => ['flip', 'album', 'photos'].includes(h.action))),
    [],
  )
  await page.waitForFunction(
    () => mixer.results.playing && mixer.results.volume.gain.value > 0.12 && !mixer.score.playing,
    undefined,
    { timeout: 5000 },
  )
  const song = await page.evaluateHandle(() => mixer.results.source)
  assert.ok(await page.evaluate((song) => song.loop && Math.abs(song.loopEnd - 84.15) < 0.02, song))
  await page.evaluate(() => game.act('music'))
  await page.waitForFunction(() => mixer.music.gain.value < 0.01)
  await page.evaluate(() => game.act('music'))
  await page.waitForFunction(() => mixer.music.gain.value > 0.99)
  assert.ok(await page.evaluate((song) => mixer.results.source === song, song))
  await page.screenshot({ path: 'playtest/results-desktop.jpg', quality: 94 })
  for (const key of ['l', 'v', 'Space']) {
    await press(key)
    assert.equal(await page.evaluate(() => game.screen), 'podium')
  }
  await press('j')
  await page.waitForFunction(() => game.film.saved === game.film.current)
  await press('ArrowRight')
  assert.ok(await page.evaluate(() => game.film.saved !== game.film.current))
  await press('j')
  await page.waitForFunction(() => game.film.saved === game.film.current)
  const picked = await page.evaluate(() => {
    const { location, lap, date } = game.film.current
    return { location, lap, date }
  })
  const at = await page.evaluate(() => mixer.results.elapsed)
  await press('k')
  await screen(page, 'stages')
  await page.waitForFunction((at) => mixer.results.elapsed > at + 0.15, at, { timeout: 2500 })
  const sameMusic = async () =>
    assert.ok(
      await page.evaluate(
        (song) =>
          mixer.results.source === song &&
          mixer.results.volume.gain.value > 0.2 &&
          !mixer.theme.playing &&
          !mixer.score.playing,
        song,
      ),
    )
  await sameMusic()
  await press('k')
  await screen(page, 'shop')
  await sameMusic()
  await press('h')
  await screen(page, 'controls')
  await sameMusic()
  await press('h')
  await screen(page, 'shop')
  await sameMusic()
  await press('t')
  await screen(page, 'shop')
  assert.ok(await page.evaluate(() => !hud.hits.some((h) => h.action === 'stages')))
  await sameMusic()
  await press('Escape')
  await screen(page, 'title')
  await page.waitForFunction(() => !mixer.results.playing && mixer.theme.playing)
  await song.dispose()
  await seedFinishes(page)
  await press('l')
  await opening(page, 1)
  assert.deepEqual(await page.evaluate(() => game.album.finishes.map((f) => f.date)), [
    '06 DEC 2026',
    '05 DEC 2026',
    '04 DEC 2026',
    '03 DEC 2026',
    '02 DEC 2026',
  ])
  await press('ArrowDown')
  assert.deepEqual(await page.evaluate(() => game.album.finishes), [
    { place: 8, rider: 'Bonk', category: 'Cat 4-5', date: '01 DEC 2026', points: '8 pts' },
  ])
  await press('ArrowUp')
  assert.equal(await page.evaluate(() => game.album.finishPage), 0)
  await press('Enter')
  await page.waitForFunction(() => game.album.current)
  const note = await journal(page, 1)
  await press('ArrowLeft')
  await opening(page, 1)
  await press('k')
  await page.waitForFunction(() => game.album.current)
  assert.equal(await journal(page, 1), note)
  assert.deepEqual(
    await page.evaluate(() => {
      const { location, lap, date } = game.album.current
      return { location, lap, date }
    }),
    picked,
  )
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 3500 }), press('Enter')])
  const png = await readFile(await download.path())
  assert.ok(download.suggestedFilename().endsWith('.png'))
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [920, 1078])
  await press('Escape')
  await screen(page, 'title')
  // A second finish keeps the replacement photo and the new pick.
  const second = await run(page, 6, true, 8)
  await press('j')
  await page.waitForFunction(() => game.film.saved === game.film.current)
  await page.reload()
  await screen(page, 'title')
  await page.waitForFunction(() => game.album.cover)
  await page.mouse.click(103, 43)
  await waitForPrint(page, 2)
  // The thumbnail decodes asynchronously. Wait for the next rendered
  // page as well, when the taped preview has a clickable area.
  await page.waitForFunction(() => game.album.preview(1) && hud.hits.some((h) => h.action === 'flip' && h.w > 160))
  assert.equal(await page.evaluate(() => game.album.preview(1).course), first)
  assert.equal(await page.evaluate(() => game.album.current.course), second)
  assert.ok(await page.evaluate(() => game.album.current.reverse))
  const last = await journal(page, 8)
  // Click the taped-in preview on the left page.
  const point = await page.evaluate(() => {
    const h = hud.hits.find((h) => h.action === 'flip' && h.w > 160)
    return [(h.x + h.w / 2) * hud.unit, (h.y + h.h / 2) * hud.unit]
  })
  await page.mouse.click(...point)
  await page.waitForFunction((name) => game.album.current?.course === name, first)
  assert.equal(await page.evaluate(() => game.album.current.location), picked.location)
  await journal(page, 1)
  await press('ArrowRight')
  await opening(page, 2)
  await press('ArrowRight')
  await page.waitForFunction((name) => game.album.current?.course === name, second)
  assert.equal(await journal(page, 8), last)
  await press('Escape')
  await screen(page, 'title')
  await press('l')
  await waitForPrint(page, 2)
  assert.notEqual(await journal(page, 8), last)
  await press('Escape')
  await screen(page, 'title')
  // Exercise real IndexedDB isolation. A reset in a test profile must
  // leave the player's film intact, including after a cold start.
  if (await page.evaluate(() => game.devBuild)) {
    const switchSave = async (direction) => {
      for (const key of ['h', 'ArrowUp', 'j', direction, direction, 'j']) await press(key)
      await screen(page, 'title')
    }
    await switchSave('ArrowRight')
    assert.equal(await page.evaluate(() => game.access), 'unlocked')
    await press('l')
    await screen(page, 'album')
    await page.waitForFunction(() => !game.album.loading)
    assert.equal(await page.evaluate(() => game.album.count), 0)
    await press('Escape')
    await screen(page, 'title')
    for (const key of ['h', 'ArrowUp', 'ArrowUp', 'j', 'ArrowRight', 'k']) await press(key)
    await screen(page, 'title')
    assert.equal(await page.evaluate(() => game.notice), 'Progress reset')
    await page.reload()
    await screen(page, 'title')
    assert.equal(await page.evaluate(() => game.access), 'unlocked')
    await switchSave('ArrowLeft')
    assert.equal(await page.evaluate(() => game.access), 'saved')
    await press('l')
    await waitForPrint(page, 2)
    assert.equal(await page.evaluate(() => game.album.current.course), second)
    await press('Escape')
    await screen(page, 'title')
  }
  // Emulate a print saved before finishes were recorded in IndexedDB.
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const db = indexedDB.open('monstercross-photos')
        db.onerror = () => reject(db.error)
        db.onsuccess = () => {
          const tx = db.result.transaction('prints', 'readwrite')
          const scan = tx.objectStore('prints').openCursor(null, 'prev')
          scan.onsuccess = () => {
            const print = scan.result.value
            delete print.place
            scan.result.update(print)
          }
          tx.oncomplete = () => {
            db.result.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
  )
  await press('l')
  await waitForPrint(page, 2)
  assert.equal(await page.evaluate(() => game.album.current.place), undefined)
  assert.ok(journalLines.flat().includes(await page.evaluate(() => game.album.note)))
  await press('Escape')
  await screen(page, 'title')
  console.log('Two starts, replacement, journal on entry, stable turns, legacy prints, PNG export and reload passed.')
  // Isolate the unexposed strip so the test counts ink, not the image.
  const samples = await page.evaluate(async () => {
    const { inscribe, captionTime } = await import('/src/view/lettering.ts')
    const canvas = document.createElement('canvas')
    canvas.width = 920
    canvas.height = 1078
    const c = canvas.getContext('2d', { willReadFrequently: true })
    const info = { course: 'Cowbell County', date: '16 DEC 2026', seed: 31 }
    return [0, 0.52, 1.61, 2.16, captionTime(info) + 0.01, 6, undefined].map((s) => {
      c.clearRect(0, 0, 920, 1078)
      inscribe(c, info, s)
      const count = (y, h) => new Uint32Array(c.getImageData(0, y, 920, h).data.buffer).filter((v) => v).length
      return [count(860, 151), count(1011, 67)]
    })
  })
  assert.deepEqual(samples[0], [0, 0])
  assert.ok(samples[1][0] > 0 && samples[1][0] < samples[2][0] && samples[2][1] === 0)
  assert.ok(samples[3][1] > 0 && samples[3][1] < samples[4][1])
  assert.deepEqual(samples[4], samples[5])
  assert.deepEqual(samples[6], samples[5], 'Album captions must be complete on the first frame')

  // Hold a third print in the encoder while resetting from the podium.
  // A late IndexedDB write must not put it back in the empty album.
  await page.evaluate(() => game.act('shop'))
  await run(page, 0)
  await page.evaluate(() => {
    const image = game.film.current.image
    const encode = image.toBlob.bind(image)
    image.toBlob = (...args) => {
      window.finishPrint = () => encode(...args)
    }
    localStorage.setItem('unrelated', 'untouched')
  })
  await press('j')
  await page.waitForFunction(() => game.film.saving && window.finishPrint)
  await press('h')
  await screen(page, 'controls')
  // In the development build, wrapping up lands on Dev panel first.
  if (await page.evaluate(() => game.devBuild)) await press('ArrowUp')
  await press('ArrowUp')
  await press('j')
  await page.waitForFunction(() => game.resetChoice === 'cancelReset')
  await page.screenshot({ path: 'playtest/reset-all.png' })
  await press('ArrowRight')
  await press('k')
  await page.waitForFunction(() => game.resetChoice === 'resetting' && hud.hits.length === 0)
  await page.evaluate(() => window.finishPrint())
  await screen(page, 'title')
  assert.ok(await page.evaluate(() => !game.album.cover && !game.film.current && !game.result && !game.postRide))
  assert.equal(await page.evaluate(() => game.notice), 'Progress reset')
  await page.reload()
  await screen(page, 'title')
  assert.equal(await page.evaluate(() => localStorage.getItem('unrelated')), 'untouched')
  assert.ok(
    await page.evaluate(() => !game.profile.shopDue && game.profile.races === 0 && game.profile.unlocked === 2),
  )
  await press('l')
  await screen(page, 'album')
  await page.waitForFunction(() => !game.album.loading)
  assert.ok(
    await page.evaluate(() => !game.album.count && !game.album.error && !game.album.note && !game.album.cover),
  )
  console.log('Reset All cleared the stored album and a pending print, including after reload.')
  await page.close()
  const phone = await visit(true, true)
  await seasonPrints(phone)
  await phone.evaluate(() => {
    game.profile.motion = false
  })
  await seedFinishes(phone)
  await tap(phone, 'album')
  await opening(phone, 0)
  assert.equal(await phone.evaluate(() => game.album.error), 'Album storage unavailable')
  await tap(phone, 'holdPrint', -64, true)
  await phone.waitForFunction(() => game.album.finishPage === 1)
  assert.equal(await phone.evaluate(() => game.album.finishes[0].rider), 'Bonk')
  await tap(phone, 'browse')
  await phone.waitForFunction(() => game.album.finishPage === 0)
  await tap(phone, 'closePhotos')
  await screen(phone, 'title')
  await run(phone, 4, true, 2)
  assert.ok(
    await phone.evaluate(() =>
      hud.hits
        .filter((h) => ['holdPrint', 'keep', 'stages', 'nextTrack'].includes(h.action))
        .every((h) => Math.min(h.w, h.h) * hud.unit >= 44),
    ),
  )
  await phone.screenshot({ path: 'playtest/results-phone.jpg', quality: 94 })
  const selected = await phone.evaluate(() => game.film.selected)
  await tap(phone, 'holdPrint', -58)
  assert.equal(await phone.evaluate(() => game.film.selected), (selected + 1) % 3)
  assert.equal(await phone.evaluate(() => game.photoSlide), undefined)
  await tap(phone, 'holdPrint')
  assert.equal(await phone.evaluate(() => game.screen), 'podium')
  assert.equal(await phone.evaluate(() => game.film.selected), (selected + 2) % 3)
  await tap(phone, 'holdPrint', 58)
  await tap(phone, 'holdPrint', 58)
  assert.equal(await phone.evaluate(() => game.film.selected), selected)
  await tap(phone, 'keep')
  await phone.waitForFunction(() => game.film.saved && game.film.saveMessage.includes('session'))
  assert.ok(await phone.evaluate(() => !hud.hits.some((h) => ['album', 'photos', 'flip'].includes(h.action))))
  await tap(phone, 'nextTrack')
  await screen(phone, 'shop')
  assert.deepEqual(await phone.evaluate(() => [game.stageIndex, game.reverse]), [5, true])
  await phone.waitForFunction(() => hud.hits.some((h) => h.action === 'next'))
  assert.ok(await phone.evaluate(() => !hud.hits.some((h) => h.action === 'stages')))
  await phone.waitForFunction(() => mixer.results.playing && !mixer.theme.playing)
  await tap(phone, 'next')
  await screen(phone, 'race')
  await phone.waitForFunction(() => !mixer.results.playing)
  assert.equal(await phone.evaluate(() => game.film.prints.length), 0)
  // A rider can win the Cup and finish seventh in the last race.
  // The entry belongs to the photographed race.
  await phone.evaluate((round) => {
    game.profile.round = round
    game.profile.scores = [75, 60, 50, 40, 30, 20, 10, 5]
  }, cupSize - 1)
  const recent = await run(phone, undefined, false, 7)
  assert.ok(await phone.evaluate(() => game.result.cupOver && game.result.displayOrder[0] === 0))
  await tap(phone, 'keep')
  await phone.waitForFunction(() => game.film.saved)
  await tap(phone, 'stages')
  await screen(phone, 'stages')
  await tap(phone, 'confirmStage')
  await screen(phone, 'shop')
  await tap(phone, 'title')
  await screen(phone, 'title')
  await tap(phone, 'album')
  await waitForPrint(phone, 2)
  await journal(phone, 7)
  assert.equal(await phone.evaluate(() => game.album.current.course), recent)
  await tap(phone, 'holdPrint', -64)
  await phone.waitForFunction(() => game.album.index === 1 && !game.album.loading)
  assert.ok(await phone.evaluate(() => game.album.current.reverse && game.album.temporary))
  await journal(phone, 2)
  await tap(phone, 'holdPrint', 64)
  await phone.waitForFunction(() => game.album.index === 0 && !game.album.loading)
  assert.equal(await phone.evaluate(() => game.album.current.course), recent)
  await tap(phone, 'closePhotos')
  await tap(phone, 'help')
  await tap(phone, 'resetAll')
  await tap(phone, 'cancelReset')
  await tap(phone, 'back')
  await tap(phone, 'album')
  await waitForPrint(phone, 2)
  await tap(phone, 'closePhotos')
  await tap(phone, 'help')
  await tap(phone, 'resetAll')
  await phone.waitForFunction(() => hud.hits.some((h) => h.action === 'confirmReset'))
  assert.ok(
    await phone.evaluate(() => hud.hits.length === 2 && hud.hits.every((h) => Math.min(h.w, h.h) * hud.unit >= 44)),
  )
  await phone.screenshot({ path: 'playtest/reset-all-phone.png' })
  await tap(phone, 'confirmReset')
  await screen(phone, 'title')
  assert.ok(await phone.evaluate(() => !game.album.cover && !game.profile.motion && !game.profile.races))
  await tap(phone, 'album')
  await screen(phone, 'album')
  await phone.waitForFunction(() => !game.album.loading)
  assert.equal(await phone.evaluate(() => game.album.count), 0)
  assert.equal(await phone.evaluate(() => game.album.finishes.length), 0)
  await phone.close()
  assert.deepEqual(errors, [])
  console.log('Animated caption, touch, blocked storage, shop and final race place independent of Cup rank passed.')
} finally {
  await browser?.close()
  await server.close()
}
