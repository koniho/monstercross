import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Frustum, InstancedMesh } from 'three'
import { Course } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { Effects } from '../src/view/effects.ts'

test('Compact crowds reuse their pose while the handup volunteers and photo camera stay live', () => {
  const race = new Race(new Course(), freshProfile())
  const effects = new Effects()
  const view = new Frustum()
  effects.people.quality = 'performance'
  let poses = 0
  effects.spectators = [
    {
      s: 0,
      draw(b) {
        b.box('#123456', ++poses, 0, 0, 1, 1, 1)
      },
    },
  ]
  const update = (t: number, camera?: Frustum) => effects.update(race, t, 1 / 60, true, false, camera)
  update(0, view)
  const boxes = effects.people.instances('box')!
  assert.ok(boxes.count > 1)
  const items = race.items.splice(0)
  update(1 / 60, view)
  assert.equal(poses, 1)
  assert.equal(boxes.count, 1)
  assert.equal(boxes.instanceMatrix.array[12], 1)
  race.items.push(...items)
  update(2 / 60, view)
  assert.equal(poses, 2)
  assert.ok(boxes.count > 1)
  update(2 / 60)
  assert.equal(poses, 3)
  effects.people.quality = 'high'
  update(2 / 60, view)
  update(2 / 60, view)
  assert.equal(poses, 5)
})

test('Tyre marks overwrite only the oldest wheel contacts and reset between courses', () => {
  const race = new Race(new Course(), freshProfile())
  const effects = new Effects()
  const marks = effects.children.find((child) => child instanceof InstancedMesh)!
  const step = 0.05
  race.items.length = 0
  for (const rider of race.riders) {
    rider.speed = 8
    rider.surface = 'grass'
  }
  const n = race.riders.length
  const capacity = marks.instanceMatrix.count
  const laps = capacity / n
  for (let i = 0; i < laps; i++) effects.update(race, i * step, step, false, false)
  assert.equal(marks.count, capacity)
  const before = marks.instanceMatrix.array.slice()
  marks.instanceMatrix.clearUpdateRanges()
  marks.instanceColor!.clearUpdateRanges()
  race.player.position += 8
  race.riders[1].jump = 1
  effects.update(race, laps * step, step, false, false)
  assert.equal(marks.count, capacity)
  assert.equal(marks.instanceMatrix.updateRanges.length, n - 1)
  assert.equal(marks.instanceColor!.updateRanges.length, n - 1)
  assert.notDeepEqual(marks.instanceMatrix.array.slice(0, 16), before.slice(0, 16))
  assert.deepEqual(marks.instanceMatrix.array.slice((n - 1) * 16), before.slice((n - 1) * 16))
  effects.update(new Race(new Course(), freshProfile()), 0, 0, false, false)
  assert.equal(marks.count, 0)
  assert.equal(marks.instanceMatrix.updateRanges.length, 0)
  assert.equal(marks.instanceColor!.updateRanges.length, 0)
})
