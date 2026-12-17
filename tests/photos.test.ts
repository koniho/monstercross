import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { Film, printDate } from '../src/game/photos.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { LAPS, neutral, STEP } from '../src/game/rider.ts'
import { clearToCross, pressPoint } from '../src/game/photographer.ts'
import { steer, brakeForDescent, brakeForBoards, tapForBoard } from './steering.ts'
import { stages } from '../src/game/stages.ts'

test('One photographer covers both banks on every circuit in either direction', () => {
  for (const stage of stages.keys())
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      const race = new Race(c, freshProfile(), 120)
      const cam = race.photographer!
      const film = new Film(),
        p = race.player
      const [a, b] = cam.sites
      const name = c.event.name + (reverse ? ' reverse' : '')
      assert.equal(cam.sites.length, 2)
      if (c.vegas) assert.equal(cam.site.name, 'Ring of fire')
      assert.notEqual(a.name, b.name)
      assert.equal(a.side, -b.side)
      assert.ok(a.mark > 10 && b.mark - a.mark > 18 && b.station < c.length)
      for (const site of cam.sites) {
        const stand = pressPoint(c, site),
          road = c.frame(site.station)
        assert.ok(site.station > site.mark + site.spread)
        assert.ok(Math.hypot(stand.x - road.x, stand.z - road.z) > road.width + 1)
      }
      assert.ok(Number.isFinite(cam.gate) && !c.deckAt(cam.gate) && !c.runUpAt(cam.gate))
      const seen = new Set<string>(),
        laps = new Set<number>(),
        stock = new Set<number>()
      let lastJump = false,
        watch = 0,
        crossings = 0
      for (let i = 0; i < 24000 && !p.finish; i++) {
        const from = cam.position,
          prior = cam.phase
        const s = c.local(p.position),
          go = race.phase === 'running'
        const jump = tapForBoard(race)
        const target = c.runUpAt(s, 9, 5) ? 1.56 : c.inBog(s) ? (race.mud.best(s + 6, p.side) ?? 0) : 0
        const brake = brakeForDescent(race) || brakeForBoards(race)
        race.tick({
          ...neutral(),
          steer: steer(race, target),
          pedal: go,
          sprint: go && !brake,
          brake,
          action: go && !p.launched,
          jump: jump && !lastJump,
          carry: c.stairs(s, p.side) || (stage === 4 && c.inBog(s) && p.lap === 0),
          boost: s > 55 && s < 60 && p.cans > 0 && !p.boost,
        })
        race.events.length = 0
        lastJump = jump
        const dx = cam.position.x - from.x,
          dy = cam.position.y - from.y,
          dz = cam.position.z - from.z
        assert.ok(Math.hypot(dx, dy, dz) < 14 * STEP, 'Photographer teleported in ' + name)
        if (cam.phase === 'watch') watch += STEP
        if (cam.phase === 'cross') {
          if (prior !== 'cross') {
            assert.equal(prior, 'watch')
            assert.ok(watch > 0.46)
            watch = 0
            crossings++
          }
          for (const r of race.riders)
            if (!r.finish) assert.ok(Math.abs(c.gap(r.position, cam.gate)) > 3.5, 'Close call on ' + name)
        }
        if (i % 2 === 0) continue
        const shot = film.expose(race)
        if (shot) {
          assert.equal(cam.phase, 'pack')
          assert.equal(cam.lastShot, race.time)
          assert.equal(shot.site, cam.site)
          const f = pressPoint(c, shot.site)
          assert.ok(Math.hypot(cam.position.x - f.x, cam.position.z - f.z) < 0.01)
          assert.ok(Number.isInteger(shot.info.seed) && !stock.has(shot.info.seed))
          stock.add(shot.info.seed)
          seen.add(shot.site.name)
          laps.add(shot.info.lap)
          assert.deepEqual(shot.info, {
            course: c.event.name,
            date: film.date,
            location: shot.site.name,
            reverse,
            seed: shot.info.seed,
            lap: p.lap + 1,
          })
          assert.equal(film.expose(race), undefined)
        }
      }
      assert.ok(p.finish && crossings >= 1, name)
      assert.equal(seen.size, 2, name)
      assert.equal(laps.size, LAPS, name)
    }
})

test('A photographer checks all eight riders and waits on the verge until a gap stays clear', () => {
  const r = new Race(new Course(), freshProfile(), 11)
  const cam = r.photographer!
  const film = new Film()
  r.phase = 'running'
  for (const bike of r.riders) Object.assign(bike, { launched: true, position: cam.gate + 85, speed: 0 })
  r.player.position = cam.site.mark - 0.07
  assert.equal(film.expose(r), undefined)
  r.player.position += 4.2
  assert.ok(film.expose(r))
  r.player.position = cam.gate + 85
  for (let i = 0; i < 3600 && cam.phase !== 'watch'; i++) cam.update(r)
  assert.equal(cam.phase, 'watch')
  const waiting = cam.position
  let left = false,
    right = false
  for (const bike of r.riders) {
    for (const [gap, speed] of [
      [0, 0],
      [33, 36],
      [-1, 24],
    ]) {
      bike.position = cam.gate - gap
      bike.speed = speed
      assert.equal(clearToCross(r, cam.gate), false)
      for (let i = 0; i < 54; i++) {
        cam.update(r)
        if (cam.scan < -0.27) left = true
        if (cam.scan > 0.27) right = true
      }
      assert.equal(cam.phase, 'watch')
      assert.equal(cam.position, waiting)
    }
    bike.position = cam.gate + 85
    assert.ok(clearToCross(r, cam.gate))
    for (let i = 0; i < 11; i++) cam.update(r)
    assert.equal(cam.phase, 'watch')
  }
  assert.ok(left && right)
  for (let i = 0; i < 13; i++) cam.update(r)
  assert.equal(cam.phase, 'cross')
})

test('The shutter follows the player through a fall. Restarts and practice have their own film', () => {
  const race = new Race(new Course(), freshProfile(), 42),
    film = new Film()
  const { player } = race
  const photographers = race.photographer!.sites
  Object.assign(race.riders[1], { position: photographers[0].mark, launched: true })
  race.phase = 'running'
  assert.equal(film.expose(race), undefined)
  player.position = photographers[0].mark + 0.1
  assert.equal(film.expose(race), undefined)
  player.launched = true
  race.phase = 'ready'
  assert.equal(film.expose(race), undefined)
  race.phase = 'running'
  player.position = race.course.boards[0] - 2.078
  player.crash = 0.74
  assert.equal(film.expose(race), undefined)
  player.crash = 0.48
  const { info, score } = film.expose(race)!
  const next = new Film()
  const image = {} as HTMLCanvasElement
  film.develop({ image, score, ...info })
  assert.equal(film.current.location, 'Double planks')
  assert.notEqual(next.id, film.id)
  assert.equal(next.current, undefined)
  assert.equal(next.expose(race), undefined)
  const restarted = new Race(race.course, freshProfile(), 42)
  restarted.phase = 'running'
  Object.assign(restarted.player, { position: photographers[0].mark, launched: true })
  const nextShot = next.expose(restarted)
  assert.ok(nextShot)
  assert.equal(nextShot.site.name, info.location)
  for (const bike of race.riders) bike.position = race.photographer!.gate + 80
  for (let i = 0; i < 3900 && race.photographer!.phase !== 'aim'; i++) race.photographer!.update(race)
  assert.equal(race.photographer!.site, photographers[1])
  player.crash = 0
  player.jump = 1.3
  player.position = photographers[1].mark + 0.05
  const shot = film.expose(race)!
  film.develop({ image, score: shot.score, ...shot.info })
  assert.equal(film.selected, 1)
  const drill = new Race(new Course(true), freshProfile())
  assert.equal(drill.photographer, undefined)
  assert.equal(next.expose(drill), undefined)
})

test('The print uses the local race date with the month in letters', () => {
  assert.equal(printDate(new Date(2026, 0, 1, 0, 1)), '01 JAN 2026')
  assert.equal(printDate(new Date(2026, 11, 31, 23, 58)), '31 DEC 2026')
})
