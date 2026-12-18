import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { riderScale } from '../src/game/barriers.ts'
import { InstancedMesh, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three'
import { bikeSlope, Course } from '../src/game/course.ts'
import { newRider, type Rider } from '../src/game/rider.ts'
import { turnTape } from '../src/game/turns.ts'
import { Batch } from '../src/view/batch.ts'
import { cyclist } from '../src/view/bike.ts'
import { CourseTape } from '../src/view/tape.ts'
import { Signs, tapeAndObstacles } from '../src/view/venue.ts'

const step = 1 / 60
const edge = turnTape[1]

function fixture(mobile = false) {
  const venue = new Batch(),
    riders = new Batch(false)
  venue.spatial = mobile
  riders.quality = mobile ? 'performance' : 'high'
  const tape = new CourseTape(venue)
  const knots = edge.map(({ x, z }, i) => tape.knot([x, 0.89 - 0.11 * Math.sin(((i % 4) * Math.PI) / 4), z]))
  for (const [i, p] of knots.entries()) {
    venue.occluder = i < 12 ? 42 : undefined
    if (i % 4 === 0) tape.stake(p, '#111111', '#ffffff', true)
    if (i) tape.ribbon(knots[i - 1], p, '#ff0011', 0.235, '#111111')
  }
  venue.end()
  const pose = (...bikes: Rider[]) => {
    riders.begin()
    for (const r of bikes) {
      riders.push(r.position, 0.049 + r.jump, r.side, 0, -r.yaw, 0, riderScale)
      cyclist(riders, r, 0, [0, 0, 0, 0, 0])
      riders.pop()
    }
    riders.end()
    tape.update(riders, step, true)
  }
  const boxes = () =>
    venue.children
      .filter((mesh) => mesh instanceof InstancedMesh)
      .map((mesh) => mesh.instanceMatrix.array.slice(0, mesh.count * 16))
  return { venue, tape, riders, knots, pose, boxes }
}

function at(i: number, side: number, yaw: number, id = 0) {
  return Object.assign(newRider(id, edge[i].x, edge[i].z + side, 0), { yaw })
}

test('Either tyre displaces the ribbon away from the bike, including hits on a stake from outside', () => {
  for (const sign of [-1, 1])
    for (const wheel of [-1, 1]) {
      const { pose, knots, boxes, venue } = fixture()
      const r = at(8, -0.74 * sign, (sign * wheel * Math.PI) / 2)
      const rest = boxes()
      pose(r)
      assert.ok((knots[8].at[2] - edge[8].z) * sign > 0.97)
      assert.ok(knots[7].offset * sign > 0.6 && knots[9].offset * sign > 0.6)
      assert.ok(knots[8].at[1] < knots[8].y)
      assert.equal(knots[12].offset, 0)
      const loaded = boxes()
      assert.notDeepEqual(loaded, rest)
      venue.showRail(42, false)
      assert.notDeepEqual(boxes(), loaded)
      venue.showRail(42, true)
      assert.deepEqual(boxes(), loaded)
    }
})

test('On mobile, tape flexes in its own patch and can be hidden for a photo and restored', () => {
  const { pose, knots, boxes, venue } = fixture(true)
  assert.ok(venue.children.length > 1)
  assert.ok(venue.children.every((m) => m.frustumCulled))
  const rest = boxes()
  for (const wheel of [-1, 1]) {
    pose(at(8, -0.74, (wheel * Math.PI) / 2))
    assert.ok(knots[8].offset > 0.97)
    const loaded = boxes()
    assert.notDeepEqual(loaded, rest)
    venue.showRail(42, false)
    assert.notDeepEqual(boxes(), loaded)
    venue.showRail(42, true)
    assert.deepEqual(boxes(), loaded)
    for (let i = 0; i < 45; i++) pose()
    assert.deepEqual(boxes(), rest)
  }
})

test('A curved ribbon pulls together, releases on a damped spring and settles back exactly', () => {
  const { pose, knots, boxes, tape, riders } = fixture()
  const p = knots[40]
  const r = Object.assign(newRider(3, p.x + 0.74, p.z, 0), { yaw: Math.PI })
  const rest = boxes()
  pose(r)
  assert.ok(p.at[0] < p.x - 1)
  assert.ok(knots.every((k) => k.offset >= 0))
  pose()
  assert.ok(p.offset > 0)
  const still = boxes()
  tape.update(riders, 0, true)
  assert.deepEqual(boxes(), still)
  for (let n = 0; n < 8; n++) tape.update(riders, step, true)
  assert.ok(p.offset < 0)
  for (let n = 0; n < 30; n++) tape.update(riders, step, true)
  assert.deepEqual(boxes(), rest)
  pose(r)
  riders.begin()
  riders.end()
  tape.update(riders, step, false)
  assert.deepEqual(boxes(), rest)
})

test('Rivals flex separate spans. A clear hop, parallel rider and high flyover leave the tape alone', () => {
  const { pose, knots, boxes } = fixture()
  const r = at(6, -0.74, Math.PI / 2),
    rival = at(18, -0.74, -Math.PI / 2, 4)
  const rest = boxes()
  pose({ ...r, jump: 1.6 }, { ...rival, yaw: 0 })
  assert.deepEqual(boxes(), rest)
  pose({ ...r, jump: 7 })
  assert.deepEqual(boxes(), rest)
  pose(r, rival)
  assert.ok(knots[6].offset > 1 && knots[18].offset > 1)
  assert.equal(knots[12].offset, 0)
})

test('A clear inside bend keeps its shape and the loose end of a press gate catches a wheel', () => {
  for (const [stage, s, yaw, contact] of [
    [1, 500.48, 0, false],
    [4, 74.851, -0.75, true],
  ] as const) {
    const c = new Course(false, stage)
    const venue = new Batch(),
      riders = new Batch(false),
      tape = new CourseTape(venue)
    const signs = new Signs()
    // The signs use a browser canvas. Keep the course geometry in this test.
    signs.put = () => new Mesh(new PlaneGeometry(), new MeshBasicMaterial())
    tapeAndObstacles(venue, c, signs, tape)
    venue.end()
    const r = newRider(0, s, 0.76 - c.width(s), 0)
    r.yaw = yaw
    const f = c.frame(s, r.side)
    riders.push(f.x, f.y + 0.049, f.z, 0, -f.yaw - yaw, Math.atan(bikeSlope(f, yaw)), riderScale)
    cyclist(riders, r, 0, [0, 0, 0, 0, 0])
    riders.pop()
    riders.end()
    const boxes = venue.instances('box')!.instanceMatrix
    tape.update(riders, step, true)
    assert.equal(boxes.updateRanges.length > 0, contact)
  }
})
