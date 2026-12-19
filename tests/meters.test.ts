import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { newRider } from '../src/game/rider.ts'
import { gold, pink, teal, aqua, empty } from '../src/palette.ts'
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
  assert.equal(draw(), bars)
  r.crash = 0
  r.finish = 73
  assert.equal(draw(), 0)
})

function measureMeter(r: ReturnType<typeof newRider>) {
  const panels: { width: number; color: string }[] = []
  const g = {
    c: { save() {}, translate() {}, scale() {}, restore() {} },
    plate() {},
    panel(_x: number, _y: number, width: number, _h: number, color: string, skew: number) {
      if (color !== empty) panels.push({ width: width - skew, color })
    },
  } as unknown as Ink
  return (motion = true) => {
    panels.length = 0
    assert.ok(effortMeter(g, r, 100, 200, 1, motion) > 0)
    const width = panels.reduce((sum, p) => sum + p.width, 0)
    return { color: panels[0]?.color, width }
  }
}

test('Stamina handups show the gain, linger at full and respect reduced motion', () => {
  const r = newRider(0, 0, 0, 0)
  const draw = measureMeter(r)
  r.staminaPickup = { from: 0.25, age: 0 }
  const full = draw(false)
  assert.equal(draw().width, full.width / 4)
  assert.equal(draw().color, aqua)
  r.staminaPickup.age = 0.18
  assert.equal(draw().width, full.width * 0.625)
  r.staminaPickup.age = 0.36
  assert.equal(draw().width, full.width)
  r.staminaPickup.age = 1
  assert.deepEqual(draw(), full)
  r.staminaPickup = undefined
  assert.equal(effortMeter({} as Ink, r, 100, 200, 1), 0)
})

test('A fall flashes red and white, then drains smoothly to the exact remaining stamina', () => {
  const r = newRider(0, 0, 0, 0)
  const duration = 0.76
  const measure = measureMeter(r)
  const draw = (age: number, motion = true) => {
    r.crash = duration - age
    return measure(motion)
  }
  r.staminaAtFall = { value: 1, duration }
  r.stamina = 0
  r.exhausted = true
  const full = draw(0)
  assert.equal(full.color, '#ff2838')
  assert.deepEqual(draw(0.08), full)
  const white = draw(0.12)
  assert.equal(white.color, '#ffffff')
  assert.ok(white.width < full.width)
  const middle = draw(0.275)
  assert.equal(middle.color, pink)
  assert.ok(Math.abs(middle.width - full.width / 2) < 1e-9)
  assert.deepEqual(draw(0.275), middle, 'pausing holds the frame')
  assert.equal(draw(0.46).width, 0)
  assert.equal(draw(0, false).width, 0)
  r.exhausted = false
  r.staminaAtFall = { value: 0.8, duration }
  r.stamina = 0.56
  const start = draw(0)
  const end = draw(0.5)
  assert.ok(Math.abs(end.width - start.width * 0.7) < 1e-9)
  assert.equal(end.color, teal)
  assert.deepEqual(draw(0, false), end)
})
