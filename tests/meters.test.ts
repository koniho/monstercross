import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { newRider } from '../src/game/rider.ts'
import { gold, pink, teal, aqua } from '../src/palette.ts'
import type { Ink } from '../src/view/ink.ts'
import { effortMeter } from '../src/view/meters.ts'

test('Effort appears during sprint, recovery and boost. Full stamina leaves no empty plate.', () => {
  const r = newRider(0, 0, 0, 0)
  const marks: string[] = []
  const g = {
    c: { save() {}, translate() {}, scale() {}, restore() {} },
    plate() {
      marks.push('plate')
    },
    rect(_x: number, _y: number, _w: number, _h: number, color: string) {
      marks.push(color)
    },
    panel(_x: number, _y: number, _w: number, _h: number, color: string) {
      marks.push(color)
    },
  } as unknown as Ink
  const draw = () => {
    marks.length = 0
    return effortMeter(g, r, 100, 200, 1)
  }
  r.speed = 12
  assert.equal(draw(), 0)
  assert.deepEqual(marks, [])
  r.sprint = true
  const bars = draw()
  assert.equal(marks.filter((x) => x === gold).length, 12)
  r.sprint = false
  r.stamina = 0.5
  assert.equal(draw(), bars)
  assert.equal(marks.filter((x) => x === teal).length, 6)
  r.exhausted = true
  r.stamina = 0.1
  r.boost = r.boostTime = 1
  assert.ok(draw() > bars)
  assert.ok(marks.includes(pink) && marks.includes(aqua))
  r.stamina = 1
  r.exhausted = false
  const strip = draw()
  assert.ok(strip > 0 && strip < bars)
  assert.ok(marks.includes(aqua) && !marks.includes(teal))
  r.boost = 0
  assert.equal(draw(), 0)
  assert.deepEqual(marks, [])
  r.stamina = 0.3
  r.crash = 0.5
  assert.equal(draw(), 0)
  r.crash = 0
  r.finish = 73
  assert.equal(draw(), 0)
})
