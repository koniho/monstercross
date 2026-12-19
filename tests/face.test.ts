import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { roster } from '../src/game/profile.ts'
import { Batch } from '../src/view/batch.ts'
import { face } from '../src/view/courier.ts'
import { finishPose } from '../src/view/finish.ts'

test('Teeth and tongue stay within the lip line through sprints and finish reactions', () => {
  const rig = new Batch(false)
  const matrix = new Matrix4()
  const point = new Vector3()
  const ray = new Raycaster(new Vector3(), new Vector3(-1, 0, 0))
  for (const id of roster.keys()) {
    for (const place of [0, 1, 2, 5]) {
      for (const time of [0.5, 1.1, 1.4, 1.65, 2.2, 2.8]) {
        rig.begin()
        face(rig, id, true, time, place ? finishPose(place, time, 1) : undefined, !place, 0)
        rig.end()
        const mouth = rig.instances('mouth')!
        mouth.computeBoundingSphere()
        const vertices = mouth.geometry.getAttribute('position')
        // The first strip is the mouth opening. Each accent should sit
        // just above its surface, including at the corners of a frown.
        for (let layer = 1; layer < mouth.count; layer++) {
          mouth.getMatrixAt(layer, matrix)
          for (let i = 0; i < vertices.count; i++) {
            point.fromBufferAttribute(vertices, i).applyMatrix4(matrix)
            ray.ray.origin.set(1, point.y, point.z)
            const ink = ray.intersectObject(mouth, false).find((hit) => hit.instanceId === 0)
            const pose = `${roster[id].name}, place ${place} at ${time}s`
            assert.ok(ink, 'Outside the mouth on ' + pose)
            const depth = point.x - ink.point.x
            assert.ok(depth > 0 && depth < 0.004, 'Detached mouth detail on ' + pose)
          }
        }
      }
    }
  }
  rig.dispose()
})
