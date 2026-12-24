import { tr } from '../i18n/index.ts'
import { languageButton, languageMenu } from './language.ts'
import { backSwipe, goBack } from './navigation.ts'
import { categories } from '../game/season.ts'
import { categoryPicker, replaceSeason, seasonSheet } from './season.ts'
import { devPanel } from './developer.ts'
import { notebook } from './notebook.ts'
import { boardGap, plankPace } from '../game/barriers.ts'
import * as T from 'three'
import { biteCut, leapCut } from '../game/celebration.ts'
import { bikeSlope } from '../game/course.ts'
import { exitSight } from '../game/exitRoute.ts'
import { clamp, randomSource, smooth, TAU } from '../game/math.ts'
import {
  roster,
  playable,
  equipment,
  part,
  price,
  bindingKeys,
  type Binding,
  type PadBinding,
} from '../game/profile.ts'
import { padRows, resetWarning, type Session } from '../game/session.ts'
import type { Race } from '../game/race.ts'
import { tabSnap, type Flash } from '../game/feedback.ts'
import { effortMeter } from './meters.ts'
import { drinkInset, rackSlide } from './charge.ts'
import { bogReleaseWindow, releaseGrace, releaseLead, releaseMargin, releaseWindow } from '../game/physics.ts'
import { available, hopNow } from '../game/rider.ts'
import { boostChord, padName } from '../input.ts'
import { keyName, keyText } from '../keyboard.ts'
import { splitFlyer, tear, spotlight, riderName } from './flyer.ts'
import { mascot, wear } from './art.ts'
import { stamp, handupToken } from './handups.ts'
import { handupPanel, racePanel, shoulderPanel } from './showcase.ts'
import { helperScale, offering, railOffset } from './volunteer.ts'
import {
  Ink,
  type Hit,
  dark,
  paper,
  pink,
  gold,
  teal,
  rose,
  empty,
  muted,
  aqua,
  titleFont,
  bodyFont,
  duration,
  money,
  ordinal,
  flyerFont,
} from './ink.ts'
import type { Stage } from './stage.ts'
import { circuit, radioMap } from './circuit.ts'
import { lapBell } from './badges.ts'
import { phoneHelp } from './mobile.ts'
import { weatherFX } from './weather.ts'
import { pulse } from './opening.ts'
import { poster } from './poster.ts'
import { trainingHud, trainingKeyHeight, trainingWelcome } from './training.ts'
import { results } from './results.ts'
import { invitation } from './invite.ts'

// A small, fast burst from the hot shoe. Leave the rest of the track visible.
function strobe(c: CanvasRenderingContext2D, x: number, y: number, strength: number) {
  c.save()
  c.translate(x, y)
  c.globalAlpha = Math.sqrt(strength)
  const r = 97 * (0.64 + 0.36 * strength)
  const light = c.createRadialGradient(0, 0, 0, 0, 0, r)
  light.addColorStop(0, '#ffffff')
  light.addColorStop(0.09, '#fffffc')
  light.addColorStop(0.21, '#ffecc7b8')
  light.addColorStop(0.49, '#ffeed658')
  light.addColorStop(1, '#fffbee00')
  c.fillStyle = light
  c.fillRect(-r, -r, 2 * r, 2 * r)
  c.rotate(-0.105)
  c.scale(1.6, 0.064)
  c.fillRect(-r, -r, 2 * r, 2 * r)
  c.restore()
}

function flare(g: Ink, flash: Flash, x: number, y: number, headline: boolean, motion: boolean) {
  const c = g.c
  const k = flash.age / flash.duration
  const size = headline ? 66 : 30
  c.save()
  c.translate(x, y - (headline || !motion ? 0 : k * 31))
  const scale = motion ? Math.min(1, k * 13) * (1 + 0.21 * Math.sin(Math.min(1, k * 4) * Math.PI)) : 1
  c.scale(scale, scale)
  c.globalAlpha *= Math.min(1, (1 - k) * 5)
  c.rotate(headline ? -0.05 : -0.14)
  if (headline) {
    g.burst(0, -2, Math.min(164, 65 + flash.text.length * 12), 47, pink, dark, 13)
    if (flash.sub) {
      g.panel(-123, 26, 246, 32, dark, 14)
      g.label(flash.sub, 0, 41, 22, paper, 'center', 221)
    }
  }
  const max = headline ? 338 : 172
  // Reserve the cut lettering for race calls that span the top of the
  // screen. Short pop-ups next to the bike need the condensed face.
  const font = headline ? flyerFont : titleFont
  g.text(flash.text, 0, 3, size, dark, 'center', font, max, headline ? 13 : 7)
  g.text(flash.text, 0, -1, size, flash.color, 'center', font, max, headline ? 10 : 6)
  c.restore()
}

function hudTexture(canvas: HTMLCanvasElement) {
  const texture = new T.CanvasTexture(canvas)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export class Hud extends Ink {
  readonly surface: HTMLCanvasElement
  readonly cancelEdgeSwipe: () => void
  private readonly texture: T.CanvasTexture
  private readonly material: T.MeshBasicMaterial
  private readonly inset = new Ink(document.createElement('canvas').getContext('2d')!)
  private readonly insetTexture = hudTexture(this.inset.c.canvas)
  private readonly scene = new T.Scene()
  private readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  private readonly stage: Stage
  private readonly game: Session
  W = 0
  H = 0
  unit = 1
  fps = 60
  private pixel = 1
  private readonly textureWear: CanvasPattern

  constructor(stage: Stage, game: Session) {
    const surface = document.createElement('canvas')
    super(surface.getContext('2d')!)
    this.surface = surface
    surface.className = 'race-hud'
    surface.setAttribute('aria-hidden', 'true')
    this.stage = stage
    this.game = game
    this.textureWear = this.c.createPattern(wear, 'repeat')!
    this.inset.c.canvas.width = 352
    this.inset.c.canvas.height = 256
    this.inset.c.lineJoin = this.inset.c.lineCap = 'round'
    this.texture = hudTexture(surface)
    this.material = new T.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
    mesh.position.z = -1
    this.scene.add(mesh)
    this.resize()
    const canvas = stage.renderer.domElement
    canvas.addEventListener('pointermove', (e) => {
      this.pointer = [e.clientX / this.unit, e.clientY / this.unit]
      canvas.style.cursor = this.hits.some((h) => this.hot(h.x, h.y, h.w, h.h)) ? 'pointer' : 'default'
    })
    canvas.addEventListener('pointerleave', () => {
      this.pointer = [-1, -1]
    })
    // Defer taps on the clock and at the screen edge until the finger lifts.
    // The touch pad captures its own pointers, so steering never starts a swipe.
    let drag:
      | { id: number; x: number; y: number; screen: Session['screen']; edge: boolean; hit?: Hit; step: number }
      | undefined
    // UIKit can take over a touch already delivered to the WebView.
    this.cancelEdgeSwipe = () => {
      if (drag?.edge) drag = undefined
    }
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerId !== drag?.id) return
      const { x, y, screen, edge, hit, step } = drag
      drag = undefined
      if (screen !== game.screen || game.input.blocked) return
      const dx = e.clientX - x,
        dy = e.clientY - y
      if (edge && Math.hypot(dx, dy) > 12) {
        if (backSwipe(dx, dy, window.innerWidth)) goBack(game)
      } else if (hit?.action === 'holdPrint') {
        if (
          screen === 'album' &&
          game.album.front &&
          game.album.finishPages > 1 &&
          Math.abs(dy) > 24 &&
          Math.abs(dy) > Math.abs(dx)
        )
          game.act('browse', dy < 0 ? 1 : -1)
        else if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) game.act('flip', dx < 0 ? 1 : -1)
        else if (Math.hypot(dx, dy) <= 24) game.act('flip', step)
      } else if (hit && Math.hypot(dx, dy) <= 12) {
        if (hit.action === 'pause') goBack(game)
        else game.act(hit.action, hit.index)
      }
    })
    const cancel = (e: PointerEvent) => {
      if (drag?.id === e.pointerId) drag = undefined
    }
    canvas.addEventListener('pointercancel', cancel)
    canvas.addEventListener('lostpointercapture', cancel)
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || drag) return
      game.input.unlock()
      if (e.pointerType === 'touch') game.input.enableTouch()
      this.pointer = [e.clientX / this.unit, e.clientY / this.unit]
      const hit = this.hits.findLast((h) => this.hot(h.x, h.y, h.w, h.h))
      // The first tap on a blocked speaker unlocks playback. M always toggles the preference.
      const enable = hit?.action === 'toggleMute' && game.soundBlocked && !game.profile.muted
      const edge = e.pointerType === 'touch' && e.clientX <= 24 && game.screen !== 'title'
      if (edge || hit?.action === 'pause' || hit?.action === 'holdPrint') {
        if (hit?.action === 'holdPrint') game.act('holdPrint')
        drag = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          screen: game.screen,
          edge,
          hit: enable ? undefined : hit,
          step: hit && game.screen !== 'album' && this.pointer[0] < hit.x + hit.w / 2 ? -1 : 1,
        }
        canvas.setPointerCapture(e.pointerId)
      } else if (hit && !enable) game.act(hit.action, hit.index)
      if (e.pointerType !== 'touch') canvas.focus({ preventScroll: true })
    })
  }
  resize() {
    this.unit = Math.min(this.stage.width / 1440, this.stage.height / 810)
    this.W = this.stage.width / this.unit
    this.H = this.stage.height / this.unit
    // Keep the course edge to edge. Move only the controls and their hit boxes.
    const style = getComputedStyle(document.documentElement)
    const inset = (side: string) => (parseFloat(style.getPropertyValue('--safe-' + side)) || 0) / this.unit
    this.safeLeft = inset('left')
    this.safeRight = inset('right')
    this.safeBottom = inset('bottom')
    const ratio = this.stage.quality === 'high' ? devicePixelRatio : Math.min(1.65, devicePixelRatio)
    this.pixel = Math.min(1.6, 1900 / this.W, 1500 / this.H, this.unit * ratio)
    const width = Math.ceil(this.W * this.pixel),
      height = Math.ceil(this.H * this.pixel)
    if (this.surface.width === width && this.surface.height === height) return
    this.surface.width = width
    this.surface.height = height
    this.texture.dispose()
  }
  private project(s: number, side: number, h: number) {
    const f = this.game.race.course.frame(s, side)
    const v = this.stage.project(f.x, f.y + h, f.z)
    return { x: v.x / this.unit, y: v.y / this.unit }
  }

  draw() {
    const { c, W: w, H: h, game } = this
    this.hits.length = 0
    this.showButtonKeys = !game.input.usingTouch
    c.setTransform(this.pixel, 0, 0, this.pixel, 0, 0)
    c.clearRect(0, 0, w, h)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    const base = game.underlay
    if (base === 'title' || base === 'opening') this.title()
    if (game.screen === 'stages') circuit(this, game, w, h)
    if (game.screen === 'riders') this.riders()
    if (game.screen === 'welcome') trainingWelcome(this, game, w, h, this.unit)
    if (game.screen === 'records') seasonSheet(this, game, w, h)
    if (game.screen === 'invite') invitation(this, game, w, h)
    if (game.screen === 'celebration') {
      const party = game.celebration!
      const y = h - this.safeBottom - 99
      const age = party.partyPose(game.profile.motion)
      // Name the champion over the first and last wide shots.
      if (age !== undefined && (age < biteCut || age >= leapCut)) {
        const start = age < biteCut ? 0.15 : leapCut
        const drop = game.profile.motion ? smooth((age - start) / 0.42) : 1
        // Below the podium beside Continue, or in the open sky on a tall screen.
        const tall = w < h
        const k = tall ? Math.min(1, (w - 48) / 620) : Math.min(0.88, (w - 400) / 620)
        const x = tall ? w / 2 : this.safeLeft + 34 + 310 * k
        c.save()
        c.translate(x, tall ? 150 - (1 - drop) * 280 : y + 24 + (1 - drop) * 230)
        c.rotate(-0.018)
        c.scale(k, k)
        this.plate(-310, -62, 620, 124, paper, gold, 26, 8, 8)
        this.headline(tr('Champion!'), 0, 22, 78, 560, 'center')
        this.label(roster[party.avatars[0]].name + '  /  ' + tr('World Cup'), 0, -36, 30, dark, 'center', 540)
        c.restore()
      }
      if (party.shot.sharing && party.count > 1) {
        this.hit('holdPrint', 0, 0, w, h)
        for (const side of [-1, 1]) {
          const x = this.safeLeft + (side < 0 ? 27 : 120)
          const hot = this.hit('flip', x, y - 10, 88, 90, side)
          this.plate(x, y, 83, 67, hot ? aqua : dark, teal, 10, 4, 3)
          this.chevron(x + 41 - side * 10, y + 15, side * 21, 37, hot ? dark : paper)
        }
      }
      this.button(
        'next',
        tr('Continue'),
        w - this.safeRight - 289,
        y,
        260,
        69,
        game.input.usingPad ? 'A' : keyText('{J}/{K}'),
      )
    }
    if (game.screen === 'replace') replaceSeason(this, game, w, h)
    if (game.screen === 'grid') {
      const p = this.project(game.race.player.position, game.race.player.side, 3.5)
      this.marker(p.x, p.y, true)
    }
    if (game.screen === 'race') {
      const flash = this.stage.effects.flash
      if (flash) {
        const at = this.stage.project(flash.x, flash.y, flash.z)
        strobe(c, at.x / this.unit, at.y / this.unit, flash.strength)
      }
      if (game.race.finishShot) this.finishPanel()
      else if (game.race.training) {
        const { coach, guideExit } = game.race.training
        const p = game.race.player
        let exit
        if (guideExit) {
          const target = exitSight(p.position, p.side)
          const feet = this.project(p.position, p.side, 0)
          const toward = this.project(target.x, target.z, 0)
          exit = { ...feet, angle: Math.atan2(toward.y - feet.y, toward.x - feet.x) }
        }
        this.handupTokens(game.race)
        trainingHud(
          this,
          game,
          w,
          h,
          this.unit,
          this.project(coach.position, coach.side, 3.55 + coach.jump),
          this.project(p.position, p.side, 3.55 + p.jump),
          exit,
        )
      } else this.raceUI(game.race)
      // The first ride uses the bottom corners for the keyboard. Lift the
      // whole drink animation with its rack, including the can's starting point.
      if (game.trainingKeyboard) {
        c.save()
        c.translate(-this.safeRight, -trainingKeyHeight - this.safeBottom)
        c.beginPath()
        c.rect(0, 0, w, h)
        c.clip()
      }
      this.drinkRack(game.race)
      const age = game.feedback.drinkAge
      if (age !== undefined && !game.race.player.finish && !game.race.player.crash) {
        drinkInset(this, game.race.player.avatar, age, game.profile.motion, game.input.usingTouch, w, h)
      }
      if (game.trainingKeyboard) c.restore()
    }
    if (game.screen === 'pause') this.pause()
    if (game.screen === 'controls') {
      if (game.devPanel) devPanel(this, game, w, h)
      else this.controls()
      if (game.resetChoice) this.confirmReset()
    }
    if (base === 'podium') results(this, game, w, h)
    if (game.screen === 'shop') this.shop()
    if (game.screen === 'album') {
      this.hits.length = 0
      notebook(this, game, w, h)
    }
    if (game.debug && game.screen === 'race') this.debug()
    if (
      game.notice &&
      game.screen !== 'controls' &&
      game.screen !== 'shop' &&
      !(game.screen === 'riders' && game.seasonPicker)
    ) {
      // Leave Start unobstructed on return from Reset All.
      const title = game.screen === 'title'
      const k = title && game.input.usingTouch ? 1.5 : 1
      const top = title ? 28 : h - 141
      this.plate(w / 2 - 132 * k, top, 264 * k, 42 * k, dark, teal, 9, 4, 2)
      this.label(game.notice, w / 2, top + 20 * k, 22 * k, paper, 'center', 238 * k)
    }
    if (game.languageCursor !== undefined) languageMenu(this, game, w, h)
    if (!game.storage) this.label(tr('Storage blocked • This session only'), w / 2, 10, 16, pink, 'center')
    c.save()
    c.globalCompositeOperation = 'source-atop'
    if (game.screen === 'title') c.globalAlpha = 0.77
    if (game.screen === 'album') c.globalAlpha = 0.22
    if (this.stage.quality === 'high') this.rect(0, 0, w, h, this.textureWear)
    c.restore()
    // Let the browser composite the HUD directly over the course. Uploading
    // the full 2D canvas to WebGL on every phone frame stalls the GPU.
    // The rider picker and shop still draw a full 3D model over the paper.
    const overlay = game.input.usingTouch && game.screen !== 'riders' && game.screen !== 'shop'
    if (overlay) {
      if (!this.surface.isConnected) document.body.append(this.surface)
      return
    }
    if (this.surface.isConnected) this.surface.remove()
    this.material.map = this.texture
    this.texture.needsUpdate = true
    this.stage.renderer.render(this.scene, this.camera)
  }

  private titleTools() {
    const w = this.W - this.safeRight
    const muted = this.game.profile.muted
    const blocked = !muted && this.game.soundBlocked && this.game.profile.music
    const touch = this.game.input.usingTouch
    // Scale the printed icons and their tap targets together. A finger
    // gets the full square even in a short landscape viewport.
    const scale = touch ? Math.max(1.48, 44 / (this.unit * 68)) : 1
    const top = touch ? scale * 15 : 24
    const items = ['help', 'toggleMute', 'fullscreen'] as const
    const available =
      import.meta.env.MODE === 'native' || (touch && !document.fullscreenEnabled && !this.game.fullscreenHelp)
        ? items.slice(0, 2)
        : items
    languageButton(this, this.game, w - (touch ? 14 * scale : 26) - (available.length * 68 + 98) * scale, top, scale)
    available.forEach((action, i) => {
      const x = w - (touch ? 14 * scale : 26) - (available.length - i) * 68 * scale
      const over = this.hit(
        action,
        x,
        top - (touch ? 9 * scale : 0),
        (touch ? 68 : 62) * scale,
        (touch ? 68 : 50) * scale,
      )
      const bright = touch ? blocked && action === 'toggleMute' : over
      const color = bright ? dark : paper
      this.c.save()
      this.c.translate(x, top)
      this.c.scale(scale, scale)
      this.panel(0, 0, 63, 50, bright ? gold : dark, 8, paper, 3)
      const u = 31,
        v = 25
      if (action === 'help') {
        this.text('?', u, v, 34, color, 'center', flyerFont)
      } else if (action === 'toggleMute') {
        this.poly([u - 15, v - 5, u - 9, v - 5, u - 2, v - 12, u - 2, v + 12, u - 9, v + 5, u - 15, v + 5], color)
        if (muted || (blocked && touch)) {
          this.line([u + 3, v - 5, u + 13, v + 5], color, 3)
          this.line([u + 3, v + 5, u + 13, v - 5], color, 3)
        } else {
          this.line([u + 3, v - 6, u + 6, v, u + 3, v + 6], color, 3)
          this.line([u + 9, v - 10, u + 13, v, u + 9, v + 10], color, 3)
        }
      } else {
        for (const a of [-1, 1])
          for (const b of [-1, 1])
            this.line([u + 4 * a, v + 11 * b, u + 12 * a, v + 11 * b, u + 12 * a, v + 3 * b], color, 3)
      }
      this.c.restore()
      if (over && !touch) {
        const label = {
          help: keyText('Controls  [{H}]'),
          toggleMute: blocked ? tr('Enable sound') : keyText('Sound  [{M}]'),
          fullscreen: keyText('Full screen  [{F}]'),
        }[action]
        const pos = Math.min(w - 168, x + u - 71)
        this.panel(pos, 84, 148, 32)
        this.label(label, pos + 74, 99, 17, paper, 'center', 134)
      }
    })
  }

  private title() {
    const { W: w, H: h, game } = this
    poster(this, game, w, h, this.unit)
    if (game.underlay === 'title') {
      this.titleTools()
      if (game.access !== 'saved' && !game.notice) {
        this.plate(w / 2 - 139, 27, 278, 48, dark, pink)
        this.label(
          'DEV  /  ' + tr(game.access === 'locked' ? 'Locked' : 'Unlocked').toUpperCase(),
          w / 2,
          50,
          30,
          aqua,
          'center',
          253,
        )
      }
    }
  }

  private riders() {
    const { W: w, H: h, game } = this
    const pick = game.riderIndex,
      kit = roster[pick],
      pad = game.input.usingPad
    const x = w / 2 + 18,
      y = h / 2 - 366
    const center = w / 2 - 366
    const beat = game.profile.motion ? pulse(game.titleTime) : 0
    const season = game.seasonPicker
    const focus = !season || game.input.usingTouch || game.riderRow === 'rider'
    const row = y + (season ? 609 : game.input.usingTouch ? 564 : 614)
    splitFlyer(this, w, h, x, center - 5, h / 2 - 66, 547, game.profile.motion ? game.titleTime : 0, beat)
    tear(this, w, h, row - 36)
    riderName(this, kit.name, center - 25, y + 654, 90, 529)
    const enter = game.profile.motion ? smooth(game.elapsed / 0.24) : 1
    const choose = game.profile.motion ? 1 - smooth(game.chosenTime / 0.26) : 0
    const c = this.c
    this.headline(tr('PICK YOUR RIDER'), x + 4, y + 51 - beat * 3, 61 + beat * 2, 466)
    this.button('title', tr('BACK'), x + 481, y + 15, 182, game.input.usingTouch ? 78 : 55, pad ? 'B' : 'Esc')
    this.checkers(x + 7, y + 113, 58, 11, pink)
    for (const [i, id] of playable.entries()) {
      const a = x + 106 + 220 * i,
        b = y + (season ? 263 : 327)
      const chosen = pick === id
      const hover = this.hit('pick', a - 105, b - (season ? 133 : 146), 210, season ? 254 : 299, id)
      const color = chosen ? (focus ? gold : aqua) : hover ? teal : dark
      const ink = chosen || hover ? dark : paper
      const lift = chosen && focus ? 13 + 6 * beat + 12 * choose : hover ? 5 : 0
      c.save()
      c.translate(a + (1 - enter) * (124 + 48 * i), b - lift)
      if (season) c.scale(0.89, 0.8)
      c.rotate((chosen ? -0.04 - 0.063 * choose : 0.018) + (1 - enter) * 0.066)
      if (chosen && focus) {
        this.splatter(42, 47, 143, pink)
        this.splatter(-52, 106, 109, gold)
      }
      this.plate(
        -104,
        -145,
        208,
        294,
        color,
        chosen && focus ? pink : teal,
        9,
        chosen && focus ? 13 : 6,
        chosen ? 7 : 3,
      )
      this.portrait(id, -94, -134, 188, 199, 7, true)
      this.text(roster[id].name, 0, 107, 46, ink, 'center', titleFont, 183)
      if (chosen) {
        this.circle(82, -130, 25, color, dark, 7)
        this.line([71, -130, 79, -122, 95, -141], dark, 6)
      }
      c.restore()
    }
    if (season) {
      categoryPicker(this, game, x, y)
      if (!game.input.usingTouch) {
        const mid = y + (focus ? 259 : 480)
        for (const side of [-1, 1]) {
          const edge = x + 326 + 330 * side
          this.chevron(edge + 2, mid - 19, 21 * side, 44, dark)
          this.chevron(edge, mid - 22, 21 * side, 44, pink)
        }
      }
      return
    }
    if (!game.input.usingTouch) {
      const a = x + 330
      const v = y + 552
      const gap = (pad ? 76 : 16) + beat * 6
      this.chevron(a + gap, v - 14, 15, 28, pink)
      c.save()
      c.translate(a - gap, v - 14)
      c.scale(-1, 1)
      this.chevron(0, 0, 15, 28, pink)
      c.restore()
      if (pad) this.label(tr('D-pad'), a, v, 23, dark, 'center', 126)
    }
    this.button('stages', tr('Choose a stage'), x + 98, row, 461, 87, '', true)
  }

  private marker(x: number, y: number, full = false) {
    const s = full ? 1 : 0.83
    this.c.save()
    this.c.translate(x, y)
    this.c.scale(s, s)
    this.poly([-11, -11, 11, -11, 0, 0], gold, dark, 5)
    this.plate(-27, -35, 56, 24, gold, pink, 5, 3, 4)
    this.text(tr('YOU'), 0, -23, 21, dark, 'center')
    this.c.restore()
  }
  private finishPanel() {
    const { game, W: w, H: h, c } = this
    const race = game.race
    const best = race.place === 1
    const elapsed = race.reactionTime(race.player)
    const close = race.riders.some(
      (other) => other.id && other.finish && Math.abs(other.finish - race.player.finish) < 0.16,
    )
    weatherFX(this, race.weather, w, h, game.clock)
    const edge = c.createRadialGradient(w * 0.52, h * 0.55, Math.min(w, h) * 0.15, w / 2, h * 0.5, w * 0.59)
    edge.addColorStop(0, '#120c1900')
    edge.addColorStop(1, '#120c19b8')
    this.rect(0, 0, w, h, edge)
    const frame = [11, 14, w - 15, 9, w - 8, h - 14, 15, h - 9]
    this.line(frame, dark, 22, true)
    this.line(frame, paper, 6, true)
    if (elapsed < 0) return
    const scale = game.input.usingTouch && h > w ? 2.4 : 1
    c.save()
    c.scale(scale, scale)
    this.plate(9, 31, 425, 109, dark, teal, 26)
    this.checkers(43, 55, 6, 17, paper)
    this.text(
      best ? tr('VICTORY!') : tr('{place} PLACE', { place: ordinal(race.place) }),
      177,
      84,
      73,
      gold,
      'left',
      flyerFont,
      223,
    )
    this.panel(4, 135, 324, 43, pink, 15, dark, 6)
    this.label(close ? tr('PHOTO FINISH!') : race.course.event.name, 160, 155, 29, dark, 'center')
    c.restore()
    c.save()
    c.translate(w, h)
    c.scale(scale, scale)
    c.translate(-w, -h)
    this.plate(w - 410, h - 125, 419, 105, dark, pink, 16)
    this.label(race.kit(0).name, w - 200, h - 98, 27, aqua, 'center')
    this.text(duration(race.player.finish), w - 200, h - 56, 48, paper, 'center')
    c.restore()
    if (elapsed < 0.235) {
      c.save()
      c.globalAlpha = (1 - elapsed / 0.235) * 0.43
      this.rect(0, 0, w, h, paper)
      c.restore()
    }
  }
  // Project onto the same reaching hand as the spectator mesh. The open
  // field allows another approach from either direction.
  private handupTokens(race: Race) {
    const { c, game, W: w, H: h } = this
    const motion = game.profile.motion
    const t = motion ? game.clock : 0
    const scale = race.training
      ? Math.max(1.25, 10 / (this.unit * 14.6))
      : game.input.usingTouch
        ? h > w
          ? 1.58
          : 1.08
        : 1
    const p = race.player
    // The cash drops are on the avenues, behind solid alley walls.
    if (this.stage.inAlley) return
    for (const [i, item] of race.items.entries()) {
      if (!available(item, p)) continue
      if (race.course.alley && Math.abs(item.s - p.position) > 64) continue
      if (!race.training && p.position > item.s + item.lap * race.course.length + 1.15) continue
      const pose = offering(race, item, t, motion)
      const side = Math.sign(item.side) * (race.course.width(item.s) + railOffset - pose.z * helperScale)
      const xy = this.project(item.s, side, helperScale * pose.y)
      c.save()
      c.translate(xy.x, xy.y)
      c.scale(scale, scale)
      // On the whole-field phone view the tents sit immediately below
      // the speech bubble. Hang the tokens just inside the fence there.
      const below = race.training && !game.profile.motion && game.input.usingTouch && w > h
      const sign = below ? 1 : -1
      const y = sign * (29 - 3 * Math.sin(t * 4.6 + i))
      const edge = y - sign * 13
      this.poly([-7, edge, 0, sign, 7, edge], item.chase ? aqua : paper, dark, 3)
      handupToken(this, item.kind, 0, y, item.chase ? 16.8 : 14.6)
      c.restore()
    }
  }

  private drinkRack(race: Race) {
    const { game, W: w } = this
    const input = game.input,
      p = race.player
    if (input.usingTouch || p.finish) return
    const age = game.feedback.drinkAge
    const slide = rackSlide(age, game.profile.motion)
    const lifting = age !== undefined && age < tabSnap
    if (slide === 1 || (!p.cans && !lifting)) return
    const footer = this.H - 80 + 90 * slide
    const t = game.profile.motion ? game.clock : 0
    const rackWidth = game.trainingKeyboard ? 235 : 319
    this.plate(w - rackWidth, footer, rackWidth + 27, 84, dark, pink, 16, 6, 3)
    if (!game.trainingKeyboard) this.key(input.label('boost'), w - 257, footer + 42, 74, 34, gold)
    if (!lifting) this.can(w - 188, footer + 41, 66 + (p.boost ? 5 * Math.sin(21 * t) : 0), 0.21)
    this.label('Crossed Heart', w - 156, footer + 21, 21, paper, 'left', 145)
    for (let i = 0; i < Math.max(3, p.cans); i++) stamp(this, w - 142 + i * 29, footer + 52, 29, i < p.cans)
  }

  private raceUI(race: Race) {
    const { c, W: w, H: h, game } = this
    const p = race.player,
      input = game.input
    const touch = input.usingTouch
    const bottom = h - this.safeBottom
    const statusScale = touch ? 1.12 : 1
    const telemetryScale = touch ? 1.15 : 1
    const magnify = (x: number, y: number, scale: number) => {
      c.translate(x, y)
      c.scale(scale, scale)
      c.translate(-x, -y)
    }
    const motion = game.profile.motion
    const t = motion ? game.clock : 0
    const jumpKey = input.label('jump')
    const practice = race.course.practice
    const ready = race.phase === 'ready'
    const here = race.course.local(p.position)
    const nextBoard = race.course.nextBoard(p.position, p.passedBoard, p.side, p.yaw)
    const distance = boardGap(race.course, p, nextBoard)
    const takeoff = hopNow(p, distance, input.hopLead)
    const approach =
      distance > 0 &&
      distance < Math.max(19, 1.65 * p.speed) &&
      !p.carry &&
      !p.crash &&
      (!p.jump || takeoff) &&
      !p.finish
    const player = this.project(p.position, p.side, p.jump + 3.26)
    const foot = this.project(p.position, p.side, 0.14)
    weatherFX(this, race.weather, w, h, t)

    this.handupTokens(race)
    const f = race.course.frame(p.position, p.side)
    const angle = f.yaw + p.yaw
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const bikePoint = (along: number, across: number, up: number) => {
      const point = this.stage.project(
        f.x + dx * along - dz * across,
        f.y + p.jump + up + bikeSlope(f, p.yaw) * along + f.camber * across,
        f.z + dz * along + dx * across,
      )
      return { x: point.x / this.unit, y: point.y / this.unit }
    }
    if (p.boost || p.sprint || p.remount) {
      const max = p.boost || p.remount ? 6 : 3
      for (let i = 0; i < max; i++) {
        const offset = (i - max / 2) * 0.44,
          tail = 1.21 + Math.sin(i * 22 + t * 33)
        const a = bikePoint(-1.66, offset, 0.92)
        const b = bikePoint(-2 - tail * (p.boost || p.remount ? 1.8 : 0.62), offset, 0.82)
        this.line([a.x, a.y, b.x, b.y], p.boost ? (i % 3 === 1 ? pink : aqua) : gold, 2.6)
      }
    }
    if (motion && (p.boost || game.feedback.impact)) {
      const random = randomSource(16)
      c.save()
      c.globalAlpha = game.feedback.impact ? game.feedback.impact * 3.1 : 0.24
      for (let i = 0; i < 48; i++) {
        const a = random() * TAU,
          b = Math.cos(a) * w,
          d = Math.sin(a) * h
        const f = 0.46 + ((t * 1.6 + random()) % 1) * 0.33
        this.poly(
          [w / 2 + b * f, h / 2 + d * f, w / 2 + b, h / 2 + d, w / 2 + b + d * 0.019, h / 2 + d - b * 0.011],
          paper,
        )
      }
      c.restore()
    }
    const markerY = player.y - 3 + Math.sin(t * 5.3) * 2.2
    const below =
      ready || race.time < 0.35 || (markerY < 145 && (player.x < 490 || player.x > w - 310 || game.feedback.header))
    if (!this.stage.inAlley) {
      c.save()
      c.globalAlpha *= this.stage.markerOpacity
      if (touch) magnify(player.x, below ? foot.y : markerY, 1.13)
      if (below) {
        this.panel(player.x - 37, foot.y + 17, 74, 25, gold, 6, dark, 5)
        this.poly([player.x - 9, foot.y + 18, player.x, foot.y + 10, player.x + 9, foot.y + 18], gold, dark, 3)
        this.text(tr('YOU'), player.x, foot.y + 29, 21, dark, 'center')
      } else this.marker(player.x, markerY)
      c.restore()
    }
    if (game.feedback.pop) {
      const popX = Math.max(95, Math.min(w - 95, player.x))
      // Down an alley the exit chevrons sit just above the rider's head.
      // Keep the callout above the vanishing point even after a clean hop.
      const popY = this.stage.inAlley
        ? h * 0.205
        : markerY < 190 || below
          ? foot.y + 100 * statusScale
          : markerY - 53 * statusScale
      c.save()
      flare(this, game.feedback.pop, popX, popY, false, motion)
      c.restore()
    }

    c.save()
    c.translate(this.safeLeft, 0)
    magnify(0, 0, statusScale)
    this.plate(-14, 18, 317, 81, dark, pink, 15, 7, 3)
    this.panel(209, 18, 94, 81, teal, 15)
    this.panel(70, 18, 112, 81, gold, 15)
    this.portrait(p.crash ? mascot : p.avatar, 7, 14, 90, 89, 10)
    this.text(practice ? tr('TEST') : ordinal(race.place), 131, 56, 56, dark, 'center', titleFont, 75)
    this.text(practice ? tr('LAP') : '/ 8', 194, 59, 24, paper, 'center', titleFont, 42)
    this.label(race.course.alley ? tr('DROPS') : tr('LAP'), 257, 36, 18, dark, 'center', 76)
    const progress = race.course.alley
      ? race.courierDrops() + ' / ' + race.items.length
      : race.lap + ' / ' + race.course.laps
    this.text(practice ? String(p.lap + 1) : progress, 257, 69, 34, dark, 'center')
    this.plate(305, 18, 155, 54, dark, teal, 11, 4, 2)
    if (touch && !p.finish && race.phase !== 'coast') {
      // The existing lap counter and clock share one finger-sized target.
      const height = Math.max(81 * statusScale, 44 / this.unit)
      this.hit(
        'pause',
        this.safeLeft + 209 * statusScale,
        Math.max(0, 58 * statusScale - height / 2),
        251 * statusScale,
        height,
      )
    }
    this.label(duration(p.finish || race.time), 379, 43, 32, paper, 'center')
    if (p.oil && !p.finish) {
      // Match the iridescent trail and keep the exit chevrons clear.
      this.plate(301, 78, 148, 48, gold, pink, 9, 4, 3)
      this.poly([339, 82, 344, 105, 322, 105], dark)
      this.circle(333, 106, 11, dark)
      this.circle(329, 108, 4, aqua)
      this.text(tr('OIL!'), 391, 102, 37, dark, 'center', titleFont)
    }
    const bellBanner = game.feedback.header?.kind === 'last'
    if (!practice && race.lap === race.course.laps && race.course.laps > 1 && !p.finish && !bellBanner) {
      this.panel(302, 71, 149, 32, gold, 7, dark, 4)
      this.label(tr('BELL LAP'), 389, 86, 22, dark, 'center')
      this.circle(328, 87, 16, dark)
      lapBell(this, 328, 87, 25, 0.19 * Math.sin(t * 6))
    }
    c.restore()

    if ((motion || race.course.alley) && !practice) {
      const scale = touch ? 1.86 : 2.06
      radioMap(this, game, w - this.safeRight - 18 - 63 * scale, 18 * statusScale + 33 * scale, scale)
    }

    const effortHeight = effortMeter(
      this,
      p,
      touch ? w / 2 : 155,
      bottom - 20 * telemetryScale,
      telemetryScale,
      motion,
    )

    const course = race.course
    const climb = course.runUpAt(here, 5, releaseGrace(p) + 0.1)
    const bog = course.bogAt(here)
    const shoreExit = course.beach && p.carry && here >= course.beach.end - 1 && here <= course.beach.end + 5
    const now = (releaseWindow(course, p) || bogReleaseWindow(course, p) || shoreExit) && !p.mountQueued
    const handup = handupPanel(game)
    if (now && game.feedback.drinkAge !== undefined && motion) {
      // The drink owns the inset, but keep the timed remount cue above its gauge.
      this.panel(w / 2 - 76, bottom - 133, 152, 37, gold, 8, dark, 4)
      this.text(tr('RELEASE!'), w / 2, bottom - 114, 32, dark, 'center', titleFont, 133)
    }
    if (handup || shoulderPanel(game)) {
      const frame = racePanel(game, w, h, handup)
      // On touch, upload only this small paper backing below the live
      // 3D riders. The rest of the HUD stays in the browser overlay.
      const ink = touch ? this.inset : this
      const ctx = ink.c
      ctx.save()
      if (touch) {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
        ctx.translate(0, 26)
      } else {
        ctx.translate(frame.x, frame.y)
        ctx.scale(frame.scale, frame.scale)
      }
      const panel = [31, -2, 322, 15, 322, 221, 7, 221]
      ink.poly(panel, paper, dark, 12)
      ctx.save()
      ctx.clip()
      spotlight(ink, 330, 230, 175, 106, 211)
      const rng = randomSource(7)
      for (let i = 0; i < 26; i++) {
        const x = (rng() * 365 + t * (100 + rng() * 270)) % 365
        const v = 23 + rng() * 219
        ink.line([x - 32, v, x + 24 + rng() * 36, v + 11], i % 3 ? paper : dark, rng() * 2.3)
      }
      ctx.restore()
      ink.line(panel, paper, 4, true)
      const tag = handup
        ? p.reach
          ? tr('GOT IT!')
          : handup.chase
            ? tr('CHASE!')
            : tr('HANDUP!')
        : p.remount
          ? tr('NAILED IT!')
          : now
            ? tr('RELEASE!')
            : p.carry
              ? tr('SHOULDER!')
              : tr('REMOUNT!')
      ctx.translate(150, 8)
      ctx.rotate(0.054)
      ink.panel(-19, -18, 201, 39, now ? gold : handup?.chase ? aqua : pink, 12, dark, 4)
      ink.text(tag, 65, 0, 34, dark, 'center', titleFont, 152)
      ctx.restore()
      if (touch) {
        const { width, height } = ctx.canvas
        ctx.save()
        ctx.globalCompositeOperation = 'source-atop'
        ink.rect(0, 0, width, height, this.textureWear)
        ctx.restore()
        const { renderer } = this.stage
        const k = this.unit * frame.scale
        renderer.setViewport(
          frame.x * this.unit,
          (h - frame.y) * this.unit - (height - 26) * k,
          width * k,
          height * k,
        )
        this.material.map = this.insetTexture
        this.insetTexture.needsUpdate = true
        renderer.render(this.scene, this.camera)
        renderer.setViewport(0, 0, this.stage.width, this.stage.height)
      }
    }
    // Give timed actions a gauge only for their actual window.
    // The race line stays clear of tutorial text. Mika covers technique in Training.
    if (
      !p.crash &&
      !p.finish &&
      !p.jump &&
      ((climb && p.carry && !p.mountQueued && !p.stairCarry) || (bog && !p.carry))
    ) {
      c.save()
      const spacing = touch && effortHeight ? effortHeight + 6 : 0
      c.translate(w / 2, bottom - (43 + spacing) * telemetryScale)
      c.scale(telemetryScale, telemetryScale)
      if (climb && p.carry) {
        const span = climb.crest - climb.foot + 5
        const at = 1 - clamp((climb.crest - here) / span, 0, 1)
        this.panel(-151, -12, 302, 24, dark, 5)
        this.rect(-141, -5, 282, 10, empty)
        const zone = (282 * (releaseLead + releaseMargin(p))) / span
        this.rect(141 - zone, -5, zone, 10, gold)
        this.rect(-145 + 282 * at, -10, 8, 20, paper)
      } else {
        const color = p.balance > 0.65 ? (p.powering ? aqua : gold) : paper
        this.panel(-110, -13, 220, 26, dark, 6)
        this.rect(-95, -5, 190, 10, empty)
        this.rect(-95, -5, 190 * p.balance, 10, color)
        this.rect(28, -9, 4, 18, gold)
      }
      c.restore()
    }
    const slow = approach && nextBoard === course.boards[0] && p.speed > plankPace(course, p.skills) + 0.7
    if (approach && (slow || takeoff) && !p.queuedHop && !input.hopPending) {
      const key = input.usingPad && !input.actionHeld ? input.label('sprint') : jumpKey
      const point = this.project(nextBoard, course.boardSide(nextBoard), 0.75)
      const cx = touch ? clamp(point.x - 88, 84, w - 84) : point.x - 88,
        cy = touch ? clamp(point.y + 55, 152, bottom - 98 * telemetryScale) : point.y + 55
      const bg = slow ? pink : gold
      if (!touch || (Math.abs(cx - point.x) < 95 && Math.abs(cy - point.y) < 70))
        this.poly([cx + 35, cy - 14, cx + 53, cy - 14, point.x - 19, point.y + 9], bg, dark, 4)
      this.panel(cx - 75, cy - 18, 150, 36, bg, 9, dark, 4)
      this.label(slow ? tr('Brake!') : tr('Tap {key}!', { key }), cx, cy - 1, 24, dark, 'center', 134)
    }
    c.save()
    // Leave the clock clear even at the peak of the 1.21× title pop.
    c.translate(Math.max(0, 470 * statusScale + 292 - w / 2), 0)
    if (game.waitingForPedal) {
      this.panel(w / 2 - 179, 19, 358, 56, dark, 10)
      this.label(tr('Pedal or carry to resume'), w / 2, 46, 29, paper, 'center', 330)
    } else if (ready) {
      const bad = race.launch === 'early'
      this.plate(w / 2 - 207, 20, 414, bad ? 75 : 60, dark, bad ? pink : teal, 13, 6, 3)
      this.text(
        bad ? tr('FALSE START!') : tr('READY...'),
        w / 2,
        bad ? 45 : 50,
        42,
        bad ? rose : gold,
        'center',
        flyerFont,
        360,
      )
      if (bad) this.label(tr('Keep pedaling'), w / 2, 78, 20, paper, 'center')
      else if (game.season || race.course.alley) {
        const alley = race.course.alley
        this.panel(w / 2 - 241, 98, 482, 42, alley ? gold : paper, 9, dark, 5)
        this.label(
          alley
            ? tr('Alley Cat   /   4 cash drops   /   No points')
            : game.seasonRound + '   /   ' + race.course.event.name,
          w / 2,
          118,
          27,
          dark,
          'center',
          456,
        )
      }
    } else if (game.feedback.header) {
      const flash = game.feedback.header
      const badge =
        flash.kind === 'holeshot'
          ? race.riders[race.holeshot].avatar
          : flash.kind === 'finish' && race.place === 1
            ? p.avatar
            : bellBanner
              ? mascot
              : -1
      flare(this, flash, w / 2 - (badge < 0 ? 0 : 50), 72, true, motion)
      if (badge >= 0) {
        const k = motion ? Math.min(1, flash.age * 8, (flash.duration - flash.age) * 9) : 1
        c.save()
        c.translate(w / 2 + 230, 67)
        c.rotate(0.064)
        c.scale(k, k)
        if (bellBanner) {
          this.circle(0, 0, 51, dark, paper, 7)
          lapBell(this, 0, 0, 86, motion ? 0.54 * Math.sin(flash.age * 21) * Math.exp(-flash.age * 1.34) : 0)
        } else this.portrait(badge, -51, -51, 102)
        c.restore()
      }
    } else if (!p.launched && !p.crash && race.time > 0.54) {
      this.text(tr('PEDAL!'), w / 2, 62, 63, gold, 'center', flyerFont, 381, 9)
    } else if (game.unranked) {
      this.label(tr('PRACTICE'), w / 2, 48, 19, paper, 'center')
    }
    c.restore()
  }
  private pause() {
    const { W: w, H: h, game } = this
    this.rect(0, 0, w, h, dark + 'be')
    const rows = game.pauseRows
    const labels = {
      resume: tr('Resume'),
      restart: tr('Restart'),
      help: tr('Controls'),
      title: game.race.training ? tr('Title') : game.season ? tr('Save & quit') : tr('Quit to grid'),
    }
    if (game.season) {
      this.panel(w / 2 - 270, h / 2 + 327, 540, 41, dark, 6)
      this.label(tr('Save & quit restarts this race on return'), w / 2, h / 2 + 347, 25, paper, 'center', 500)
    }
    if (game.input.usingTouch) {
      const y = h / 2 + 80 - (rows.length * 115) / 2
      this.plate(w / 2 - 259, y - 147, 518, 119, paper, pink, 18, 7)
      this.headline(tr('PAUSED'), w / 2, y - 88, 98, 469, 'center')
      rows.forEach((act, i) =>
        this.button(act, labels[act], w / 2 - 241, y + i * 115, 482, 99, '', i === game.cursor),
      )
      return
    }
    const y = h / 2 + 44 - (rows.length * 79) / 2
    this.plate(w / 2 - 215, y - 139, 430, 113, paper, pink, 20)
    this.headline(tr('PAUSED'), w / 2, y - 83, 94, 385, 'center')
    rows.forEach((act, i) => this.button(act, labels[act], w / 2 - 192, y + i * 79, 384, 60, '', i === game.cursor))
    this.label(
      game.input.usingPad
        ? tr('D-pad   Select       A   Confirm')
        : keyText('↑  ↓   Select       {J} / {K}   Confirm'),
      w / 2,
      y + rows.length * 79 + 23,
      20,
      paper,
      'center',
    )
  }

  private confirmReset() {
    const { W: w, H: h, game } = this
    this.hits.length = 0
    this.rect(0, 0, w, h, dark + 'd9')
    const k = game.input.usingTouch ? Math.min(w / 980, h / 594) : 1
    const x = w / 2,
      y = h / 2
    this.plate(x - 420 * k, y - 227 * k, 840 * k, 454 * k, paper, pink, 20 * k, 10 * k, 6 * k)
    this.checkers(x - 364 * k, y - 195 * k, 56, 13 * k, teal)
    if (game.resetChoice === 'resetting') {
      this.headline(tr('RESETTING...'), x, y, 62 * k, 700 * k, 'center')
      return
    }
    this.headline(tr('RESET ALL?'), x, y - 119 * k, 68 * k, 700 * k, 'center')
    resetWarning.forEach((line, i) => {
      this.text(tr(line), x, y + (i * 41 - 48) * k, 31 * k, dark, 'center', bodyFont, 734 * k)
    })
    this.button(
      'cancelReset',
      tr('Cancel'),
      x - 361 * k,
      y + 85 * k,
      345 * k,
      98 * k,
      '',
      game.resetChoice === 'cancelReset',
    )
    this.button(
      'confirmReset',
      tr('Reset All'),
      x + 16 * k,
      y + 85 * k,
      345 * k,
      98 * k,
      '',
      game.resetChoice === 'confirmReset',
    )
  }

  private controls() {
    const { W: w, H: h, game } = this
    if (game.input.usingTouch) return phoneHelp(this, game, w, h)
    const pad = game.input.usingPad
    const p = game.profile
    const x = w / 2 - 534,
      y = h / 2 - 353
    this.rect(0, 0, w, h, dark + 'cf')
    this.plate(x - 42, y - 6, 1159, 717, paper, pink, 25, 9, 5)
    this.headline(tr('HOW TO RACE'), x + 5, y + 48, 64, game.devBuild ? 370 : 595)
    languageButton(this, game, x + (game.devBuild ? 388 : 657), y + 20, 1, true)
    if (game.devBuild)
      this.button(
        'devPanel',
        tr('Dev panel'),
        x + 555,
        y + 20,
        258,
        49,
        '',
        game.cursor === game.languageRow + 3 + Number(!!game.privacyPolicy),
      )

    this.button('back', tr('BACK'), x + 841, y + 20, 216, 49, pad ? 'B' : 'Esc')
    const controls: Record<Binding | 'jump' | 'steer', string> = {
      pedal: tr('Pedal'),
      brake: tr('Brake'),
      left: tr('Steer left'),
      right: tr('Steer right'),
      sprint: tr('Tap to hop / hold to sprint'),
      boost: 'Crossed Heart',
      carry: tr('Hold to carry / slow first'),
      jump: tr('Hop'),
      steer: tr('Steer'),
    }
    const buttons = game.padControls
    const conflict = game.swapWith
    const assigned =
      conflict &&
      (buttons ? padName(p.padBindings[conflict as PadBinding]) : keyName(p.bindings[conflict as Binding]))
    const waiting = assigned ? assigned + '?' : tr(buttons ? 'Press button' : 'Press key')
    this.label(tr('Action'), x + 21, y + 118, 21, dark)
    this.label(tr('Key'), x + 302, y + 118, 21, dark, 'center')
    this.label(tr('Pad'), x + 420, y + 118, 21, dark, 'center')
    const rows = buttons ? padRows : bindingKeys
    rows.forEach((k, i) => {
      const row = y + 142 + i * 53
      const selected = this.hit('remap', x, row, 478, 52, i) || game.cursor === i
      this.panel(x, row, 478, 48, selected ? gold : dark, 6)
      if (selected) this.panel(x - 2, row, 10, 48, pink, 6)
      this.label(controls[k], x + 20, row + 23, 23, selected ? dark : paper, 'left', 211)
      const direct =
        k === 'jump'
          ? 'Space'
          : k === 'steer'
            ? keyName(p.bindings.left) + ' / ' + keyName(p.bindings.right)
            : keyName(p.bindings[k])
      const key = k === 'boost' ? boostChord(p.bindings) + ' / ' + direct : direct
      const button = k === 'steer' || k === 'left' || k === 'right' ? 'LS' : padName(p.padBindings[k])
      // Box the column that a press will change.
      const boxed = (text: string, at: number, width: number) =>
        this.key(
          game.rebind === k ? waiting : text,
          at,
          row + 22,
          width,
          29,
          selected ? dark : paper,
          selected ? paper : dark,
        )
      const plain = (text: string, at: number) =>
        this.label(text, at, row + 23, 21, selected ? dark : aqua, 'center', 108)
      if (buttons) plain(key, x + 302)
      else boxed(key, x + 302, 112)
      if (buttons && k !== 'steer') boxed(button, x + 420, 100)
      else plain(button, x + 420)
    })
    const hint = buttons
      ? tr('Steer with the stick or D-pad. Select a button to change it.')
      : tr('Arrow keys always work. Select a key to change it.')
    this.label(hint, x + 8, y + 542, 18, dark, 'left', 470)
    this.button('defaults', tr('RESET KEYS'), x + 5, y + 566, 198, 48, '', game.cursor === game.languageRow + 1)
    this.button('resetAll', tr('RESET ALL'), x + 218, y + 566, 257, 48, '', game.cursor === game.languageRow + 2)
    if (game.privacyPolicy)
      this.button('privacy', tr('Privacy Policy'), x + 5, y + 636, 470, 48, '', game.cursor === game.languageRow + 3)
    this.label(tr('Tips from the pit'), x + 550, y + 118, 24, dark)
    const key = game.input.label('sprint').toUpperCase()
    const carry = game.input.label('carry').toUpperCase()
    const tips = [
      tr('At GO, press {key} or pedal. Keep pedaling.', { key }),
      game.input.pointing
        ? tr('Point the left stick where you want to go. Lift to coast.')
        : tr('Turn each bend. Let go to hold your heading.'),
      tr('Twist in the air to skid on landing.'),
      tr('Press {boost} to boost on foot or on the bike.', { boost: game.input.label('boost').toUpperCase() }),
      tr('Brake, then tap {key} or {alt} per plank. Or hold {carry} to run.', {
        key,
        alt: pad ? game.input.label('jump') : 'Space',
        carry,
      }),
      tr('Hold {carry} on the left steps. Release on yellow.', { carry }),
      tr('Ride up to a hand. Extra offers open if you trail.'),
    ]
    tips.forEach((text, i) => {
      this.chevron(x + 548, y + 150 + i * 29, 13, 15, pink)
      this.text(text, x + 571, y + 156 + i * 29, 20, dark, 'left', bodyFont, 476)
    })
    this.label(p.muted ? keyText('Options   /   {M} to unmute') : tr('Options'), x + 550, y + 368, 24, dark)
    const names = {
      sfx: tr('Sound effects'),
      music: tr('Music'),
      stickAim: tr('Point with stick'),
      haptics: tr('Haptics'),
    }
    const step = 218 / game.options.length
    const tall = step - 12
    game.options.forEach((act, i) => {
      const row = y + 398 + i * step
      const selected = this.hit(act, x + 537, row, 521, tall + 3) || game.cursor === bindingKeys.length + i
      this.panel(x + 537, row, 521, tall, selected ? gold : dark, 10)
      this.label(names[act], x + 564, row + tall / 2 - 1.5, 31, selected ? dark : paper, 'left', 307)
      this.label(
        p[act] ? tr('ON') : tr('OFF'),
        x + 1033,
        row + tall / 2 - 1.5,
        31,
        selected ? dark : p[act] ? aqua : muted,
        'right',
        135,
      )
    })
    const swap =
      conflict && assigned
        ? tr(
            buttons
              ? '{key} is bound to {action}. Press {key} again to swap, or Start to cancel.'
              : '{key} is bound to {action}. Press {key} again to swap, or Esc to cancel.',
            { key: assigned, action: controls[conflict] },
          )
        : ''
    this.panel(x, y + 636, 1072, 48, swap ? gold : teal, 10)
    this.label(
      swap ||
        game.notice ||
        (game.rebind
          ? tr(buttons ? 'Press a new button  /  Start to cancel' : 'Press a new key  /  Esc to cancel')
          : pad
            ? tr('D-pad   Select     /     A   Confirm     /     B   Back')
            : keyText('Space   Hop     /     Esc   Pause or back     /     {M}   Sound     /     {F}   Full screen')),
      w / 2,
      y + 661,
      21,
      dark,
      'center',
      1036,
    )
  }

  private shop() {
    const { game, W: w, H: h } = this
    const profile = game.bike
    const page = w / 2 - 702,
      top = h / 2 - 390,
      x = page + 708
    const pad = game.input.usingPad
    const center = page + 336,
      cy = top + 363
    splitFlyer(this, w, h, x, center, cy - 8, 426)
    tear(this, w, h, top + 632)
    this.portrait(game.profile.avatar, page + 494, top + 12, 126, 126, 6, true)
    this.headline(tr('BIKE SHOP'), page + 33, top + 78, 91, 435)
    this.plate(page + 33, top + 596, 593, 137, dark, teal, 21)
    this.plate(x, top + 16, 656, 64, teal, pink, 11)
    this.label(tr('Balance'), x + 23, top + 46, 28, dark)
    this.text(money(profile.cash), x + 625, top + 47, 49, dark, 'right')
    const selected = game.selection
    if (selected === part.drink) {
      this.burst(center - 4, cy, 222, 145, pink, dark, 16)
      this.can(center - 9, cy + 1, 387, 0.208)
    }
    equipment.forEach((item, i) => {
      const y = top + 98 + i * 96
      const hot = this.hit('buy', x, y, 656, 84, i) || selected === i
      if (hot) this.plate(x, y, 655, 84, gold, pink, 11, 5)
      else this.panel(x, y, 655, 84, dark, 11)
      if (game.shortfall?.slot === i) {
        this.c.save()
        this.c.globalAlpha *= Math.min(1, game.shortfall.remaining / 0.14)
        this.panel(x, y, 655, 84, '#ff313a', 11)
        this.c.restore()
      }
      const currency = price(profile, i)
      const amount = profile.levels[i] ?? profile.cans
      this.text(tr(item.name), x + 23, y + 41, 36, hot ? dark : paper, 'left', titleFont, 208)
      if (i === part.drink) this.can(x + 247, y + 41, 62, 0.18)
      for (let l = 0; l < (i === part.drink ? 3 : 5); ++l) {
        this.panel(x + 274 + l * 32, y + 27, 27, 30, l < amount ? (hot ? dark : teal) : hot ? paper : empty, 5)
      }
      this.label(
        currency === Infinity ? tr('MAX') : money(currency),
        x + 613,
        y + 41,
        34,
        hot ? dark : currency <= profile.cash ? aqua : muted,
        'right',
      )
    })
    if (game.notice) this.text(game.notice, x + 324, top + 602, 24, dark, 'center', bodyFont, 647)
    const nextButton = tr('NEXT RACE')
    if (game.input.usingTouch) {
      // The rows already buy on tap. Keep a way back to the title in landscape.
      this.button('title', tr('Title'), x + 2, top + 650, 245, 92)
      this.button('next', nextButton, x + 262, top + 650, 391, 92, '', true)
    } else {
      this.button(
        'buy',
        tr('BUY'),
        x + 2,
        top + 662,
        245,
        72,
        pad ? 'A' : keyText('{J}/{K}'),
        selected < equipment.length,
      )
      this.button('next', nextButton, x + 262, top + 662, 391, 72, pad ? 'Y' : 'Enter', selected === equipment.length)
      this.label(
        pad ? tr('D-pad   Select   /   B   Title screen') : tr('↑  ↓   Select   /   Esc   Title screen'),
        x + 318,
        top + 761,
        18,
        muted,
        'center',
      )
    }
    if (game.season) {
      this.button('records', tr('Standings'), page + 40, top + 172, 251, 65, pad ? 'RB' : 'Tab')
    }
    const badge = game.season ? tr(categories[game.season.category]) + '  /  ' + game.seasonRound : tr('Next')
    this.label(badge + (game.reverse ? '  /  ' + tr('Reverse') : ''), center, top + 642, 27, aqua, 'center', 530)
    this.text(game.event.name, center, top + 696, 54, paper, 'center', titleFont, 530)
  }

  private debug() {
    const { game, H: h } = this
    const { course, riders, player: p } = game.race
    if (game.lines) {
      course.gates.forEach((s, i) => {
        const a = this.project(s, -course.width(s), 0.4),
          b = this.project(s, course.width(s), 0.4)
        this.line([a.x, a.y, b.x, b.y], i === p.nextGate ? gold : aqua, 3)
        this.text('' + i, a.x, a.y, 22, paper, 'center', titleFont, 88, 5)
      })
      for (const r of riders.slice(1)) {
        const a = this.project(r.position, r.side, 2),
          b = this.project(r.position + 9, r.ai.target, 0)
        this.line([a.x, a.y, b.x, b.y], game.race.kit(r.id).color, 4)
        this.circle(b.x, b.y, 5, game.race.kit(r.id).color, dark)
      }
    }
    if (game.collisions) {
      for (const r of riders) {
        const points: number[] = []
        for (let i = 0; i < 24; i++) {
          const pt = this.project(
            r.position + 1.525 * Math.cos((i * TAU) / 24),
            r.side + 0.81 * Math.sin((i * TAU) / 24),
            r.jump,
          )
          points.push(pt.x, pt.y)
        }
        this.line(points, r.lastBump ? pink : aqua, 2, true)
      }
    }
    if (game.editor) {
      const s = course.segments[game.segment].start
      const end = course.segments[game.segment + 1]?.start ?? course.length
      for (let i = s; i < end; i += 1) {
        const k = this.project(i, 0, 0.7)
        this.circle(k.x, k.y, 4, gold)
      }
    }
    const stats = this.stage.renderer.info.render
    const rows = [
      Math.round(this.fps) +
        ' FPS    /    ' +
        stats.calls +
        ' DRAWS    /    ' +
        Math.round(stats.triangles / 1000) +
        'K TRI',
      'S ' +
        p.position.toFixed(1) +
        '    LINE ' +
        p.side.toFixed(1) +
        '    ' +
        p.surface +
        '    ' +
        game.race.weather,
      'F2 TEST OVAL   F3 LINES   F4 CONTACT   F6 WEATHER',
      game.editor
        ? '[ / ]   SECTOR ' + game.segment + '     \\   PAINT  ' + course.segments[game.segment].surface
        : 'F7 SURFACES     ` HIDE',
    ]
    this.rect(14, h - 234, 430, 123, dark + 'ed')
    rows.forEach((s, i) => this.label(s, 27, h - 215 + 28 * i, 18, i === 0 ? gold : paper))
  }
}
