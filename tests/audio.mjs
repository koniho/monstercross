import { strict as assert } from 'node:assert'
import { audioOutput } from './output.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// Observe the game's own graph. No microphone, system mixer or other tab.
const server = await createServer({
  server: { host: '127.0.0.1', port: 5191, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
    args: ['--enable-gpu', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await audioOutput(page)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Could not load MonsterCross audio')) errors.push(m.text())
  })
  await page.addInitScript(() => {
    // Keep decoding blocked until the title is interactive. Slow phones
    // should be able to get here without waiting for the last soundtrack.
    if (!sessionStorage.getItem('testedDelayedDecode')) {
      sessionStorage.setItem('testedDelayedDecode', 'true')
      let release
      const ready = new Promise((resolve) => {
        release = resolve
      })
      window.allowDecoding = release
      const decode = OfflineAudioContext.prototype.decodeAudioData
      OfflineAudioContext.prototype.decodeAudioData = async function (...args) {
        await ready
        return decode.apply(this, args)
      }
    }
    const old = AudioContext.prototype.createDynamicsCompressor
    AudioContext.prototype.createDynamicsCompressor = function () {
      const compressor = old.call(this)
      const analyser = this.createAnalyser()
      analyser.fftSize = 2048
      compressor.connect(analyser)
      const pcm = new Float32Array(analyser.fftSize)
      window.db = () => {
        analyser.getFloatTimeDomainData(pcm)
        let sum = 0
        for (const s of pcm) sum += s * s
        return 10 * Math.log10(sum / pcm.length + 1e-12)
      }
      return compressor
    }
    const start = AudioBufferSourceNode.prototype.start
    window.played = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (window.mixer) {
        const name =
          this.buffer === mixer.thud ? 'thud' : Object.keys(mixer.sounds).find((k) => mixer.sounds[k] === this.buffer)
        if (name)
          played.push({
            name,
            at: this.context.currentTime,
            scheduled: args[0] ?? this.context.currentTime,
            loop: this.loop,
            start: this.loopStart,
            end: this.loopEnd,
            offset: args[1],
            seconds: args[2],
            screen: game.screen,
            phase: game.race.phase,
          })
      }
      return start.apply(this, args)
    }
  })
  const press = (k) => page.keyboard.press(k)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.game?.screen === 'title')
  await page.waitForFunction(() => hud.hits.some((h) => h.action === 'help'))
  assert.equal(await page.evaluate(() => Object.keys(mixer.sounds).length), 0)
  await page.evaluate(() => allowDecoding())
  await page.waitForFunction(() => Object.keys(mixer.sounds).length === 19, undefined, { timeout: 8000 })
  assert.deepEqual(await page.evaluate(() => Object.keys(mixer.sounds).sort()), [
    'banter',
    'chatter',
    'cheer',
    'chuckles',
    'city',
    'clank',
    'field',
    'foley',
    'gasp',
    'gestures',
    'heckles',
    'jeer',
    'lapBell',
    'race',
    'rail',
    'results',
    'reunion',
    'theme',
    'whistle',
  ])
  assert.ok(await page.evaluate(() => Math.abs(mixer.sounds.heckles.duration - 106.11) < 0.015))
  assert.ok(await page.evaluate(() => Math.abs(mixer.sounds.chuckles.duration - 16 * 1.32) < 0.015))
  assert.ok(await page.evaluate(() => Math.abs(mixer.sounds.gestures.duration - 24 * 0.96) < 0.015))
  assert.ok(await page.evaluate(() => Math.abs(mixer.sounds.chatter.duration - 96 * 0.96) < 0.015))
  assert.ok(
    await page.evaluate(() =>
      ['chatter', 'gestures', 'chuckles'].every((key) => {
        const voice = mixer.sounds[key]
        return voice.sampleRate === 24000 && voice.numberOfChannels === 1
      }),
    ),
  )
  // No user input yet. Watch the same theme and ambience across screens.
  await page.waitForFunction(() => mixer.titlePosition > 0.8 && db() > -36, undefined, { timeout: 6000 })
  await page.evaluate(() => {
    window.song = mixer.theme.source
    window.beds = ['field', 'rail', 'cheer', 'jeer'].map((name) => [name, mixer.stands[name].source])
    window.continuous = () => beds.every(([name, start]) => start && start === mixer.stands[name].source)
  })
  // Measure a window on each side of the decoded loop points. Encoder
  // padding or a fade to silence would create a hole on every repeat.
  const seams = await page.evaluate(() =>
    beds.map(([name, node]) => {
      const buffer = node.buffer
      const size = Math.round(0.025 * buffer.sampleRate)
      const rms = (at) => {
        let sum = 0
        for (let c = 0; c < buffer.numberOfChannels; c++) {
          const pcm = buffer.getChannelData(c)
          for (let i = 0; i < size; i++) sum += pcm[at + i] ** 2
        }
        return 10 * Math.log10(sum / (size * buffer.numberOfChannels))
      }
      return [name, node.loop, rms(0), rms(buffer.length - size)]
    }),
  )
  for (const [name, loop, start, end] of seams) {
    assert.ok(loop && Math.min(start, end) > -35 && Math.abs(start - end) < 6, name + ' seamless loop')
  }
  // Both halves of the backpack joke play once, under the same song.
  await page.waitForFunction(() => played.filter((x) => x.name === 'banter').length === 2)
  assert.ok(
    await page.evaluate(() => {
      const [ask, reply] = played.filter((x) => x.name === 'banter')
      return (
        ask.screen === 'title' &&
        ask.offset === 0 &&
        reply.offset === ask.seconds &&
        reply.at - ask.at >= ask.seconds - 0.08 &&
        game.banter.line[0] === 0 &&
        mixer.theme.source === song
      )
    }),
  )
  await page.evaluate(() => (game.profile.trainingSeen = true))
  await press('j')
  await page.waitForFunction(() => game.titleTime > 0.5 && game.screen === 'opening')
  const intro = await page.evaluate(() => [
    mixer.titlePosition,
    game.openingBeat + game.titleTime,
    mixer.theme.volume.gain.value,
    db(),
  ])
  assert.ok(await page.evaluate(() => mixer.theme.source === song && game.openingBeat >= 0.8))
  assert.ok(await page.evaluate(() => !mixer.caller))
  assert.ok(Math.abs(intro[0] - intro[1]) < 0.13 && intro[3] > -38)
  await press('j')
  await press('ArrowLeft')
  await press('t')
  await page.waitForFunction(() => game.screen === 'stages')
  await press('j')
  await page.waitForFunction(() => game.screen === 'race' && game.race.phase === 'ready')
  await page.evaluate(() => {
    window.levels = []
    const meter = () => {
      const race = game.race
      if (race.time > 0.83) return
      const { cheer, jeer, rail, field } = mixer.stands
      levels.push([
        race.time,
        db(),
        cheer.volume.gain.value,
        jeer.volume.gain.value,
        rail.volume.gain.value,
        field.volume.gain.value,
      ])
      requestAnimationFrame(meter)
    }
    meter()
  })
  await page.waitForFunction(() => game.race.time > 1.35)
  assert.ok(await page.evaluate(() => continuous()))
  // No player input. The seven moving bikes still have a location and a
  // rolling sound. At least one takes the ramp when the left side runs.
  const wheels = await page.evaluate(() => {
    window.tyres = mixer.track.wheels.slice()
    return tyres.map((w) => [w.gain.value, w.pan.value])
  })
  assert.equal(wheels.length, 8)
  assert.equal(wheels[0][0], 0)
  assert.ok(wheels.slice(1).some(([level, pan]) => level > 0.01 && pan < 0))
  const { cues, levels, base } = await page.evaluate(() => ({
    cues: played,
    levels,
    base: mixer.score.volume.gain.value,
  }))
  const median = (rows) => rows.map((row) => row[1]).sort((a, b) => a - b)[Math.floor(rows.length / 2)]
  const pre = levels.filter((r) => r[0] === 0)
  const whistle = levels.filter((r) => r[0] > 0.06 && r[0] < 0.36)
  assert.ok(pre.length >= 4 && whistle.length >= 3)
  assert.ok(pre.every((r) => r[2] > 0.35 && r[3] > 0.4))
  assert.ok(
    levels.every((r) => r[4] > 0.19 && r[5] > 0.21),
    'field and conversation under the whistle',
  )
  assert.ok(median(pre) > -39)
  assert.ok(median(whistle) > median(pre) + 3)
  assert.ok(whistle.at(-1)[2] < 0.27 && whistle.at(-1)[3] < 0.16)
  const go = cues.find((x) => x.name === 'whistle')
  assert.equal(go.phase, 'running')
  assert.equal(cues.filter((x) => x.name === 'whistle').length, 1)
  for (const name of ['heckles', 'clank']) {
    const start = cues.find((x) => x.name === name)
    assert.equal(start.phase, 'ready')
    assert.ok(start.at <= go.at - 1.2)
  }
  const track = cues.find((x) => x.name === 'race')
  assert.ok(track.loop && track.end - track.start === 64)
  assert.ok(track.at >= go.at && track.at - go.at < 0.1)
  assert.ok(base > 0.24 && base < intro[2])
  console.log(
    'Median grid and whistle output (dBFS)',
    median(pre).toFixed(1),
    median(whistle).toFixed(1),
    'Music gains',
    intro[2].toFixed(3),
    base.toFixed(3),
  )
  await press('Escape')
  await page.waitForFunction(() => !mixer.score.playing)
  const cursor = await page.evaluate(() => mixer.score.position)
  await page.waitForTimeout(280)
  assert.equal(await page.evaluate(() => mixer.score.position), cursor)
  assert.ok(await page.evaluate(() => mixer.stands.field.volume.gain.value < 0.001 && db() < -60))
  assert.ok(await page.evaluate(() => tyres.every((w) => w.gain.value < 0.0001)))
  await press('Escape')
  await page.waitForFunction(() => mixer.score.playing)
  assert.ok(await page.evaluate((pos) => mixer.score.position >= pos && mixer.score.position < pos + 0.5, cursor))
  // Listen across the exact loop seam through a meter on music alone.
  const loop = await page.evaluate(async () => {
    const meter = mixer.ctx.createAnalyser()
    meter.fftSize = 1024
    mixer.music.connect(meter)
    mixer.score.stop(true)
    mixer.score.start(63.71)
    const node = mixer.score.source
    const pcm = new Float32Array(meter.fftSize)
    const levels = []
    while (mixer.score.position > 62 || mixer.score.position < 0.32) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      meter.getFloatTimeDomainData(pcm)
      if (mixer.score.position > 63.9 || mixer.score.position < 0.24)
        levels.push(pcm.some((x) => Math.abs(x) > 0.0001))
    }
    return { levels, same: node === mixer.score.source }
  })
  assert.ok(loop.same && loop.levels.length > 2 && loop.levels.every(Boolean))
  assert.ok(await page.evaluate(() => tyres.every((w, i) => w === mixer.track.wheels[i])))
  // Put an opponent on the final straight while the player is still at
  // the start. Confirm that both sections of the crowd get louder.
  const pressure = await page.evaluate(async () => {
    const r = game.race
    const levels = () => [mixer.stands.cheer.volume.gain.value, mixer.stands.jeer.volume.gain.value]
    const before = levels()
    Object.assign(r.riders[1], {
      lap: 2,
      position: r.course.length * 3 - 34,
      stamina: 1,
      speed: 17,
      boost: 1.4,
      launched: true,
    })
    await new Promise((resolve) => setTimeout(resolve, 350))
    return [before, levels()]
  })
  assert.ok(pressure[1].every((v, i) => v > pressure[0][i] + 0.14))
  await page.waitForFunction(() => played.some((clip) => clip.name === 'heckles' && clip.phase === 'running'))
  assert.ok(await page.evaluate(() => continuous()))
  await press('m')
  await page.waitForTimeout(220)
  assert.ok(await page.evaluate(() => db() < -65))
  await press('m')
  await page.evaluate(() => game.act('music'))
  await page.waitForTimeout(220)
  assert.ok(await page.evaluate(() => mixer.music.gain.value < 0.001 && mixer.effects.gain.value > 0.6))
  await page.evaluate(() => {
    game.act('music')
    game.act('sfx')
  })
  await page.waitForTimeout(220)
  assert.ok(await page.evaluate(() => mixer.music.gain.value > 0.95 && mixer.effects.gain.value < 0.001))
  await press('Escape')
  await page.waitForFunction(() => game.screen === 'pause')
  await press('ArrowDown')
  await press('Enter')
  await page.waitForFunction(() => game.screen === 'race' && game.race.phase === 'ready')
  await page.waitForFunction(() => game.race.phase === 'running')
  assert.ok(await page.evaluate(() => mixer.score.playing && mixer.score.position < 0.4))
  assert.equal(await page.evaluate(() => played.filter((x) => x.name === 'whistle').length), 1)
  assert.ok(await page.evaluate(() => continuous()))
  // Effects are off after the restart. The bell is a shared course sound,
  // but the "Bell lap" banner, speech and crowd call belong to the player.
  await page.evaluate(() => {
    window.bells = () => played.filter((x) => x.name === 'lapBell')
    window.toStripe = (riders) => {
      const race = game.race
      for (const id of riders) {
        Object.assign(race.riders[id], {
          lap: 1,
          splits: [race.time / 2],
          position: race.course.length * 2 - 0.01,
          nextGate: race.course.gates.length,
          launched: true,
          speed: 15,
          side: id - 3.5,
        })
      }
    }
    mixer.cue({ kind: 'last', rider: 1 })
    game.act('sfx')
    mixer.cue({ kind: 'lap', rider: 2 })
    game.act('toggleMute')
    mixer.cue({ kind: 'last', rider: 3 })
    game.act('toggleMute')
  })
  assert.equal(await page.evaluate(() => bells().length), 0)
  // The bell's recording follows the marshal. Even when a rival crosses,
  // its gain and tone must respond to the listener moving mid-shake.
  await page.evaluate(() => {
    Object.assign(game.race.player, { position: game.race.course.length * 0.44, speed: 0, side: 0 })
  })
  await page.waitForFunction(
    () => mixer.track.bells.gain.value < 0.19 && mixer.track.bellTone.frequency.value < 4100,
    undefined,
    { timeout: 2000 },
  )
  await page.evaluate(() => toStripe([1]))
  await page.waitForFunction(() => bells().length === 1, undefined, { timeout: 3000 })
  assert.ok(await page.evaluate(() => game.race.lap === 1 && !game.feedback.header?.text.includes('BELL')))
  assert.doesNotMatch(await page.locator('#status').textContent(), /Bell lap/)
  const distant = await page.evaluate(() => {
    const far = [mixer.track.bells.gain.value, mixer.track.bellTone.frequency.value]
    game.race.player.position = 0
    return far
  })
  await page.waitForFunction(
    () => mixer.track.bells.gain.value > 0.97 && mixer.track.bellTone.frequency.value > 6800,
    undefined,
    { timeout: 1600 },
  )
  assert.ok(distant[0] < 0.19 && distant[1] < 4100 && (await page.evaluate(() => !!mixer.ringing)))
  await page.evaluate(() => toStripe([2, 3, 4, 5, 6, 7]))
  await page.waitForFunction(() => bells().length === 7, undefined, { timeout: 3000 })
  const pack = await page.evaluate(() => bells().map((clip) => clip.scheduled))
  assert.ok(
    pack.every((at, i) => i === 0 || at - pack[i - 1] >= 0.04),
    'distinct bell attacks for the pack',
  )
  await page.waitForTimeout(650)
  await page.evaluate(() => toStripe([0]))
  await page.waitForFunction(() => game.race.lap === 3, undefined, { timeout: 3000 })
  assert.match(await page.locator('#status').textContent(), /Bell lap/)
  assert.equal(await page.evaluate(() => game.feedback.header?.text), 'BELL LAP!')
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(() => bells().length), 8)
  assert.ok(await page.evaluate(() => continuous() && mixer.score.playing))
  await press('Escape')
  await page.waitForTimeout(300)
  assert.ok(await page.evaluate(() => db() < -60 && !mixer.ringing), 'pause cuts the bell tail')
  await press('Escape')
  await page.waitForFunction(() => mixer.score.playing)
  console.log(
    'All eight final-lap crossings sounded. The pack had distinct attacks and only the player got the banner.',
  )
  // Launch, touchdown, the timber hit and the can all have dedicated
  // sections of the foley reel. A clean landing gets no second hit.
  const sand = await page.evaluate(() => {
    const n = played.length
    const rider = game.race.player
    const saved = rider.sandFallTime
    rider.sandFallTime = 1.28
    mixer.cue({ kind: 'crash', rider: 0, value: 0 })
    rider.sandFallTime = saved
    return played.slice(n).map((p) => p.name)
  })
  assert.deepEqual(sand, ['thud'], 'Sand gets one soft thud with no slide, gasp or crowd sting')
  const cuts = await page.evaluate(() => {
    const clip = (kind) => {
      const n = played.length
      mixer.cue({ kind, rider: 0, value: kind === 'plank' ? 18 : 0 })
      return played
        .slice(n)
        .filter((p) => p.name === 'foley')
        .map((p) => p.offset)
    }
    return ['hop', 'hurdle', 'land', 'clean', 'plank', 'boost', 'tread'].map(clip)
  })
  assert.deepEqual(cuts, [[0.01], [0.01], [0.32], [], [1.4], [3.28, 4.62], [0.79]])
  console.log(
    'Distant bell gain',
    distant[0].toFixed(3),
    'and near gain above 0.97 during one shake. Bike, impact and drink foley passed.',
  )
  // Exercise the terrain mix with a separate silent bus. Keep the same
  // weather front and ground speed while changing only the chosen line.
  const terrain = await page.evaluate(async () => {
    const { Course } = await import('/src/game/course.ts')
    const { Race } = await import('/src/game/race.ts')
    const { TrackSound } = await import('/src/audio/track.ts')
    const output = mixer.ctx.createGain()
    output.gain.value = 0
    output.connect(mixer.ctx.destination)
    const track = new TrackSound(mixer.ctx, mixer.noise, output)
    const on = (index, surface) => {
      const course = new Course(false, index)
      const race = new Race(course, game.profile, 221)
      race.riders.length = 1
      race.phase = 'running'
      let s = 0
      while (s < course.length && course.surface(s) !== surface) s++
      Object.assign(race.player, { speed: 16, position: s, surface })
      return race
    }
    const settle = async (race) => {
      track.update(race)
      await new Promise((resolve) => setTimeout(resolve, 480))
      return { wind: track.wind.gain.value, hz: track.wheels[0].hz.value, tire: track.wheels[0].gain.value }
    }
    const beach = on(3, 'sand')
    const s = beach.player.position
    while (beach.time < 20 && beach.course.gust(s, beach.time) < 0.91) beach.time += 0.05
    beach.player.sandGrip = 1
    const sheltered = await settle(beach)
    beach.player.sandGrip = 0
    const exposed = await settle(beach)
    const frost = on(5, 'ice')
    frost.player.side = frost.course.snowLine(frost.player.position)
    const packed = await settle(frost)
    frost.player.side += frost.player.side > 0 ? -2.4 : 2.4
    const bare = await settle(frost)
    const swamp = on(4, 'mud')
    await settle(swamp)
    const bank = track.marsh.value
    swamp.player.position = swamp.course.bog.start + 2
    await settle(swamp)
    const bog = track.marsh.value
    await settle(frost)
    const snow = track.marsh.value
    // On Montrose the surf follows distance to the lake. At a constant
    // speed, only the tread changes when leaving the packed line.
    const chicago = on(6, 'sand')
    chicago.player.sandGrip = 1
    const shore = await settle(chicago)
    chicago.player.sandGrip = 0
    const loose = await settle(chicago)
    chicago.player.carry = true
    const run = await settle(chicago)
    const park = await settle(on(6, 'cobbles'))
    const vegas = on(7, 'cobbles')
    await settle(vegas)
    const dim = track.burners.gain.value
    vegas.player.position = vegas.course.boards[1]
    vegas.player.side = vegas.course.stripLine(vegas.player.position)
    const asphalt = await settle(vegas)
    const near = track.burners.gain.value
    vegas.player.side = 0
    const bricks = await settle(vegas)
    await settle(frost)
    const bleed = track.burners.gain.value
    // At equal speed on the same street surface, riding across Chicago
    // should change neither our tyre sound nor the balance of the pack.
    const city = new Race(new Course(false, 'alley'), game.profile, 221)
    city.phase = 'running'
    const street = async (s, scrub = 0) => {
      for (const [i, r] of city.riders.entries()) {
        const position = s + ([0, -4, 4][i] ?? 220)
        Object.assign(r, {
          position,
          side: 0,
          speed: 16,
          surface: city.course.surface(position),
          scrub: i ? 0 : scrub,
        })
      }
      const { tire, hz } = await settle(city)
      const [me, behind, ahead, distant] = track.wheels
      return {
        tire,
        hz,
        pan: me.pan.value,
        behind: behind.pan.value,
        ahead: ahead.pan.value,
        close: ahead.gain.value,
        far: distant.gain.value,
      }
    }
    const start = await street(10)
    const north = await street(830)
    const finish = await street(city.course.length - 12)
    const skid = await street(10, 1)
    track.update()
    output.disconnect()
    return {
      sheltered,
      exposed,
      packed,
      bare,
      bank,
      bog,
      snow,
      shore,
      loose,
      run,
      park,
      dim,
      near,
      bleed,
      asphalt,
      bricks,
      city: { start, north, finish, skid },
    }
  })
  const { start, north, finish, skid } = terrain.city
  assert.ok(start.tire > 0.03 && start.tire < 0.1 && start.hz > 250 && start.hz < 650)
  for (const road of [start, north, finish]) {
    assert.ok(Math.abs(road.tire - start.tire) < 0.002 && Math.abs(road.hz - start.hz) < 10)
    assert.ok(Math.abs(road.pan) < 0.01 && road.behind * road.ahead < 0)
    assert.ok(road.close > 0.01 && road.close < road.tire && road.far < 0.001)
  }
  assert.ok(skid.tire > start.tire * 2 && skid.hz > start.hz * 2)
  assert.ok(terrain.near > 0.4 && terrain.dim < 0.01 && terrain.bleed < 0.001)
  assert.ok(terrain.asphalt.tire < 0.64 * terrain.bricks.tire && terrain.asphalt.hz < terrain.bricks.hz)
  console.log('Fire level at the grid, second plank and after leaving Vegas', [
    terrain.dim,
    terrain.near,
    terrain.bleed,
  ])
  assert.ok(terrain.shore.wind > 0.09 && terrain.park.wind < 0.009)
  assert.ok(terrain.loose.tire > terrain.shore.tire * 1.9)
  assert.ok(terrain.run.tire < 0.001 && terrain.run.wind > 0.09)
  console.log(
    'Montrose surf at beach and grid, tire on packed sand, loose sand and on foot',
    [terrain.shore.wind, terrain.park.wind, terrain.shore.tire, terrain.loose.tire, terrain.run.tire].map((n) =>
      n.toFixed(3),
    ),
  )
  assert.ok(terrain.exposed.wind > terrain.sheltered.wind * 1.8)
  assert.ok(terrain.packed.wind < 0.005)
  assert.ok(terrain.bank > 0 && terrain.bog > 1.8 * terrain.bank && terrain.snow < 0.002)
  console.log(
    'Marsh calls at starting bank, bog and snow',
    [terrain.bank, terrain.bog, terrain.snow].map((n) => n.toFixed(3)),
  )
  assert.ok(terrain.bare.hz > terrain.packed.hz * 2)
  console.log(
    'Wind gain off and on line',
    terrain.exposed.wind.toFixed(2),
    terrain.sheltered.wind.toFixed(2),
    'Tyre tone on ice and snow (Hz)',
    Math.round(terrain.bare.hz),
    Math.round(terrain.packed.hz),
  )
  // End the points series with just the riders. Save the results track's place,
  // check both depths of conversation, and cut a reply short on Continue.
  await page.evaluate(async () => {
    const { enterSeason, freshSeasons, finishRound } = await import('/src/game/season.ts')
    game.act('title')
    const book = (game.profile.seasons = freshSeasons())
    const run = enterSeason(book, { avatar: 1, category: 0, reverse: false })
    const order = [0, 1, 2, 3, 4, 5, 6, 7]
    for (let i = 0; i < 8; i++) {
      run.shop = false
      finishRound(book, { order, times: order.map((id) => 60 + id), bestLap: 20, cash: 0 })
    }
    window.wrapMusic = mixer.results.position
    game.act('continueSeason')
  })
  await page.waitForFunction(
    () => game.screen === 'celebration' && game.elapsed > 0.4 && stage.downtown && stage.wacker,
  )
  assert.ok(
    await page.evaluate(
      () =>
        !mixer.results.playing &&
        mixer.results.position >= wrapMusic &&
        mixer.reunion.source?.buffer === mixer.sounds.reunion &&
        mixer.city.source?.buffer === mixer.sounds.city &&
        mixer.reunion.volume.gain.value > 0.07 &&
        mixer.city.volume.gain.value > 0.04 &&
        ['field', 'rail', 'cheer', 'jeer'].every((k) => mixer.stands[k].volume.gain.value < 0.001),
    ),
  )
  await page.waitForFunction(() => mixer.reply?.voice.buffer === mixer.sounds.gestures)
  assert.equal(await page.evaluate(() => mixer.reply.line), 16 + 2)
  const sigh = await page.evaluate(() => mixer.reply.level.gain.value)
  await page.evaluate(async () => {
    const { highFiveAt } = await import('/src/game/celebration.ts')
    window.song = mixer.reunion.source
    window.street = mixer.city.source
    game.celebration.time = highFiveAt - 0.14
    game.profile.music = false
  })
  await page.waitForFunction(() => mixer.reply?.line === 1 && mixer.music.gain.value < 0.01)
  assert.ok(await page.evaluate(() => mixer.effects.gain.value > 0.5))
  assert.ok((await page.evaluate(() => mixer.reply.level.gain.value)) > 1.4 * sigh)
  await page.evaluate(async () => {
    const { firstPrint } = await import('/src/game/celebration.ts')
    game.profile.music = true
    game.celebration.time = firstPrint
  })
  await page.waitForFunction(() => mixer.chatter?.voice.buffer === mixer.sounds.chatter, null, { timeout: 2200 })
  const question = await page.evaluate(() => mixer.chatter.line)
  assert.ok((await page.evaluate(() => mixer.chatter.level.gain.value)) < 0.5 * sigh)
  await page.waitForFunction((first) => mixer.chatter && mixer.chatter.line !== first, question, { timeout: 2400 })
  assert.notEqual((await page.evaluate(() => mixer.chatter.line)) % 8, question % 8)
  await page.evaluate(() => (game.profile.sfx = false))
  await page.waitForFunction(() => !mixer.chatter && mixer.effects.gain.value < 0.01)
  await page.evaluate(async () => {
    const { firstPrint } = await import('/src/game/celebration.ts')
    game.profile.sfx = true
    game.celebration.time = firstPrint + 2.11
  })
  await page.waitForFunction(() => mixer.caller?.voice.buffer === mixer.sounds.chuckles, null, { timeout: 2500 })
  assert.equal(await page.evaluate(() => mixer.caller.line), 2)
  await page.waitForFunction(() => mixer.reply?.line === 8)
  assert.ok(
    await page.evaluate(
      () => !mixer.chatter && mixer.caller && mixer.reunion.source === song && mixer.city.source === street,
    ),
  )
  await page.evaluate(() => (game.profile.sfx = false))
  await page.waitForFunction(() => !mixer.reply && !mixer.caller && mixer.effects.gain.value < 0.01)
  assert.ok(await page.evaluate(() => mixer.music.gain.value > 0.9))
  await page.evaluate(() => (game.profile.sfx = true))
  await press('k')
  // A keypress changes the screen before the next audio frame.
  await page.waitForFunction(() => game.screen === 'invite' && mixer.results.playing)
  assert.ok(
    await page.evaluate(
      () =>
        !mixer.caller &&
        !mixer.reply &&
        !mixer.chatter &&
        mixer.results.position >= wrapMusic &&
        !mixer.reunion.playing &&
        !mixer.city.playing,
    ),
  )
  console.log(
    'The reunion mixed side conversations, reactions and city sounds. The results track resumed at the invitation.',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForFunction(() => window.game?.screen === 'title')
  // This reduced-motion check needs the rider picker after the fresh profile.
  await page.evaluate(() => (game.profile.trainingSeen = true))
  await press('j')
  assert.equal(await page.evaluate(() => game.screen), 'riders')
  await page.waitForFunction(() => stage.showcase.sprinter.spin > 0)
  const pose = await page.evaluate(() => stage.showcase.sprinter.spin)
  await page.waitForTimeout(160)
  assert.equal(await page.evaluate(() => stage.showcase.sprinter.spin), pose)

  // A fresh headless profile can grant autoplay even when a regular tab
  // wouldn't. Force the audio context to wait for an actual input event.
  await page.addInitScript(() => {
    let activated = false
    for (const type of ['pointerdown', 'keydown'])
      window.addEventListener(
        type,
        () => {
          activated = true
        },
        { capture: true },
      )
    window.AudioContext = class extends AudioContext {
      constructor(settings) {
        super(settings)
        this.suspend()
      }
      resume() {
        return activated ? super.resume() : Promise.resolve()
      }
    }
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  for (const method of ['click', 'speaker', 'j']) {
    await page.reload()
    await page.waitForFunction(() => window.game?.soundBlocked && mixer.theme.playing && window.hud?.hits.length)
    assert.ok(await page.evaluate(() => mixer.ctx.state === 'suspended' && mixer.theme.playing))
    const speakers = await page.evaluate(() =>
      hud.hits
        .filter((h) => h.action === 'toggleMute')
        .map((h) => [(h.x + h.w / 2) * hud.unit, (h.y + h.h / 2) * hud.unit]),
    )
    assert.equal(speakers.length, 1, 'Only the speaker icon should have a sound hit area')
    // Activate audio on the background, clear of both the album and the globe.
    if (method === 'click') await page.mouse.click(640, 43)
    else if (method === 'speaker') await page.mouse.click(...speakers[0])
    else await press('j')
    await page.waitForFunction(() => !game.soundBlocked && mixer.titlePosition > 0.2 && db() > -38)
    assert.equal(await page.evaluate(() => game.profile.muted), false)
    assert.equal(await page.evaluate(() => game.screen), method === 'j' ? 'opening' : 'title')
    assert.equal(await page.evaluate(() => game.languageCursor), undefined)
    if (method === 'click') {
      // Open before Bonk speaks and return just as Trackstand would reply.
      await page.evaluate(() => {
        window.song = mixer.theme.source
      })
      await press('l')
      await page.waitForFunction(() => game.albumProgress === 1 && mixer.titlePosition > 3.39)
      await press('Escape')
      await page.waitForFunction(() => game.screen === 'title' && game.titleTime > 4.38)
      assert.ok(
        await page.evaluate(
          () => mixer.theme.source === song && !game.banter && !played.some((x) => x.name === 'banter'),
        ),
      )
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'Title autoplay and fallback, whistle, ambience, calls, race loop, AI finish, independent buses, pause, restart and reduced motion passed.',
  )
} finally {
  await browser?.close()
  await server.close()
}
