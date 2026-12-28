import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Box3, InstancedMesh, Matrix4 } from 'three'
import { axleHeight, contactLead, frontAxle, plankDepth, rearAxle, riderScale } from '../src/game/barriers.ts'
import { planks, TrainingField } from '../src/game/field.ts'
import { roster } from '../src/game/profile.ts'
import { barContact, newRider, STEP } from '../src/game/rider.ts'
import { Batch } from '../src/view/batch.ts'
import { bike, builds, cyclist } from '../src/view/bike.ts'
import { stopPose } from '../src/view/stop.ts'
import { tumblePose } from '../src/view/tumble.ts'

test('Only a front-wheel stoppage sends the rider over the bars', () => {
  const rider = newRider(0, 0, 0, 0)
  for (const sand of [false, true]) {
    rider.crash = 0.81
    rider.sandFallTime = sand ? rider.crash : 0
    assert.equal(tumblePose(rider), undefined)
  }
})

test('The roll stays short of the next plank and the return dive clears the first with all limbs and gear', () => {
  const field = new TrainingField()
  const rig = new Batch(false)
  const bare = new Batch(false)
  const matrix = new Matrix4()
  const bounds = new Box3()
  const levels = [0, 0, 0, 0]
  for (const [id, build] of builds.entries()) {
    const r = newRider(id, 0, 0, 0)
    r.boardHit = true
    r.passedBoard = planks[0].x
    // The bike stays on the approach side. Skip its instances and
    // measure the actual articulated rider drawn above the stripe.
    bare.begin()
    bike(bare, roster[id], 0, 0, 0, 0, levels, true, build.seat, r.cans > 0)
    bare.end()
    const counts = new Map(bare.children.map((m) => [(m as InstancedMesh).geometry, (m as InstancedMesh).count]))
    for (const angle of [0, -0.2, 0.2, -0.55, 0.55, -1.12, 1.12]) {
      // Measure on the plank normal, from alternating sides in the practice field.
      const lip = (contactLead - plankDepth / 2) * Math.cos(angle)
      r.position = r.passedBoard - (id % 2 ? -1 : 1) * (lip + plankDepth / 2)
      r.travelYaw = r.yaw = angle + (id % 2 ? Math.PI : 0)
      const f = field.frame(r.position)
      // At upgraded speeds a short throw can still have a long recovery.
      for (const [difficulty, impact, distance] of [
        [0, 0, -1],
        [5, 0, -1],
        [5, 1, -0.5],
        [0, 0, 0],
        [5, 0, 0],
        [0, 0.5, 0.5],
        [0, 1, 1],
        [5, 1, 1],
      ]) {
        r.barImpact = impact
        r.barThrow = distance
        r.overBars = (0.76 - 0.057 * difficulty) * 1.3 * (1 + impact * 1.5)
        let crossed = false
        for (let tick = 0; tick * STEP < r.overBars; tick++) {
          r.crash = r.overBars - tick * STEP
          rig.begin()
          const stop = stopPose(field, r, f, 0.049, 0, 0, tumblePose(r)!.land)
          rig.push(0, 0.049, 0, 0, -angle, 0, riderScale)
          cyclist(rig, r, tick * STEP, levels, true, undefined, 0, false, field, false, undefined, stop)
          rig.pop()
          rig.end()
          for (const mesh of rig.children as InstancedMesh[]) {
            const geo = mesh.geometry
            if (!geo.boundingBox) geo.computeBoundingBox()
            for (let i = counts.get(geo) ?? 0; i < mesh.count; i++) {
              mesh.getMatrixAt(i, matrix)
              bounds.copy(geo.boundingBox!).applyMatrix4(matrix)
              if (bounds.min.y <= 0.763)
                assert.ok(bounds.max.x < lip + 9.5, `${roster[id].name} reaches the second plank on tick ${tick}`)
              if (bounds.max.x < lip || bounds.min.x > lip + plankDepth) continue
              if (tick * STEP > barContact(r.overBars) && mesh === rig.instances('boot')) crossed = true
              assert.ok(bounds.min.y > 0.763, `${roster[id].name} clips the plank on tick ${tick} at ${bounds.min.y}`)
            }
          }
        }
        assert.ok(crossed)
      }
    }
  }
})

test('The front hub stays put, the rear kicks up, and the rider passes the bars before impact', () => {
  for (const yaw of [0, Math.PI]) {
    for (const duration of [0.76, 0.76 - 5 * 0.057, 0.96, 0.96 - 5 * 0.045]) {
      const r = newRider(0, 0, 0, 0)
      r.travelYaw = yaw
      r.overBars = 1.3 * duration
      let rear = 0
      let angle = 0
      for (let tick = 0; tick * STEP <= r.overBars; tick++) {
        r.crash = r.overBars - tick * STEP
        const pose = tumblePose(r)!
        const { bikeX, bikeY, pitch, rotation, x, z, release } = pose
        const c = Math.cos(pitch),
          s = Math.sin(pitch)
        assert.ok(Math.abs(bikeX + frontAxle * c - axleHeight * s - frontAxle) < 1e-6)
        assert.ok(Math.abs(bikeY + frontAxle * s + axleHeight * c - axleHeight) < 1e-6)
        rear = Math.max(rear, bikeY + rearAxle * s + axleHeight * c)
        assert.ok(rotation <= angle + 1e-8, 'the roll never rewinds')
        angle = rotation
        if (tick * STEP === barContact(r.overBars)) {
          assert.ok(rotation < -2.3 && x > frontAxle + 3 && release === 1)
          assert.ok(pitch < -1.3 && Math.abs(pose.roll) < 0.4)
          assert.ok(z * Math.cos(yaw) > 0.9)
        }
        // The shoulder takes the impact before the frame falls flat.
        // This order must survive even the shortest rival crash.
        if (tick === Math.round((barContact(r.overBars) * 1.32) / STEP)) {
          assert.ok(pitch < -1.25 && Math.abs(pose.roll) < 0.45)
          assert.ok(pose.bank * Math.cos(yaw) < -0.45 && pose.sweep < 0.65)
        }
        if (tick === Math.round((barContact(r.overBars) * 1.68) / STEP)) {
          assert.ok(Math.abs(pose.roll) > 1.3, 'the frame settles on its side before the rider collects it')
        }
      }
      assert.ok(rear > 2.55 && angle < -6.25)
      r.crash = 0
      assert.equal(tumblePose(r), undefined)
    }
  }
})
