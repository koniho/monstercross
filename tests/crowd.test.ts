import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { calls, CallBook, sectionFor } from '../src/audio/calls.ts'
import { randomSource } from '../src/game/math.ts'
import { Race } from '../src/game/race.ts'
import { crowdAt, lineBellGain } from '../src/game/atmosphere.ts'
import { banterAt, lines } from '../src/game/banter.ts'
import { Course } from '../src/game/course.ts'
import { stages } from '../src/game/stages.ts'
import { freshProfile, playable, roster } from '../src/game/profile.ts'

test('The cowbells follow the player’s distance from the start line on both sides of each lap', () => {
  for (const stage of stages.keys())
    for (const reverse of [false, true]) {
      const c = new Course(false, stage, reverse)
      const race = new Race(c, freshProfile(), 40)
      const at = (s: number) => {
        race.player.position = s
        return lineBellGain(race)
      }
      for (const side of [-3, 0, 3]) {
        race.player.side = side
        assert.equal(at(0), 1)
        assert.equal(at(c.length), 1)
        for (const dir of [1, -1]) {
          const near = at(c.length + dir * 10),
            mid = at(c.length + dir * 22)
          assert.ok(near > 0.7 && near < 1 && mid < near)
          assert.ok(Math.abs(at(c.length * 2 + dir * 22) - mid) < 1e-8)
        }
        // The Citadel descent passes almost directly above the line.
        if (stage === 1 && !side) assert.ok(at(c.length * (reverse ? 0.19 : 0.81)) > 0.9)
        const line = c.frame(0)
        const far = c.segments.find((seg) => {
          const p = c.frame(seg.start, side)
          return Math.hypot(p.x - line.x, p.z - line.z) > 50
        })
        assert.ok(far)
        const quiet = at(far.start)
        for (const r of race.riders.slice(1)) r.position = c.length * 2
        assert.equal(lineBellGain(race), quiet)
        assert.ok(quiet < 0.16 && quiet >= 0.04)
      }
    }
})

test('Every call occupies one contiguous slice and a crowd section rotates through all its lines', () => {
  const clips = Object.values(calls)
    .flat()
    .sort(([a], [b]) => a - b)
  let end = 0
  for (const [start, duration] of clips) {
    assert.ok(Math.abs(start - end) < 0.001, 'Unexpected gap or overlap at ' + start)
    assert.ok(duration > 0.5)
    end = start + duration
  }
  assert.ok(Math.abs(end - 106.11) < 0.001)
  const random = randomSource(181)
  const book = new CallBook()
  for (const section of Object.keys(calls) as (keyof typeof calls)[]) {
    const clips = calls[section]
    const first = clips.map(() => book.pick(section, random)[0])
    assert.equal(new Set(first).size, clips.length)
    const next = book.pick(section, random)
    if (clips.length > 1) assert.notEqual(first.at(-1), next[0])
  }
})

test('Supporters call the selected rider by name and react to the current course, crash and sprint', () => {
  const race = new Race(new Course(), freshProfile(), 40)
  assert.equal(sectionFor(race, undefined, false, 0.5), 'grid')
  race.phase = 'running'
  for (const avatar of playable) {
    race.player.avatar = avatar
    assert.equal(sectionFor(race, 'lap', false, 0.1), roster[avatar].name.toLowerCase())
  }
  assert.equal(sectionFor(race, 'last', false, 0.82), 'bellLap')
  assert.equal(sectionFor(race, 'splash', false, 0.6), 'splash')
  race.player.surface = 'mud'
  assert.equal(sectionFor(race, undefined, false, 0.4), 'mud')
  race.player.carry = true
  assert.equal(sectionFor(race, undefined, false, 0.2), 'carry')
  assert.equal(sectionFor(race, undefined, true, 0.1), 'sprint')
  assert.equal(sectionFor(race, 'crash', true, 0.4), 'crash')
  race.player.carry = false
  race.player.surface = 'dirt'
  race.player.speed = 16
  assert.equal(sectionFor(race, 'boost', false, 0.2), 'cheer')
  assert.equal(sectionFor(race, 'bump', false, 0.2), 'contact')
  assert.equal(sectionFor(race, undefined, false, 0.2), 'banter')
  race.player.chasing = true
  assert.equal(sectionFor(race, undefined, false, 0.2), 'chase')
})

test('Every part of the crowd reacts locally to approaching riders, with separate flyover decks', () => {
  const race = new Race(new Course(), freshProfile(), 13)
  race.phase = 'running'
  for (const r of race.riders) r.finish = 1
  for (const s of [3, 69, 99, 127, 152, 170, 209, 228, 278, 298, 330, 355]) {
    const strength = (index: number, relative: number) => {
      const r = race.riders[index]
      r.finish = 0
      r.position = s + relative
      const result = crowdAt(race, s, 0)
      r.finish = 1
      return result
    }
    const idle = strength(0, -26)
    assert.ok(idle > 0 && strength(0, -8) > idle)
    assert.ok(strength(0, -8) < strength(0, 0))
    assert.ok(strength(0, 12) > idle)
    assert.equal(strength(0, 24), idle)
    assert.ok(strength(3, 0) > idle)
    assert.ok(strength(0, 0) > strength(3, 0))
  }
  race.player.finish = 0
  race.player.position = race.course.bridge
  assert.ok(crowdAt(race, race.course.bridge, 0) > crowdAt(race, race.course.tunnel, 0))
})
test('Banter pairs alternate visible speakers and every recording lines up with its caption', () => {
  let end = 0
  const heard = new Set()
  let previous
  for (let t = 0; t < 88; t += 0.02) {
    const current = banterAt(t)
    if (!current) {
      previous = undefined
      continue
    }
    assert.ok(current.left > 0 && current.age >= 0)
    assert.ok(playable.includes(current.line[0]))
    assert.notEqual(current.line[0], current.other)
    if (previous !== current.line) {
      assert.ok(!heard.has(current.line))
      assert.ok(Math.abs(current.line[2] - end) < 0.001)
      end += current.line[3]
      heard.add(current.line)
    }
    previous = current.line
  }
  assert.equal(heard.size, lines.length)
  assert.ok(Math.abs(end - 32.42) < 0.001)
  assert.equal(banterAt(3)?.line[0], 3)
  assert.equal(banterAt(4.7)?.line[0], 0)
  assert.equal(banterAt(4.7, 0.1), undefined)
  assert.equal(banterAt(91)?.line[0], 3)
})
