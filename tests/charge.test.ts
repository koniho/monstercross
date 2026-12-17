import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Course } from '../src/game/course.ts'
import { drinkSeconds, Feedback, tabSnap } from '../src/game/feedback.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { neutral } from '../src/game/rider.ts'

const course = new Course()

for (const carry of [false, true]) {
  test('Only spending a can starts the drink inset ' + (carry ? 'on foot' : 'on the bike'), () => {
    const race = new Race(course, freshProfile(), 335)
    const fx = new Feedback()
    race.riders.length = 1
    race.phase = 'running'
    const r = race.player
    Object.assign(r, { position: 90, speed: 12, launched: true, side: 0, cans: 1 })
    const drink = () => {
      race.tick({ ...neutral(), pedal: true, boost: true, carry })
      for (const event of race.events.splice(0)) fx.fire(event, race)
    }
    fx.fire({ kind: 'boost', rider: 1, value: 0 }, race)
    fx.fire({ kind: 'drink', rider: 0, value: 1 }, race)
    fx.fire({ kind: 'boost', rider: 0, value: 1 }, race)
    assert.equal(fx.drinkAge, undefined)
    drink()
    assert.equal(r.cans, 0)
    assert.ok(r.boost && r.carry === carry)
    assert.equal(fx.drinkAge, 0)
    fx.age(tabSnap)
    drink()
    assert.equal(fx.drinkAge, tabSnap)
    fx.age(drinkSeconds - tabSnap)
    assert.equal(fx.drinkAge, undefined)
    r.boost = 0
    drink()
    assert.equal(fx.drinkAge, undefined)
  })
}

test('Only player crashes and finishes interrupt a drink', () => {
  const race = new Race(course, freshProfile(), 335)
  const fx = new Feedback()
  for (const kind of ['crash', 'finish'] as const) {
    fx.fire({ kind: 'boost', rider: 0, value: 0 }, race)
    fx.age(0.5)
    fx.fire({ kind, rider: 1, value: 0 }, race)
    assert.equal(fx.drinkAge, 0.5)
    fx.fire({ kind, rider: 0, value: 0 }, race)
    assert.equal(fx.drinkAge, undefined)
  }
})
