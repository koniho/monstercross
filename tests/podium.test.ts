import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { roster } from '../src/game/profile.ts'
import { raceStages } from '../src/game/stages.ts'
import { Rostrum } from '../src/view/rostrum.ts'
import { Batch, type XYZ } from '../src/view/batch.ts'
import { ceremony, clasp, podiumArm, podiumPose } from '../src/view/ceremony.ts'

test('The podium shows three standing finishers in results order with their feet on their own steps', () => {
  const b = new Batch(false)
  const m = new Matrix4()
  for (const id of roster.keys()) {
    const ids = [id, (id + 3) % roster.length, (id + 5) % roster.length]
    for (const t of [0, 0.2, 0.46, 0.71, 1.5, 4]) {
      b.begin()
      const poses = ceremony(b, ids, t)
      b.end()
      assert.deepEqual(
        poses.map((p) => p.id),
        ids,
      )
      const [gold, silver, bronze] = poses
      assert.ok(silver.x < gold.x && gold.x < bronze.x)
      if (t >= 1) assert.ok(gold.y > silver.y && silver.y > bronze.y)
      assert.equal(b.instances('tire')?.count ?? 0, 0)
      assert.equal(b.instances('face')!.count, 3)
      const feet = b.instances('boot')!
      assert.equal(feet.count, 6)
      for (let i = 0; i < 6; i++) {
        feet.getMatrixAt(i, m)
        const p = poses[Math.floor(i / 2)]
        assert.ok(Math.abs(m.elements[12] - p.x) < 1)
        assert.ok(Math.abs(m.elements[13] - p.y - p.scale * 0.095) < 1e-5)
      }
    }
  }
  b.dispose()
})

test('All combinations of short and tall finishers can lift their joined hands without stretching', () => {
  const distance = (a: XYZ, b: XYZ) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  for (const first of roster.keys())
    for (const other of roster.keys()) {
      if (first === other) continue
      for (const rank of [1, 2])
        for (const t of [0, 0.31, 0.53, 0.72, 0.89, 1.1, 1.5, 2.3, 3.5, 5, 7.23]) {
          const winner = podiumPose(first, 0, t)
          const rider = podiumPose(other, rank, t)
          const target = clasp(winner, rider)
          const hands = [winner, rider].map((p) => {
            const sign = p === winner ? -rider.side : rider.side
            const { top, elbow, hand } = podiumArm(p, sign, target)
            assert.ok(Math.abs(distance(top, elbow) - p.build.arm) < 1e-6)
            assert.ok(Math.abs(distance(elbow, hand) - p.build.arm) < 1e-6)
            if (t >= 1.1) assert.ok(hand[1] > top[1])
            return [p.x - hand[2] * p.scale, p.y + hand[1] * p.scale, hand[0] * p.scale] as XYZ
          })
          assert.ok(distance(hands[0], hands[1]) < 0.2)
          assert.ok(Math.abs(hands[0][1] - hands[1][1]) < 1e-6)
          assert.ok(hands[0][1] < 9.4)
        }
    }
})

test('All nine podiums have three solid coloured models with raised details and no image maps', () => {
  const stand = new Rostrum()
  const silhouettes = new Set<number>()
  for (const stage of raceStages.keys()) {
    const poses = [0, 1, 2].map((id) => podiumPose(id, id, 2))
    const previous = stand.children.slice()
    let disposed = 0
    for (const model of previous) (model as Mesh).geometry.addEventListener('dispose', () => disposed++)
    stand.draw(stage, poses)
    assert.equal(disposed, previous.length)
    assert.equal(stand.children.length, 3)
    for (const [rank, step] of stand.children.entries()) {
      assert.ok(step instanceof Mesh)
      assert.equal(step.material.map, null)
      assert.ok(step.material.vertexColors)
      const { position, color, normal, uv } = step.geometry.attributes
      assert.ok(!uv)
      assert.equal(position.count, color.count)
      assert.equal(normal.count, position.count)
      assert.ok(position.count > 100)
      if (!rank) silhouettes.add(position.count)
      step.geometry.computeBoundingBox()
      const { min, max } = step.geometry.boundingBox
      assert.ok(min.x >= -1.79 && max.x <= 1.79, 'step does not overlap its neighbour on stage ' + stage)
      assert.ok(min.z < -1 && max.z > 1)
      assert.ok(Math.abs(min.y + poses[rank].y) < 0.15)
      assert.equal(step.position.y, poses[rank].y)
      for (const x of [-0.53, 0.53]) {
        const hits = new Raycaster(new Vector3(step.position.x + x, 10, 0), new Vector3(0, -1, 0))
        step.updateMatrixWorld()
        const deck = hits.intersectObject(step)[0]
        assert.ok(Math.abs(deck.point.y - poses[rank].y) < 0.06, 'a level surface under each boot on stage ' + stage)
      }
    }
    const stable = stand.children.slice()
    stand.draw(stage, poses)
    assert.ok(stand.children.every((child, i) => stable[i] === child))
  }
  assert.equal(silhouettes.size, raceStages.length)
})
