import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { FrameBudget, type Quality } from '../src/view/frameBudget.ts'

function ride(budget: FrameBudget, count: number, dt: number | ((i: number) => number), mobile = true) {
  let quality: Quality = 'high'
  for (let i = 0; i < count; ++i) quality = budget.update(mobile, typeof dt === 'number' ? dt : dt(i))
  return quality
}

test('A shutter stall, background gap or slow menu does not drop race quality', () => {
  const b = new FrameBudget()
  assert.equal(ride(b, 60, 1 / 30, false), 'high')
  assert.equal(
    ride(b, 120, (i) => (i % 10 === 0 ? 0.09 : 1 / 60)),
    'high',
  )
  assert.equal(ride(b, 60, 0.15), 'high')
  assert.equal(ride(b, 60, 0), 'high')
  assert.equal(ride(b, 17, 1 / 30), 'high')
  assert.equal(b.update(false, 0.03), 'high')
  assert.equal(
    ride(b, 30, (i) => (i < 17 ? 1 / 30 : 1 / 60)),
    'high',
  )
})

test('Sustained missed refreshes move down one tier per window and never below Performance', () => {
  const b = new FrameBudget()
  assert.equal(ride(b, 29, 1 / 40), 'high')
  assert.equal(b.update(true, 1 / 40), 'balanced')
  assert.equal(
    ride(b, 30, (i) => (i < 18 ? 1 / 40 : 1 / 60)),
    'performance',
  )
  assert.equal(ride(b, 120, 1 / 30), 'performance')
  assert.equal(ride(b, 30, 1 / 60, false), 'high')
  assert.equal(b.update(true, 1 / 60), 'performance')
})

test('Scattered missed frames require two slow windows with a real loss in frame rate', () => {
  const b = new FrameBudget()
  const uneven = (i: number) => (i % 6 === 0 ? 1 / 30 : 1 / 60)
  assert.equal(ride(b, 30, uneven), 'high')
  assert.equal(
    ride(b, 60, (i) => (i % 6 === 0 ? 1 / 30 : 1 / 100)),
    'high',
  )
  assert.equal(ride(b, 30, uneven), 'high')
  assert.equal(ride(b, 30, uneven), 'balanced')
})

test('Recovery takes eight steady seconds per tier at both 60 and 120 Hz', () => {
  for (const hz of [60, 120]) {
    const b = new FrameBudget()
    assert.equal(ride(b, 60, 1 / 30), 'performance')
    assert.equal(ride(b, hz * 8 - 1, 1 / hz), 'performance')
    assert.equal(b.update(true, 1 / hz), 'balanced')
    assert.equal(ride(b, hz * 8 - 1, 1 / hz), 'balanced')
    assert.equal(b.update(true, 1 / hz), 'high')
  }
})

test('Menu time and rough riding break the continuous recovery window', () => {
  const b = new FrameBudget()
  assert.equal(ride(b, 30, 1 / 30), 'balanced')
  assert.equal(ride(b, 450, 1 / 60), 'balanced')
  assert.equal(ride(b, 1200, 1 / 60, false), 'high')
  assert.equal(ride(b, 450, 1 / 60), 'balanced')
  assert.equal(
    ride(b, 30, (i) => (i % 6 === 0 ? 1 / 30 : 1 / 60)),
    'balanced',
  )
  assert.equal(ride(b, 450, 1 / 60), 'balanced')
  assert.equal(ride(b, 30, 1 / 60), 'high')
})

test('A failed High trial delays only High retries and backs off to a minute at most', () => {
  const b = new FrameBudget()
  assert.equal(ride(b, 30, 1 / 30), 'balanced')
  for (const seconds of [8, 24, 60, 60]) {
    assert.equal(ride(b, seconds * 60 - 1, 1 / 60), 'balanced')
    assert.equal(b.update(true, 1 / 60), 'high')
    assert.equal(ride(b, 60, 1 / 30), 'performance')
    assert.equal(ride(b, 480, 1 / 60), 'balanced')
  }
})
