import * as T from 'three'
import {
  biteCut,
  closingTime,
  firstPrint,
  highFiveAt,
  highFiveCut,
  leapCut,
  partyTime,
  patCut,
  raiseAt,
  toastCut,
  toasts,
  type Celebration,
} from '../game/celebration.ts'
import { mix, smooth } from '../game/math.ts'
import { printDate } from '../game/photos.ts'
import { stages } from '../game/stages.ts'
import { afterHours, muddyKit } from './afterHours.ts'
import { Batch, canvasTexture } from './batch.ts'
import { Confetti } from './confetti.ts'
import { cardHeight, cardWidth, drawFriend, gather, seats } from './friends.ts'
import { Medals } from './medals.ts'
import { WinnerPendant } from './pendant.ts'
import { print } from './photos.ts'
import { pendantSheet } from './podiumArt.ts'
import { Rostrum } from './rostrum.ts'
import type { Stage } from './stage.ts'
import { printHeight, printWidth } from './stock.ts'

type Layout = ReturnType<typeof gather>

// A separate little set: the track has already been recycled by the time
// the last shop closes, and a resumed save may never have built it at all.
export class Reunion {
  private readonly party: Celebration
  private readonly scene = new T.Scene()
  private readonly camera = new T.PerspectiveCamera(33, 1, 0.12, 165)
  private readonly stand = new Rostrum()
  private readonly pendant = new WinnerPendant()
  private readonly medals?: Medals
  private readonly confetti?: Confetti
  private readonly kit = new Batch(false)
  private readonly stains = muddyKit(this.kit)
  private readonly strike = afterHours(this.scene)
  private readonly contact = new Batch(
    false,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false }),
  )
  private readonly paper = canvasTexture(printWidth, printHeight)
  private readonly card = new T.Mesh(
    new T.PlaneGeometry(cardWidth, cardHeight),
    new T.MeshBasicMaterial({ map: this.paper, side: T.DoubleSide }),
  )
  private lastImage?: HTMLCanvasElement | HTMLImageElement
  private candid?: HTMLCanvasElement
  private second = false

  constructor(party: Celebration) {
    this.party = party
    const key = new T.DirectionalLight(0xffdebc, 2.58)
    key.position.set(-3, 6, 5)
    const rim = new T.DirectionalLight(0x39ccff, 2.13)
    rim.position.set(3, 3, -5)
    const neon = new T.DirectionalLight(0xff447e, 1.47)
    neon.position.set(-7, 1, -4)
    this.pendant.material.depthTest = true
    this.stand.draw(party.stage, seats)
    this.scene.add(
      key,
      rim,
      neon,
      new T.HemisphereLight(0xffedff, 0xb5abc5, 1.93),
      this.kit,
      this.contact,
      this.stand,
      this.pendant,
      this.card,
    )
    if (party.champion) {
      // Turn the work lights up and warm for a World Cup title.
      key.color.set(0xffdf9a)
      key.intensity = 3.05
      this.medals = new Medals()
      this.confetti = new Confetti()
      this.scene.add(this.medals, this.confetti)
    }
    for (const seat of seats) this.contact.part('disc', '#150c20', seat.x, 0.011, 0, 1.95, 0.013, 2.03)
    this.contact.retain()
  }

  private compose({ friends, card }: Layout, motion: boolean) {
    const { party, camera } = this
    camera.up.set(0, 1, 0)
    const t = party.time
    const shot = party.shot
    const frame = (aim: T.Vector3, offset: T.Vector3, width: number, height: number, roll: number) => {
      const h = Math.max(width / camera.aspect, height)
      camera.fov = (Math.atan(h / (2 * offset.length())) * 360) / Math.PI
      camera.position.copy(aim).add(offset)
      camera.lookAt(aim)
      camera.rotateZ(roll)
      camera.updateProjectionMatrix()
    }
    const partying = party.partyAge
    if (partying !== undefined) return this.follow(friends, partying, motion, frame)
    if (card) {
      const { pair } = shot
      const age = motion ? shot.age : 2.88
      const a = friends[pair[0]],
        b = friends[pair[1]]
      const up = new T.Vector3(0, 1, 0)
      const trio = pair[1] === 2
      if (card.reverse && age < 2.44) {
        // Use the far edge of the print as up so the lens can pass
        // straight over it without rolling when it crosses vertical.
        camera.up.set(0, 0, 1).applyAxisAngle(up, card.angle)
        const push = smooth(age / 1.52)
        const offset = new T.Vector3(
          -0.23 + push * 0.26,
          3.85,
          mix(-0.77, a.seated ? -1.31 : 0.12, push),
        ).applyAxisAngle(up, card.angle)
        this.pendant.visible = false
        frame(card.center, offset, 3.88 - push * 0.82, 2.98 - push * 0.59, -0.09 + push * 0.12)
        return
      }
      const aim = a.world(a.shoulders).lerp(b.world(b.shoulders), 0.5)
      aim.add(new T.Vector3(0, trio ? 0.29 : 0.15, 0.42).applyAxisAngle(up, card.angle))
      // Get close enough to read the handwriting, then back up in time
      // to catch both reactions. Stay on the same side of the exchange.
      const read = card.reverse ? 0 : smooth((age - 0.62) / 0.81) - smooth((age - 2.02) / 0.85)
      const angle = (shot.index % 2 ? 1 : -1) * (0.72 - age * 0.31)
      const offset = new T.Vector3(angle, trio ? 1.23 : 2.15, 7.12)
        .lerp(new T.Vector3(0.1, 1.78, 3.9), read)
        .applyAxisAngle(up, card.angle)
      aim.lerp(card.center, read)
      frame(
        aim,
        offset,
        mix(b.x - a.x + 2.18, 3.47, read),
        mix(trio ? 4.04 : 3.67, 2.29, read),
        0.025 * (1 - 2 * (shot.index % 2)),
      )
    } else if (t >= highFiveCut && t < patCut) {
      const aim = friends[1].world(friends[1].shoulders).lerp(friends[0].world(friends[0].shoulders), 0.5)
      aim.y += 0.22
      aim.z += 0.16
      const drift = motion ? smooth((t - highFiveCut) / (patCut - highFiveCut)) : 0.5
      frame(aim, new T.Vector3(-0.72 + drift * 1.5, 1.27, 7.23), 6.5 + drift * 0.4, 3.97, 0.025)
    } else if (t >= patCut && t < firstPrint) {
      const a = friends[3],
        b = friends[4]
      const aim = a.world(a.shoulders).lerp(b.world(b.shoulders), 0.46)
      aim.y += 0.09
      const push = motion ? smooth((t - patCut) / 2.5) : 0.55
      frame(aim, new T.Vector3(3.43 - push * 1.32, 1.85, 7.38), 5.94 - push * 0.84, 4.06 - push * 0.46, -0.034)
    } else {
      const slide = motion
        ? Math.cos(Math.PI * (t < highFiveCut ? t / highFiveCut : 1 + party.closingAge / closingTime))
        : 0
      frame(
        new T.Vector3(0, 3.86, 1.3),
        new T.Vector3(slide * 1.45, 2.15, 20.3),
        22.02 + slide * 0.61,
        10.16,
        slide * 0.012,
      )
    }
  }

  // Low and moving for the medal party. The closing shot and the next
  // opening are one long push toward the podium.
  private follow(
    friends: Layout['friends'],
    t: number,
    motion: boolean,
    frame: (aim: T.Vector3, offset: T.Vector3, width: number, height: number, roll: number) => void,
  ) {
    if (t < biteCut) {
      const push = motion ? smooth((t + closingTime) / (closingTime + biteCut)) : 0.55
      frame(
        new T.Vector3(0, 4.35, 0.8),
        new T.Vector3(3.6 - push * 6.4, -0.5 + push * 0.3, 20.5),
        23.4 - push * 2.2,
        13.4 - push * 0.5,
        0.02 - push * 0.036,
      )
    } else if (t < toastCut) {
      const p = friends[0]
      const push = motion ? smooth((t - biteCut) / 1.25) : 1
      const back = motion ? smooth((t - raiseAt + 0.4) / 0.55) : 0
      const aim = new T.Vector3(p.x - 0.12 - back * 0.1, 7.35 + back * 0.95, 0.6)
      frame(
        aim,
        new T.Vector3(1.55 - push * 0.7 - back * 1.3, 0.12 - back * 1.35, 7.2),
        mix(4.5 - push * 0.9, 6.3, back),
        mix(3.5 - push * 0.75, 5.3, back),
        -0.04 + back * 0.08,
      )
    } else if (t < leapCut) {
      const across = motion ? smooth((t - toasts[0] - 0.24) / 0.62) : 0
      const drift = motion ? (t - toastCut) / (leapCut - toastCut) : 0.4
      frame(
        new T.Vector3(mix(-1.62, 1.62, across), 7.55 - across * 0.25, 0.5),
        new T.Vector3(1.1 - drift * 2.2, -0.5, 9.4),
        7.3,
        5.5,
        mix(-0.03, 0.03, across),
      )
    } else {
      const push = motion ? (t - leapCut) / (partyTime - leapCut) : 0.5
      frame(
        new T.Vector3(0, 4.5, 0.6),
        new T.Vector3(-2.6 + push * 5.2, -2.6, 18.5),
        22 - push * 1.4,
        13.2 - push * 0.3,
        0.026 - push * 0.05,
      )
    }
  }

  private showPrint(card: Layout['card']) {
    this.card.visible = false
    if (!card) return
    const { photo } = this.party.shot
    const image = photo?.image ?? this.candid
    if (!image) return
    if (image !== this.lastImage) {
      const scene = {
        course: stages[this.party.stage].name,
        location: 'Podium',
        seed: 128,
        lap: 0,
        reverse: false,
        date: printDate(new Date()),
        image,
      }
      print(this.paper.image.getContext('2d')!, photo ?? scene, undefined, photo?.kept ?? false)
      this.paper.needsUpdate = true
      this.lastImage = image
    }
    this.card.visible = true
    this.card.position.copy(card.center)
    this.card.rotation.copy(card.tilt)
  }

  draw(stage: Stage, motion: boolean) {
    const layout = gather(this.party, motion)
    const { friends, card } = layout
    const { renderer, width, height } = stage
    this.kit.quality = stage.quality === 'high' ? 'high' : 'balanced'
    this.kit.begin()
    this.contact.begin(true)
    for (const p of friends) {
      drawFriend(this.kit, p)
      if (p.seated) continue
      // Shrink the shadow under a jump. The podium riders cast theirs on a step.
      const size = 1 - 0.42 * Math.min(1, p.hop)
      this.contact.part('disc', '#24112a', p.x, p.y - p.hop + 0.012, p.z, 1.14 * size, 0.014, 0.57 * size)
    }
    this.contact.end()
    this.kit.end()
    const winner = friends[0]
    this.pendant.pin(this.party.stage, pendantSheet(), winner)
    // The gold takes the place of the course prize.
    if (this.medals) this.pendant.visible = false
    if (this.pendant.visible) this.pendant.scale.multiplyScalar(0.78)
    const [x, y, z] = winner.shoulders
    this.pendant.position.copy(winner.world([x + 0.41 * winner.build.width, y + 0.051, z]))
    const pose = this.party.partyPose(motion)
    this.medals?.draw(friends, pose, motion)
    this.confetti?.draw(friends, motion ? this.party.time : 0, motion ? this.party.partyAge : pose, motion)
    this.camera.aspect = width / height
    // A photo shortcut can be pressed before the first frame renders.
    // Take a group shot first, so nobody ever holds a blank card.
    if (card && !this.candid && !this.party.prints.length) {
      this.card.visible = false
      this.compose({ friends, card: undefined }, motion)
      stage.print.draw(renderer, this.scene, this.camera, 0.26, 'Night', width, height)
      this.capture(renderer.domElement, false)
    }
    this.showPrint(card)
    this.compose(layout, motion)
    stage.print.draw(renderer, this.scene, this.camera, card ? 0.48 : 0.26, 'Night', width, height)

    // A two-frame photo-booth strip for seasons without any negatives.
    // Both halves come from this group, before the controls are painted.
    const t = this.party.time
    const { champion, opening } = this.party
    if (!this.party.prints.length && t >= 0.5 && t < (champion ? opening : patCut)) {
      if (!this.candid) this.capture(renderer.domElement, false)
      else if (t >= (champion ? toasts[0] : highFiveAt) && !this.second) this.capture(renderer.domElement, true)
    }
  }

  private capture(source: HTMLCanvasElement, second: boolean) {
    const canvas = (this.candid ??= document.createElement('canvas'))
    if (!second) canvas.width = canvas.height = 816
    const c = canvas.getContext('2d')!
    const h = Math.min(source.height, source.width / 2)
    const w = Math.min(source.width, h * 2)
    c.drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, second ? 410 : 0, 816, 406)
    if (second) this.second = true
    else c.drawImage(canvas, 0, 0, 816, 406, 0, 410, 816, 406)
    this.lastImage = undefined
  }

  dispose() {
    this.strike()
    this.kit.dispose()
    this.stains.dispose()
    this.contact.dispose()
    this.stand.dispose()
    this.medals?.dispose()
    this.confetti?.dispose()
    this.pendant.material.map?.dispose()
    this.pendant.material.dispose()
    this.paper.dispose()
    this.card.geometry.dispose()
    this.card.material.dispose()
  }
}
