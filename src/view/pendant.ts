import * as T from 'three'
import { smooth } from '../game/math.ts'
import { canvasTexture } from './batch.ts'
import type { podiumPose } from './ceremony.ts'
import type { PerStage } from './podium.ts'

// The original eight castings share a sheet. A zero eye marks the custom
// antlered skull, drawn directly at the end of the chain.
const eyes: PerStage<number> = [0.098, 0.08, 0.077, 0.126, 0.079, 0.127, 0.08, 0.103, 0]

function stag(c: CanvasRenderingContext2D) {
  const metal = c.createLinearGradient(-103, 0, 103, 66)
  for (const [i, shade] of ['#955527', '#fff6d2', '#d28a2a', '#fffce1', '#a95823'].entries())
    metal.addColorStop(i / 4, shade)
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.fillStyle = metal
  for (const sign of [1, -1]) {
    c.save()
    c.scale(sign, 1)
    for (const [width, stroke] of [
      [28, '#1b101a'],
      [16, metal],
    ] as const) {
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke(new Path2D('M33 117 L78 90 L110 54 L114 13 M95 70 L74 39 L76 13 M72 91 L45 60 L42 43'))
    }
    c.restore()
  }
  c.strokeStyle = '#1b101a'
  c.lineWidth = 13
  c.beginPath()
  c.ellipse(0, 32, 13, 27, 0, 0, Math.PI * 2)
  c.stroke()
  c.strokeStyle = metal
  c.lineWidth = 7
  c.stroke()
  c.strokeStyle = '#1b101a'
  c.lineWidth = 13
  const head = new Path2D(
    'M0 44 L44 61 L63 111 L76 152 L45 169 L24 241 L0 255 L-24 241 L-45 169 L-76 152 L-63 111 L-44 61 Z',
  )
  c.fill(head)
  c.stroke(head)
  c.fillStyle = '#1b101a'
  for (const sign of [-1, 1]) {
    c.save()
    c.scale(sign, 1)
    c.fill(
      new Path2D(
        'M56 111 L13 134 Q33 189 56 133 Z M5 190 L20 228 L5 229 Z M12 68 L33 79 L21 84 L38 100 L15 90 L22 82 Z',
      ),
    )
    c.restore()
  }
  c.restore()
}

export function pendantPrint(c: CanvasRenderingContext2D, sheet: HTMLImageElement, stage: number) {
  if (stage === 8) return stag(c)
  const size = sheet.naturalWidth / 4
  const seam = sheet.naturalHeight * 0.487
  const y = stage < 4 ? 0 : seam
  const height = stage < 4 ? seam : sheet.naturalHeight - seam
  const w = 284
  c.drawImage(sheet, (stage % 4) * size, y, size, height, -w / 2, -eyes[stage] * w, w, (w * height) / size)
}

function necklace(c: CanvasRenderingContext2D, sheet: HTMLImageElement, stage: number) {
  c.translate(144, 137)
  for (const direction of [-1, 1]) {
    c.save()
    c.rotate(direction * 0.615)
    for (let i = 0; i < 11; i++) {
      // Alternating edge-on and flat links keep the chain legible on a phone.
      c.beginPath()
      c.ellipse(0, -i * 15.2, i % 2 ? 4 : 7, 11.5, 0, 0, Math.PI * 2)
      c.lineWidth = 11
      c.strokeStyle = '#100c11'
      c.stroke()
      c.lineWidth = 6
      c.strokeStyle = i % 2 ? '#ce8e25' : '#fff5be'
      c.stroke()
    }
    c.restore()
  }
  c.shadowColor = '#100911'
  c.shadowBlur = 6
  c.shadowOffsetY = 6
  pendantPrint(c, sheet, stage)
}

// A single camera-facing print, pinned to the front of the winner's collar.
// The raised hands stay outside the torso throughout the salute. Drawing
// last avoids intersections with jackets, straps, and the courier bag.
export class WinnerPendant extends T.Sprite {
  private stage = -1
  constructor() {
    super(new T.SpriteMaterial({ depthWrite: false, depthTest: false }))
    this.renderOrder = 10
    this.center.set(0.5, 0.97)
  }
  pin(
    stage: number,
    sheet: HTMLImageElement,
    pose: Pick<ReturnType<typeof podiumPose>, 'shoulders' | 'scale' | 'build' | 'beat' | 'time' | 'x' | 'y'>,
  ) {
    this.visible = sheet.complete && sheet.naturalWidth > 0
    if (!this.visible) return
    if (stage !== this.stage) {
      this.material.map?.dispose()
      this.material.map = canvasTexture(288, 424, (c) => necklace(c, sheet, stage))
      this.material.needsUpdate = true
      this.stage = stage
    }
    const { shoulders, scale, build, beat, time } = pose
    const width = 0.51 * scale * Math.sqrt(build.width)
    this.scale.set(width, (width * 424) / 288, 1)
    this.position.set(pose.x - shoulders[2] * scale, pose.y + (shoulders[1] + 0.08) * scale, 0.35 * scale)
    this.material.rotation = beat * 0.028 + Math.sin(time * 11) * (1 - smooth(time / 1.65)) * 0.11
  }
}
