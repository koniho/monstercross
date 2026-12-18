import * as T from 'three'
import { part } from '../game/profile.ts'
import { type Session } from '../game/session.ts'
import { reach, stance, trackWidth } from '../game/stride.ts'
import { riderScale } from './running.ts'
import { plankRail } from './venue.ts'
import { available, newRider } from '../game/rider.ts'
import { smooth, TAU } from '../game/math.ts'
import { Batch, canvasTexture } from './batch.ts'
import { finishPose } from './finish.ts'
import { crankPerWheel, cyclist } from './bike.ts'
import { Ink, dark, flyerFont, gold, pink, teal, shade, empty } from './ink.ts'
import { podiumLayout } from './podium.ts'
import { mesh as cornerMesh, spotlight } from './flyer.ts'
import { PrintPass } from './print.ts'
import { helperScale, offering, volunteer } from './volunteer.ts'

export function handupPanel(game: Session) {
  if (game.feedback.drinkAge !== undefined) return
  const { player, items, course } = game.race
  if (course.field || game.screen !== 'race' || !game.profile.motion || player.finish || player.crash || player.carry)
    return
  if (player.reach) return player.heldItem
  for (const item of items) {
    const gap = item.s + player.lap * course.length - player.position
    if (gap >= 0 && gap <= 12.5 && Math.abs(player.side - item.side) < 2.12 && available(item, player)) return item
  }
}

export function shoulderPanel(game: Session) {
  if (game.feedback.drinkAge !== undefined) return false
  const { player: p, course } = game.race
  const s = course.local(p.position)
  return (
    game.screen === 'race' &&
    !course.field &&
    game.profile.motion &&
    !p.finish &&
    !p.crash &&
    !p.pivoting &&
    (p.carry || p.onFoot > 0 || p.remount > 0) &&
    ((course.beach && s >= course.beach.start - 5 && s <= course.beach.end + 7) ||
      course.inBog(s, 5) ||
      course.runUpAt(s, 7, 17) ||
      course.boards.some((board) => Math.abs(s - board) < 13))
  )
}

// The HUD draws the paper frame and the WebGL pass supplies the live riders.
// Share one rectangle so neither can spill into the player's thumb area.
export function racePanel(game: Session, w: number, h: number, handup?: { s: number }) {
  const { course } = game.race
  const left = handup ? course.frame(handup.s).x > 0 : !!course.beach && course.reverse
  if (!game.input.usingTouch) return { x: left ? 0 : w - 311, y: h - 310, scale: 1 }
  if (h > w) {
    // Fit on either side of the centred mini-map, below the lap strip.
    const scale = Math.min(1.33, h / 2100)
    return { x: left ? 7 : w - 329 * scale - 7, y: h * 0.16 - 98 * scale, scale }
  }
  // On the beach, leave the exit stripe in front of the rider visible
  // from the first step. Tuck the inset behind them beside the map.
  if (!handup && course.beach && !left) return { x: w * 0.64, y: 110, scale: Math.min(0.9, (w * 0.155) / 330) }
  return { x: w * 0.034, y: 155, scale: Math.min(1.12, h / 836) }
}

// The two selection screens share one sprint rig. Drive the crank from
// elapsed seconds, independent of the title beat, frame rate or gear.
const previewRPM = 95
export class Showcase {
  private readonly sprinter = newRider(0, 0, 0, 0)
  private readonly print = new PrintPass(true)
  private readonly scene = new T.Scene()
  private readonly camera = new T.OrthographicCamera(-7, 7, 5, -5, 0.1, 120)
  private readonly batch = new Batch(false)
  private readonly places: T.Mesh[] = []
  private readonly backdrop = new T.Scene()
  private backSize = ''
  private readonly stand = new T.Group()
  constructor() {
    this.sprinter.sprint = true
    this.sprinter.drops = 1
    const sun = new T.DirectionalLight(0xfffff1, 2.4)
    sun.position.set(1, 6, 3)
    const rim = new T.DirectionalLight(0x79baff, 1.87)
    rim.position.set(-3, 3, -6)
    this.scene.add(this.batch, sun, rim, new T.HemisphereLight(0xfffff1, 0xb5bada, 1.91), this.stand)
    for (let i = 0; i < 3; i++) {
      const map = canvasTexture(400, 440, (c) => {
        // Screen-printed slats extend below the number as the blocks rise.
        c.fillStyle = dark
        c.fillRect(0, 0, 400, 440)
        c.strokeStyle = shade
        c.lineWidth = 19
        for (let x = -400; x < 450; x += 43) {
          c.beginPath()
          c.moveTo(x, 440)
          c.lineTo(x + 328, 112)
          c.stroke()
        }
        c.fillStyle = i === 0 ? gold : i === 1 ? teal : pink
        c.fillRect(0, 0, 400, 116)
        c.fillStyle = dark
        for (const x of [0, 313])
          for (let row = 0; row < 4; row++)
            for (let col = row % 2; col < 3; col += 2) c.fillRect(x + 29 * col, 29 * row, 29, 29)
        c.fillStyle = dark
        c.font = '400 99px Bangers'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(String(i + 1), 200, 65)
        if (i === 0) {
          c.fillStyle = empty
          c.font = '400 83px ' + flyerFont
          c.fillText('MCX', 200, 250, 186)
          for (let j = 0; j < 3; j++) {
            c.fillRect(24 + j * 10, 227 + j * 17, 68 - j * 10, 9)
            c.fillRect(308, 227 + j * 17, 68 - j * 10, 9)
          }
        }
      })
      const mesh = new T.Mesh(new T.PlaneGeometry(3.92, 4.312), new T.MeshBasicMaterial({ map }))
      this.places.push(mesh)
      this.stand.add(mesh)
    }
  }
  draw(renderer: T.WebGLRenderer, game: Session, unit: number, w: number, h: number) {
    const handup = handupPanel(game)
    const running = !!handup || shoulderPanel(game)
    if (!running && game.underlay !== 'podium' && game.screen !== 'shop' && game.screen !== 'riders') return
    if (game.screen === 'shop' && game.selection === part.drink) return
    const b = this.batch
    // The mobile race inset is around 150 CSS pixels wide. Use the
    // regular ride rig there and keep the close-up rig in the menus.
    const closeUp = !game.input.usingTouch
    const shop = game.screen === 'shop'
    const choosing = game.screen === 'riders'
    const podium = game.underlay === 'podium' ? podiumLayout(w, h, !!game.film.current).stand : undefined
    const motion = game.profile.motion
    const t = motion ? game.elapsed : 1.5
    const enter = smooth(t * 2.7)
    if (choosing || shop) {
      this.sprinter.avatar = choosing ? game.riderIndex : game.profile.avatar
      const phase = motion ? t * (previewRPM / 60) * TAU : 0.63
      this.sprinter.spin = phase / crankPerWheel
    }
    this.stand.visible = !shop && !choosing && !running
    b.begin()
    if (handup) {
      const { player, course } = game.race
      const side = Math.sign(handup.side)
      const gap = handup.s + player.lap * course.length - player.position
      const pose = offering(game.race, handup, game.clock, motion)
      b.push(-5.7 * side, 0, 0, 0, 1.31 * side, 0, 3.1 * helperScale)
      volunteer(b, handup, pose, true)
      b.pop()
      // The tape separates the two figures. The bike enters the frame
      // in perspective and sweeps past the open palm without stopping play.
      b.box('#fff3cc', -4.24 * side, 3.49, 0, 0.06, 0.36, 17, 0, -0.24 * side)
      for (let i = -3; i <= 3; i++)
        b.box('#e83537', -4.24 * side + i * 0.49 * side, 3.49, -2 * i, 0.08, 0.36, 1, 0, -0.24 * side)
      b.push((4.04 + Math.max(0, gap - 1) * 0.28) * side, 0, -gap * 0.66, 0, -Math.PI / 2 + side * 0.14, 0, 3.1)
      cyclist(b, player, game.clock, game.race.levels, closeUp)
      b.pop()
    } else if (running) {
      // A live close-up in the margin of the race. It uses the same rig,
      // crank phase, shoulder pose and time as the overhead view.
      const { player: r, course } = game.race
      const at = course.local(r.position)
      const board = course.boards.find((s) => Math.abs(s - at) < 6)
      // Leave headroom across the whole set. Keep the rail and the
      // shadow at ground level while the runner passes over them.
      const near = course.boards.some((s) => Math.abs(s - at) < 13)
      b.part('disc', dark, 0, -0.09, 0, 4.35, 0.035, 1.23)
      b.push(0.11, 0, 0, 0, -Math.PI + 0.39, 0, near ? 2.1 : 2.62)
      if (board !== undefined) {
        const face = course.frame(board)
        const f = course.frame(r.position, r.side)
        const gap = (face.x - f.x) * Math.cos(face.yaw) + (face.z - f.z) * Math.sin(face.yaw)
        b.push(0, 0, 0, 0, f.yaw + r.yaw - face.yaw, 0, 1 / riderScale)
        b.push(gap, 0, 0)
        plankRail(b, 3.6, 5)
        b.pop()
        b.pop()
      }
      if (r.carry && r.stride) {
        const { distance, side } = r.stride
        // The foot scuffs a short mark back through the moving close-up.
        const x = (reach - distance) / riderScale
        const fade = 1 - smooth((distance - stance) / 0.72)
        if (fade > 0)
          b.part(
            'disc',
            '#090613',
            x - 0.11,
            -0.004,
            (side * trackWidth) / riderScale,
            0.36 * fade,
            0.015,
            0.14 * fade,
          )
      }
      b.push(0, r.jump / riderScale, 0)
      cyclist(b, r, game.clock, game.race.levels, closeUp)
      b.pop()
      b.pop()
    } else if (choosing) {
      const inFrame = motion ? smooth(game.chosenTime / 0.19) : 1
      const angle = motion ? -0.71 + Math.sin(t * 0.84) * 0.48 + (1 - inFrame) * 0.12 : -0.68
      b.part('disc', dark, 0, -0.071, 0, 4.75, 0.04, 0.94, 0, angle)
      b.push((inFrame - 1) * 2.2, 0, 0, 0, angle, 0, 2.78)
      cyclist(b, this.sprinter, t, game.profile.levels, true)
      b.pop()
    } else if (shop) {
      const turn = motion ? -0.56 + 0.44 * Math.sin(t * 0.73) : -0.47
      b.part('disc', dark, 0, -0.68, 0, 5.7, 0.52, 5.7)
      b.part('disc', pink, 0, -0.45, 0, 5.73, 0.106, 5.73)
      b.part('disc', teal, 0, -0.28, 0, 5.7, 0.25, 5.7)
      b.part('disc', shade, 0, -0.124, 0, 5.48, 0.062, 5.48)
      b.push(0, 0, 0, 0, turn, 0, (0.74 + 0.26 * enter) * 2.67)
      cyclist(b, this.sprinter, t, game.profile.levels, true)
      b.pop()
      b.part('disc', dark, 0, -0.07, 0, 4.9, 0.021, 0.76, 0, turn)
    } else if (podium) {
      // Cache the printed background between frames. Its disc shares the
      // actual stand's centre.
      const key = [w, h, podium.x, podium.y].join('/')
      if (key !== this.backSize) {
        this.backSize = key
        const previous = this.backdrop.background
        if (previous instanceof T.Texture) previous.dispose()
        const scale = Math.min(1.3, 2048 / Math.max(w, h))
        this.backdrop.background = canvasTexture(Math.ceil(w * scale), Math.ceil(h * scale), (c) => {
          c.scale(scale, scale)
          const g = new Ink(c)
          spotlight(g, w, h, podium.x, podium.y - podium.h * 0.086, podium.h * 1.02)
          cornerMesh(g, h > w)
        })
      }
      renderer.render(this.backdrop, this.camera)
      for (let i = 0; i < 3; i++) {
        const id = game.result!.displayOrder[i]
        const pos = [0, -4.14, 4.14][i]
        const lift = 1.22 + [1.57, 0.75, 0][i]
        const y = lift * smooth(Math.max(0, t * 2.1 - (2 - i) * 0.24))
        b.box(shade, pos, y / 2 - 0.8, 0, 4.03, y + 1.6, 2.65)
        b.box(i === 0 ? gold : i === 1 ? teal : pink, pos, y - 0.06, 0, 4.02, 0.12, 2.66)
        b.part('disc', dark, pos, y + 0.014, 0, 1.78, 0.026, 0.72)
        this.places[i].position.set(pos, y - 2.228, 1.34)
        const r = newRider(id, 0, 0, 0)
        r.avatar = game.race.riders[id].avatar
        b.push(pos, y + 0.06, 0, 0, -0.74 - 0.09 * pos, 0, 1.29)
        cyclist(
          b,
          r,
          t,
          game.race.levels,
          true,
          finishPose(i + 1, 1.75 + 0.72 * Math.sin(t * 1.8 + i), i === 2 ? -1 : 1),
        )
        b.pop()
      }
    }
    b.end()
    const camera = this.camera
    camera.position.set(0, choosing || running ? 7 : shop ? 6.2 : 6.4, 23)
    camera.lookAt(0, handup ? 5.26 : choosing || running ? 4.41 : shop ? 3.76 : 3.54, 0)
    camera.right = running ? 7.5 : choosing ? 5.92 : 7
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    const panel = racePanel(game, w, h, handup)
    const width = (podium ? podium.w : running ? 291 * panel.scale : choosing ? 680 : 638) * unit
    const height = (podium ? podium.h : running ? 194 * panel.scale : choosing ? 575 : 444) * unit
    const x = podium
      ? podium.x * unit - width / 2
      : running
        ? (panel.x + 15 * panel.scale) * unit
        : (w / 2 - 702 + 336) * unit - width / 2
    const y = podium
      ? (h - podium.y) * unit - height / 2
      : running
        ? (h - panel.y - 214 * panel.scale) * unit
        : (h / 2 + (choosing ? 66 : 16)) * unit - height / 2
    renderer.setViewport(x, y, width, height)
    renderer.clearDepth()
    // The whole podium fits in the same frame as a single shop rider.
    // Keep the linework thin on the three smaller figures and live inserts.
    const detail = podium || running ? 0 : smooth((height - 200) / 200)
    this.print.draw(renderer, this.scene, camera, detail, 'Clear', width, height)
    renderer.setViewport(0, 0, w * unit, h * unit)
  }
}
