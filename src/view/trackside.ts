import type { Frame } from '../game/course.ts'
import * as T from 'three'
import type { Race } from '../game/race.ts'
import type { Film, PhotoSpot } from '../game/photos.ts'
import type { Stage } from './stage.ts'
import { PrintPass } from './print.ts'
import { pressPoint } from '../game/photographer.ts'
import { Ink } from './ink.ts'
import { weatherFX } from './weather.ts'

const size = 816
type Exposure = NonNullable<ReturnType<Film['expose']>>

// Cull whole bikes in the foreground of the print instead of slicing
// riders with the near plane. Keep racers flanking or behind the subject.
export function frameRiders({ course, player }: Race, site: PhotoSpot) {
  const pos = course.frame(player.position, player.side)
  const stand = pressPoint(course, site)
  const range = Math.hypot(stand.x - pos.x, stand.z - pos.z)
  const ux = (stand.x - pos.x) / range,
    uz = (stand.z - pos.z) / range
  return (other: Frame) => {
    const dx = other.x - pos.x,
      dz = other.z - pos.z
    const depth = dx * ux + dz * uz
    const across = Math.abs(dx * uz - dz * ux)
    return depth <= 0.26 || (depth < 0.86 && across > 1.66)
  }
}

// Shoot a second view of the live geometry before the UI goes on. Keep a
// fixed-size target so turning the phone doesn't crop the rider or resize
// the racing camera. Only shutter frames pay for an extra pass.
export class TracksideCamera {
  private readonly lens = new T.PerspectiveCamera(39, 1, 0.3, 340)
  private readonly print = new PrintPass()
  private readonly negative = new T.WebGLRenderTarget(size, size, { depthBuffer: false })

  shoot(stage: Stage, race: Race, film: Film, shot: Exposure, fill: T.DirectionalLight) {
    const { renderer, scene, sky } = stage
    const { site, info, score } = shot
    const { course, player: p, weather, time } = race
    const f = course.frame(p.position, p.side)
    const perch = pressPoint(course, site)
    const near = this.lens
    const lap = info.lap - 1
    const aim = f.yaw + p.yaw
    const center = new T.Vector3(
      f.x + 0.22 * Math.cos(aim),
      f.y + 1.73 + p.jump * 0.69 + p.onFoot * 0.26,
      f.z + 0.22 * Math.sin(aim),
    )
    const direction = new T.Vector3(perch.x - center.x, 0, perch.z - center.z)
    const range = direction.length()
    direction.normalize()
    // Move down the sightline and widen the lens together. This makes
    // the front tyre loom, but leaves room for the rear wheel and the sky.
    const distance = T.MathUtils.clamp(range * 0.59, 4.42, 5.42)
    near.position.copy(center).addScaledVector(direction, distance)
    near.position.y =
      f.y + (perch.y - f.y) * Math.min(1, distance / range) + [0.92, 2.18, 0.69, 1.56][lap] + p.jump * 0.16
    // Look over the inside of a high bank when the rider hugs that tape.
    const bank = course.mountain ? T.MathUtils.smoothstep(p.side * site.side, f.width - 2, f.width - 0.25) : 0
    near.position.y += bank * T.MathUtils.smoothstep(Math.abs(f.bend), 0.072, 0.188) * 3.66
    const height = [5.93, 6.91, 5.57, 6.15][lap] + p.jump * 0.58 + p.onFoot * 0.84
    near.fov = (2 * Math.atan(height / (2 * near.position.distanceTo(center))) * 180) / Math.PI
    // Keep the road under the tyres all the way to the bottom edge.
    // A fixed distance in front of the rider clips low, wide frames.
    near.near =
      bank > 0.45
        ? distance - 1.9
        : course.deckAt(p.position) || course.runUpAt(p.position, 2, 4)
          ? distance - 2.73
          : distance * 0.354
    near.lookAt(center)
    near.rotateZ(site.side * [0.074, -0.039, 0.116, -0.087][lap])
    near.updateProjectionMatrix()
    const fog = scene.fog as T.Fog
    // Sponsor boards face the grandstand. Omit nearby backs and
    // the reverse of the lettering when the lens is on the other side.
    const signs = stage.photoSigns(center, near.position)
    const marker = stage.effects.marker
    const marked = marker.visible
    const oldNear = fog.near,
      oldFar = fog.far,
      power = fill.intensity
    const oldLight = fill.position.clone(),
      oldSky = sky.position.clone()
    const scale = sky.scale.clone()
    try {
      fog.near = distance + 6
      fog.far = distance + (weather === 'Mist' ? 43 : course.beach ? 124 : 78)
      sky.position.copy(near.position)
      sky.scale.setScalar(1)
      fill.position.copy(direction).multiplyScalar(7)
      fill.position.y = 3
      fill.intensity = 1.34
      stage.showRail(site, false)
      for (const sign of signs) sign.visible = false
      marker.visible = false
      stage.effects.press.visible = false
      stage.downtown?.update(near, race)
      this.print.draw(renderer, scene, near, 1, weather, size, size, this.negative)
    } finally {
      stage.downtown?.update(stage.active, race)
      stage.showRail(site, true)
      for (const sign of signs) sign.visible = true
      marker.visible = marked
      stage.effects.press.visible = true
      fill.position.copy(oldLight)
      fill.intensity = power
      fog.near = oldNear
      fog.far = oldFar
      sky.position.copy(oldSky)
      sky.scale.copy(scale)
      renderer.setRenderTarget(null)
    }
    const pixels = new Uint8Array(size * size * 4)
    film.developing = renderer
      .readRenderTargetPixelsAsync(this.negative, 0, 0, size, size, pixels)
      .then(() => {
        const image = document.createElement('canvas')
        image.width = image.height = size
        const c = image.getContext('2d')!
        const photo = c.createImageData(size, size)
        for (let y = 0; y < size; y++) {
          const offset = 4 * size * (size - 1 - y)
          photo.data.set(pixels.subarray(offset, offset + 4 * size), y * size * 4)
        }
        c.putImageData(photo, 0, 0)
        const vignette = c.createRadialGradient(size / 2, size / 2, size * 0.29, size / 2, size / 2, size * 0.72)
        vignette.addColorStop(0, '#ffefce00')
        vignette.addColorStop(0.73, '#4617310c')
        vignette.addColorStop(1, '#25152d63')
        c.fillStyle = vignette
        c.fillRect(0, 0, size, size)
        weatherFX(new Ink(c), weather, size, size, time)
        film.develop({ ...info, score, image })
      })
      .catch((error) => console.warn('Race photo unavailable', error))
  }
}
