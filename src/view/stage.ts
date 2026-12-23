import { keyText, onKeyboardChange } from '../keyboard.ts'
import { locale, onLanguageChange } from '../i18n/index.ts'
import type { Film, PhotoSpot } from '../game/photos.ts'
import { TracksideCamera, frameRiders } from './trackside.ts'
import { sandBarn } from './jingle.ts'
import { pressAccess } from './photographer.ts'
import * as T from 'three'
import { Course, bikeSlope, bikeRoll, type Weather } from '../game/course.ts'
import { clamp, mix, smooth } from '../game/math.ts'
import type { Exchange } from '../game/banter.ts'
import type { Race } from '../game/race.ts'
import { finishPose } from './finish.ts'
import { Batch } from './batch.ts'
import { Backstreets } from './backstreets.ts'
import muralURL from '../art/alley-murals.webp'
import { LowerWacker } from './wacker.ts'
import { drawTraffic } from './traffic.ts'
import { Downtown } from './downtown.ts'
import { Effects } from './effects.ts'
import { Showcase } from './showcase.ts'
import { eyeY, eyeZ, RaceCamera, frameHill, steeringProjection } from './camera.ts'
import { PrintPass } from './print.ts'
import { qualitySettings, type Quality } from './frameBudget.ts'
import { cyclist } from './bike.ts'
import { descentPose } from './descent.ts'
import { stopPose } from './stop.ts'
import { tumblePlane, tumblePose } from './tumble.ts'
import { carrySlidePose } from './slide.ts'
import { stance } from '../game/stride.ts'
import { riderScale } from './running.ts'
import { groundDetails, lawn, track, type Track } from './terrain.ts'
import { festival, Signs, tapeAndObstacles } from './venue.ts'
import { CourseTape } from './tape.ts'
import { fieldPlane, trainingGround } from './field.ts'
import { Vegas } from './vegas.ts'
import { flyovers } from './flyover.ts'

const victoryShots = {
  flap: { angle: 0.32, height: 3.73, fov: 21 },
  point: { angle: 1.25, height: 3.31, fov: 19 },
  flex: { angle: 0.12, height: 3.42, fov: 21 },
}

// Weight the uphill side of the bike without rotating its heading.
function counterLean(camber: number, yaw: number) {
  return Math.atan(camber) * Math.cos(yaw) * 0.38
}

function sky() {
  const mesh = new T.Mesh(
    new T.SphereGeometry(240, 24, 20),
    new T.ShaderMaterial({
      uniforms: {
        horizon: { value: new T.Color(0xfff7d1) },
        zenith: { value: new T.Color(0x41c8f9) },
      },
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
      varying float h;
      void main() {
        h = position.y/240.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying float h;
      uniform vec3 horizon;
      uniform vec3 zenith;
      void main() {
        gl_FragColor = vec4(mix(horizon,zenith,smoothstep(-.13,.31,h)),1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  mesh.renderOrder = -1
  return mesh
}

function sun() {
  const light = new T.DirectionalLight(0xfff3db, 2.22)
  light.position.set(-38, 78, 34)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.06
  light.shadow.bias = -0.00022
  Object.assign(light.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 1, far: 210 })
  light.shadow.camera.updateProjectionMatrix()
  return light
}
const projection = new T.Vector3()
const lookAt = new T.Vector3()
const finishTilt = new T.Euler()
const titleDirection = new T.Vector3()
const overhead = new T.Vector3(0, eyeY, eyeZ)
const highDirection = overhead.clone().normalize()

function complete(work: Generator<void>) {
  while (!work.next().done) {
    // Cold starts and live course edits need the whole image this frame.
  }
}

export class Stage {
  readonly renderer = new T.WebGLRenderer({ alpha: false, powerPreference: 'high-performance' })
  readonly scene = new T.Scene()
  readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 500)
  readonly sky = sky()
  readonly nearCamera = new T.PerspectiveCamera(39, 1, 0.2, 480)
  active: T.OrthographicCamera | T.PerspectiveCamera = this.camera
  readonly print = new PrintPass()
  readonly sun = sun()
  private readonly fill = new T.DirectionalLight(0xffeccc, 0)
  readonly hemi = new T.HemisphereLight(0xfff9ec, 0xb1bfdd, 1.91)
  readonly field = new T.Group()
  readonly effects = new Effects()
  readonly showcase = new Showcase()
  readonly peloton = new Batch(false)
  readonly contact = new Batch(
    false,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.37, depthWrite: false }),
  )
  private ground!: ReturnType<typeof lawn>
  private readonly raceCamera = new RaceCamera()
  steeringLens = steeringProjection({ height: 1 })
  private readonly frustum = new T.Frustum()
  private readonly clip = new T.Matrix4()
  private readonly riderBounds = new T.Sphere()
  quality: Quality = 'high'
  private touch = false
  private portrait = false
  private surface?: Track
  private pitch?: ReturnType<typeof trainingGround>
  private course!: Course
  private assembling?: Generator<void>
  private venue = new Batch()
  private tape!: CourseTape
  private bridges: ReturnType<typeof flyovers> = []
  downtown?: Downtown
  inAlley = false
  markerOpacity = 1
  private alleys?: Backstreets
  private wacker?: LowerWacker
  private signs = new Signs()
  private night?: Vegas
  private color?: Weather
  private trackside?: TracksideCamera
  private photoOf?: Race
  private photoAngle = 1
  width = 1
  height = 1
  scale = 1
  constructor() {
    const renderer = this.renderer
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.autoClear = false
    renderer.info.autoReset = false
    renderer.domElement.tabIndex = 0
    const describe = () =>
      renderer.domElement.setAttribute(
        'aria-label',
        keyText('MonsterCross. {J} to start, {H} for controls. Play in landscape.'),
      )
    describe()
    onLanguageChange(describe)
    onKeyboardChange(describe)
    // The opaque race image has a spare alpha channel. Preserve rider
    // coverage there for the wide camera without a second geometry pass.
    this.peloton.material.defines = { ...this.peloton.material.defines, RIDER_MASK: 1 }
    this.scene.add(this.sky, this.sun, this.fill, this.hemi, this.field, this.peloton, this.contact, this.effects)
    this.scene.fog = new T.Fog(0xf5ebcb, 42, 120)
    this.resize()
  }
  resize(touch = matchMedia('(pointer: coarse)').matches) {
    this.width = window.innerWidth
    this.height = window.innerHeight
    const { samples, ratio, width } = qualitySettings[this.quality]
    if (this.print.target.samples !== samples) {
      this.print.target.dispose()
      this.print.target.samples = samples
    }
    this.renderer.setDrawingBufferSize(this.width, this.height, Math.min(ratio, width / this.width, devicePixelRatio))
    this.frameCourse(touch)
  }
  frameCourse(touch: boolean) {
    const aspect = this.width / this.height
    this.touch = touch
    this.portrait = touch && aspect < 1
    this.nearCamera.aspect = aspect
    this.nearCamera.updateProjectionMatrix()
  }
  private frameView(size: number) {
    const aspect = this.width / this.height
    this.scale = this.height / size
    Object.assign(this.camera, {
      left: (-size * aspect) / 2,
      right: (size * aspect) / 2,
      top: size / 2,
      bottom: -size / 2,
    })
    this.camera.updateProjectionMatrix()
  }
  // Post-race screens draw their own scene, so the old venue can be
  // recycled in place. Yield between chunks so the podium stays interactive.
  private signLanguage = locale()

  preload(course: Course) {
    if (course !== this.course || this.signLanguage !== locale()) this.assembling = this.buildCourse(course)
    if (!this.assembling) return
    const until = performance.now() + 4
    while (!this.assembling.next().done) {
      if (performance.now() >= until) return
    }
    this.assembling = undefined
    // Warm the start area, its shaders and the static shadow map off
    // screen. Reuse the print buffer without touching the visible canvas.
    this.lighting(course.event.weather)
    const { x, z } = course.frame(-6)
    this.frameView(32)
    this.camera.position.set(x, eyeY, z + eyeZ)
    this.camera.lookAt(x, 0, z)
    this.renderer.setRenderTarget(this.print.target)
    this.renderer.clear()
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.scene, this.camera)
    this.renderer.setRenderTarget(null)
  }
  private *buildCourse(course: Course) {
    if (this.wacker) this.streetVisibility(1)
    this.alleys?.dispose()
    this.alleys = undefined
    this.wacker?.dispose()
    this.wacker = undefined
    this.downtown?.dispose()
    this.downtown = undefined
    this.night?.dispose()
    this.night = undefined
    this.field.clear()
    if (!this.ground || course.stage !== this.course.stage || course.field !== this.course.field) {
      if (this.ground) {
        this.ground.geometry.dispose()
        this.ground.material.map?.dispose()
        this.ground.material.dispose()
      }
      this.ground = lawn(course.stage, course.field ? fieldPlane(course) : undefined)
    }
    if (this.surface) {
      this.surface.mud.dispose()
      this.surface.geometry.dispose()
      this.surface.material[0].map?.dispose()
      this.surface.banks.map?.dispose()
      this.surface.material.forEach((m) => m.dispose())
      this.surface = undefined
    }
    if (this.pitch) {
      this.pitch.mud.dispose()
      this.pitch.geometry.dispose()
      this.pitch.material.map?.dispose()
      this.pitch.material.dispose()
      this.pitch = undefined
    }
    this.venue.dispose()
    for (const bridge of this.bridges) bridge.batch.dispose()
    this.bridges = []
    this.signs.dispose()
    this.course = course
    this.signLanguage = locale()
    const b = (this.venue = new Batch()),
      signs = (this.signs = new Signs())
    b.spatial = this.touch || course.alley
    this.tape = new CourseTape(b)
    yield
    if (course.field) {
      this.pitch = trainingGround(b, signs, course, this.tape)
      this.effects.spectators = festival(b, signs, course, () => 0)
      b.end()
      this.field.add(this.ground, this.pitch, b, signs)
      this.renderer.shadowMap.needsUpdate = true
      return
    }
    this.renderer.initTexture(this.ground.material.map!)
    this.surface = yield* track(course, b)
    yield
    this.renderer.initTexture(this.surface.material[0].map!)
    yield
    if (course.alley) {
      this.downtown = new Downtown(course)
      yield
      this.wacker = new LowerWacker(course, this.downtown.spills.material)
      this.alleys = new Backstreets(course, b, muralURL)
      this.field.add(this.downtown, this.wacker, this.alleys)
      yield
    }
    groundDetails(b, course)
    tapeAndObstacles(b, course, signs, this.tape)
    yield
    this.effects.spectators = festival(b, signs, course, this.surface.groundAt)
    yield
    this.bridges = flyovers(b, course, signs, this.surface.decks)
    pressAccess(b, course, this.bridges, this.surface.groundAt)
    if (course.sandBarn) this.bridges.push(sandBarn(b, course, signs))
    if (course.vegas) {
      this.night = new Vegas(b, course, this.surface.groundAt)
      const { spill } = this.night
      spill.apply(this.ground.material, 'earth')
      for (const m of this.surface.material) spill.apply(m, m === this.surface.banks ? 'earth' : 'road')
      spill.apply(b.material, 'props')
      for (const bridge of this.bridges) spill.apply(bridge.batch.material, 'props')
      spill.apply(this.peloton.material, 'rider')
      spill.apply(this.effects.people.material, 'crowd')
      spill.apply(this.effects.press.material, 'crowd')
      this.field.add(this.night)
    }
    for (const bridge of this.bridges) bridge.batch.end()
    b.end()
    this.field.add(this.ground, this.surface, b, signs, ...this.bridges.map((bridge) => bridge.batch))
    this.renderer.shadowMap.needsUpdate = true
    yield
  }

  showRail(site: PhotoSpot, visible: boolean) {
    this.venue.showRail(site.mark, visible)
    for (const { batch } of this.bridges) batch.showRail(site.mark, visible)
  }

  photoSigns(subject: T.Vector3, camera: T.Vector3) {
    const normal = new T.Vector3()
    const view = new T.Vector3()
    return this.signs.children.filter((sign) => {
      if (!sign.visible) return false
      normal.set(0, 0, 1).applyQuaternion(sign.quaternion)
      return view.subVectors(camera, sign.position).dot(normal) <= 0 || sign.position.distanceTo(subject) < 7
    })
  }

  repaint() {
    if (!this.surface) return
    complete(this.surface.paint())
    this.surface.material[0].map!.needsUpdate = true
  }

  project(x: number, y: number, z: number) {
    projection.set(x, y, z).project(this.active)
    return { x: (projection.x + 1) * 0.5 * this.width, y: (1 - projection.y) * 0.5 * this.height }
  }

  private lighting(weather: Weather) {
    if (this.color !== weather) {
      this.color = weather
      // Sky, horizon, ground bounce and key light keep the palette legible at both camera distances.
      const [top, haze, fill, ground, key, intensity] = {
        Clear: [0x41c8f9, 0xfff7d1, 0xfff9ec, 0xb1bfdd, 0xfff3db, 2.22],
        Rain: [0x5c7392, 0xbac4cc, 0xcce6ff, 0xc5ccdf, 0xe0edff, 1.72],
        Sunset: [0x3884cb, 0xcedae3, 0xdaf2ff, 0xbfc2f1, 0xffe1ae, 2.34],
        Wind: [0x3a93bb, 0xffeac8, 0xe6f7ff, 0xcfbba2, 0xffebce, 2.16],
        Mist: [0x71908f, 0xb4d4c5, 0xe2f9f1, 0x9dbcb8, 0xfff1d4, 1.74],
        Night: [0x06051b, 0x392452, 0xd6d8ff, 0xa478a8, 0xcce8ff, 1.95],
        'Winter Sun': [0x80aebd, 0xfce8be, 0xe7fbff, 0xbabae2, 0xffddaa, 2.21],
        Overcast: [0x7687a5, 0xecf6fb, 0xe1f2ff, 0xbfb1c0, 0xfff7ea, 1.82],
        Snow: [0x7091c5, 0xf5fdff, 0xcce5ff, 0xa4b7d2, 0xfff4e4, 1.59],
      }[weather]
      this.sky.material.uniforms.horizon.value.set(haze)
      this.sky.material.uniforms.zenith.value.set(top)
      this.scene.fog!.color.set(haze)
      this.hemi.color.set(fill)
      this.hemi.groundColor.set(ground)
      this.sun.color.set(key)
      this.sun.intensity = intensity
      const sunset = weather === 'Sunset'
      this.sun.position.set(sunset ? 64 : -74, sunset ? 48 : 78, sunset ? 34 : -24)
      this.renderer.shadowMap.needsUpdate = true
    }
  }

  draw(
    race: Race,
    time: number,
    intro: number,
    motion: boolean,
    dt: number,
    rumble: number,
    exchange?: Exchange,
    film?: Film,
  ) {
    this.renderer.info.reset()
    this.renderer.clear()
    // Direct starts and fast shoppers finish any remaining slices here.
    if (race.course !== this.course || this.signLanguage !== locale()) this.assembling = this.buildCourse(race.course)
    if (this.assembling) {
      complete(this.assembling)
      this.assembling = undefined
    }
    const shot = film?.expose(race)
    const close = intro > 0.001
    const finish = motion && race.finishShot
    this.surface?.mud.update(race.mud)
    this.pitch?.mud.update(race.mud)
    this.lighting(race.weather)
    this.night?.update(motion ? time : 0, race.player.cleanThisLap)
    if (this.ground.ripple) this.ground.ripple.value = motion ? time : 0
    const fog = this.scene.fog as T.Fog
    const t = smooth(1 - intro)
    // System Reduce Motion also disables automatic zoom and camera shake.
    const automatic = motion
    const view = this.raceCamera.update(race, this.width / this.height, this.touch, automatic, dt, motion)
    const { x: focusX, z: focusZ, height: viewHeight } = view
    const alleyBlend = finish || close ? 0 : (view.alleyBlend ?? 0)
    this.inAlley = alleyBlend >= 0.7
    this.markerOpacity = smooth((0.7 - alleyBlend) / 0.4)
    this.frameView(viewHeight)
    this.fill.position.set(4, 3, 7)
    this.fill.intensity = finish ? (race.weather === 'Rain' ? 1.43 : 1.12) : 0.39 * (1 - t)
    if (finish) {
      const r = race.player
      const f = race.course.frame(r.position, r.side)
      if (this.photoOf !== race) {
        // Shoot from the less crowded rail. Lock this for the whole shot
        // so a close second cannot flip the camera at the finish line.
        this.photoOf = race
        let best = Infinity
        const flank = (side: number) =>
          race.riders.some((o) => o.id && Math.abs(o.position - r.position) < 4.7 && (o.side - r.side) * side > 0.9)
        // In a three-abreast sprint both side views close as the riders
        // coast. Stay in front until the field fans out past the line.
        const angles = flank(1) && flank(-1) ? [0.14, -0.14] : [1.06, -1.06, 0.49, -0.49, 1.48, -1.48, 0.23, -0.23]
        for (const candidate of angles) {
          const angle = candidate * (race.course.reverse ? -1 : 1)
          let overlap = Math.abs(Math.abs(angle) - 1.06)
          for (const other of race.riders) {
            if (!other.id) continue
            const across = other.side - r.side
            const ahead = other.position - r.position
            const depth = across * Math.sin(angle) + ahead * Math.cos(angle)
            if (depth < 0 || depth > 9) continue
            const span = Math.abs(across * Math.cos(angle) - ahead * Math.sin(angle))
            overlap += (4 + depth) * (1 - smooth(span / 3.2))
          }
          if (overlap < best) {
            best = overlap
            this.photoAngle = angle
          }
        }
      }
      const elapsed = race.reactionTime(r)
      const near = this.nearCamera
      const side = Math.sign(this.photoAngle)
      const pose = finishPose(race.place, elapsed, side, r.avatar)
      const flex = pose.gesture?.move === 'flex'
      const push = smooth((elapsed - (flex ? 0.52 : 0.97)) / 1.65)
      const distance = ((pose.win ? 8.86 : 8.18) - 0.57 * push) * Math.max(1, 1.17 / near.aspect)
      // Stay broadside for the skyward point. See both arms of the wider
      // gestures from just off the front wheel as the pack fans out.
      const shot = pose.gesture && victoryShots[pose.gesture.move]
      const swing = flex
        ? smooth((elapsed - 0.15) / 1.16)
        : pose.gesture?.move === 'flap'
          ? smooth((elapsed - 0.34) / 1.53)
          : push
      const angle = f.yaw + mix(this.photoAngle, side * (shot?.angle ?? 1.05), swing)
      const aim = mix(0.43, pose.win ? 0.09 : pose.tired ? 0.66 : 0.41, push)
      const closeY = shot?.height ?? (pose.win ? 3.42 : pose.tired ? 2.46 : 2.83)
      const height = mix(pose.win ? 2.36 : 2.04, closeY, push)
      // A sprint can carry the rider over the first flyover. Follow the
      // torso through the climb and descent while keeping the horizon level.
      finishTilt.set(counterLean(f.camber, r.yaw), -f.yaw - r.yaw, Math.atan(bikeSlope(f, r.yaw)), 'YZX')
      lookAt.set(f.x, f.y, f.z).add(projection.set(aim, height, 0).applyEuler(finishTilt))
      this.fill.position.set(7 * Math.cos(angle), 3, 7 * Math.sin(angle))
      near.position
        .set(
          Math.cos(angle) * distance,
          mix(3.08 - height, shot ? -0.74 : pose.tired ? -0.27 : 0.019, push),
          Math.sin(angle) * distance,
        )
        .add(lookAt)
      near.lookAt(lookAt)
      near.fov = mix(39, shot?.fov ?? (pose.win ? 19 : 16.6), push)
      near.near = distance - mix(3.85, 1.86, push)
      near.far = 315
      near.updateProjectionMatrix()
      fog.near = 12
      fog.far = race.weather === 'Mist' ? 37 : 64
      this.active = near
    } else if (close) {
      const pan = motion ? Math.sin(time * 0.24) : 0
      const near = this.nearCamera
      const zoom = this.portrait ? Math.min(1.85, Math.max(1, 0.84 / near.aspect)) : Math.max(1, 1.43 / near.aspect)
      if (race.course.vegas) {
        const sign = race.course.reverse ? -1 : 1
        lookAt.set(-6.6 * sign, 2.08, 25.35)
        titleDirection.set(3.24 * sign + pan * 0.7, 4.55 * zoom, 15.75 * zoom)
      } else if (race.course.stage === 0 && !race.course.reverse) {
        lookAt.set(-27.57, 1.2, 26.8)
        titleDirection.set(-18.9 + pan * 0.53, 7.6 * zoom, 26 + 15 * zoom + pan * 0.35).sub(lookAt)
      } else {
        const f = race.course.frame(-6)
        lookAt.set(f.x, f.y + 1.28, f.z)
        titleDirection.set(8.7 * Math.cos(f.yaw) + pan * 0.48, 6.9 * zoom, 14 * zoom)
      }
      const nearDistance = titleDirection.length()
      // Increase focal length while dollying back. At the end of the move
      // the lens covers the same plane as the fixed orthographic camera.
      const startAngle = Math.tan((39 * Math.PI) / 360)
      const halfHeight = mix(nearDistance * startAngle, this.camera.top, t)
      const tangent = mix(startAngle, 0.011, t)
      const distance = halfHeight / tangent
      lookAt.multiplyScalar(1 - t)
      lookAt.x += focusX * t
      lookAt.z += focusZ * t
      titleDirection.normalize().lerp(highDirection, t).normalize()
      near.position.copy(lookAt).addScaledVector(titleDirection, distance)
      near.lookAt(lookAt)
      near.fov = (2 * Math.atan(tangent) * 180) / Math.PI
      near.near = Math.max(0.2, distance - mix(this.portrait ? 11 : 18, 110, t))
      near.far = distance + 320
      near.updateProjectionMatrix()
      fog.near = distance + mix(24 - nearDistance, 145 - overhead.length(), t)
      fog.far = distance + mix(105 - nearDistance, 230 - overhead.length(), t)
      this.active = near
    } else {
      const here = race.course.frame(race.player.position, race.player.side)
      if (this.touch) this.steeringLens = steeringProjection(view, here)
      const focus = frameHill(this.nearCamera, view, here)
      const top = focus === undefined ? this.camera : this.nearCamera
      const haze = race.weather === 'Mist'
      if (focus !== undefined) {
        fog.near = focus + (haze ? 7 : 9)
        fog.far = focus + mix((haze ? 65 : 94) + 8 * (view.pitch ?? 0), 76, alleyBlend)
      } else {
        fog.near = haze ? 143 : 145
        fog.far = haze ? 201 : 230
        top.position.set(focusX, eyeY, focusZ + eyeZ)
        top.lookAt(focusX, 0, focusZ)
      }
      if (motion && rumble > 0) {
        top.position.x += Math.sin(time * 101) * rumble * 2.57
        top.position.z += Math.cos(time * 139) * rumble * 2.58
      }
      this.active = top
    }
    this.active.updateMatrixWorld(true)
    if (this.wacker) {
      const street = this.wacker.update(race.player.position)
      this.streetVisibility(street)
      this.downtown!.update(this.active, race, street)
      if (this.alleys!.visible)
        this.alleys!.update(this.active, alleyBlend ? this.course.shortcut(race.player.position) : undefined)
    }
    // A mobile viewport usually sees only a small piece of the track.
    // Cull before posing the animated models in each instanced batch.
    if (this.touch)
      this.frustum.setFromProjectionMatrix(
        this.clip.multiplyMatrices(this.active.projectionMatrix, this.active.matrixWorldInverse),
      )
    this.sky.position.copy(this.active.position)
    this.sky.scale.setScalar(
      this.active instanceof T.PerspectiveCamera ? Math.min(1 + this.active.near / 240, this.active.far / 245) : 1,
    )
    this.drawRiders(race, time, motion, finish || intro > 0.35, exchange)
    this.tape.update(this.peloton, dt, motion)
    // A trackside photo reuses the crowd from a different viewpoint.
    this.venue.quality = this.effects.people.quality = this.quality !== 'high' && !shot ? 'performance' : 'high'
    this.effects.update(
      race,
      time,
      finish ? dt * 0.55 : dt,
      motion,
      close,
      this.touch && !shot ? this.frustum : undefined,
    )
    if (this.effects.marker.visible) this.effects.marker.fade(this.markerOpacity)
    this.print.draw(this.renderer, this.scene, this.active, finish ? 1 : 1 - t, race.weather, this.width, this.height)
    if (shot && film) {
      this.trackside ??= new TracksideCamera()
      this.drawRiders(race, time, motion, true, undefined, shot.site)
      this.trackside.shoot(this, race, film, shot, this.fill)
      return true
    }
    return false
  }

  private streetVisibility(street: number) {
    const visible = street > 0.006
    // Keep the moving riders and road below the cutaway. The surface
    // crowd, banners and towers all disappear as the rider descends.
    this.ground.visible = visible
    const m = this.ground.material
    m.opacity = street
    if (m.transparent !== street < 1) {
      m.transparent = street < 1
      m.depthWrite = !m.transparent
      m.needsUpdate = true
    }
    this.venue.fade(street)
    this.effects.people.fade(street)
    this.effects.press.fade(street)
    this.signs.visible = this.alleys!.visible = visible
    this.surface!.underground(!visible)
  }

  private drawRiders(
    race: Race,
    time: number,
    motion: boolean,
    detail: boolean,
    exchange?: Exchange,
    site?: PhotoSpot,
  ) {
    const finish = motion && race.finishShot
    const b = this.peloton,
      contact = this.contact
    b.quality = detail || race.training ? 'high' : this.quality
    b.begin()
    contact.begin()
    if (race.traffic) drawTraffic(b, contact, race, motion)
    if (!site) for (const bridge of this.bridges) bridge.update(race.player.position)
    const speaker = motion && exchange ? race.riders.find((r) => r.avatar === exchange.line[0]) : undefined
    const listener = motion && exchange ? race.riders.find((r) => r.avatar === exchange.other) : undefined
    const inFrame = site ? frameRiders(race, site) : undefined
    const lane = !site && this.inAlley && this.course.shortcut(race.player.position)
    for (const r of race.riders) {
      const f = this.course.frame(r.position, r.side)
      if (r.id && this.wacker && !this.ground.visible && f.y >= 0) continue
      if (r.id && inFrame && !inFrame(f)) continue
      if (r.id && lane) {
        // A rider between the lens and the player can fill the screen.
        // Cull on the camera side only, preserving side-by-side battles.
        const p = this.course.frame(race.player.position, race.player.side)
        const dx = p.x - f.x,
          dz = p.z - f.z
        const behind = dx * Math.cos(lane.yaw) + dz * Math.sin(lane.yaw)
        if (lane.frontView ? behind < -6 : behind > 1.6) continue
      }
      if (r.id && this.touch && !site) {
        // Include the raised bike, the shadow beneath a jump and the
        // neighbouring tape that can still be moving from wheel contact.
        this.riderBounds.center.set(f.x, f.y + 2 + r.jump / 2, f.z)
        this.riderBounds.radius = 6 + r.jump / 2
        if (!this.frustum.intersectsSphere(this.riderBounds)) continue
      }
      const slope = Math.atan(bikeSlope(f, r.yaw))
      const spill = tumblePose(r)
      const slide = carrySlidePose(r)
      const support =
        spill && this.course.flightAt(r.position, r.side) ? tumblePlane(this.course, r, f, spill, slope) : undefined
      const tilt = support?.tilt ?? slope
      const riding = 1 - (support && spill ? spill.shoulder : smooth(r.onFoot))
      const steps = descentPose(this.course, r, f, tilt, motion)
      const surface = f.y + (steps?.height ?? support?.height ?? 0)
      const height = surface + r.jump + 0.049 * riding
      const pitch = tilt * riding + (steps?.pitch ?? 0)
      const roll = r.carry || r.crash || r.jump ? 0 : counterLean(f.camber, r.yaw) * riding
      const coaching = race.training?.coach === r
      // A rider who catches the bike at a board needs one foot down.
      // A rider on the stairs lands directly into the running pose.
      const stop = coaching
        ? undefined
        : stopPose(this.course, r, f, height, pitch, roll, support ? 0 : (slide?.land ?? spill?.land))
      b.push(f.x, height, f.z, roll, -f.yaw - r.yaw, pitch, riderScale)
      const glance = coaching
        ? 0.32 + (motion ? 0.12 * Math.sin(time * 0.94) : 0)
        : speaker && listener && exchange && (speaker === r || listener === r)
          ? Math.sign((speaker === r ? listener : speaker).side - r.side) * exchange.strength
          : 0
      const reaction = r.finish ? (motion ? race.reactionTime(r) : 1.98) : -1
      cyclist(
        b,
        r,
        motion ? time : 0,
        race.levels,
        !!race.training || (!r.id && this.inAlley) || (detail && (!site || !r.id)),
        reaction >= 0
          ? finishPose(race.results.indexOf(r.id) + 1, reaction, finish ? Math.sign(this.photoAngle) : 1, r.avatar)
          : undefined,
        glance,
        speaker === r,
        this.course,
        coaching,
        steps,
        stop,
      )
      b.pop()
      const flat = clamp(1 - r.jump * 0.16, 0.55, 1)
      contact.push(f.x, surface + 0.046, f.z, bikeRoll(f, r.yaw), -f.yaw - r.yaw, tilt + (steps?.pitch ?? 0))
      const up = spill ? -Math.sin(spill.pitch) : 0
      if (slide) contact.push(slide.bikeX * riderScale, 0, slide.bikeZ * riderScale, 0, slide.yaw)
      contact.part('disc', '#2a1525', 0.74 * up, 0, 0, flat * (0.98 + 0.88 * riding - up), 0.021, flat * 0.63)
      if (slide) {
        contact.pop()
        contact.part(
          'disc',
          '#2a1525',
          (slide.hipX + 0.36) * riderScale,
          0,
          slide.hipZ * riderScale,
          1.38 * slide.plant,
          0.02,
          0.48 * slide.plant,
        )
      }
      if (spill?.release) {
        const shadow = spill.release * (1 - 0.29 * spill.arc)
        contact.part(
          'disc',
          '#2a1525',
          (spill.x - 0.39 - spill.dive * 0.46) * riderScale,
          0,
          spill.z * riderScale,
          (0.94 + spill.ground * 0.59 + spill.dive * 0.79) * shadow,
          0.021,
          0.48 * shadow,
        )
      }
      contact.pop()
      if (stop) {
        const p = stop.plant
        contact.push(p.x, p.y + 0.028, p.z, p.roll, -p.yaw, p.tilt)
        contact.part('disc', '#180e18', 0.085, 0, 0, 0.33 * stop.weight, 0.012, 0.15 * stop.weight)
        contact.pop()
      } else if (r.carry && r.stride && r.stride.distance < stance) {
        const p = r.stride.plant
        contact.push(p.x, p.y + 0.028, p.z, p.roll, -p.yaw, p.tilt)
        contact.part('disc', '#180e18', -0.11, 0, 0, 0.36, 0.012, 0.15)
        contact.pop()
      }
    }
    b.end()
    contact.end()
  }
}
