import * as T from 'three'
import { smooth } from '../game/math.ts'
import { canvasTexture } from './batch.ts'
import type { podiumPose } from './ceremony.ts'
import type { PerStage } from './podium.ts'

// The hanging eyes sit at different heights above the eight asymmetric
// castings. Measure from the top of each row in units of one tile width.
const eyes: PerStage<number> = [0.098, 0.08, 0.077, 0.126, 0.079, 0.127, 0.08, 0.103]

export function pendantPrint(c: CanvasRenderingContext2D, sheet: HTMLImageElement, stage: number) {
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
  pin(stage: number, sheet: HTMLImageElement, pose: ReturnType<typeof podiumPose>) {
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
