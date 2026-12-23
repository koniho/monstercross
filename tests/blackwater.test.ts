import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Mesh, Raycaster, Vector3 } from 'three'
import { bowlCrowd } from '../src/game/atmosphere.ts'
import { Course, treads } from '../src/game/course.ts'
import { freshProfile } from '../src/game/profile.ts'
import { Race } from '../src/game/race.ts'
import { RaceCamera, screenOffset } from '../src/view/camera.ts'
import { creek, polder } from '../src/view/wetland.ts'

const forward = new Course(false, 4)
const reverse = new Course(false, 4, true)

test('The meadow is continuous behind the grid and dips below water at the creeks and bogs', () => {
  const terrain = { points: [], indices: [], colors: [], uv: [] }
  polder(terrain)
  const floor = new Mesh(new BufferGeometry())
  floor.geometry.setAttribute('position', new Float32BufferAttribute(terrain.points, 3))
  floor.geometry.setIndex(terrain.indices)
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  function submerged(x: number, z: number) {
    ray.ray.origin.set(x, 1, z)
    const [hit] = ray.intersectObject(floor)
    assert.ok(hit, `Missing ground at ${x}, ${z}`)
    return hit.point.y < -0.09
  }
  for (let x = -40; x <= 6; x += 2) {
    for (const z of [35, 39, 42]) assert.ok(!submerged(x, z))
    assert.ok(submerged(x, creek(x, true)))
  }
  for (const { start, end } of forward.bogs) {
    const { x, z } = forward.frame((start + end) / 2)
    assert.ok(submerged(x, z))
  }
})

test('Blackwater climbs the full width of De Bult and leaves its sandy back clear for a remount', () => {
  const { start, crest, end } = forward.bowl!
  const top = forward.frame(crest)
  assert.ok(Math.abs(top.x) < 15 && top.z < -30 && top.y >= 14)
  assert.equal(treads(forward.hillSteps[0]).count, 32)
  assert.ok((top.y - forward.height(start)) / (crest - start) > 0.55)
  assert.ok(forward.frame(crest + 12).slope < -0.45)
  for (let s = start + 0.25; s < end; s += 0.5) {
    const back = reverse.length - s
    if (s < crest) {
      assert.ok(forward.width(s) > 5 && Math.abs(forward.curvature(s)) < 0.02)
      for (const side of [-5, 0, 5]) {
        assert.ok(forward.stairs(s, side))
        assert.equal(reverse.flightAt(back, -side), reverse.hillSteps[0])
        assert.ok(!reverse.stairs(back, -side))
      }
    } else {
      for (const side of [-3, 0, 3]) {
        assert.equal(forward.flightAt(s, side), undefined)
        assert.equal(reverse.flightAt(back, -side), undefined)
      }
      if (s < crest + 5) assert.equal(forward.surface(s), 'dirt')
      if (s > crest + 7 && s < crest + 40) assert.equal(forward.surface(s), 'sand')
    }
  }
})

test('Both chutes fall to the outside and cut a fast rut only after tyres pass', () => {
  for (const c of [forward, reverse]) {
    const { mud } = new Race(c, freshProfile(), 1)
    const [a, b] = c.traverses
    assert.ok(a.grade * b.grade < 0)
    for (const t of [a, b]) {
      const s = (t.start + t.end) / 2
      const inside = Math.sign(c.curvature(s, 5))
      assert.ok(c.camber(s) * inside > 0.3)
      assert.ok(c.height(s, 3 * inside) > c.height(s, -3 * inside) + 1.8)
      assert.equal(mud.best(s, 0), undefined)
      mud.roll(s - 2, 0, s + 2, 0)
      assert.ok(mud.strength(s, 0) > 0.57)
      assert.ok(mud.strength(s, 1.15) < 0.01)
      assert.ok(Math.abs(mud.best(s, 0)!) < 0.25)
    }
    const bog = c.bogs[0].start + 5
    mud.roll(bog - 2, 0, bog + 2, 0)
    assert.ok(mud.strength(bog, 0) < 0.41)
  }
})

test('Four washboard rollers, two separated crossings and a cobbled meadow lead to a smooth finish', () => {
  const c = forward
  const [east, west] = c.flyovers
  assert.ok(east.tunnel! < east.foot && west.tunnel! > west.end)
  const peaks: number[] = []
  for (let s = c.boards[1]; s < east.tunnel!; s += 0.25) {
    const y = c.height(s)
    if (y > 0.7 && y > c.height(s - 0.25) && y >= c.height(s + 0.25)) peaks.push(s)
  }
  assert.equal(peaks.length, 4)
  for (const s of peaks) assert.ok(c.height(s - 3.5) < 0.1 && c.height(s + 3.5) < 0.1)
  assert.equal(c.bogs.length, 3)
  assert.equal(c.surface(c.bogs[1].end + 12), 'cobbles')
  for (let s = -14; s < 20; s++) {
    assert.equal(c.surface(s), 'asphalt')
    assert.ok(Math.abs(c.curvature(s)) < 0.01)
  }
})

test('The crowd swells on the physical steps and recedes before the muddy return', () => {
  for (const c of [forward, reverse]) {
    const race = new Race(c, freshProfile(), 1)
    const { foot, crest } = c.hillSteps[0]
    race.player.position = crest
    assert.equal(bowlCrowd(race), 0)
    race.phase = 'running'
    const at = (s: number) => {
      race.player.position = c.length + s
      return bowlCrowd(race)
    }
    assert.equal(at(c.flyovers[0].top), 0)
    assert.ok(at(foot) > 0.6 && at(foot) < at((foot + crest) / 2))
    assert.equal(at(crest), 1)
    assert.equal(at(crest + (c.reverse ? -45 : 45)), 0)
  }
})

test('Schelde shows the ramp in profile both ways, with no swing in the tunnel or with reduced motion', () => {
  for (const c of [forward, reverse]) {
    const bridge = c.flyovers.find((span) => span.name === 'Schelde')!
    const race = new Race(c, freshProfile(), 1)
    const r = race.player
    for (const touch of [false, true]) {
      const aspect = touch ? 844 / 390 : 16 / 9
      for (const speed of [6, 29]) {
        const cam = new RaceCamera()
        Object.assign(r, { launched: true, speed, side: 1.5 })
        let bearing: number | undefined
        for (let s = bridge.foot - 42; s <= bridge.end + 32; s += speed / 60) {
          r.position = s
          const view = cam.update(race, aspect, touch, true, 1 / 60, true)
          if (bearing !== undefined) assert.ok(Math.abs(view.bearing! - bearing) < 0.014)
          bearing = view.bearing!
          if (s < bridge.foot || s > bridge.end) continue
          const here = c.frame(s, r.side)
          const rider = screenOffset(view, here)
          const road = screenOffset(view, here, c.frame(s + 3, r.side))
          assert.ok(Math.abs(road.x - rider.x) > 1.8)
          if (s > bridge.foot + 2 && s < bridge.crest - 6) assert.ok(road.y < rider.y)
          if (s > bridge.drop + 2 && s < bridge.end - 6) assert.ok(road.y > rider.y)
          const exit = screenOffset(view, here, c.frame(s + 9))
          assert.ok(Math.abs(exit.x) < (view.height * aspect) / 2 && Math.abs(exit.y) < view.height / 2)
        }
        r.position = bridge.top
        const still = cam.update(race, aspect, touch, true, 1 / 60, false)
        assert.equal(still.pitch, 0)
        assert.equal(Math.abs(still.bearing!), 0)
      }
      r.position = bridge.tunnel!
      const under = new RaceCamera().update(race, aspect, touch, true, 1 / 60, true)
      assert.equal(under.pitch, 0)
      assert.equal(Math.abs(under.bearing!), 0)
    }
  }
})

test('The lens eases from a steep climb to a visible drop on both desktop and mobile', () => {
  for (const c of [forward, reverse])
    for (const touch of [false, true]) {
      const race = new Race(c, freshProfile(), 1)
      const cam = new RaceCamera()
      const aspect = touch ? 844 / 390 : 16 / 9
      const dir = c.reverse ? -1 : 1
      const r = race.player
      Object.assign(r, { launched: true, speed: 15, side: 0 })
      let bearing = 0
      // Start on level ground before the Schelde approach and follow the
      // whole handoff between the bridge and De Bult, in either direction.
      for (let d = -160; d <= 160; d += r.speed / 60) {
        r.position = c.bowl!.crest + d
        const view = cam.update(race, aspect, touch, true, 1 / 60, true)
        assert.ok(Math.abs(view.bearing! - bearing) < 0.012)
        bearing = view.bearing!
        if (d * dir !== -14 && d * dir !== 11) continue
        const here = c.frame(r.position)
        const next = screenOffset(view, here, c.frame(r.position + 4 * dir))
        const dy = next.y - screenOffset(view, here).y
        assert.ok(view.pitch! > 0.9)
        assert.ok(d * dir < 0 ? dy < -2 : dy > 1.4)
      }
      r.position = c.bowl!.crest
      const still = cam.update(race, aspect, touch, true, 1 / 60, false)
      assert.equal(still.pitch, 0)
      assert.equal(Math.abs(still.bearing!), 0)
    }
})
