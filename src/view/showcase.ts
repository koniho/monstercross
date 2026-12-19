import * as T from 'three'
import { part } from '../game/profile.ts'
import { type Session } from '../game/session.ts'
import { reach, stance, trackWidth } from '../game/stride.ts'
import { riderScale } from './running.ts'
import { plankRail } from './venue.ts'
import { available, newRider } from '../game/rider.ts'
import { smooth, TAU } from '../game/math.ts'
import { Batch, canvasTexture } from './batch.ts'
import { ceremony } from './ceremony.ts'
import { Rostrum } from './rostrum.ts'
import { crankPerWheel, cyclist } from './bike.ts'
import { Ink, dark, pink, teal, shade } from './ink.ts'
import { podiumLayout } from './podium.ts'
import { mesh as cornerMesh, spotlight } from './flyer.ts'
import { pendantSheet } from './podiumArt.ts'
import { WinnerPendant } from './pendant.ts'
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
  private readonly backdrop = new T.Scene()
  private backSize = ''
  private readonly stand = new Rostrum()
  private readonly pendant = new WinnerPendant()
  constructor() {
    this.sprinter.sprint = true
    this.sprinter.drops = 1
    const sun = new T.DirectionalLight(0xfffff1, 2.4)
    sun.position.set(1, 6, 3)
    const rim = new T.DirectionalLight(0x79baff, 1.87)
    rim.position.set(-3, 3, -6)
    this.scene.add(this.batch, sun, rim, new T.HemisphereLight(0xfffff1, 0xb5bada, 1.91), this.stand, this.pendant)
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
    this.stand.visible = !!podium
    this.pendant.visible = false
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
      cyclist(b, this.sprinter, t, game.bike.levels, true)
      b.pop()
    } else if (shop) {
      const turn = motion ? -0.56 + 0.44 * Math.sin(t * 0.73) : -0.47
      b.part('disc', dark, 0, -0.68, 0, 5.7, 0.52, 5.7)
      b.part('disc', pink, 0, -0.45, 0, 5.73, 0.106, 5.73)
      b.part('disc', teal, 0, -0.28, 0, 5.7, 0.25, 5.7)
      b.part('disc', shade, 0, -0.124, 0, 5.48, 0.062, 5.48)
      b.push(0, 0, 0, 0, turn, 0, (0.74 + 0.26 * enter) * 2.67)
      cyclist(b, this.sprinter, t, game.bike.levels, true)
      b.pop()
      b.part('disc', dark, 0, -0.07, 0, 4.9, 0.021, 0.76, 0, turn)
    } else if (podium) {
      // Every course uses the same printed sunburst behind the live podium.
      // Both Chicago races use the city podium and its pendant.
      const stage = game.race.course.alley ? 6 : game.race.course.stage
      const key = [w, h, podium.x, podium.y, podium.h].join('/')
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
      const avatars = game.result!.displayOrder.slice(0, 3).map((id) => game.race.riders[id].avatar)
      const poses = ceremony(b, avatars, t)
      this.stand.draw(stage, poses)
      this.pendant.pin(stage, pendantSheet(), poses[0])
    }
    b.end()
    const camera = this.camera
    // See the sides and decks as the steps rise, then settle square on
    // the three riders as their hands meet. Keep the printed backdrop still.
    const reveal = podium && motion ? 1 - smooth((t - 0.14) / 0.95) : 0
    camera.position.set(7 * reveal, choosing || running ? 7 : shop ? 6.2 : 9.2 + reveal * 2.8, 23)
    camera.lookAt(0, handup ? 5.26 : choosing || running ? 4.41 : shop ? 3.76 : 4.9, 0)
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
